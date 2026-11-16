// Fixtures uniquement sur une branche jetable ; aucun e-mail, offre ni commande.
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { parse } from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { chromium, expect, type Browser } from "@playwright/test";
import type { PurchaseDraft } from "../src/features/purchase-requests/schema";
import type { RequestDetail } from "../src/app/entreprise/[organizationId]/besoins/types";
if (
  !process.env.NEON_BRANCH?.startsWith("atoutprix-needs-check-") ||
  !process.env.DATABASE_URL
)
  throw new Error("Branche de recette des besoins requise");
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
const origin = "http://127.0.0.1:3109";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3109",
  ],
  {
    env: {
      ...process.env,
      PROCUREMENT_ENABLED: "true",
      PURCHASE_REQUESTS_ENABLED: "true",
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      EMAIL_SERVER: "smtp://127.0.0.1:1",
      EMAIL_FROM: "fixture@example.test",
    },
    stdio: ["ignore", "ignore", "ignore"],
  },
);
let browser: Browser | undefined;
type Identity = { id: string; token: string };
async function member(organizationId: string, key: string): Promise<Identity> {
  const token = randomBytes(32).toString("hex");
  const role = await db.role.findUniqueOrThrow({ where: { key } });
  const user = await db.user.create({
    data: {
      email: `fixture-needs-${randomUUID()}@example.test`,
      emailVerified: new Date(),
      sessions: {
        create: {
          sessionToken: token,
          expires: new Date(Date.now() + 3600000),
        },
      },
      memberships: {
        create: { organizationId, roles: { create: { roleId: role.id } } },
      },
    },
  });
  return { id: user.id, token };
}
async function api<T>(
  user: Identity,
  path: string,
  body?: unknown,
  expected = 200,
): Promise<T> {
  const response = await fetch(origin + path, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      origin,
      cookie: `next-auth.session-token=${user.token}`,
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
  return data as T;
}
try {
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(origin);
      await response.body?.cancel();
      if (response.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  const nonce = randomUUID().slice(0, 8);
  const a = await db.organization.create({
    data: { legalName: `FIXTURE Besoins A ${nonce}`, buyer: { create: {} } },
  });
  const b = await db.organization.create({
    data: { legalName: `FIXTURE Besoins B ${nonce}`, buyer: { create: {} } },
  });
  const [buyer, requester, auditor, outsider] = await Promise.all([
    member(a.id, "buyer:operational"),
    member(a.id, "buyer:requester"),
    member(a.id, "buyer:auditor"),
    member(b.id, "buyer:operational"),
  ]);
  const category = await db.category.create({
    data: {
      name: `FIXTURE Informatique ${nonce}`,
      slug: `fixture-needs-${nonce}`,
    },
  });
  const productName = `FIXTURE Ordinateur ${nonce}`;
  const product = await db.product.create({
    data: {
      name: productName,
      slug: `fixture-product-${nonce}`,
      categoryId: category.id,
      active: true,
      variants: {
        create: {
          sku: `FIXTURE-NEEDS-${nonce}`,
          label: "Unité de test",
          unit: "Unité",
          packSize: 1,
          active: true,
        },
      },
    },
    include: { variants: true },
  });
  const definition = await db.productAttributeDefinition.findUniqueOrThrow({
    where: { productType_key: { productType: "COMPUTER", key: "ram" } },
  });
  await db.verifiedProductAttribute.create({
    data: {
      variantId: product.variants[0].id,
      definitionId: definition.id,
      value: "16",
      source: "Fiche technique explicitement fictive pour recette",
      verifiedAt: new Date(),
      verifiedById: buyer.id,
    },
  });
  browser = await chromium.launch({ headless: true });
  const browserContext = await browser.newContext({
    viewport: { width: 1365, height: 900 },
  });
  await browserContext.addCookies([
    {
      name: "next-auth.session-token",
      value: buyer.token,
      url: origin,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const page = await browserContext.newPage();
  await page.goto(`${origin}/entreprise/${a.id}/besoins`);
  await expect(
    page.getByRole("button", { name: "Nouvelle liste", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Nom de la liste", { exact: true })
    .fill(`FIXTURE Liste ${nonce}`);
  await page.getByText("Ajouter depuis le catalogue", { exact: true }).click();
  await page.getByLabel("Produit recherché", { exact: true }).fill(productName);
  await page.getByRole("button", { name: "Rechercher", exact: true }).click();
  await page
    .getByRole("button", { name: "Ajouter cette référence", exact: true })
    .click();
  const first = page.getByRole("group", { name: "Article 1", exact: true });
  await first.getByLabel(/^Type de produit/).selectOption("COMPUTER");
  await first.getByLabel("Quantité", { exact: true }).fill("10");
  await page
    .getByRole("button", { name: "Ajouter un besoin libre", exact: true })
    .click();
  const second = page.getByRole("group", { name: "Article 2", exact: true });
  await second
    .getByLabel("Désignation ou besoin libre", { exact: true })
    .fill(`FIXTURE Trombones introuvables ${nonce}`);
  await second.getByLabel(/^Type de produit/).selectOption("OFFICE_SUPPLY");
  await second.getByLabel("Quantité", { exact: true }).fill("20");
  await second.getByLabel("Unité", { exact: true }).fill("Boîte");
  await page
    .getByRole("button", { name: "2. Caractéristiques détaillées" })
    .click();
  await page.getByLabel("Mémoire RAM (Go)", { exact: true }).fill("16");
  await page
    .getByLabel("Contenu d’une boîte (pièces)", { exact: true })
    .fill("100");
  await expect(
    page.getByLabel("Mémoire RAM (Go)", { exact: true }),
  ).toHaveCount(1);
  await page
    .getByRole("button", { name: "Enregistrer le brouillon", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("Brouillon enregistré", {
    timeout: 30000,
  });
  await page
    .getByRole("button", {
      name: "Rechercher les produits compatibles",
      exact: true,
    })
    .click();
  await expect(page.getByRole("status")).toContainText("Recherche terminée", {
    timeout: 30000,
  });
  await expect(
    page.getByText("Référence conforme aux exigences renseignées", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Aucun candidat trouvé", { exact: true }),
  ).toBeVisible();
  mkdirSync("test-results", { recursive: true });
  await page.screenshot({
    path: "test-results/needs-desktop.png",
    fullPage: true,
  });
  await page.reload();
  await page
    .getByRole("button", { name: new RegExp(`FIXTURE Liste ${nonce}`) })
    .click();
  await expect(
    page
      .getByRole("group", { name: "Article 1", exact: true })
      .getByLabel("Quantité", { exact: true }),
  ).toHaveValue("10");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/needs-mobile.png",
    fullPage: true,
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
    "Débordement horizontal mobile",
  );
  const base = `/api/organizations/${a.id}/requests`;
  const listing = await api<{ requests: { id: string }[] }>(buyer, base);
  const requestId = listing.requests[0].id;
  const saved = await api<RequestDetail>(buyer, `${base}/${requestId}`);
  assert.equal(saved.draft.items.length, 2);
  await api(outsider, `${base}/${requestId}`, undefined, 403);
  await api(requester, `${base}/${requestId}`, undefined, 403);
  await api(
    auditor,
    `${base}/${requestId}`,
    { kind: "match", revision: 0 },
    403,
  );
  const concurrent = await Promise.all(
    [11, 12].map((quantity) =>
      fetch(origin + `${base}/${requestId}`, {
        method: "POST",
        headers: {
          origin,
          cookie: `next-auth.session-token=${buyer.token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          kind: "save",
          revision: 0,
          draft: {
            ...saved.draft,
            items: saved.draft.items.map((item, index) =>
              index === 0 ? { ...item, quantity } : item,
            ),
          },
        }),
      }),
    ),
  );
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409]);
  for (const response of concurrent) await response.body?.cancel();
  const latest = await api<RequestDetail>(buyer, `${base}/${requestId}`);
  assert.equal(latest.revision, 1);
  assert.equal(latest.matchRun, null);
  const previous = await api<RequestDetail>(
    buyer,
    `${base}/${requestId}?revision=0`,
  );
  assert.equal(previous.draft.items[0].quantity, 10);
  assert.ok(previous.matchRun);
  await api(buyer, `${base}/${requestId}`, { kind: "match", revision: 0 }, 409);
  const requestBody = {
    idempotencyKey: randomUUID(),
    draft: {
      title: `FIXTURE idempotence ${nonce}`,
      items: [],
    } satisfies PurchaseDraft,
  };
  const created = await api<{ id: string }>(requester, base, requestBody, 201);
  assert.equal(
    (await api<{ id: string }>(requester, base, requestBody, 201)).id,
    created.id,
  );
  const csv = await fetch(origin + `${base}/csv-preview`, {
    method: "POST",
    headers: {
      origin,
      cookie: `next-auth.session-token=${buyer.token}`,
      "content-type": "text/csv",
    },
    body: "designation;quantite;unite;conditionnement;type\nFIXTURE clavier;10;Unité;1;Clavier",
  });
  assert.equal(csv.status, 200);
  assert.equal((await csv.json()).validCount, 1);
  assert.equal(
    await db.purchaseOrder.count({ where: { buyerOrganizationId: a.id } }),
    0,
  );
  console.log(
    "PASS : navigateur authentifié desktop/mobile, liste multi-produits, formulaires distincts, sauvegarde et reprise.",
  );
  console.log(
    "PASS : rapprochement exact sourcé, besoin introuvable, CSV, isolation et lecture seule.",
  );
  console.log(
    "PASS : idempotence et sauvegardes concurrentes Neon (200/409), historique conservé et résultats invalidés.",
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  await db.$disconnect();
}
