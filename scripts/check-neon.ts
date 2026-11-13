import "./load-env";
import { randomUUID } from "node:crypto";
import { getDb } from "../src/lib/db";
import {
  storageConfigured,
  putPrivateObject,
  readPrivateObject,
  deletePrivateObject,
} from "../src/lib/storage";
const db = getDb();
const key = `diagnostics/${randomUUID()}.txt`;
try {
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`CREATE TEMP TABLE atoutprix_probe (value text) ON COMMIT DROP`;
    await tx.$executeRaw`INSERT INTO atoutprix_probe (value) VALUES ('atoutprix-neon-probe')`;
    const rows = await tx.$queryRaw<
      { value: string }[]
    >`SELECT value FROM atoutprix_probe`;
    if (rows[0]?.value !== "atoutprix-neon-probe")
      throw new Error("Échec lecture PostgreSQL");
  });
  console.log(
    "PASS PostgreSQL : écriture/lecture transactionnelles ; table temporaire supprimée.",
  );
  await db.product.count();
  await db.importBatch.count();
  console.log("PASS Prisma : tables catalogue et imports accessibles.");
  if (!storageConfigured()) throw new Error("Stockage Neon non configuré");
  const body = Buffer.from(`Sonde technique Atoutprix ${randomUUID()}`);
  try {
    await putPrivateObject(key, body, "text/plain");
    const read = await readPrivateObject(key);
    if (!read || !Buffer.from(read).equals(body))
      throw new Error("Contenu stockage différent");
    const endpoint = process.env.AWS_ENDPOINT_URL_S3!;
    const url = `${endpoint.replace(/\/$/, "")}/${process.env.OBJECT_STORAGE_BUCKET || "assets"}/${key}`;
    const anonymous = await fetch(url);
    await anonymous.body?.cancel();
    if (![401, 403, 404].includes(anonymous.status))
      throw new Error("Lecture anonyme non refusée");
    console.log(
      "PASS Object Storage : upload/download identiques ; lecture anonyme refusée.",
    );
  } finally {
    await deletePrivateObject(key);
  }
  if ((await readPrivateObject(key)) !== null)
    throw new Error("Nettoyage stockage incomplet");
  console.log("PASS Object Storage : sonde supprimée.");
} catch (error) {
  console.error(
    "FAIL Neon :",
    error instanceof Error ? error.name : "UnknownError",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
