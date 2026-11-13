import { PGlite } from "@electric-sql/pglite";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { generatePlan, readSources, uid } from "./seed/plan";
import { applyPlan, type Sql } from "./seed/store";
import { stageOrderDrafts } from "./seed/orders";
const db = new PGlite();
const sql: Sql = { query: (q, v) => db.query(q, v) };
try {
  for (const file of [
    "prisma/migrations/202611100001_foundations/migration.sql",
    "prisma/migrations/202611100002_catalog_import/migration.sql",
    "prisma/proposals/orders/migration.sql",
  ])
    await db.exec(await readFile(file, "utf8"));
  await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
    uid("test-operator"),
    "test-operator@example.invalid",
  ]);
  const plan = generatePlan(await readSources());
  await db.exec("BEGIN");
  await applyPlan(sql, plan, uid("test-operator"));
  const first = await stageOrderDrafts(sql, plan);
  await db.exec("COMMIT");
  await db.exec("BEGIN");
  const second = await stageOrderDrafts(sql, plan);
  await db.exec("COMMIT");
  assert.equal(first.created, 3);
  assert.equal(second.created, 0);
  assert.equal(second.reused, 3);
  const count = (
    await db.query<{ n: number }>(
      "SELECT count(*)::int n FROM stock_reservations",
    )
  ).rows[0].n;
  assert.equal(count, 0);
  const report = {
    environment: "PostgreSQL embarqué isolé",
    productionModified: false,
    first,
    second,
    reservations: count,
    orders: (
      await db.query(
        'SELECT id,status,currency,total,"seedTag" FROM purchase_orders ORDER BY id',
      )
    ).rows,
  };
  await mkdir("data/reports/seed", { recursive: true });
  await writeFile(
    "data/reports/seed/orders-proposal-validation.json",
    JSON.stringify(report, null, 2) + "\n",
    { mode: 0o600 },
  );
  console.log(JSON.stringify(report, null, 2));
} finally {
  await db.close();
}
