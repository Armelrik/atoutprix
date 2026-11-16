import "./load-env";
import { mkdir, writeFile } from "node:fs/promises";
import pg from "pg";
import { generatePlan, readSources, hash } from "./seed/plan";
import { generateComparisonPlan } from "./seed/comparison-plan";
import { applyPlan, archivePlan } from "./seed/store";
const args = new Set(process.argv.slice(2));
// --set=comparison : jeu de démonstration de comparaison (ATP-SEED-ML-V2).
const comparison = process.argv.includes("--set=comparison");
const plan = comparison
  ? generateComparisonPlan()
  : generatePlan(await readSources());
const TAG = plan.tag;
await mkdir("data/reports/seed", { recursive: true });
await writeFile(
  `data/reports/seed/${TAG}.json`,
  JSON.stringify(plan, null, 2) + "\n",
  { mode: 0o600 },
);
const report = {
  tag: TAG,
  seed: plan.seed,
  planHash: hash(JSON.stringify(plan)),
  counts: Object.fromEntries(
    Object.entries(plan.tables).map(([t, r]) => [t, r.length]),
  ),
  orderDrafts: plan.orderDrafts.length,
  ordersPersisted: 0,
  schemaChanges: 0,
};
if (!args.has("--apply") && !args.has("--archive"))
  console.log(JSON.stringify({ ...report, dryRun: true }, null, 2));
else {
  if (process.env.NEON_BRANCH === "production" && !args.has("--production"))
    throw new Error(
      "--production requis pour ce chargement explicitement autorisé.",
    );
  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 1,
  });
  const client = await pool.connect();
  let committed = false;
  try {
    await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [TAG]);
    const email = process.argv[process.argv.indexOf("--actor") + 1];
    if (!args.has("--actor")) throw new Error("--actor requis");
    const actor = await client.query(
      `SELECT u.id FROM users u WHERE u.email=$1 AND u."emailVerified" IS NOT NULL AND EXISTS (SELECT 1 FROM platform_user_roles pur JOIN roles r ON r.id=pur."roleId" JOIN role_permissions rp ON rp."roleId"=r.id JOIN permissions p ON p.id=rp."permissionId" WHERE pur."userId"=u.id AND r.platform=true AND p.key='catalog:publish')`,
      [email],
    );
    if (actor.rows.length !== 1)
      throw new Error("Compte administrateur vérifié requis");
    const result = args.has("--archive")
      ? await archivePlan(client, plan, actor.rows[0].id)
      : await applyPlan(client, plan, actor.rows[0].id);
    await client.query("COMMIT");
    committed = true;
    const validation = {
      ...report,
      ...result,
      production: process.env.NEON_BRANCH === "production",
    };
    await writeFile(
      `data/reports/seed/${TAG}-validation.json`,
      JSON.stringify(validation, null, 2) + "\n",
      { mode: 0o600 },
    );
    console.log(JSON.stringify(validation, null, 2));
  } catch (error) {
    if (!committed) await client.query("ROLLBACK");
    console.error(
      committed
        ? "Seed enregistré ; écriture du rapport local échouée."
        : "Seed annulé ; aucune écriture partielle.",
      error instanceof Error ? error.name : "Erreur",
    );
    process.exitCode = 1;
  } finally {
    client.release();
    await pool.end();
  }
}
