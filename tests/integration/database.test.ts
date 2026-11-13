import { afterAll, beforeAll, describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
const db = new PGlite();
const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
beforeAll(async () => {
  await db.exec(
    await readFile(
      "prisma/migrations/202611100001_foundations/migration.sql",
      "utf8",
    ),
  );
  await db.exec(
    await readFile(
      "prisma/migrations/202611100002_catalog_import/migration.sql",
      "utf8",
    ),
  );
  await db.query("INSERT INTO countries (code,name) VALUES ($1,$2)", [
    "ML",
    "Fixture pays",
  ]);
  await db.query(
    'INSERT INTO cities (id,"countryCode",code,name) VALUES ($1,$2,$3,$4)',
    [uuid(1), "ML", "test", "Fixture ville"],
  );
  await db.query('INSERT INTO organizations (id,"legalName") VALUES ($1,$2)', [
    uuid(2),
    "Fixture organisation",
  ]);
  await db.query("INSERT INTO categories (id,name,slug) VALUES ($1,$2,$3)", [
    uuid(3),
    "Fixture catégorie",
    "test",
  ]);
  await db.query(
    'INSERT INTO products (id,name,slug,"categoryId") VALUES ($1,$2,$3,$4)',
    [uuid(4), "Fixture produit", "test", uuid(3)],
  );
  await db.query(
    'INSERT INTO product_variants (id,"productId",sku,label,unit) VALUES ($1,$2,$3,$4,$5)',
    [uuid(5), uuid(4), "fixture", "Fixture variante", "Unité"],
  );
  await db.query(
    'INSERT INTO supplier_offers (id,"publicToken","organizationId","variantId","supplierSku") VALUES ($1,$2,$3,$4,$5)',
    [uuid(6), uuid(7), uuid(2), uuid(5), "fixture"],
  );
}, 30000);
afterAll(() => db.close());
describe("migration PostgreSQL isolée", () => {
  it("crée les tables et les FK", async () => {
    const result = await db.query<{ count: number }>(
      "SELECT count(*)::int FROM information_schema.tables WHERE table_schema='public'",
    );
    expect(result.rows[0].count).toBeGreaterThan(30);
  });
  it("empêche une référence produit inexistante", async () => {
    await expect(
      db.query(
        'INSERT INTO product_variants (id,"productId",sku,label,unit) VALUES ($1,$2,$3,$4,$5)',
        [uuid(100), uuid(999), "invalid", "Fixture", "Unité"],
      ),
    ).rejects.toThrow();
  });
  it("refuse un stock réservé supérieur au stock réel", async () => {
    await expect(
      db.query(
        'INSERT INTO supplier_inventory ("offerId","onHand",reserved,"updatedAt") VALUES ($1,2,3,now())',
        [uuid(6)],
      ),
    ).rejects.toThrow();
  });
  it("refuse prix négatifs et taux invalides", async () => {
    for (const [net, tax] of [
      [-1, 0],
      [1, 1.5],
    ])
      await expect(
        db.query(
          'INSERT INTO supplier_offer_prices (id,"offerId","cityId","unitNet","taxRate","validFrom") VALUES ($1,$2,$3,$4,$5,now())',
          [uuid(101), uuid(6), uuid(1), net, tax],
        ),
      ).rejects.toThrow();
  });
  it("refuse deux périodes incompatibles et accepte une période contiguë", async () => {
    const sql =
      'INSERT INTO supplier_offer_prices (id,"offerId","cityId","unitNet","taxRate","validFrom","validUntil") VALUES ($1,$2,$3,100,0,$4,$5)';
    await db.query(sql, [
      uuid(110),
      uuid(6),
      uuid(1),
      "2026-01-01",
      "2026-06-01",
    ]);
    await expect(
      db.query(sql, [uuid(111), uuid(6), uuid(1), "2026-05-01", "2026-07-01"]),
    ).rejects.toThrow();
    await db.query(sql, [uuid(112), uuid(6), uuid(1), "2026-06-01", null]);
  });
  it("sépare les rôles plateforme des rôles organisation", async () => {
    await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
      uuid(120),
      "fixture@example.test",
    ]);
    await db.query("INSERT INTO roles (id,key,platform) VALUES ($1,$2,false)", [
      uuid(121),
      "fixture-member",
    ]);
    await expect(
      db.query(
        'INSERT INTO platform_user_roles ("userId","roleId") VALUES ($1,$2)',
        [uuid(120), uuid(121)],
      ),
    ).rejects.toThrow();
  });
  it("rend les journaux d’audit immuables", async () => {
    await db.query(
      'INSERT INTO audit_logs (id,"actorId",action,"entityId",metadata) VALUES ($1,$2,$3,$4,$5)',
      [uuid(130), uuid(120), "fixture", uuid(6), "{}"],
    );
    await expect(
      db.query("DELETE FROM audit_logs WHERE id=$1", [uuid(130)]),
    ).rejects.toThrow();
  });
});

describe("provenance et publication des imports", () => {
  it("préserve la source, impose une publication complète et fige les lignes publiées", async () => {
    const batchId = uuid(200),
      rowId = uuid(201);
    await db.query(
      "INSERT INTO import_batches (id,\"fileName\",sha256,\"mappingVersion\",mapping,analysis,\"createdById\") VALUES ($1,'fixture.csv','fixture','v1','{}','{}',$2)",
      [batchId, uuid(120)],
    );
    await db.query(
      "INSERT INTO import_rows (id,\"batchId\",\"rowNumber\",raw,normalized,fingerprint,status,issues) VALUES ($1,$2,2,'{\"Produit\":\"Fixture\"}','{}','fixture','REVIEW','[]')",
      [rowId, batchId],
    );
    await expect(
      db.query("UPDATE import_rows SET raw='{}' WHERE id=$1", [rowId]),
    ).rejects.toThrow("provenance");
    await expect(
      db.query("UPDATE import_batches SET status='APPLIED' WHERE id=$1", [
        batchId,
      ]),
    ).rejects.toThrow();
    await expect(
      db.query("UPDATE import_rows SET status='APPLIED' WHERE id=$1", [rowId]),
    ).rejects.toThrow();
    await expect(
      db.query("UPDATE import_batches SET revision=-1 WHERE id=$1", [batchId]),
    ).rejects.toThrow();
    await db.transaction(async (tx) => {
      await tx.query(
        'UPDATE import_rows SET status=\'APPLIED\',"productVariantId"=$2,"appliedAt"=now(),resolution=\'{"action":"MATCH"}\' WHERE id=$1',
        [rowId, uuid(5)],
      );
      await tx.query(
        'UPDATE import_batches SET status=\'APPLIED\',"appliedAt"=now(),"reviewedAt"=now(),"reviewedById"=$2,result=\'{"created":0,"matched":1,"skipped":0}\',"catalogMapping"=\'{}\' WHERE id=$1',
        [batchId, uuid(120)],
      );
    });
    await expect(
      db.query("UPDATE import_rows SET resolution='{}' WHERE id=$1", [rowId]),
    ).rejects.toThrow("immutable");
    await expect(
      db.query("DELETE FROM import_batches WHERE id=$1", [batchId]),
    ).rejects.toThrow("immutable");
  });
  it("annule une transaction entière si une ligne finale viole une contrainte", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          "INSERT INTO categories (id,name,slug) VALUES ($1,'Rollback','rollback')",
          [uuid(210)],
        );
        await tx.query(
          "INSERT INTO product_variants (id,\"productId\",sku,label,unit) VALUES ($1,$2,'rollback','Fixture','Unité')",
          [uuid(211), uuid(999)],
        );
      }),
    ).rejects.toThrow();
    expect(
      (await db.query("SELECT id FROM categories WHERE id=$1", [uuid(210)]))
        .rows,
    ).toHaveLength(0);
  });
});
