import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { definitionTemplates } from "@/features/purchase-requests/definitions";
const db = new PGlite();
const id = (n: number) =>
  `50000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ram = definitionTemplates.find(
  (d) => d.productType === "COMPUTER" && d.key === "ram",
)!;
const material = definitionTemplates.find(
  (d) => d.productType === "OFFICE_SUPPLY" && d.key === "material",
)!;
beforeAll(async () => {
  for (const migration of [
    "202611100001_foundations",
    "202611100002_catalog_import",
    "202611130001_orders",
    "202611140001_procurement_identity",
    "202611140002_purchase_requests",
  ])
    await db.exec(
      await readFile(`prisma/migrations/${migration}/migration.sql`, "utf8"),
    );
  await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
    id(1),
    "fixture-needs@example.test",
  ]);
  for (const n of [10, 11])
    await db.query(
      'INSERT INTO organizations (id,"legalName") VALUES ($1,$2)',
      [id(n), `FIXTURE ${n}`],
    );
  for (const [n, org] of [
    [20, 10],
    [21, 11],
  ])
    await db.query(
      'INSERT INTO organization_members (id,"organizationId","userId") VALUES ($1,$2,$3)',
      [id(n), id(org), id(1)],
    );
}, 30000);
afterAll(() => db.close());
async function insertRequest(
  tx: Pick<PGlite, "query">,
  n: number,
  org = 10,
  member = 20,
) {
  await tx.query(
    'INSERT INTO purchase_requests (id,"organizationId","authorId",title,"idempotencyKey","updatedAt") VALUES ($1,$2,$3,$4,$5,now())',
    [id(n), id(org), id(member), "FIXTURE Besoins", id(n + 1000)],
  );
  await tx.query(
    'INSERT INTO purchase_request_versions (id,"organizationId","requestId",revision,title,"contentHash") VALUES ($1,$2,$3,0,$4,$5)',
    [id(n + 100), id(org), id(n), "FIXTURE Besoins", "a".repeat(64)],
  );
}
async function insertItem(
  tx: Pick<PGlite, "query">,
  n: number,
  version: number,
  org = 10,
) {
  await tx.query(
    'INSERT INTO purchase_request_items (id,"organizationId","versionId","clientId",position,label,"productType",quantity,unit,"packSize") VALUES ($1,$2,$3,$4,0,$5,$6,10,$7,1)',
    [
      id(n),
      id(org),
      id(version),
      id(n + 1000),
      "FIXTURE ordinateur",
      "COMPUTER",
      "Unité",
    ],
  );
}
describe("Versions de besoins : intégrité SQL et compatibilité", () => {
  it("ajoute les définitions sans fabriquer de caractéristiques ni de prix", async () => {
    expect(
      (await db.query("SELECT * FROM verified_product_attributes")).rows,
    ).toHaveLength(0);
    expect(
      (await db.query("SELECT * FROM product_attribute_definitions")).rows
        .length,
    ).toBe(definitionTemplates.length);
    expect(
      (await db.query("SELECT * FROM supplier_offer_prices")).rows,
    ).toHaveLength(0);
  });
  it("refuse un auteur d'une autre organisation et une liste sans version", async () => {
    await expect(
      db.transaction((tx) => insertRequest(tx, 30, 10, 21)),
    ).rejects.toThrow();
    await expect(
      db.query(
        'INSERT INTO purchase_requests (id,"organizationId","authorId",title,"idempotencyKey","updatedAt") VALUES ($1,$2,$3,$4,$5,now())',
        [id(31), id(10), id(20), "FIXTURE", id(1031)],
      ),
    ).rejects.toThrow();
  });
  it("sauvegarde atomiquement plusieurs niveaux de données", async () => {
    await db.transaction(async (tx) => {
      await insertRequest(tx, 40);
      await insertItem(tx, 240, 140);
      await tx.query(
        'INSERT INTO purchase_item_requirements (id,"organizationId","versionId","itemId","definitionId",operator,importance,value) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [id(340), id(10), id(140), id(240), ram.id, "MIN", "REQUIRED", "16"],
      );
    });
    expect(
      (
        await db.query(
          'SELECT * FROM purchase_request_items WHERE "versionId"=$1',
          [id(140)],
        )
      ).rows,
    ).toHaveLength(1);
  });
  it("refuse de modifier, supprimer ou compléter après coup un instantané", async () => {
    await expect(
      db.query("UPDATE purchase_request_items SET quantity=20 WHERE id=$1", [
        id(240),
      ]),
    ).rejects.toThrow();
    await expect(
      db.query("DELETE FROM purchase_request_versions WHERE id=$1", [id(140)]),
    ).rejects.toThrow();
    await expect(insertItem(db, 241, 140)).rejects.toThrow("clôturé");
    await expect(
      db.query(
        "UPDATE product_attribute_definitions SET label=$1 WHERE id=$2",
        ["Autre unité", ram.id],
      ),
    ).rejects.toThrow();
  });
  it("préserve la version antérieure quand les quantités changent", async () => {
    await db.transaction(async (tx) => {
      await tx.query(
        'UPDATE purchase_requests SET revision=1,"updatedAt"=now() WHERE id=$1',
        [id(40)],
      );
      await tx.query(
        'INSERT INTO purchase_request_versions (id,"organizationId","requestId",revision,title,"contentHash") VALUES ($1,$2,$3,1,$4,$5)',
        [id(141), id(10), id(40), "FIXTURE Besoins", "b".repeat(64)],
      );
      await insertItem(tx, 242, 141);
    });
    expect(
      (
        await db.query(
          'SELECT revision FROM purchase_request_versions WHERE "requestId"=$1 ORDER BY revision',
          [id(40)],
        )
      ).rows,
    ).toEqual([{ revision: 0 }, { revision: 1 }]);
    await expect(
      db.query("UPDATE purchase_requests SET revision=2 WHERE id=$1", [id(40)]),
    ).rejects.toThrow();
  });
  it("refuse les attributs d'une autre famille et les quantités négatives", async () => {
    await expect(
      db.transaction(async (tx) => {
        await insertRequest(tx, 50);
        await insertItem(tx, 250, 150);
        await tx.query(
          'INSERT INTO purchase_item_requirements (id,"organizationId","versionId","itemId","definitionId",operator,importance,value) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [
            id(350),
            id(10),
            id(150),
            id(250),
            material.id,
            "EQUAL",
            "REQUIRED",
            "Métal",
          ],
        );
      }),
    ).rejects.toThrow("incompatible");
    await expect(
      db.transaction(async (tx) => {
        await insertRequest(tx, 51);
        await tx.query(
          'INSERT INTO purchase_request_items (id,"organizationId","versionId","clientId",position,label,"productType",quantity,unit,"packSize") VALUES ($1,$2,$3,$4,0,$5,$6,-1,$7,1)',
          [id(251), id(10), id(151), id(1251), "FIXTURE", "OTHER", "Unité"],
        );
      }),
    ).rejects.toThrow();
  });
  it("lie les résultats à la bonne version et empêche leur réécriture", async () => {
    await db.transaction(async (tx) => {
      await tx.query(
        'INSERT INTO purchase_match_runs (id,"organizationId","versionId") VALUES ($1,$2,$3)',
        [id(400), id(10), id(140)],
      );
      await tx.query(
        'INSERT INTO product_matches (id,"organizationId","versionId","runId","itemId",status,snapshot) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [id(401), id(10), id(140), id(400), id(240), "NOT_FOUND", "{}"],
      );
    });
    await expect(
      db.query("UPDATE product_matches SET status=$1 WHERE id=$2", [
        "EXACT",
        id(401),
      ]),
    ).rejects.toThrow();
    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          'INSERT INTO purchase_match_runs (id,"organizationId","versionId") VALUES ($1,$2,$3)',
          [id(402), id(10), id(141)],
        );
        await tx.query(
          'INSERT INTO product_matches (id,"organizationId","versionId","runId","itemId",status,snapshot) VALUES ($1,$2,$3,$4,$5,$6,$7)',
          [id(403), id(10), id(141), id(402), id(240), "NOT_FOUND", "{}"],
        );
      }),
    ).rejects.toThrow();
  });
});
