// Prix de référence INSTAT 2021, tag ATP-REF-INSTAT-2021-V1.
// Aperçu (sans base)  : npm run reference:preview
// Chargement          : npm run reference:apply -- [--production] [--actor EMAIL]
// Archivage du tag    : npm run reference:archive -- [--production] [--actor EMAIL]
import "./load-env";
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import pg from "pg";
import {
  buildReferencePlan,
  parseLot,
  planHash,
  REFERENCE_TAG,
  type SourceRow,
} from "./reference-prices/plan";
import {
  applyReferencePlan,
  archiveReferenceTag,
} from "./reference-prices/store";

const args = process.argv.slice(2);
const has = (flag: string) => args.includes(flag);
const apply = has("--apply");
const archive = has("--archive");

const sourceHashes = new Map<string, string>();
for (const file of (await readdir("data/incoming")).filter((f) =>
  f.endsWith(".xls"),
))
  sourceHashes.set(
    file,
    createHash("sha256")
      .update(await readFile(path.join("data/incoming", file)))
      .digest("hex"),
  );
const rows: SourceRow[] = [];
for (const lot of (await readdir("data/imports/xls")).filter((f) =>
  f.endsWith(".csv"),
))
  rows.push(
    ...parseLot(await readFile(path.join("data/imports/xls", lot), "utf8")),
  );
const plan = buildReferencePlan(rows, sourceHashes);
const report = {
  tag: REFERENCE_TAG,
  planHash: planHash(plan),
  documents: plan.documents.map((d) => `${d.name} → ${d.cityCode}`),
  entries: plan.entries.length,
  observations: plan.observations.length,
  skipped: plan.skipped.length,
  alerts: plan.alerts,
};
await mkdir("data/reports/reference", { recursive: true });

if (!apply && !archive) {
  console.log(JSON.stringify({ ...report, dryRun: true }, null, 2));
} else {
  const production = process.env.NEON_BRANCH === "production";
  if (production && !has("--production"))
    throw new Error("--production requis pour écrire sur la production.");
  const pool = new pg.Pool({
    connectionString:
      process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
    max: 1,
  });
  const client = await pool.connect();
  let committed = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await client.query("SET LOCAL statement_timeout = '120s'");
    // Opérateur plateforme vérifié avec catalog:publish ; --actor si plusieurs.
    const email = has("--actor") ? args[args.indexOf("--actor") + 1] : null;
    const actors = await client.query(
      `SELECT DISTINCT u.id FROM users u
       JOIN platform_user_roles pur ON pur."userId" = u.id
       JOIN roles r ON r.id = pur."roleId" AND r.platform
       JOIN role_permissions rp ON rp."roleId" = r.id
       JOIN permissions p ON p.id = rp."permissionId" AND p.key = 'catalog:publish'
       WHERE u."emailVerified" IS NOT NULL AND ($1::text IS NULL OR u.email = $1)`,
      [email],
    );
    if (actors.rows.length !== 1)
      throw new Error(
        "Un seul administrateur vérifié attendu : préciser --actor.",
      );
    const actorId = actors.rows[0].id as string;
    const result = archive
      ? await archiveReferenceTag(client, REFERENCE_TAG, actorId)
      : await applyReferencePlan(client, plan, actorId);
    await client.query("COMMIT");
    committed = true;
    const validation = { ...report, ...result, production };
    await writeFile(
      `data/reports/reference/${REFERENCE_TAG}-${archive ? "archive" : "apply"}.json`,
      JSON.stringify(validation, null, 2) + "\n",
      { mode: 0o600 },
    );
    console.log(JSON.stringify(validation, null, 2));
  } catch (error) {
    if (!committed) await client.query("ROLLBACK");
    console.error(
      committed
        ? "Écriture validée ; rapport local non écrit."
        : "Annulé ; aucune écriture partielle.",
      error instanceof Error ? error.message : error,
    );
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}
