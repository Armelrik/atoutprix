import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { generatePlan } from "../../scripts/seed/plan";
import { applyPlan, archivePlan, type Sql } from "../../scripts/seed/store";
it("seed XLS déterministe, compatible schéma production, idempotent et archivable", async () => {
  // Fixture locale : aucun fichier commercial privé n’est nécessaire dans CI.
  const source = ["12", "24", "38"].map((row) => ({
    fichier_source: "fixture.xls",
    sha256_source: "0".repeat(64),
    onglet_source: "Informatique",
    ligne_source: row,
    designation: `Matériel de test ${row}`,
    unite: "unité",
    minimum_historique: "100000",
    moyenne_historique: "150000",
    maximum_historique: "200000",
  }));
  const plan = generatePlan(source);
  expect(generatePlan(source)).toEqual(plan);
  const db = new PGlite();
  const sql: Sql = { query: (query, params) => db.query(query, params) };
  try {
    for (const migration of [
      "202611100001_foundations",
      "202611100002_catalog_import",
    ])
      await db.exec(
        await readFile(`prisma/migrations/${migration}/migration.sql`, "utf8"),
      );
    const actorId = "00000000-0000-4000-8000-000000000999";
    await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
      actorId,
      "operator@example.invalid",
    ]);
    const before = await db.query(
      "SELECT count(*) FROM information_schema.columns WHERE table_schema='public'",
    );
    await db.exec("BEGIN");
    const first = await applyPlan(sql, plan, actorId);
    await db.exec("COMMIT");
    expect(first.reused).toBe(false);
    await db.exec("BEGIN");
    const second = await applyPlan(sql, plan, actorId);
    await db.exec("COMMIT");
    expect(second.reused).toBe(true);
    expect(second.checked).toBe(first.checked);
    expect(
      (await db.query("SELECT count(*)::int n FROM products WHERE active=true"))
        .rows,
    ).toEqual([{ n: 0 }]);
    expect(
      (
        await db.query(
          "SELECT count(*)::int n FROM supplier_offers WHERE active=true",
        )
      ).rows,
    ).toEqual([{ n: 0 }]);
    const after = await db.query(
      "SELECT count(*) FROM information_schema.columns WHERE table_schema='public'",
    );
    expect(after.rows).toEqual(before.rows);
    await db.exec("BEGIN");
    await archivePlan(sql, plan, actorId);
    await db.exec("COMMIT");
    expect((await archivePlan(sql, plan, actorId)).reused).toBe(true);
    await expect(applyPlan(sql, plan, actorId)).rejects.toThrow("archivé");
  } finally {
    await db.close();
  }
}, 30000);
