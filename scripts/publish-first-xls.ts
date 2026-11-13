// Préparation du seul lot informatique examiné. Publication avec --publish explicite.
import "./load-env";
import { readFile } from "node:fs/promises";
import { getDb } from "../src/lib/db";
import { previewImport } from "../src/server/services/imports";
import {
  saveCatalogMapping,
  resolveCatalogRow,
  approveCatalogImport,
  applyCatalogImport,
} from "../src/server/services/catalog-imports";
import {
  catalogMappingSchema,
  mapCatalogRow,
} from "../src/features/imports/catalog-schema";
import { analyzeCsv } from "../src/features/imports/analyze";
import { z } from "zod";
const db = getDb();
try {
  const email = z.email().parse(process.argv[2]);
  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, emailVerified: true },
  });
  if (!user?.emailVerified) throw new Error("Compte vérifié requis");
  for (const key of ["imports:review", "catalog:publish"]) {
    const role = await db.platformUserRole.findFirst({
      where: {
        userId: user.id,
        role: {
          platform: true,
          permissions: { some: { permission: { key } } },
        },
      },
      select: { userId: true },
    });
    if (!role) throw new Error("Permission requise : " + key);
  }
  const buffer = await readFile(
    "data/imports/prepared/bamako-informatique-2021.csv",
  );
  const mapping = catalogMappingSchema.parse({
    columns: {
      name: "titre_catalogue",
      unit: "unite",
      category: "categorie_catalogue",
      description: "description_catalogue",
      packSize: "conditionnement_catalogue",
    },
    packSizeDefault: 1,
  });
  const analysis = analyzeCsv(buffer, "bamako-informatique-2021.csv");
  if (analysis.rowCount !== 40)
    throw new Error("Périmètre différent des 40 lignes examinées");
  for (const row of analysis.rows)
    if (!mapCatalogRow(row.raw, mapping).data)
      throw new Error("Mapping invalide");
  const staged = await previewImport(
    buffer,
    "bamako-informatique-2021.csv",
    user.id,
  );
  let batch = await db.importBatch.findUniqueOrThrow({
    where: { id: staged.batch.id },
  });
  if (batch.status !== "APPLIED") {
    // Ce premier chargement crée des références distinctes dans un catalogue vide.
    if ((await db.product.count()) !== 0)
      throw new Error("Catalogue non vide : rapprochement manuel requis");
    if (batch.status === "PREVIEW") {
      const mapped = await saveCatalogMapping(
        batch.id,
        batch.revision,
        mapping,
        user.id,
      );
      let revision = mapped.revision;
      const rows = await db.importRow.findMany({
        where: { batchId: batch.id },
        orderBy: { rowNumber: "asc" },
        select: { id: true },
      });
      for (const row of rows) {
        const resolved = await resolveCatalogRow(
          batch.id,
          row.id,
          revision,
          {
            action: "CREATE",
            distinctProductConfirmed: true,
            note: "Poursuite autorisée malgré les contradictions historiques ; texte source conservé, titres distincts, aucune offre créée.",
          },
          user.id,
        );
        revision = resolved.revision;
      }
      await approveCatalogImport(
        batch.id,
        revision,
        true,
        "Lot informatique autorisé ; titres courts, descriptions complètes, contradictions conservées et signalées. Prix historiques exclus.",
        user.id,
      );
    }
    batch = await db.importBatch.findUniqueOrThrow({ where: { id: batch.id } });
  }
  const result = process.argv.includes("--publish")
    ? await applyCatalogImport(batch.id, batch.revision, user.id)
    : {
        id: batch.id,
        status: batch.status,
        revision: batch.revision,
        published: batch.status === "APPLIED",
      };
  console.log(JSON.stringify(result, null, 2));
  console.log(
    JSON.stringify({
      products: await db.product.count(),
      offers: await db.supplierOffer.count(),
    }),
  );
} finally {
  await db.$disconnect();
}
