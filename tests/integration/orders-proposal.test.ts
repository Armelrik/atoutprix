import { beforeAll, afterAll, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { generatePlan, uid } from "../../scripts/seed/plan";
import { applyPlan, type Sql } from "../../scripts/seed/store";
const db = new PGlite();
const sql: Sql = { query: (q, v) => db.query(q, v) };
const operator = "00000000-0000-4000-8000-000000000999";
const offer = uid("offer-0-0");
const fixture = [
  {
    designation: "Référence de test",
    unite: "Unité",
    fichier_source: "fixture.xls",
    sha256_source: "fixture",
    onglet_source: "fixture",
    ligne_source: "1",
    minimum_historique: "100",
    moyenne_historique: "110",
    maximum_historique: "120",
  },
];
beforeAll(async () => {
  for (const file of [
    "prisma/migrations/202611100001_foundations/migration.sql",
    "prisma/migrations/202611100002_catalog_import/migration.sql",
    "prisma/proposals/orders/migration.sql",
  ])
    await db.exec(await readFile(file, "utf8"));
  await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
    operator,
    "operator@example.invalid",
  ]);
  await db.exec("BEGIN");
  await applyPlan(sql, generatePlan(fixture), operator);
  await db.exec("COMMIT");
  await db.query(
    'UPDATE supplier_inventory SET "onHand"=5 WHERE "offerId"=$1',
    [offer],
  );
}, 30000);
afterAll(() => db.close());
async function create(n: number, qty: number, totalOffset = 0, reserve = true) {
  const order = uid("proposal-order-" + n),
    sub = uid("proposal-sub-" + n),
    line = uid("proposal-line-" + n),
    reservation = uid("proposal-reservation-" + n),
    total = qty * 1180;
  await db.exec("BEGIN");
  try {
    await db.query(
      'INSERT INTO purchase_orders (id,"userId","buyerOrganizationId","cityId","zoneId","idempotencyKey","seedTag",total,"expiresAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,now()+interval \'1 hour\')',
      [
        order,
        uid("user-0"),
        uid("buyer-0"),
        uid("city-0"),
        uid("zone-0"),
        "key-" + n,
        "TEST-ORDER-PROPOSAL",
        total + totalOffset,
      ],
    );
    await db.query(
      'INSERT INTO supplier_orders (id,"orderId","organizationId",total) VALUES ($1,$2,$3,$4)',
      [sub, order, uid("supplier-0"), total],
    );
    await db.query(
      'INSERT INTO purchase_order_lines (id,"supplierOrderId","offerId","productName","variantLabel",unit,"packSize",quantity,"unitNet","taxRate","deliveryFixedNet","deliveryPerUnitNet","deliveryTaxRate","merchandiseNet","merchandiseTax","deliveryNet","deliveryTax",total) VALUES ($1,$2,$3,\'Fixture\',\'Fixture\',\'Unité\',1,$4,1000,0.18,0,0,0,$5,$6,0,0,$7)',
      [line, sub, offer, qty, qty * 1000, qty * 180, total],
    );
    if (reserve) {
      await db.query(
        'INSERT INTO stock_reservations (id,"lineId","offerId",quantity,"expiresAt") SELECT $1,$2,$3,$4,"expiresAt" FROM purchase_orders WHERE id=$5',
        [reservation, line, offer, qty, order],
      );
      await db.query(
        "UPDATE purchase_orders SET status='RESERVED' WHERE id=$1",
        [order],
      );
    }
    await db.exec("COMMIT");
    return { order, sub, line, reservation };
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}
it("réserve atomiquement et refuse une seconde demande excédant le disponible", async () => {
  const a = await create(1, 3);
  expect(
    (
      await db.query<{ reserved: number }>(
        'SELECT reserved FROM supplier_inventory WHERE "offerId"=$1',
        [offer],
      )
    ).rows[0].reserved,
  ).toBe(3);
  await expect(create(2, 3)).rejects.toThrow("Stock insuffisant");
  expect(
    (
      await db.query("SELECT id FROM purchase_orders WHERE id=$1", [
        uid("proposal-order-2"),
      ])
    ).rows,
  ).toHaveLength(0);
  await db.query("UPDATE purchase_orders SET status='CANCELLED' WHERE id=$1", [
    a.order,
  ]);
  await db.query("UPDATE purchase_orders SET status='CANCELLED' WHERE id=$1", [
    a.order,
  ]);
  expect(
    (
      await db.query<{ reserved: number }>(
        'SELECT reserved FROM supplier_inventory WHERE "offerId"=$1',
        [offer],
      )
    ).rows[0].reserved,
  ).toBe(0);
});
it("refuse un total agrégé incohérent et annule la réservation", async () => {
  await expect(create(3, 1, 1)).rejects.toThrow("Total agrégé incohérent");
  expect(
    (
      await db.query<{ reserved: number }>(
        'SELECT reserved FROM supplier_inventory WHERE "offerId"=$1',
        [offer],
      )
    ).rows[0].reserved,
  ).toBe(0);
});
it("préserve les snapshots et interdit une réservation manquante", async () => {
  const a = await create(4, 1, 0, false);
  await expect(
    db.query(
      "UPDATE purchase_order_lines SET \"productName\"='modifié' WHERE id=$1",
      [a.line],
    ),
  ).rejects.toThrow("immuable");
  await expect(
    db.query("UPDATE purchase_orders SET status='RESERVED' WHERE id=$1", [
      a.order,
    ]),
  ).rejects.toThrow("Réservation manquante");
  await db.query("UPDATE purchase_orders SET status='CANCELLED' WHERE id=$1", [
    a.order,
  ]);
  await expect(
    db.query("UPDATE purchase_orders SET status='RESERVED' WHERE id=$1", [
      a.order,
    ]),
  ).rejects.toThrow("Transition interdite");
});
it("refuse une clé de commande dupliquée et une zone d’une autre ville", async () => {
  await expect(create(1, 1)).rejects.toThrow();
  await expect(
    db.query(
      'INSERT INTO purchase_orders (id,"userId","cityId","zoneId","idempotencyKey",total,"expiresAt") VALUES ($1,$2,$3,$4,\'bad-zone\',0,now()+interval \'1 hour\')',
      [uid("wrong-city"), uid("user-0"), uid("city-1"), uid("zone-0")],
    ),
  ).rejects.toThrow();
});
