// CLI opérateur : aperçu privé uniquement, sans approbation ni publication.
import "./load-env";
import { readFile, realpath } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { getDb } from "../src/lib/db";
import {
  previewImport,
  getImportPreview,
} from "../src/server/services/imports";
import {
  storageConfigured,
  readPrivateObject,
  importSourceKey,
} from "../src/lib/storage";

const db = getDb();
try {
  const email = z.email().parse(process.argv[2]?.trim().toLowerCase());
  const root = await realpath("data/imports");
  const file = await realpath(z.string().min(1).parse(process.argv[3]));
  if (!file.startsWith(root + path.sep) || !file.endsWith(".csv"))
    throw new Error("Un fichier CSV dans data/imports est requis.");
  const actor = await db.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });
  if (!actor?.emailVerified) throw new Error("Compte vérifié requis.");
  const role = await db.platformUserRole.findFirst({
    where: {
      userId: actor.id,
      role: {
        platform: true,
        permissions: { some: { permission: { key: "imports:review" } } },
      },
    },
    select: { userId: true },
  });
  if (!role) throw new Error("Permission imports:review requise.");
  if (!storageConfigured()) throw new Error("Stockage privé requis.");
  const buffer = await readFile(file);
  const result = await previewImport(buffer, path.basename(file), actor.id);
  const stored = await readPrivateObject(
    importSourceKey(result.analysis.sha256),
  );
  if (!stored || !Buffer.from(stored).equals(buffer))
    throw new Error(
      "Le lot est enregistré, mais la vérification de son archive a échoué.",
    );
  const preview = await getImportPreview(result.batch.id);
  if (!preview || preview.totalRows !== result.analysis.rowCount)
    throw new Error("Vérification des lignes échouée.");
  console.log(
    JSON.stringify(
      {
        batchId: result.batch.id,
        status: result.batch.status,
        reused: result.reused,
        rows: preview.totalRows,
        resolvedRows: preview.resolvedRows,
        privateArchiveVerified: true,
        file: path.basename(file),
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(
    error instanceof Error
      ? error.message.replace(/postgres(?:ql)?:\/\/\S+/g, "[connexion masquée]")
      : "Échec du staging",
  );
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
