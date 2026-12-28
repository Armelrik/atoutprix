// Catégories du catalogue et classement des produits.
// Aperçu (annulé à la fin) : npm run categories:preview
// Application              : npm run categories:apply -- [--production]
import "./load-env";
import pg from "pg";
import { applyTaxonomy } from "./categories/store";

const apply = process.argv.includes("--apply");
const production = process.env.NEON_BRANCH === "production";
if (apply && production && !process.argv.includes("--production"))
  throw new Error("--production requis pour écrire sur la production.");
const client = new pg.Client({
  connectionString:
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL,
});
await client.connect();
try {
  await client.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
  const result = await applyTaxonomy(client);
  await client.query(apply ? "COMMIT" : "ROLLBACK");
  console.log(JSON.stringify({ ...result, applied: apply }, null, 2));
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}
