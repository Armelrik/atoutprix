import "server-only";
import {
  storageConfigured,
  putPrivateObject,
  importSourceKey,
} from "@/lib/storage";
import { approveCatalogImport } from "./catalog-imports";
import {
  catalogMappingSchema,
  mapCatalogRow,
} from "@/features/imports/catalog-schema";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import {
  analyzeCsv,
  MAPPING_VERSION,
  type CsvAnalysis,
} from "@/features/imports/analyze";
const asJson = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export async function previewImport(
  buffer: Buffer,
  fileName: string,
  actorId: string,
) {
  const analysis = analyzeCsv(buffer, fileName);
  const { rows, ...summary } = analysis;
  // Archivage privé idempotent après validation du CSV, avant écriture du staging.
  // Une erreur stockage configuré empêche de prétendre que la source a été conservée.
  if (storageConfigured())
    await putPrivateObject(
      importSourceKey(analysis.sha256),
      buffer,
      "text/csv",
    );
  try {
    return await getDb().$transaction(
      async (tx) => {
        const existing = await tx.importBatch.findUnique({
          where: {
            sha256_mappingVersion: {
              sha256: analysis.sha256,
              mappingVersion: MAPPING_VERSION,
            },
          },
          select: { id: true, status: true },
        });
        if (existing)
          return { batch: existing, analysis: summary, reused: true };
        const previousFingerprints = new Set<string>();
        for (let start = 0; start < rows.length; start += 250) {
          const previous = await tx.importRow.findMany({
            where: {
              fingerprint: {
                in: rows
                  .slice(start, start + 250)
                  .map((row) => row.fingerprint),
              },
            },
            select: { fingerprint: true },
            distinct: ["fingerprint"],
          });
          previous.forEach((row) => previousFingerprints.add(row.fingerprint));
        }
        let previousCount = 0;
        for (const row of rows) {
          if (previousFingerprints.has(row.fingerprint)) {
            row.issues.push(
              "Ligne déjà présente dans un autre lot : provenance à vérifier.",
            );
            row.status = "DUPLICATE";
            previousCount++;
          }
        }
        summary.duplicateCount = rows.filter(
          (row) => row.status === "DUPLICATE",
        ).length;
        if (previousCount)
          summary.warnings.push(
            `${previousCount} ligne(s) déjà présente(s) dans le staging d’un autre lot.`,
          );
        const batch = await tx.importBatch.create({
          data: {
            fileName: analysis.fileName,
            sha256: analysis.sha256,
            mappingVersion: MAPPING_VERSION,
            mapping: asJson(analysis.mapping),
            analysis: asJson(summary),
            createdById: actorId,
          },
          select: { id: true, status: true },
        });
        // createMany découpé pour ne pas dépasser le nombre de paramètres PostgreSQL.
        for (let start = 0; start < rows.length; start += 250)
          await tx.importRow.createMany({
            data: rows.slice(start, start + 250).map((row) => ({
              ...row,
              raw: asJson(row.raw),
              normalized: asJson(row.normalized),
              issues: asJson(row.issues),
              batchId: batch.id,
            })),
          });
        await tx.auditLog.create({
          data: {
            actorId,
            action: "import.preview",
            entityId: batch.id,
            metadata: { sha256: analysis.sha256, rowCount: rows.length },
          },
        });
        return { batch, analysis: summary, reused: false };
      },
      { timeout: 30000 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      const batch = await getDb().importBatch.findUniqueOrThrow({
        where: {
          sha256_mappingVersion: {
            sha256: analysis.sha256,
            mappingVersion: MAPPING_VERSION,
          },
        },
        select: { id: true, status: true },
      });
      return { batch, analysis: summary, reused: true };
    }
    throw error;
  }
}
export const reviewSchema = z.object({
  expectedRevision: z.number().int().nonnegative(),
  decision: z.enum(["APPROVE_STAGING", "REJECT"]),
  mappingConfirmed: z.literal(true),
  encodingConfirmed: z.literal(true),
  duplicatesAcknowledged: z.literal(true),
  notes: z.string().trim().min(5).max(2000),
});
export async function reviewImport(
  id: string,
  input: z.infer<typeof reviewSchema>,
  actorId: string,
) {
  return approveCatalogImport(
    id,
    input.expectedRevision,
    input.decision === "APPROVE_STAGING",
    input.notes,
    actorId,
  );
}
export async function getImportPreview(id: string, page = 1) {
  const pageSize = 20;
  return getDb().$transaction(
    async (tx) => {
      const batch = await tx.importBatch.findUnique({
        where: { id },
        select: {
          id: true,
          fileName: true,
          status: true,
          revision: true,
          catalogMapping: true,
          result: true,
          analysis: true,
          mapping: true,
          rows: {
            orderBy: { rowNumber: "asc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
            select: {
              id: true,
              rowNumber: true,
              raw: true,
              normalized: true,
              status: true,
              issues: true,
              resolution: true,
            },
          },
          _count: { select: { rows: true } },
        },
      });
      if (!batch) return null;
      const resolvedRows = await tx.importRow.count({
        where: { batchId: id, NOT: { resolution: { equals: Prisma.DbNull } } },
      });
      const mapping = catalogMappingSchema.safeParse(batch.catalogMapping);
      const { rows, _count, ...info } = batch;
      return {
        ...info,
        page,
        pageSize,
        totalRows: _count.rows,
        resolvedRows,
        rows: rows.map(({ raw, ...row }) => ({
          ...row,
          catalog: mapping.success
            ? mapCatalogRow(
                z.record(z.string(), z.string()).parse(raw),
                mapping.data,
              )
            : null,
        })),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
export async function listRecentImports() {
  return getDb().importBatch.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
    select: { id: true, fileName: true, status: true, createdAt: true },
  });
}
// Type de rapport privé ; jamais exposé par les routes publiques.
export type PrivateImportAnalysis = CsvAnalysis;
