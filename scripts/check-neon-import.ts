// Recette réelle uniquement sur une branche jetable. Aucune connexion SMTP simulée en production.
import { randomUUID, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
if (
  !process.env.NEON_BRANCH?.startsWith("atoutprix-migration-check-") ||
  !process.env.DATABASE_URL
)
  throw new Error(
    "Cette recette exige une branche de test explicitement chargée avec --env-file.",
  );
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});
const origin = "http://127.0.0.1:3001";
const token = randomBytes(32).toString("hex");
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3001",
  ],
  {
    env: {
      ...process.env,
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      EMAIL_SERVER: "smtp://127.0.0.1:1",
      EMAIL_FROM: "recette@example.test",
    },
    stdio: ["ignore", "ignore", "ignore"],
  },
);
async function api(path: string, body?: unknown) {
  const response = await fetch(origin + path, {
    method: body ? "POST" : "GET",
    headers: {
      cookie: `next-auth.session-token=${token}`,
      origin,
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json();
  assert.equal(
    response.ok,
    true,
    `${path}: HTTP ${response.status} ${data.error ?? ""}`,
  );
  return data;
}
try {
  await db.$transaction(
    async (tx) => {
      const user = await tx.user.create({
        data: {
          email: `recette-${randomUUID()}@example.test`,
          emailVerified: new Date(),
        },
      });
      const role = await tx.role.create({
        data: { key: `recette-${randomUUID()}`, platform: true },
      });
      for (const key of ["imports:review", "catalog:publish"]) {
        const p = await tx.permission.upsert({
          where: { key },
          create: { key },
          update: {},
        });
        await tx.rolePermission.create({
          data: { roleId: role.id, permissionId: p.id },
        });
      }
      await tx.platformUserRole.create({
        data: { userId: user.id, roleId: role.id },
      });
      await tx.session.create({
        data: {
          userId: user.id,
          sessionToken: token,
          expires: new Date(Date.now() + 600000),
        },
      });
    },
    { timeout: 30000 },
  );
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(origin);
      if (r.ok) {
        ready = true;
        await r.body?.cancel();
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  assert.ok(ready, "Serveur de recette non prêt");
  const csv = `Produit;Unité;Catégorie;Fournisseur\nProduit recette ${randomUUID()};paquet;Catégorie recette;CONFIDENTIEL-RECETTE\n`;
  const form = new FormData();
  form.set("file", new File([csv], "recette.csv", { type: "text/csv" }));
  const upload = await fetch(`${origin}/api/admin/imports/preview`, {
    method: "POST",
    headers: { origin, cookie: `next-auth.session-token=${token}` },
    body: form,
  });
  assert.equal(upload.status, 200, `Prévisualisation HTTP ${upload.status}`);
  const { batch } = await upload.json();
  const path = `/api/admin/imports/${batch.id}`;
  const source = await fetch(origin + path + "/source", {
    headers: { cookie: `next-auth.session-token=${token}` },
  });
  assert.equal(source.status, 200);
  assert.equal(await source.text(), csv);
  const anonymous = await fetch(origin + path + "/source");
  assert.equal(anonymous.status, 401);
  await anonymous.body?.cancel();
  console.log(
    "PASS HTTP : session Auth.js réelle, CSV archivé dans Neon et téléchargé à l’identique ; accès anonyme refusé.",
  );
  let preview = await api(path);
  await api(path + "/mapping", {
    expectedRevision: preview.revision,
    mapping: {
      columns: { name: "Produit", unit: "Unité", category: "Catégorie" },
      packSizeDefault: 1,
    },
  });
  preview = await api(path);
  await api(path + `/rows/${preview.rows[0].id}/resolution`, {
    expectedRevision: preview.revision,
    resolution: {
      action: "CREATE",
      distinctProductConfirmed: true,
      note: "Fixture isolée de recette",
    },
  });
  preview = await api(path);
  await api(path + "/review", {
    expectedRevision: preview.revision,
    decision: "APPROVE_STAGING",
    mappingConfirmed: true,
    encodingConfirmed: true,
    duplicatesAcknowledged: true,
    notes: "Recette isolée des services Neon",
  });
  preview = await api(path);
  const published = await api(path + "/apply", {
    expectedRevision: preview.revision,
    publicContentConfirmed: true,
  });
  assert.equal(published.result.created, 1);
  const retried = await api(path + "/apply", {
    expectedRevision: preview.revision,
    publicContentConfirmed: true,
  });
  assert.equal(retried.reused, true);
  const catalogue = await fetch(
    origin + "/api/public/catalog?q=Produit%20recette",
  );
  assert.equal(catalogue.status, 200);
  const publicText = await catalogue.text();
  assert.ok(!publicText.includes("CONFIDENTIEL-RECETTE"));
  assert.ok(JSON.parse(publicText).products.length >= 1);
  console.log(
    "PASS HTTP : mapping → décision → revue → publication Prisma ; nouvelle tentative idempotente ; donnée fournisseur absente de l’API publique.",
  );
} catch (error) {
  console.error(
    "FAIL recette Neon :",
    error instanceof Error ? error.message : "Erreur inconnue",
  );
  process.exitCode = 1;
} finally {
  await db.session.deleteMany({ where: { sessionToken: token } });
  await db.$disconnect();
  const closed = once(server, "exit");
  server.kill("SIGTERM");
  await closed;
  console.log(
    "Serveur de recette arrêté et session supprimée ; supprimer la branche jetable pour nettoyer les fixtures.",
  );
}
