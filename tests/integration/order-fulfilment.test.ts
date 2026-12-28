import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { generateComparisonPlan } from "../../scripts/seed/comparison-plan";
import { applyPlan, type Sql } from "../../scripts/seed/store";

const db = new PGlite();
const sql: Sql = { query: (q, v) => db.query(q, v) };
const operator = "00000000-0000-4000-8000-000000000999";
const plan = generateComparisonPlan();
const offer = plan.tables.supplier_offers[0];
const zone = plan.tables.delivery_zones[0];

beforeAll(async () => {
  for (const name of [
    "202611100001_foundations",
    "202611100002_catalog_import",
    "202611130001_orders",
    "202612240001_order_fulfilment",
  ])
    await db.exec(
      await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
    );
  await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
    operator,
    "operator@example.invalid",
  ]);
  await db.exec("BEGIN");
  await applyPlan(sql, plan, operator);
  await db.exec("COMMIT");
}, 30000);
afterAll(() => db.close());
beforeEach(() =>
  db.query(
    'UPDATE supplier_inventory SET "onHand"=10,reserved=0 WHERE "offerId"=$1',
    [offer.id],
  ),
);

const stock = async () =>
  (
    await db.query<{ onHand: number; reserved: number }>(
      'SELECT "onHand",reserved FROM supplier_inventory WHERE "offerId"=$1',
      [offer.id],
    )
  ).rows[0];
const move = (id: string, status: string) =>
  db.query("UPDATE purchase_orders SET status=$2 WHERE id=$1", [id, status]);

async function reserve(quantity: number, hold = "1 hour") {
  const [id, sub, line] = [0, 0, 0].map(() => crypto.randomUUID());
  const total = quantity * 1180;
  await db.exec("BEGIN");
  try {
    await db.query(
      `INSERT INTO purchase_orders (id,"userId","cityId","zoneId","idempotencyKey",total,"expiresAt") VALUES ($1,$2,$3,$4,$5,$6,clock_timestamp()+$7::interval)`,
      [id, operator, zone.cityId, zone.id, id, total, hold],
    );
    await db.query(
      'INSERT INTO supplier_orders (id,"orderId","organizationId",total) VALUES ($1,$2,$3,$4)',
      [sub, id, offer.organizationId, total],
    );
    await db.query(
      `INSERT INTO purchase_order_lines (id,"supplierOrderId","offerId","productName","variantLabel",unit,"packSize",quantity,"unitNet","taxRate","deliveryFixedNet","deliveryPerUnitNet","deliveryTaxRate","merchandiseNet","merchandiseTax","deliveryNet","deliveryTax",total) VALUES ($1,$2,$3,'F','F','U',1,$4,1000,0.18,0,0,0,$5,$6,0,0,$7)`,
      [line, sub, offer.id, quantity, quantity * 1000, quantity * 180, total],
    );
    await db.query(
      'INSERT INTO stock_reservations (id,"lineId","offerId",quantity,"expiresAt") SELECT $1,$2,$3,$4,"expiresAt" FROM purchase_orders WHERE id=$5',
      [crypto.randomUUID(), line, offer.id, quantity, id],
    );
    await move(id, "RESERVED");
    await db.exec("COMMIT");
    return id;
  } catch (e) {
    await db.exec("ROLLBACK");
    throw e;
  }
}

it("retire la marchandise du stock à la livraison seulement", async () => {
  const id = await reserve(3);
  expect(await stock()).toEqual({ onHand: 10, reserved: 3 });
  await move(id, "CONFIRMED");
  expect(await stock()).toEqual({ onHand: 10, reserved: 3 });
  await move(id, "DELIVERED");
  expect(await stock()).toEqual({ onHand: 7, reserved: 0 });
  await expect(move(id, "CANCELLED")).rejects.toThrow("Transition interdite");
});
it("rend le stock d'une commande confirmée puis annulée", async () => {
  const id = await reserve(4);
  await move(id, "CONFIRMED");
  await move(id, "CANCELLED");
  expect(await stock()).toEqual({ onHand: 10, reserved: 0 });
});
it("refuse de livrer sans confirmation et de réserver au-delà du stock", async () => {
  const id = await reserve(8);
  await expect(move(id, "DELIVERED")).rejects.toThrow("Transition interdite");
  await expect(reserve(3)).rejects.toThrow("Stock insuffisant");
  expect(await stock()).toEqual({ onHand: 10, reserved: 8 });
});
it("expire une réservation échue mais jamais une commande confirmée", async () => {
  const late = await reserve(2, "1500 milliseconds");
  const confirmed = await reserve(1, "1500 milliseconds");
  await move(confirmed, "CONFIRMED");
  await expect(move(late, "EXPIRED")).rejects.toThrow("Échéance non atteinte");
  await new Promise((r) => setTimeout(r, 1600));
  await expect(move(late, "CONFIRMED")).rejects.toThrow("Commande expirée");
  await move(late, "EXPIRED");
  await expect(move(confirmed, "EXPIRED")).rejects.toThrow(
    "Transition interdite",
  );
  await move(confirmed, "DELIVERED");
  expect(await stock()).toEqual({ onHand: 9, reserved: 0 });
});
it("conserve le journal", async () => {
  const id = await reserve(1);
  await db.query(
    `INSERT INTO purchase_order_events (id,"orderId",status) VALUES ($1,$2,'RESERVED')`,
    [crypto.randomUUID(), id],
  );
  for (const q of [
    "UPDATE purchase_order_events SET status='X' WHERE \"orderId\"=$1",
    'DELETE FROM purchase_order_events WHERE "orderId"=$1',
  ])
    await expect(db.query(q, [id])).rejects.toThrow("immuable");
});
