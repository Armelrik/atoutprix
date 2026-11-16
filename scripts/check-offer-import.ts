// Recette HTTP de l'import CSV des offres, sur branche Neon jetable uniquement.
// Usage : NEON_BRANCH=atoutprix-offers-check-… DATABASE_URL=… \
//   node --conditions=react-server --import tsx scripts/check-offer-import.ts
// (après `npm run build`). Aucun e-mail envoyé.
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { parse } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (
  !process.env.NEON_BRANCH?.startsWith("atoutprix-offers-check-") ||
  !process.env.DATABASE_URL
)
  throw new Error("Branche de recette des offres requise");
const production = parse(readFileSync(".env.local", "utf8"));
const host = (url: string) => new URL(url).hostname.replace("-pooler", "");
assert.notEqual(
  host(process.env.DATABASE_URL),
  host(production.DATABASE_URL),
  "Production interdite pour cette recette",
);
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 8 }),
});
const origin = "http://127.0.0.1:3110";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3110",
  ],
  {
    env: {
      ...process.env,
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      EMAIL_SERVER: "smtp://127.0.0.1:1",
      EMAIL_FROM: "fixture@example.test",
    },
    stdio: ["ignore", "ignore", "ignore"],
  },
);

async function identity() {
  const token = randomBytes(32).toString("hex");
  const user = await db.user.create({
    data: {
      email: `fixture-offers-${randomUUID()}@example.test`,
      emailVerified: new Date(),
      sessions: {
        create: {
          sessionToken: token,
          expires: new Date(Date.now() + 3600000),
        },
      },
    },
  });
  return { id: user.id, token };
}
type Identity = Awaited<ReturnType<typeof identity>>;
const cookie = (u: Identity) => `next-auth.session-token=${u.token}`;

async function json(user: Identity, path: string, body: unknown) {
  const response = await fetch(origin + path, {
    method: "POST",
    headers: {
      origin,
      cookie: cookie(user),
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, 200, `${path}: ${data.error ?? ""}`);
  return data;
}
async function upload(
  user: Identity,
  csv: string,
  organizationId: string,
  mode: "preview" | "apply",
  sha256 = "",
) {
  const form = new FormData();
  form.set("file", new File([csv], "offres.csv", { type: "text/csv" }));
  form.set("organizationId", organizationId);
  form.set("mode", mode);
  form.set("sha256", sha256);
  const response = await fetch(origin + "/api/admin/offer-imports", {
    method: "POST",
    headers: { origin, cookie: cookie(user) },
    body: form,
  });
  return { status: response.status, data: await response.json() };
}

const header =
  "sku_fournisseur;sku_variante;ville;zone;stock;prix_public_ht;prix_pro_ht;quantite_palier;prix_palier_ht;tva;livraison_fixe_ht;livraison_unite_ht;delai_min;delai_max;valide_jusqu_au;actif";

try {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(origin);
      await r.body?.cancel();
      if (r.ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const [operator, outsider] = await Promise.all([identity(), identity()]);
  const role = await db.role.upsert({
    where: { key: "platform-offer-manager" },
    create: { key: "platform-offer-manager", platform: true },
    update: {},
  });
  const permission = await db.permission.upsert({
    where: { key: "offers:manage" },
    create: { key: "offers:manage" },
    update: {},
  });
  await db.rolePermission.upsert({
    where: {
      roleId_permissionId: { roleId: role.id, permissionId: permission.id },
    },
    create: { roleId: role.id, permissionId: permission.id },
    update: {},
  });
  await db.platformUserRole.create({
    data: { userId: operator.id, roleId: role.id },
  });

  // Catalogue et ville réels de la branche (copie de production).
  const suffix = randomUUID().slice(0, 8);
  const category = await db.category.create({
    data: {
      name: `FIXTURE offres ${suffix}`,
      slug: `fixture-offres-${suffix}`,
    },
  });
  const variants = await Promise.all(
    [1, 2].map(async (n) => {
      const product = await db.product.create({
        data: {
          name: `FIXTURE produit ${n} ${suffix}`,
          slug: `fixture-produit-${n}-${suffix}`,
          categoryId: category.id,
          active: true,
        },
      });
      return db.productVariant.create({
        data: {
          productId: product.id,
          sku: `FIXTURE-${n}-${suffix}`,
          label: `Variante ${n}`,
          unit: "unité",
          active: true,
        },
      });
    }),
  );
  const bamako = await db.city.findFirstOrThrow({
    where: { countryCode: "ML", name: "Bamako", active: true },
    include: { zones: { where: { code: "VILLE", active: true } } },
  });
  assert.equal(bamako.zones.length, 1, "Zone VILLE de Bamako requise");

  const supplier = await json(operator, "/api/admin/commerce", {
    kind: "supplier",
    legalName: `FIXTURE Fournisseur ${suffix}`,
    registrationNumber: null,
    countryCode: "ML",
  });
  const line = (sku: string, variant: number, stock: number, price: number) =>
    `${sku};FIXTURE-${variant}-${suffix};Bamako;VILLE;${stock};${price};${price - 5000};10;${price - 2000};0,18;2500;0;1;3;;oui`;
  const first = [
    header,
    line("R1", 1, 20, 100000),
    line("R2", 2, 8, 50000),
  ].join("\n");

  // 1. Accès refusé sans permission, avant toute lecture.
  assert.equal(
    (await upload(outsider, first, supplier.id, "preview")).status,
    403,
  );

  // 2. Fournisseur en attente : import possible mais offres inactives.
  const pending = await upload(operator, first, supplier.id, "preview");
  assert.equal(pending.status, 200, pending.data.error);
  assert.equal(pending.data.summary.blocked, false);
  assert.equal(pending.data.summary.activated, 0);

  await json(operator, "/api/admin/commerce", {
    kind: "supplierStatus",
    organizationId: supplier.id,
    expectedStatus: "PENDING",
    status: "APPROVED",
    note: "Recette import offres",
  });
  const preview = await upload(operator, first, supplier.id, "preview");
  assert.deepEqual(
    [preview.data.summary.created, preview.data.summary.activated],
    [2, 2],
  );
  // 3. Fichier différent de l'aperçu refusé.
  assert.equal(
    (
      await upload(
        operator,
        first + "\n",
        supplier.id,
        "apply",
        preview.data.sha256,
      )
    ).status,
    409,
  );
  // 4. Publication.
  const applied = await upload(
    operator,
    first,
    supplier.id,
    "apply",
    preview.data.sha256,
  );
  assert.equal(applied.status, 200, applied.data.error);
  const offers = await db.supplierOffer.findMany({
    where: { organizationId: supplier.id },
    include: {
      prices: true,
      deliveryRules: true,
      inventory: true,
      history: true,
    },
    orderBy: { supplierSku: "asc" },
  });
  assert.deepEqual(
    offers.map((o) => [
      o.supplierSku,
      o.active,
      o.prices.length,
      o.deliveryRules.length,
      o.inventory?.onHand,
      o.history.length,
    ]),
    [
      ["R1", true, 3, 1, 20, 1],
      ["R2", true, 3, 1, 8, 1],
    ],
  );
  const audits = await db.auditLog.count({
    where: { action: "commerce.offer-import", entityId: supplier.id },
  });
  assert.equal(audits, 1);

  // 5. Visible dans le comparateur public, sans identité fournisseur.
  const params = new URLSearchParams({
    variantId: variants[0].id,
    cityId: bamako.id,
    zoneId: bamako.zones[0].id,
    quantity: "10",
  });
  const compare = await (
    await fetch(`${origin}/api/public/comparison?${params}`)
  ).json();
  assert.equal(compare.offers.length, 1, JSON.stringify(compare));
  assert.equal(compare.offers[0].unitNet, "98000"); // palier 10
  assert.ok(!JSON.stringify(compare).includes("FIXTURE Fournisseur"));

  // 6. Mise à jour partielle : R2 absente du fichier reste inchangée.
  const second = [header, line("R1", 1, 30, 90000)].join("\n");
  const p2 = await upload(operator, second, supplier.id, "preview");
  assert.deepEqual([p2.data.summary.created, p2.data.summary.updated], [0, 1]);
  assert.ok(
    p2.data.offers[0].changes.some((c: string) => c.startsWith("Bamako")),
  );
  // 7. Deux publications simultanées du même fichier : état final unique.
  const results = await Promise.all(
    [0, 1].map(() =>
      upload(operator, second, supplier.id, "apply", p2.data.sha256),
    ),
  );
  assert.ok(
    results.every((r) => [200, 409].includes(r.status)),
    JSON.stringify(results),
  );
  assert.ok(results.some((r) => r.status === 200));
  const after = await db.supplierOffer.findMany({
    where: { organizationId: supplier.id },
    include: { prices: true, inventory: true },
    orderBy: { supplierSku: "asc" },
  });
  assert.equal(after[0].prices.length, 3);
  assert.equal(after[0].inventory?.onHand, 30);
  assert.ok(after[0].prices.some((p) => p.unitNet.toString() === "90000"));
  assert.equal(after[1].inventory?.onHand, 8);
  assert.ok(after[1].prices.some((p) => p.unitNet.toString() === "50000"));

  // 8. Import bloqué : rien n'est écrit.
  const broken = [
    header,
    line("R1", 1, 1, 1),
    `R3;INCONNU;Bamako;;1;1;;;;;0;;1;1;;`,
  ].join("\n");
  const pb = await upload(operator, broken, supplier.id, "preview");
  assert.equal(pb.data.summary.blocked, true);
  const ab = await upload(
    operator,
    broken,
    supplier.id,
    "apply",
    pb.data.sha256,
  );
  assert.equal(ab.status, 422);
  const unchanged = await db.supplierInventory.findUniqueOrThrow({
    where: { offerId: after[0].id },
  });
  assert.equal(unchanged.onHand, 30);

  console.log(
    "PASS : droits, aperçu sans écriture, empreinte, publication tout ou rien.",
  );
  console.log(
    "PASS : comparateur public anonymisé, mise à jour partielle sans suppression implicite.",
  );
  console.log(
    "PASS : publications simultanées sans doublon, import bloqué sans écriture.",
  );
} finally {
  server.kill();
  await db.$disconnect();
}
