import { isDeepStrictEqual } from "node:util";
import { hash, uid, type Plan, type Row } from "./plan";
export interface Sql {
  query(
    sql: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
}
const quote = (s: string) => {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s))
    throw new Error("Identifiant SQL invalide");
  return '"' + s + '"';
};
const key = (table: string) =>
  table === "countries"
    ? "code"
    : ["supplier_profiles", "buyer_profiles"].includes(table)
      ? "organizationId"
      : table === "supplier_inventory"
        ? "offerId"
        : "id";
const normal = (v: unknown) => (v instanceof Date ? v.toISOString() : v);
function same(actual: unknown, expected: unknown) {
  if (expected === null) return actual === null;
  if (typeof expected === "number") return Number(actual) === expected;
  if (typeof expected === "string" && /^\d{4}-\d\d-\d\dT/.test(expected))
    return new Date(String(actual)).toISOString() === expected;
  if (typeof expected === "string" && expected.startsWith("{"))
    return isDeepStrictEqual(JSON.parse(expected), actual);
  if (typeof expected === "string" && /^0\.\d+$/.test(expected))
    return Number(actual) === Number(expected);
  return normal(actual) === expected;
}
export async function verifyPlan(db: Sql, plan: Plan) {
  let checked = 0;
  for (const [table, rows] of Object.entries(plan.tables)) {
    const pk = key(table),
      columns = Object.keys(rows[0]);
    const result = await db.query(
      `SELECT ${columns.map(quote).join(",")} FROM ${quote(table)} WHERE ${quote(pk)} = ANY($1::${table === "countries" ? "text" : "uuid"}[])`,
      [rows.map((r) => r[pk])],
    );
    if (result.rows.length !== rows.length)
      throw new Error(`Nombre de lignes différent : ${table}`);
    for (const expected of rows) {
      const actual = result.rows.find((r) => r[pk] === expected[pk])!;
      for (const column of columns) {
        if (table === "countries") continue;
        if (!same(actual[column], expected[column]))
          throw new Error(`Donnée modifiée : ${table}.${column}`);
      }
      checked++;
    }
  }
  return checked;
}
export async function applyPlan(db: Sql, plan: Plan, actorId: string) {
  const digest = hash(JSON.stringify(plan));
  const existing = await db.query(
    "SELECT metadata FROM audit_logs WHERE id=$1",
    [uid("manifest", plan.tag)],
  );
  if (existing.rows.length) {
    const metadata = existing.rows[0].metadata as { planHash: string };
    if (metadata.planHash !== digest)
      throw new Error(
        "Seed différent pour ce tag ; utiliser une nouvelle version.",
      );
    const archived = await db.query("SELECT id FROM audit_logs WHERE id=$1", [
      uid("archive", plan.tag),
    ]);
    if (archived.rows.length)
      throw new Error("Ce tag a été archivé ; restauration non automatique.");
    return {
      reused: true,
      checked: await verifyPlan(db, plan),
      planHash: digest,
    };
  }
  // All inserts are parameterized and grouped by table; FK order follows the plan.
  for (const [table, rows] of Object.entries(plan.tables)) {
    const columns = Object.keys(rows[0]);
    for (let offset = 0; offset < rows.length; offset += 200) {
      const batch = rows.slice(offset, offset + 200),
        values: unknown[] = [];
      const tuples = batch.map(
        (row) =>
          "(" +
          columns
            .map((c) => {
              values.push(row[c] ?? null);
              return "$" + values.length;
            })
            .join(",") +
          ")",
      );
      await db.query(
        `INSERT INTO ${quote(table)} (${columns.map(quote).join(",")}) VALUES ${tuples.join(",")}${table === "countries" ? " ON CONFLICT (code) DO NOTHING" : ""}`,
        values,
      );
    }
  }
  const manifest = {
    tag: plan.tag,
    seed: plan.seed,
    planHash: digest,
    synthetic: true,
    inactive: true,
    source: plan.sources,
    counts: Object.fromEntries(
      Object.entries(plan.tables).map(([t, r]) => [t, r.length]),
    ),
    ids: Object.fromEntries(
      Object.entries(plan.tables)
        .filter(([t]) => t !== "countries")
        .map(([t, r]) => [t, r.map((v) => v[key(t)])]),
    ),
    ordersPersisted: 0,
  };
  await db.query(
    'INSERT INTO audit_logs (id,action,"entityId",metadata,"createdAt","actorId") VALUES ($1,$2,$3,$4::jsonb,$5,$6)',
    [
      uid("manifest", plan.tag),
      "seed.created",
      uid("manifest", plan.tag),
      JSON.stringify(manifest),
      new Date().toISOString(),
      actorId,
    ],
  );
  return {
    reused: false,
    checked: await verifyPlan(db, plan),
    planHash: digest,
  };
}
export async function archivePlan(db: Sql, plan: Plan, actorId: string) {
  const m = await db.query("SELECT metadata FROM audit_logs WHERE id=$1", [
    uid("manifest", plan.tag),
  ]);
  if (!m.rows.length) throw new Error("Tag absent");
  const a = await db.query("SELECT id FROM audit_logs WHERE id=$1", [
    uid("archive", plan.tag),
  ]);
  if (a.rows.length) return { archived: true, reused: true };
  await verifyPlan(db, plan);
  for (const table of [
    "cities",
    "delivery_zones",
    "product_variants",
    "supplier_offers",
    "supplier_delivery_rules",
    "organization_members",
  ])
    await db.query(
      `UPDATE ${quote(table)} SET active=false WHERE id=ANY($1::uuid[])`,
      [(plan.tables[table] ?? []).map((r: Row) => r.id)],
    );
  for (const table of ["products", "organizations"])
    await db.query(
      `UPDATE ${quote(table)} SET "deletedAt"=$1 WHERE id=ANY($2::uuid[])`,
      [
        new Date().toISOString(),
        (plan.tables[table] ?? []).map((r: Row) => r.id),
      ],
    );
  await db.query(
    'UPDATE supplier_profiles SET status=$1 WHERE "organizationId"=ANY($2::uuid[])',
    [
      "SUSPENDED",
      (plan.tables.supplier_profiles ?? []).map((r) => r.organizationId),
    ],
  );
  await db.query(
    'INSERT INTO audit_logs (id,action,"entityId",metadata,"createdAt","actorId") VALUES ($1,$2,$3,$4::jsonb,$5,$6)',
    [
      uid("archive", plan.tag),
      "seed.archived",
      uid("manifest", plan.tag),
      JSON.stringify({
        tag: plan.tag,
        manifestId: uid("manifest", plan.tag),
        softArchive: true,
      }),
      new Date().toISOString(),
      actorId,
    ],
  );
  return { archived: true, reused: false };
}
