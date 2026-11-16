// Recette HTTP de la phase 3 (devis et dossiers) sur branche Neon jetable,
// avec des données fictives. Aucun e-mail, aucun fichier envoyé au stockage.
// Usage : NEON_BRANCH=atoutprix-quotes-check-… DATABASE_URL=… \
//   node --conditions=react-server --import tsx scripts/check-quotes.ts
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { parse } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

if (
  !process.env.NEON_BRANCH?.startsWith("atoutprix-quotes-check-") ||
  !process.env.DATABASE_URL
)
  throw new Error("Branche de recette des devis requise");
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
const origin = "http://127.0.0.1:3111";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3111",
  ],
  {
    env: {
      ...process.env,
      PROCUREMENT_ENABLED: "true",
      PURCHASE_REQUESTS_ENABLED: "true",
      QUOTES_ENABLED: "true",
      // Stockage désactivé : aucune pièce fictive n'atteint le bucket réel.
      AWS_ENDPOINT_URL_S3: "",
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      EMAIL_SERVER: "smtp://127.0.0.1:1",
      EMAIL_FROM: "fixture@example.test",
    },
    stdio: ["ignore", "ignore", "ignore"],
  },
);

type Identity = { token: string; memberId: string };
async function member(
  organizationId: string,
  roles: string[],
): Promise<Identity> {
  const token = randomBytes(32).toString("hex");
  const user = await db.user.create({
    data: {
      email: `fixture-quotes-${randomUUID()}@example.test`,
      emailVerified: new Date(),
      sessions: {
        create: {
          sessionToken: token,
          expires: new Date(Date.now() + 3600000),
        },
      },
    },
  });
  const m = await db.organizationMember.create({
    data: { organizationId, userId: user.id, approvalLimit: "100000000" },
  });
  for (const key of roles) {
    const role = await db.role.findUniqueOrThrow({ where: { key } });
    await db.memberRole.create({ data: { memberId: m.id, roleId: role.id } });
  }
  return { token, memberId: m.id };
}
async function call(
  who: Identity,
  path: string,
  body?: unknown,
  expected = 200,
) {
  const response = await fetch(origin + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin,
      cookie: `next-auth.session-token=${who.token}`,
      ...(body === undefined || body instanceof FormData
        ? {}
        : { "content-type": "application/json" }),
    },
    body:
      body === undefined
        ? undefined
        : body instanceof FormData
          ? body
          : JSON.stringify(body),
  });
  const type = response.headers.get("content-type") ?? "";
  const data = type.includes("json")
    ? await response.json()
    : await response.text();
  assert.equal(
    response.status,
    expected,
    `${path}: ${response.status} ${typeof data === "string" ? "" : (data.error ?? "")}`,
  );
  return data;
}
const file = (name: string, content: string, type = "text/csv") => {
  const form = new FormData();
  form.set("file", new File([content], name, { type }));
  return form;
};

try {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(origin);
      await r.body?.cancel();
      if (r.ok) break;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const suffix = randomUUID().slice(0, 8);
  const [orgA, orgB] = await Promise.all(
    ["A", "B"].map((n) =>
      db.organization.create({
        data: {
          legalName: `FIXTURE Devis ${n} ${suffix}`,
          countryCode: "ML",
          buyer: { create: {} },
        },
      }),
    ),
  );
  const buyer = await member(orgA.id, ["buyer:operational"]);
  const manager = await member(orgA.id, ["buyer:manager"]);
  const auditor = await member(orgA.id, ["buyer:auditor"]);
  const requester = await member(orgA.id, ["buyer:requester"]);
  const admin = await member(orgA.id, ["buyer:admin"]);
  const outsider = await member(orgB.id, ["buyer:admin"]);

  // Liste de besoins fictive : 5 ordinateurs, 10 ramettes.
  const pc = randomUUID();
  const paper = randomUUID();
  const item = (
    clientId: string,
    label: string,
    quantity: number,
    unit: string,
  ) => ({
    clientId,
    label,
    productType: "OTHER",
    categoryId: null,
    variantId: null,
    quantity,
    unit,
    packSize: 1,
    budget: null,
    neededBy: null,
    notes: "",
    requirements: [],
  });
  const created = await call(
    buyer,
    `/api/organizations/${orgA.id}/requests`,
    {
      idempotencyKey: randomUUID(),
      draft: {
        title: "FIXTURE Équipement bureau Bamako",
        items: [
          item(pc, "Ordinateur portable 15 pouces", 5, "unité"),
          item(paper, "Ramette papier A4", 10, "ramette"),
        ],
      },
    },
    201,
  );
  const base = `/api/organizations/${orgA.id}/requests/${created.id}/quotes`;

  // 1. Confidentialité : autre entreprise et rôle sans droit refusés.
  await call(outsider, base, undefined, 403);
  await call(requester, base, undefined, 403);

  // 2. Extraction CSV : brouillon prérempli, rien d'enregistré.
  const extracted = await call(
    buyer,
    `${base}/extract`,
    file(
      "devis-sahel.csv",
      "Désignation;Quantité;Unité;PU HT;TVA\nOrdinateur portable 15 pouces;5;unité;395000;18\nRamette papier A4;10;ramette;4100;18\nSacoche offerte;5;unité;0;18\n",
    ),
  );
  assert.equal(extracted.lines.length, 3);
  assert.equal(extracted.lines[0].needClientId, pc);
  assert.equal(extracted.lines[2].needClientId, null);
  assert.equal((await call(buyer, base)).quotes.length, 0);

  // 3. Dépôt de pièce refusé proprement sans stockage configuré.
  await call(
    buyer,
    `${base}/documents`,
    file("devis.pdf", "%PDF-1.7 fictif", "application/pdf"),
    422,
  );

  // 4. Trois devis fictifs : complet A, complet B (ex aequo), C périmé.
  const quote = (supplierName: string, over: Record<string, unknown> = {}) => ({
    supplierName,
    reference: `DV-${supplierName.slice(0, 3).toUpperCase()}`,
    issuedAt: "2026-11-10",
    validUntil: "2026-12-31",
    currency: "XOF",
    deliveryNet: "15000",
    deliveryTaxRate: "0.18",
    warrantyMonths: 12,
    leadDays: 7,
    conditions: "Paiement à 30 jours",
    documentId: null,
    source: "MANUAL",
    items: extracted.lines.map(
      ({ rowNumber: _r, ...l }: { rowNumber: number }) => l,
    ),
    ...over,
  });
  const a = await call(buyer, base, {
    kind: "save",
    quote: {
      ...quote('=HYPERLINK("http://x") Sahel Bureautique'),
      source: "CSV",
    },
  });
  await call(buyer, base, { kind: "save", quote: quote("Bamako Équipement") });
  await call(buyer, base, {
    kind: "save",
    quote: quote("Niger Office", {
      issuedAt: "2026-09-01",
      validUntil: "2026-10-01",
    }),
  });
  // Ligne associée à un besoin inconnu : refusée.
  await call(
    buyer,
    base,
    {
      kind: "save",
      quote: quote("Faux", {
        items: [
          {
            ...extracted.lines[0],
            rowNumber: undefined,
            needClientId: randomUUID(),
          },
        ].map(({ rowNumber: _r, ...l }) => l),
      }),
    },
    422,
  );

  const ws = await call(buyer, base);
  assert.equal(ws.quotes.length, 3);
  const ranked = ws.comparison.quotes.filter(
    (q: { rank: number | null }) => q.rank !== null,
  );
  assert.equal(ranked.length, 2);
  assert.ok(
    ranked.every(
      (q: { rank: number; tied: boolean }) => q.rank === 1 && q.tied,
    ),
  );
  const expired = ws.comparison.quotes.find(
    (q: { supplierName: string }) => q.supplierName === "Niger Office",
  );
  assert.deepEqual(
    expired.reasons.map((r: { code: string }) => r.code),
    ["EXPIRED"],
  );
  assert.equal(ranked[0].excludedLines.length, 1); // sacoche hors périmètre

  // 5. Dossier figé : égalité → aucune offre retenue ; validation impossible.
  const d1 = await call(buyer, base, {
    kind: "capture",
    expectedRequestRevision: ws.request.revision,
  });
  const w1 = await call(manager, base);
  assert.equal(w1.dossiers[0].selectedTotal, null);
  await call(
    manager,
    base,
    { kind: "validate", comparisonId: d1.id, note: "Égalité : arbitrage" },
    422,
  );

  // 6. Devis A actualisé moins cher → dossier 2 retient A ; dossier 1 inchangé.
  const qa = w1.quotes.find((q: { id: string }) => q.id === a.id);
  await call(buyer, base, {
    kind: "save",
    quoteId: a.id,
    expectedRevision: qa.revision,
    quote: {
      ...quote('=HYPERLINK("http://x") Sahel Bureautique'),
      deliveryNet: "0",
      source: "CSV",
    },
  });
  // Révision périmée refusée.
  await call(
    buyer,
    base,
    {
      kind: "save",
      quoteId: a.id,
      expectedRevision: qa.revision,
      quote: quote("X"),
    },
    409,
  );
  const before = await db.quoteComparison.findUniqueOrThrow({
    where: { id: d1.id },
  });
  const d2 = await call(buyer, base, {
    kind: "capture",
    expectedRequestRevision: ws.request.revision,
  });
  assert.equal(d2.number, 2);
  const after = await db.quoteComparison.findUniqueOrThrow({
    where: { id: d1.id },
  });
  assert.equal(after.contentHash, before.contentHash);
  // Rien n'a changé : pas de dossier en double.
  await call(
    buyer,
    base,
    { kind: "capture", expectedRequestRevision: ws.request.revision },
    422,
  );

  // 7. Validation : pas par l'auteur ; par le responsable achats, une seule fois.
  await call(
    buyer,
    base,
    { kind: "validate", comparisonId: d2.id, note: "Auto-validation" },
    403,
  );
  await call(admin, base, {
    kind: "validate",
    comparisonId: d2.id,
    note: "Contrôle budget OK",
  });
  await call(
    manager,
    base,
    { kind: "validate", comparisonId: d2.id, note: "Deuxième fois" },
    409,
  );
  const dossier = await db.quoteComparison.findUniqueOrThrow({
    where: { id: d2.id },
  });
  assert.equal(dossier.selectedQuoteId, a.id);

  // 8. Export CSV : droit dédié, formules neutralisées, refus inter-organisations.
  const csv = await call(auditor, `${base}/dossiers/${d2.id}`);
  assert.ok(csv.includes("'=HYPERLINK"), "formule non neutralisée");
  await call(buyer, `${base}/dossiers/${d2.id}`, undefined, 403);
  await call(outsider, `${base}/dossiers/${d2.id}`, undefined, 403);
  await call(
    outsider,
    `/api/organizations/${orgB.id}/requests/${created.id}/quotes/dossiers/${d2.id}`,
    undefined,
    403,
  );
  const exports = await db.auditLog.count({
    where: { action: "quotes.export", entityId: d2.id },
  });
  assert.equal(exports, 1);

  // 9. Approbation adossée au dossier validé, montant imposé par le dossier.
  await call(admin, `/api/organizations/${orgA.id}`, {
    kind: "policy",
    name: "FIXTURE politique",
    departmentId: null,
    minimum: "0",
    maximum: null,
    steps: ["buyer:manager"],
  });
  const submit = (amount: string, comparisonId = d2.id) => ({
    kind: "submit",
    title: "Achat équipement bureau",
    description: "Selon le dossier de comparaison validé",
    amount,
    idempotencyKey: randomUUID(),
    comparisonId,
  });
  await call(buyer, `/api/organizations/${orgA.id}`, submit("1"), 422);
  await call(
    buyer,
    `/api/organizations/${orgA.id}`,
    submit(String(dossier.selectedTotal), d1.id),
    422,
  );
  const approval = await call(
    buyer,
    `/api/organizations/${orgA.id}`,
    submit(String(dossier.selectedTotal)),
  );
  const stored = await db.approvalRequest.findUniqueOrThrow({
    where: { id: approval.id },
  });
  assert.equal(stored.comparisonId, d2.id);

  // 10. Retrait d'un devis : le dossier figé le conserve.
  const w2 = await call(buyer, base);
  const b = w2.quotes.find(
    (q: { supplierName: string }) => q.supplierName === "Bamako Équipement",
  );
  await call(buyer, base, {
    kind: "delete",
    quoteId: b.id,
    expectedRevision: b.revision,
  });
  const frozen = await db.quoteComparison.findUniqueOrThrow({
    where: { id: d2.id },
  });
  assert.ok(JSON.stringify(frozen.snapshot).includes("Bamako Équipement"));

  console.log(
    "PASS : confidentialité inter-organisations et par rôle, extraction CSV sans écriture.",
  );
  console.log(
    "PASS : classement avec ex aequo, devis périmé, ligne hors périmètre, révision concurrente.",
  );
  console.log(
    "PASS : dossiers figés immuables, validation par un tiers, export CSV audité et neutralisé.",
  );
  console.log(
    "PASS : approbation adossée au dossier validé, montant contrôlé.",
  );
} finally {
  server.kill();
  await db.$disconnect();
}
