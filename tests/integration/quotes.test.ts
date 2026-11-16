import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { roleDefinitions } from "@/features/organizations/roles";
const db = new PGlite();
const id = (n: number) =>
  `60000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
beforeAll(async () => {
  for (const migration of [
    "202611100001_foundations",
    "202611100002_catalog_import",
    "202611130001_orders",
    "202611140001_procurement_identity",
    "202611140002_purchase_requests",
    "202611170001_quotes",
  ])
    await db.exec(
      await readFile(`prisma/migrations/${migration}/migration.sql`, "utf8"),
    );
  await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
    id(1),
    "fixture-quotes@example.test",
  ]);
  for (const [org, member, request] of [
    [10, 20, 30],
    [11, 21, 31],
  ]) {
    await db.query(
      'INSERT INTO organizations (id,"legalName") VALUES ($1,$2)',
      [id(org), `FIXTURE ${org}`],
    );
    await db.query(
      'INSERT INTO organization_members (id,"organizationId","userId") VALUES ($1,$2,$3)',
      [id(member), id(org), id(1)],
    );
    await db.exec("BEGIN");
    await db.query(
      'INSERT INTO purchase_requests (id,"organizationId","authorId",title,"idempotencyKey","updatedAt") VALUES ($1,$2,$3,$4,$5,now())',
      [id(request), id(org), id(member), "FIXTURE", id(request + 1000)],
    );
    await db.query(
      'INSERT INTO purchase_request_versions (id,"organizationId","requestId",revision,title,"contentHash") VALUES ($1,$2,$3,0,$4,$5)',
      [id(request + 100), id(org), id(request), "FIXTURE", "a".repeat(64)],
    );
    await db.exec("COMMIT");
  }
}, 30000);
afterAll(() => db.close());

const quote = (n: number, org: number, request: number, member: number) =>
  db.query(
    `INSERT INTO external_quotes (id,"organizationId","requestId","createdById","supplierName","issuedAt",source) VALUES ($1,$2,$3,$4,'Fournisseur','2026-11-10','MANUAL')`,
    [id(n), id(org), id(request), id(member)],
  );
const comparison = (n: number, org = 10, request = 30, member = 20) =>
  db.query(
    `INSERT INTO quote_comparisons (id,"organizationId","requestId","versionId",number,"createdById","rulesVersion",snapshot,"contentHash") VALUES ($1,$2,$3,$4,$5,$6,'v1','{}'::jsonb,$7)`,
    [
      id(n),
      id(org),
      id(request),
      id(request + 100),
      n,
      id(member),
      "b".repeat(64),
    ],
  );

describe("Devis et dossiers : intégrité SQL", () => {
  it("rattache devis, lignes et dossiers à la même organisation", async () => {
    await quote(40, 10, 30, 20);
    await db.query(
      `INSERT INTO external_quote_items ("organizationId","quoteId",position,label,quantity,unit) VALUES ($1,$2,0,'PC',5,'unité')`,
      [id(10), id(40)],
    );
    // Devis d'une organisation sur la liste d'une autre : refusé.
    await expect(quote(41, 10, 31, 20)).rejects.toThrow();
    await expect(quote(42, 11, 31, 20)).rejects.toThrow();
    await expect(
      db.query(
        `INSERT INTO external_quote_items ("organizationId","quoteId",position,label,quantity,unit) VALUES ($1,$2,1,'PC',5,'unité')`,
        [id(11), id(40)],
      ),
    ).rejects.toThrow();
    await expect(comparison(2, 11, 30, 21)).rejects.toThrow();
  });

  it("refuse montants négatifs, taux hors bornes et validité antérieure", async () => {
    for (const patch of [
      `"deliveryNet"=-1`,
      `"deliveryTaxRate"=1.5`,
      `"validUntil"='2026-01-01'`,
      `currency='xof'`,
    ])
      await expect(
        db.query(`UPDATE external_quotes SET ${patch} WHERE id=$1`, [id(40)]),
      ).rejects.toThrow();
  });

  it("fige le dossier : validation unique, ni modification ni suppression", async () => {
    await comparison(1);
    await expect(
      db.query(`UPDATE quote_comparisons SET snapshot='{"x":1}' WHERE id=$1`, [
        id(1),
      ]),
    ).rejects.toThrow("figé");
    await db.query(
      `UPDATE quote_comparisons SET "validatedById"=$2,"validatedAt"=now(),"validationNote"='ok' WHERE id=$1`,
      [id(1), id(20)],
    );
    await expect(
      db.query(
        `UPDATE quote_comparisons SET "validationNote"='autre' WHERE id=$1`,
        [id(1)],
      ),
    ).rejects.toThrow("figé");
    await expect(
      db.query("DELETE FROM quote_comparisons WHERE id=$1", [id(1)]),
    ).rejects.toThrow("figé");
    await expect(comparison(1)).rejects.toThrow();
  });

  it("donne les permissions devis aux rôles prévus par le code", async () => {
    const rows = (
      await db.query<{ role: string; permission: string }>(
        `SELECT r.key role, p.key permission FROM role_permissions rp JOIN roles r ON r.id=rp."roleId" JOIN permissions p ON p.id=rp."permissionId" WHERE p.key LIKE 'quotes:%' ORDER BY 1,2`,
      )
    ).rows.map((r) => `${r.role}=${r.permission}`);
    const expected = Object.entries(roleDefinitions)
      .flatMap(([role, d]) =>
        (d.permissions as readonly string[])
          .filter((p) => p.startsWith("quotes:"))
          .map((p) => `${role}=${p}`),
      )
      .sort();
    expect(rows).toEqual(expected);
  });
});
