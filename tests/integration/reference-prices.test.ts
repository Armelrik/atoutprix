import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import {
  buildReferencePlan,
  cityCodeOf,
  REFERENCE_TAG,
  type SourceRow,
} from "../../scripts/reference-prices/plan";
import {
  applyReferencePlan,
  archiveReferenceTag,
  type Sql,
} from "../../scripts/reference-prices/store";

// Fixture locale : les bulletins privés ne sont pas nécessaires en CI.
const sha = "a".repeat(64);
const file = "Bulletin Résult Bko21-1.xls";
const row = (line: string, extra: Partial<SourceRow> = {}): SourceRow => ({
  designation: `Ordinateur ${line}`,
  unite: "Unité",
  categorie_source: "GROUPE 8",
  contexte_source: "8 | 1. | ORDINATEURS",
  code_groupe_source: "8",
  code_article_source: `1.${line}`,
  minimum_historique: "300000",
  moyenne_historique: "350000",
  maximum_historique: "400000",
  entete_prix_source: "Prix TTC, Bamako, 2021",
  fichier_source: file,
  sha256_source: sha,
  onglet_source: "8.3  ordinat Bko",
  ligne_source: line,
  alertes: "validation_metier_requise",
  ...extra,
});
const hashes = new Map([[file, sha]]);

it("plan déterministe, provenance vérifiée, villes explicites", () => {
  const rows = [row("10"), row("9"), row("11", { maximum_historique: "" })];
  const plan = buildReferencePlan(rows, hashes);
  expect(buildReferencePlan([...rows].reverse(), hashes)).toEqual(plan);
  expect(plan.entries.map((e) => e.rowNumber)).toEqual([9, 10, 11]);
  expect(plan.observations).toHaveLength(2);
  expect(plan.skipped).toEqual([
    {
      row: `${file}/8.3  ordinat Bko/11`,
      reason: "prix absent ou non numérique",
    },
  ]);
  expect(plan.entries[0].context.tag).toBe(REFERENCE_TAG);
  expect(cityCodeOf("Bulletin Résult Segou21.xls")).toBe("SEGOU");
  expect(() => cityCodeOf("Autre.xls")).toThrow("Ville source inconnue");
  expect(() =>
    buildReferencePlan([row("9")], new Map([[file, "b".repeat(64)]])),
  ).toThrow("Provenance non vérifiée");
  expect(() => buildReferencePlan([row("9"), row("9")], hashes)).toThrow(
    "en double",
  );
});

it("chargement tagué idempotent, lien catalogue par provenance, archivage complet", async () => {
  const db = new PGlite();
  const sql: Sql = { query: (q, p) => db.query(q, p) };
  try {
    for (const m of ["202611100001_foundations", "202611100002_catalog_import"])
      await db.exec(
        await readFile(`prisma/migrations/${m}/migration.sql`, "utf8"),
      );
    const actor = "00000000-0000-4000-8000-000000000999";
    const variant = "00000000-0000-4000-8000-000000000301";
    await db.exec(`
      INSERT INTO users (id,email) VALUES ('${actor}','op@example.invalid');
      INSERT INTO countries (code,name) VALUES ('ML','Mali');
      INSERT INTO cities (id,"countryCode",code,name) VALUES ('00000000-0000-4000-8000-000000000101','ML','BAMAKO','Bamako');
      INSERT INTO categories (id,name,slug) VALUES ('00000000-0000-4000-8000-000000000201','Informatique','informatique');
      INSERT INTO products (id,name,slug,"categoryId") VALUES ('00000000-0000-4000-8000-000000000202','PC','pc','00000000-0000-4000-8000-000000000201');
      INSERT INTO product_variants (id,"productId",sku,label,unit) VALUES ('${variant}','00000000-0000-4000-8000-000000000202','PC-1','PC','Unité');
      INSERT INTO import_batches (id,"fileName",sha256,"mappingVersion",mapping,analysis,"createdById",status,"reviewedAt","reviewedById","appliedAt",result,"catalogMapping")
        VALUES ('00000000-0000-4000-8000-000000000401','lot.csv','x','v1','{}','{}','${actor}','APPLIED',now(),'${actor}',now(),'{}','{}');
      INSERT INTO import_rows (id,"batchId","rowNumber",raw,normalized,fingerprint,status,issues,"productVariantId","appliedAt",resolution)
        VALUES ('00000000-0000-4000-8000-000000000402','00000000-0000-4000-8000-000000000401',1,
          '{"sha256_source":"${sha}","onglet_source":"8.3  ordinat Bko","ligne_source":"9"}','{}','f','APPLIED','[]','${variant}',now(),'{}');
    `);
    const plan = buildReferencePlan([row("9"), row("10")], hashes);

    await db.exec("BEGIN");
    const first = await applyReferencePlan(sql, plan, actor);
    await db.exec("COMMIT");
    expect(first).toMatchObject({
      reused: false,
      entries: 2,
      observations: 2,
      linked: 1,
    });
    const linked = await db.query<{ row: number; validated: boolean }>(
      `SELECT e."rowNumber" AS row, o.validated FROM source_catalog_entries e
       JOIN reference_price_observations o ON o."entryId" = e.id
       WHERE e."variantId" = $1`,
      [variant],
    );
    expect(linked.rows).toEqual([{ row: 9, validated: false }]);

    await db.exec("BEGIN");
    expect(await applyReferencePlan(sql, plan, actor)).toMatchObject({
      reused: true,
      entries: 2,
    });
    await db.exec("COMMIT");

    // Un contenu différent sous le même tag est refusé sans écriture.
    await db.exec("BEGIN");
    await expect(
      applyReferencePlan(sql, buildReferencePlan([row("9")], hashes), actor),
    ).rejects.toThrow("autre contenu");
    await db.exec("ROLLBACK");

    await db.exec("BEGIN");
    expect(await archiveReferenceTag(sql, REFERENCE_TAG, actor)).toMatchObject({
      archived: true,
      entries: 2,
      observations: 2,
      documents: 1,
    });
    await db.exec("COMMIT");
    const left = await db.query<{ n: number }>(
      `SELECT (SELECT count(*) FROM source_documents) + (SELECT count(*) FROM source_catalog_entries)
         + (SELECT count(*) FROM reference_price_observations) AS n`,
    );
    expect(Number(left.rows[0].n)).toBe(0);
    const audits = await db.query<{ action: string }>(
      `SELECT action FROM audit_logs ORDER BY "createdAt"`,
    );
    expect(audits.rows.map((a) => a.action)).toEqual([
      "reference-prices.loaded",
      "reference-prices.archived",
    ]);

    // Archivage répété refusé ; rechargement possible après archivage.
    await db.exec("BEGIN");
    await expect(
      archiveReferenceTag(sql, REFERENCE_TAG, actor),
    ).rejects.toThrow("Aucun chargement actif");
    await db.exec("ROLLBACK");
    await db.exec("BEGIN");
    expect(await applyReferencePlan(sql, plan, actor)).toMatchObject({
      reused: false,
      linked: 1,
    });
    await db.exec("COMMIT");
  } finally {
    await db.close();
  }
}, 30_000);
