// Recette HTTP authentifiée sur branche jetable uniquement. Aucun envoi d'e-mail.
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
const branch = process.env.NEON_BRANCH;
if (
  !branch?.startsWith("atoutprix-procurement-check-") ||
  !process.env.DATABASE_URL
)
  throw new Error("Branche de recette explicite requise");
const production = parse(readFileSync(".env.local", "utf8"));
const host = (url: string) => new URL(url).hostname.replace("-pooler", "");
assert.notEqual(
  host(process.env.DATABASE_URL),
  host(production.DATABASE_URL),
  "La recette ne doit jamais cibler la production",
);
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 8 }),
});
const origin = "http://127.0.0.1:3108";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3108",
  ],
  {
    env: {
      ...process.env,
      PROCUREMENT_ENABLED: "true",
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      EMAIL_SERVER: "smtp://127.0.0.1:1",
      EMAIL_FROM: "fixture@example.test",
    },
    stdio: ["ignore", "ignore", "ignore"],
  },
);
type Identity = { id: string; email: string; token: string };
async function identity(): Promise<Identity> {
  const token = randomBytes(32).toString("hex");
  const email = `fixture-procurement-${randomUUID()}@example.test`;
  const user = await db.user.create({
    data: {
      email,
      emailVerified: new Date(),
      sessions: {
        create: {
          sessionToken: token,
          expires: new Date(Date.now() + 3600000),
        },
      },
    },
  });
  return { id: user.id, email, token };
}
async function api(
  user: Identity | null,
  path: string,
  body?: unknown,
  expected = 200,
) {
  const response = await fetch(origin + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin,
      ...(user ? { cookie: `next-auth.session-token=${user.token}` } : {}),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(
    response.status,
    expected,
    `${path}: ${response.status}, ${data.error ?? ""}`,
  );
  return data;
}
try {
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(origin);
      await response.body?.cancel();
      if (response.ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const [operator, admin, buyer, manager, finance, outsider] =
    await Promise.all(Array.from({ length: 6 }, identity));
  const platform = await db.role.findUniqueOrThrow({
    where: { key: "platform:commercial" },
  });
  await db.platformUserRole.create({
    data: { userId: operator.id, roleId: platform.id },
  });
  const suffix = randomUUID().slice(0, 8);
  const a = await api(
    operator,
    "/api/organizations",
    {
      legalName: `FIXTURE Procurement A ${suffix}`,
      administratorEmail: admin.email,
      countryCode: "ML",
    },
    201,
  );
  const b = await api(
    operator,
    "/api/organizations",
    {
      legalName: `FIXTURE Procurement B ${suffix}`,
      administratorEmail: outsider.email,
      countryCode: "ML",
    },
    201,
  );
  const path = `/api/organizations/${a.id}`;
  await api(null, path, undefined, 401);
  await api(outsider, path, undefined, 403);
  await api(admin, `/api/organizations/${b.id}`, undefined, 403);
  for (const [user, role] of [
    [buyer, "buyer:operational"],
    [manager, "buyer:manager"],
    [finance, "buyer:finance"],
  ] as const) {
    const invitation = await api(admin, path, {
      kind: "invite",
      email: user.email,
      roles: [role],
    });
    await api(
      outsider,
      "/api/organizations/invitations",
      { id: invitation.id },
      403,
    );
    await api(user, "/api/organizations/invitations", { id: invitation.id });
  }
  const department = await api(admin, path, {
    kind: "department",
    name: "FIXTURE Achats",
  });
  let workspace = await api(admin, path);
  const members = new Map<string, { id: string; revision: number }>(
    workspace.members.map(
      (m: { userId: string; id: string; revision: number }) => [m.userId, m],
    ),
  );
  for (const [user, role, limit] of [
    [buyer, "buyer:operational", null],
    [manager, "buyer:manager", "1000"],
    [finance, "buyer:finance", "10000"],
  ] as const) {
    const member = members.get(user.id)!;
    await api(admin, path, {
      kind: "member",
      id: member.id,
      revision: member.revision,
      active: true,
      roles: [role],
      departmentId: department.id,
      approvalLimit: limit,
      overrides: [],
    });
  }
  await api(admin, path, {
    kind: "policy",
    name: "FIXTURE Deux niveaux",
    departmentId: department.id,
    minimum: "0",
    maximum: "10000",
    steps: ["buyer:manager", "buyer:finance"],
  });
  const submission = {
    kind: "submit",
    title: "FIXTURE Achat test",
    description: "Dossier de recette sans achat réel",
    amount: "1000",
    idempotencyKey: randomUUID(),
  };
  const request = await api(buyer, path, submission);
  assert.equal((await api(buyer, path, submission)).id, request.id);
  const decision = {
    kind: "decide",
    id: request.id,
    revision: 0,
    decision: "APPROVED",
    reason: "Accord de recette",
  };
  await api(buyer, path, decision, 403);
  await api(outsider, `/api/organizations/${b.id}`, decision, 403);
  // Deux connexions/réponses concurrentes : une seule décision doit être conservée.
  const concurrent = await Promise.all(
    [0, 1].map(() =>
      fetch(origin + path, {
        method: "POST",
        headers: {
          origin,
          cookie: `next-auth.session-token=${manager.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(decision),
      }),
    ),
  );
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
  for (const response of concurrent) await response.body?.cancel();
  await api(finance, path, { ...decision, revision: 1 });
  const stored = await db.approvalRequest.findUniqueOrThrow({
    where: { id: request.id },
    include: { decisions: true },
  });
  assert.equal(stored.status, "APPROVED");
  assert.equal(stored.decisions.length, 2);
  const tooHigh = await api(buyer, path, {
    ...submission,
    amount: "1001",
    idempotencyKey: randomUUID(),
  });
  await api(manager, path, { ...decision, id: tooHigh.id }, 403);
  const own = await api(manager, path, {
    ...submission,
    idempotencyKey: randomUUID(),
  });
  await api(manager, path, { ...decision, id: own.id }, 422);
  workspace = await api(admin, path);
  const current = workspace.members.find(
    (m: { userId: string }) => m.userId === manager.id,
  );
  await api(admin, path, {
    kind: "member",
    id: current.id,
    revision: current.revision,
    active: false,
    roles: ["buyer:manager"],
    departmentId: department.id,
    approvalLimit: "1000",
    overrides: [],
  });
  await api(manager, path, undefined, 403);
  assert.equal(
    await db.purchaseOrder.count({
      where: { buyerOrganizationId: { in: [a.id, b.id] } },
    }),
    0,
  );
  console.log(
    "PASS : sessions réelles, invitations, équipes, politiques et approbation à deux niveaux.",
  );
  console.log(
    "PASS : isolation des organisations, plafond, auto-approbation et révocation.",
  );
  console.log(
    "PASS : soumission idempotente et décisions concurrentes sur Neon ; aucune commande créée.",
  );
} finally {
  server.kill("SIGTERM");
  await db.$disconnect();
}
