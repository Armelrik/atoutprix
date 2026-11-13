import "./load-env";
import pg from "pg";
import { generatePlan, readSources, TAG, uid } from "./seed/plan";
import { stageOrderDrafts } from "./seed/orders";
import { verifyPlan } from "./seed/store";
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 1,
});
const client = await pool.connect();
try {
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [TAG]);
  const plan = generatePlan(await readSources());
  await verifyPlan(client, plan);
  const actor = await client.query(
    'SELECT "actorId" FROM audit_logs WHERE id=$1',
    [uid("manifest")],
  );
  if (actor.rows.length !== 1) throw new Error("Manifeste requis");
  const result = await stageOrderDrafts(client, plan);
  if (result.created)
    await client.query(
      'INSERT INTO audit_logs (id,"actorId",action,"entityId",metadata) VALUES ($1,$2,$3,$4,$5::jsonb)',
      [
        uid("orders-manifest"),
        actor.rows[0].actorId,
        "seed.orders-created",
        uid("manifest"),
        JSON.stringify({ tag: TAG, ...result, stockReserved: false }),
      ],
    );
  await client.query("COMMIT");
  console.log(JSON.stringify(result));
} catch (e) {
  await client.query("ROLLBACK");
  throw e;
} finally {
  client.release();
  await pool.end();
}
