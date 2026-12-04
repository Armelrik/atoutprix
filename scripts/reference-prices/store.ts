import { randomUUID } from "node:crypto";
import { planHash, stableId, type ReferencePlan } from "./plan";

export interface Sql {
  query(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
}

const BATCH = 1000;
const manifestId = (tag: string) => stableId("manifest", tag);

async function state(sql: Sql, tag: string) {
  const { rows } = await sql.query(
    `SELECT action, metadata FROM audit_logs WHERE "entityId"=$1 ORDER BY "createdAt" DESC, id DESC LIMIT 1`,
    [manifestId(tag)],
  );
  return rows[0] as
    { action: string; metadata: { planHash?: string } } | undefined;
}

async function counts(sql: Sql, tag: string) {
  const { rows } = await sql.query(
    `SELECT
       (SELECT count(*)::int FROM source_catalog_entries WHERE context->>'tag'=$1) AS entries,
       (SELECT count(*)::int FROM reference_price_observations o JOIN source_catalog_entries e ON e.id=o."entryId" WHERE e.context->>'tag'=$1) AS observations,
       (SELECT count(*)::int FROM source_catalog_entries WHERE context->>'tag'=$1 AND "variantId" IS NOT NULL) AS linked`,
    [tag],
  );
  return rows[0] as { entries: number; observations: number; linked: number };
}

/**
 * Charge le plan dans une transaction ouverte par l'appelant.
 * Idempotent : un second chargement du même plan ne réécrit rien.
 */
export async function applyReferencePlan(
  sql: Sql,
  plan: ReferencePlan,
  actorId: string,
) {
  await sql.query("SELECT pg_advisory_xact_lock(hashtext($1))", [plan.tag]);
  const fingerprint = planHash(plan);
  const current = await state(sql, plan.tag);
  if (current?.action === "reference-prices.loaded") {
    if (current.metadata.planHash !== fingerprint)
      throw new Error(
        "Ce tag est déjà chargé avec un autre contenu : archiver d'abord.",
      );
    const found = await counts(sql, plan.tag);
    if (
      found.entries !== plan.entries.length ||
      found.observations !== plan.observations.length
    )
      throw new Error("Jeu de référence altéré depuis son chargement.");
    return { reused: true, planHash: fingerprint, ...found };
  }
  if (
    (await counts(sql, plan.tag)).entries > 0 ||
    (
      await sql.query(
        `SELECT 1 FROM source_documents WHERE sha256 = ANY($1::text[])`,
        [plan.documents.map((d) => d.sha256)],
      )
    ).rows.length
  )
    throw new Error("Lignes de référence présentes sans manifeste actif.");

  const codes = [...new Set(plan.documents.map((d) => d.cityCode))];
  const { rows: cityRows } = await sql.query(
    `SELECT id, code FROM cities WHERE "countryCode"='ML' AND code = ANY($1::text[]) AND active`,
    [codes],
  );
  const cities = new Map(cityRows.map((c) => [c.code as string, c.id]));
  const missing = codes.filter((c) => !cities.has(c));
  if (missing.length)
    throw new Error(`Villes actives introuvables : ${missing.join(", ")}`);

  for (const d of plan.documents)
    await sql.query(
      `INSERT INTO source_documents (id, name, sha256, year, "objectKey") VALUES ($1,$2,$3,$4,NULL)`,
      [d.id, d.name, d.sha256, d.year],
    );
  for (let i = 0; i < plan.entries.length; i += BATCH) {
    const chunk = plan.entries.slice(i, i + BATCH);
    await sql.query(
      `INSERT INTO source_catalog_entries (id, "documentId", sheet, "rowNumber", "groupCodeRaw", "itemCodeRaw", "designationRaw", "unitRaw", context)
       SELECT id, doc, sheet, row, grp, item, des, unit, ctx::jsonb
       FROM unnest($1::uuid[], $2::uuid[], $3::text[], $4::int[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[])
         AS t(id, doc, sheet, row, grp, item, des, unit, ctx)`,
      [
        chunk.map((e) => e.id),
        chunk.map((e) => e.documentId),
        chunk.map((e) => e.sheet),
        chunk.map((e) => e.rowNumber),
        chunk.map((e) => e.groupCodeRaw),
        chunk.map((e) => e.itemCodeRaw),
        chunk.map((e) => e.designationRaw),
        chunk.map((e) => e.unitRaw),
        chunk.map((e) => JSON.stringify(e.context)),
      ],
    );
  }
  for (let i = 0; i < plan.observations.length; i += BATCH) {
    const chunk = plan.observations.slice(i, i + BATCH);
    await sql.query(
      `INSERT INTO reference_price_observations (id, "entryId", "cityId", year, currency, minimum, mean, maximum, validated)
       SELECT id, entry, city, $7::int, $8::char(3), mn, av, mx, false
       FROM unnest($1::uuid[], $2::uuid[], $3::uuid[], $4::numeric[], $5::numeric[], $6::numeric[])
         AS t(id, entry, city, mn, av, mx)`,
      [
        chunk.map((o) => o.id),
        chunk.map((o) => o.entryId),
        chunk.map((o) => cities.get(o.cityCode)),
        chunk.map((o) => o.minimum),
        chunk.map((o) => o.mean),
        chunk.map((o) => o.maximum),
        plan.year,
        plan.currency,
      ],
    );
  }

  // Lien catalogue : uniquement par provenance exacte (fichier, onglet, ligne)
  // d'une ligne d'import publiée, jamais par ressemblance de désignation.
  await sql.query(
    `UPDATE source_catalog_entries e SET "variantId" = l.variant
     FROM (
       SELECT d.id AS doc, r.raw->>'onglet_source' AS sheet, (r.raw->>'ligne_source')::int AS row,
              min(r."productVariantId"::text)::uuid AS variant
       FROM import_rows r
       JOIN import_batches b ON b.id = r."batchId" AND b.status = 'APPLIED'
       JOIN source_documents d ON d.sha256 = r.raw->>'sha256_source'
       WHERE r."productVariantId" IS NOT NULL AND r.raw->>'ligne_source' ~ '^[0-9]+$'
       GROUP BY 1, 2, 3
       HAVING count(DISTINCT r."productVariantId") = 1
     ) l
     WHERE e."documentId" = l.doc AND e.sheet = l.sheet AND e."rowNumber" = l.row
       AND e.context->>'tag' = $1`,
    [plan.tag],
  );

  const found = await counts(sql, plan.tag);
  if (
    found.entries !== plan.entries.length ||
    found.observations !== plan.observations.length
  )
    throw new Error("Comptes inattendus après chargement.");
  await sql.query(
    `INSERT INTO audit_logs (id, action, "entityId", metadata, "createdAt", "actorId") VALUES ($1,'reference-prices.loaded',$2,$3::jsonb,now(),$4)`,
    [
      randomUUID(),
      manifestId(plan.tag),
      JSON.stringify({
        tag: plan.tag,
        planHash: fingerprint,
        year: plan.year,
        currency: plan.currency,
        validated: false,
        documents: plan.documents.map((d) => ({ id: d.id, name: d.name })),
        ...found,
      }),
      actorId,
    ],
  );
  return { reused: false, planHash: fingerprint, ...found };
}

/** Retire toutes les lignes du tag (données de référence sans dépendance). */
export async function archiveReferenceTag(
  sql: Sql,
  tag: string,
  actorId: string,
) {
  await sql.query("SELECT pg_advisory_xact_lock(hashtext($1))", [tag]);
  const current = await state(sql, tag);
  if (current?.action !== "reference-prices.loaded")
    throw new Error("Aucun chargement actif pour ce tag.");
  const before = await counts(sql, tag);
  await sql.query(
    `DELETE FROM reference_price_observations o USING source_catalog_entries e
     WHERE e.id = o."entryId" AND e.context->>'tag' = $1`,
    [tag],
  );
  const { rows: docs } = await sql.query(
    `DELETE FROM source_catalog_entries WHERE context->>'tag' = $1 RETURNING "documentId"`,
    [tag],
  );
  const documentIds = [...new Set(docs.map((d) => d.documentId as string))];
  const { rows: removed } = await sql.query(
    `DELETE FROM source_documents d WHERE d.id = ANY($1::uuid[])
       AND NOT EXISTS (SELECT 1 FROM source_catalog_entries e WHERE e."documentId" = d.id)
     RETURNING d.id`,
    [documentIds],
  );
  await sql.query(
    `INSERT INTO audit_logs (id, action, "entityId", metadata, "createdAt", "actorId") VALUES ($1,'reference-prices.archived',$2,$3::jsonb,now(),$4)`,
    [
      randomUUID(),
      manifestId(tag),
      JSON.stringify({
        tag,
        planHash: current.metadata.planHash,
        ...before,
        documents: removed.length,
      }),
      actorId,
    ],
  );
  return { archived: true, ...before, documents: removed.length };
}
