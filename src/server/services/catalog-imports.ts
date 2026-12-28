import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { classify } from "@/features/catalog/taxonomy";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
import {
  catalogMappingSchema,
  mapCatalogRow,
  resolutionSchema,
  validateMappingColumns,
  isCompatibleVariant,
  normalizeCatalogText,
  type CatalogMapping,
  type CatalogData,
  type RowResolution,
} from "@/features/imports/catalog-schema";
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const rawSchema = z.record(z.string(), z.string());
export const MAX_CATALOG_ROWS = 250;
export type CatalogResult = {
  created: number;
  matched: number;
  skipped: number;
};
type Tx = Prisma.TransactionClient;
async function transaction<T>(work: (tx: Tx) => Promise<T>) {
  try {
    return await getDb().$transaction(work, {
      isolationLevel: "Serializable",
      timeout: 60000,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(error.code)
    )
      throw new ImportConflictError(
        "Le catalogue ou le lot a changé. Rechargez et vérifiez les rapprochements avant de réessayer.",
      );
    throw error;
  }
}
async function claim(
  tx: Tx,
  id: string,
  expectedRevision: number,
  statuses: ("PREVIEW" | "READY")[],
) {
  const claimed = await tx.importBatch.updateMany({
    where: { id, revision: expectedRevision, status: { in: statuses } },
    data: { revision: { increment: 1 } },
  });
  if (claimed.count !== 1)
    throw new ImportConflictError(
      "Ce lot a été modifié ou n’est plus éditable. Rechargez sa dernière version.",
    );
  return tx.importBatch.findUniqueOrThrow({ where: { id } });
}
function readMapping(value: unknown): CatalogMapping {
  const parsed = catalogMappingSchema.safeParse(value);
  if (!parsed.success)
    throw new ImportValidationError(
      "Enregistrez un mapping catalogue complet avant la revue.",
    );
  return parsed.data;
}
function readRaw(value: unknown) {
  return rawSchema.parse(value);
}
function requiredData(
  raw: unknown,
  mapping: CatalogMapping,
  rowNumber: number,
): CatalogData {
  const result = mapCatalogRow(readRaw(raw), mapping);
  if (!result.data)
    throw new ImportValidationError(
      `Ligne ${rowNumber} : ${result.issues.join(" ")}`,
    );
  return result.data;
}
async function checkTarget(tx: Tx, data: CatalogData, variantId: string) {
  const variant = await tx.productVariant.findFirst({
    where: { id: variantId, product: { deletedAt: null } },
    select: { id: true, unit: true, packSize: true },
  });
  if (!variant || !isCompatibleVariant(data, variant))
    throw new ImportValidationError(
      "Le produit cible est absent, archivé ou son unité/conditionnement est incompatible.",
    );
  if (data.reference && data.referenceScope) {
    const found = await tx.productIdentifier.findUnique({
      where: {
        kind_scope_value: {
          kind: "SOURCE",
          scope: data.referenceScope,
          value: data.reference,
        },
      },
      select: { variantId: true },
    });
    if (found && found.variantId !== variantId)
      throw new ImportValidationError(
        "Cette référence source appartient à une autre variante ; le rapprochement doit être revu.",
      );
  }
}
export async function saveCatalogMapping(
  id: string,
  expectedRevision: number,
  input: CatalogMapping,
  actorId: string,
) {
  return transaction(async (tx) => {
    const batch = await claim(tx, id, expectedRevision, ["PREVIEW", "READY"]);
    const mapping = catalogMappingSchema.parse(input);
    const analysis = z
      .object({ headers: z.array(z.string()) })
      .parse(batch.analysis);
    try {
      validateMappingColumns(mapping, analysis.headers);
    } catch (error) {
      throw new ImportValidationError(
        error instanceof Error ? error.message : "Mapping invalide",
      );
    }
    await tx.importBatch.update({
      where: { id },
      data: {
        catalogMapping: json(mapping),
        status: "PREVIEW",
        reviewedAt: null,
        reviewedById: null,
      },
    });
    await tx.importRow.updateMany({
      where: { batchId: id },
      data: { resolution: Prisma.DbNull },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "import.mapping",
        entityId: id,
        metadata: {
          revision: batch.revision,
          mapping: json(mapping),
          decisionsReset: true,
        },
      },
    });
    return { id, revision: batch.revision, status: "PREVIEW" };
  });
}
export async function resolveCatalogRow(
  id: string,
  rowId: string,
  expectedRevision: number,
  input: RowResolution,
  actorId: string,
) {
  return transaction(async (tx) => {
    const batch = await claim(tx, id, expectedRevision, ["PREVIEW"]);
    const mapping = readMapping(batch.catalogMapping);
    const row = await tx.importRow.findFirst({
      where: { id: rowId, batchId: id },
    });
    if (!row) throw new ImportValidationError("Ligne introuvable dans ce lot.");
    const resolution = resolutionSchema.parse(input);
    if (resolution.action !== "SKIP") {
      const data = requiredData(row.raw, mapping, row.rowNumber);
      if (resolution.action === "MATCH")
        await checkTarget(tx, data, resolution.variantId);
    }
    await tx.importRow.update({
      where: { id: row.id },
      data: { resolution: json(resolution) },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "import.resolve-row",
        entityId: id,
        metadata: {
          rowId: row.id,
          rowNumber: row.rowNumber,
          revision: batch.revision,
          resolution: json(resolution),
        },
      },
    });
    return { id, revision: batch.revision };
  });
}
async function plan(tx: Tx, batchId: string, mapping: CatalogMapping) {
  const rows = await tx.importRow.findMany({
    where: { batchId },
    orderBy: { rowNumber: "asc" },
  });
  const entries: {
    row: (typeof rows)[number];
    decision: RowResolution;
    data: CatalogData | null;
  }[] = [];
  let retained = 0;
  const newIdentities = new Set<string>();
  for (const row of rows) {
    const parsed = resolutionSchema.safeParse(row.resolution);
    if (!parsed.success)
      throw new ImportValidationError(
        `La ligne ${row.rowNumber} n’a pas encore été examinée.`,
      );
    const decision = parsed.data;
    if (decision.action === "SKIP") {
      entries.push({ row, decision, data: null });
      continue;
    }
    if (++retained > MAX_CATALOG_ROWS)
      throw new ImportValidationError(
        `Un lot peut publier au maximum ${MAX_CATALOG_ROWS} lignes retenues. Scindez le fichier pour une publication atomique.`,
      );
    const data = requiredData(row.raw, mapping, row.rowNumber);
    if (decision.action === "MATCH")
      await checkTarget(tx, data, decision.variantId);
    else {
      const identity =
        data.reference && data.referenceScope
          ? JSON.stringify([data.referenceScope, data.reference])
          : JSON.stringify(data);
      if (newIdentities.has(identity))
        throw new ImportValidationError(
          `Ligne ${row.rowNumber} : deux créations identiques dans ce lot. Écartez le doublon.`,
        );
      newIdentities.add(identity);
      const previous = await tx.importRow.findFirst({
        where: {
          fingerprint: row.fingerprint,
          productVariantId: { not: null },
        },
        select: { id: true },
      });
      if (previous)
        throw new ImportValidationError(
          `Ligne ${row.rowNumber} : déjà publiée dans un autre lot. Rattachez-la au produit existant ou écartez-la.`,
        );
      if (data.reference && data.referenceScope) {
        const existing = await tx.productIdentifier.findUnique({
          where: {
            kind_scope_value: {
              kind: "SOURCE",
              scope: data.referenceScope,
              value: data.reference,
            },
          },
          select: { id: true },
        });
        if (existing)
          throw new ImportValidationError(
            `Ligne ${row.rowNumber} : référence source déjà connue. Choisissez un rapprochement explicite.`,
          );
      }
    }
    entries.push({ row, decision, data });
  }
  if (!retained)
    throw new ImportValidationError(
      "Aucune ligne catalogue retenue. Rejetez le lot ou examinez une ligne à publier.",
    );
  return entries;
}
export async function approveCatalogImport(
  id: string,
  expectedRevision: number,
  approve: boolean,
  notes: string,
  actorId: string,
) {
  return transaction(async (tx) => {
    const batch = await claim(tx, id, expectedRevision, ["PREVIEW"]);
    if (approve) await plan(tx, id, readMapping(batch.catalogMapping));
    const status = approve ? "READY" : "REJECTED";
    await tx.importBatch.update({
      where: { id },
      data: { status, reviewedAt: new Date(), reviewedById: actorId },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: `import.${status.toLowerCase()}`,
        entityId: id,
        metadata: {
          revision: batch.revision,
          notes,
          businessImport: false,
          mappingHash: createHash("sha256")
            .update(JSON.stringify(batch.catalogMapping))
            .digest("hex"),
        },
      },
    });
    return { id, status, revision: batch.revision, businessImport: false };
  });
}
function taxonomySlug(name: string) {
  return (
    normalizeCatalogText(name)
      .toLocaleLowerCase("fr")
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) +
    "-" +
    createHash("sha256")
      .update(normalizeCatalogText(name).toLocaleLowerCase("fr"))
      .digest("hex")
      .slice(0, 12)
  );
}
async function category(tx: Tx, name: string) {
  const existing = await tx.category.findMany({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true },
    take: 2,
  });
  if (existing.length > 1)
    throw new ImportValidationError(
      `Catégorie ambiguë : ${name}. Précisez la catégorie dans la source.`,
    );
  if (existing[0]) return existing[0];
  return tx.category.upsert({
    where: { slug: taxonomySlug(name) },
    create: { name, slug: taxonomySlug(name) },
    update: {},
    select: { id: true },
  });
}
/** « Informatique » dans la source : le produit est rangé plus précisément. */
async function refineCategory(tx: Tx, target: { id: string }, name: string) {
  const slug = classify(name);
  if (!slug || !(await tx.category.count({ where: { parentId: target.id } })))
    return target;
  return (
    (await tx.category.findUnique({
      where: { slug },
      select: { id: true },
    })) ?? target
  );
}
async function brand(tx: Tx, name: string | null) {
  if (!name) return null;
  const existing = await tx.brand.findMany({
    where: { name: { equals: name, mode: "insensitive" } },
    select: { id: true },
    take: 2,
  });
  if (existing.length > 1)
    throw new ImportValidationError(`Marque ambiguë : ${name}.`);
  if (existing[0]) return existing[0];
  return tx.brand.upsert({
    where: { slug: taxonomySlug(name) },
    create: { name, slug: taxonomySlug(name) },
    update: {},
    select: { id: true },
  });
}
export async function applyCatalogImport(
  id: string,
  expectedRevision: number,
  actorId: string,
) {
  return transaction(async (tx) => {
    const existing = await tx.importBatch.findUnique({
      where: { id },
      select: { status: true, result: true, revision: true },
    });
    if (existing?.status === "APPLIED")
      return {
        id,
        status: "APPLIED",
        revision: existing.revision,
        result: existing.result,
        reused: true,
      };
    const batch = await claim(tx, id, expectedRevision, ["READY"]);
    const mapping = readMapping(batch.catalogMapping);
    const entries = await plan(tx, id, mapping); // Revalider immédiatement avant les écritures.
    const result: CatalogResult = { created: 0, matched: 0, skipped: 0 };
    const now = new Date();
    const skipped: string[] = [];
    for (const { row, decision, data } of entries) {
      if (decision.action === "SKIP") {
        skipped.push(row.id);
        result.skipped++;
        continue;
      }
      if (!data)
        throw new ImportValidationError("Données catalogue manquantes");
      let variantId: string;
      if (decision.action === "MATCH") {
        variantId = decision.variantId;
        result.matched++;
      } else {
        const targetCategory = await refineCategory(
          tx,
          await category(tx, data.category),
          data.name,
        );
        const targetBrand = await brand(tx, data.brand);
        const created = await tx.product.create({
          data: {
            name: data.name,
            description: data.description,
            categoryId: targetCategory.id,
            brandId: targetBrand?.id,
            slug: `${taxonomySlug(data.name)}-${row.id}`,
            active: true,
            variants: {
              create: {
                sku: `CAT-${row.id}`,
                label: data.unit,
                unit: data.unit,
                packSize: data.packSize,
                active: true,
              },
            },
          },
          select: { variants: { select: { id: true } } },
        });
        variantId = created.variants[0].id;
        result.created++;
      }
      if (data.reference && data.referenceScope) {
        const key = {
          kind: "SOURCE",
          scope: data.referenceScope,
          value: data.reference,
        };
        const identifier = await tx.productIdentifier.findUnique({
          where: { kind_scope_value: key },
          select: { variantId: true },
        });
        if (identifier && identifier.variantId !== variantId)
          throw new ImportConflictError(
            "La référence source a été attribuée à une autre variante.",
          );
        if (!identifier)
          await tx.productIdentifier.create({
            data: { ...key, variantId, verified: false },
          });
      }
      await tx.importRow.update({
        where: { id: row.id },
        data: {
          productVariantId: variantId,
          appliedAt: now,
          status: "APPLIED",
        },
      });
    }
    for (let offset = 0; offset < skipped.length; offset += 500)
      await tx.importRow.updateMany({
        where: { id: { in: skipped.slice(offset, offset + 500) } },
        data: { appliedAt: now, status: "SKIPPED" },
      });
    await tx.importBatch.update({
      where: { id },
      data: { status: "APPLIED", appliedAt: now, result: json(result) },
    });
    await tx.auditLog.create({
      data: {
        actorId,
        action: "import.publish-catalog",
        entityId: id,
        metadata: {
          revision: batch.revision,
          result,
          publicContentConfirmed: true,
          pricesImported: false,
          suppliersCreated: false,
        },
      },
    });
    return {
      id,
      status: "APPLIED",
      revision: batch.revision,
      result,
      reused: false,
    };
  });
}
export async function findCatalogCandidates(
  id: string,
  rowId: string,
  q?: string,
) {
  const db = getDb();
  const batch = await db.importBatch.findUnique({
    where: { id },
    select: { catalogMapping: true },
  });
  if (!batch) throw new ImportValidationError("Lot introuvable.");
  const row = await db.importRow.findFirst({
    where: { id: rowId, batchId: id },
    select: { raw: true, rowNumber: true },
  });
  if (!row) throw new ImportValidationError("Ligne introuvable dans ce lot.");
  const data = requiredData(
    row.raw,
    readMapping(batch.catalogMapping),
    row.rowNumber,
  );
  const conditions: Prisma.ProductVariantWhereInput[] = [
    { product: { name: { contains: q || data.name, mode: "insensitive" } } },
  ];
  if (data.reference && data.referenceScope)
    conditions.push({
      identifiers: {
        some: {
          kind: "SOURCE",
          scope: data.referenceScope,
          value: data.reference,
        },
      },
    });
  return db.productVariant.findMany({
    where: { product: { deletedAt: null }, OR: conditions },
    select: {
      id: true,
      label: true,
      unit: true,
      packSize: true,
      active: true,
      product: { select: { name: true, brand: { select: { name: true } } } },
      identifiers: { select: { kind: true, scope: true, value: true } },
    },
    take: 20,
    orderBy: { id: "asc" },
  });
}
