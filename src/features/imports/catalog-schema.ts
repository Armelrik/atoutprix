import { z } from "zod";
export const catalogFields = {
  name: "Désignation publique",
  unit: "Unité de vente",
  category: "Catégorie",
  brand: "Marque (facultatif)",
  description: "Description publique (facultatif)",
  reference: "Référence source (facultatif)",
  packSize: "Nombre d’unités par conditionnement",
} as const;
export type CatalogField = keyof typeof catalogFields;
const column = z.string().trim().min(1).max(200);
export const catalogMappingSchema = z
  .object({
    columns: z
      .object({
        name: column,
        unit: column,
        category: column.optional(),
        brand: column.optional(),
        description: column.optional(),
        reference: column.optional(),
        packSize: column.optional(),
      })
      .strict(),
    categoryDefault: z.string().trim().min(1).max(120).optional(),
    packSizeDefault: z.number().int().min(1).max(1_000_000),
    referenceScope: z.string().trim().min(1).max(120).optional(),
  })
  .strict()
  .superRefine((m, ctx) => {
    if (!m.columns.category && !m.categoryDefault)
      ctx.addIssue({
        code: "custom",
        path: ["categoryDefault"],
        message:
          "Une colonne catégorie ou une catégorie explicitement saisie est requise.",
      });
    if (m.columns.reference && !m.referenceScope)
      ctx.addIssue({
        code: "custom",
        path: ["referenceScope"],
        message:
          "Précisez la source des références pour éviter de confondre deux catalogues.",
      });
    const columns = Object.values(m.columns);
    if (new Set(columns).size !== columns.length)
      ctx.addIssue({
        code: "custom",
        path: ["columns"],
        message: "Une colonne source ne peut remplir deux champs différents.",
      });
  });
export type CatalogMapping = z.infer<typeof catalogMappingSchema>;
export const revisionSchema = z.number().int().nonnegative();
export const mappingRequestSchema = z
  .object({ expectedRevision: revisionSchema, mapping: catalogMappingSchema })
  .strict();
const note = z.string().trim().min(5).max(1000);
export const resolutionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("CREATE"),
      distinctProductConfirmed: z.literal(true),
      note,
    })
    .strict(),
  z.object({ action: z.literal("MATCH"), variantId: z.uuid(), note }).strict(),
  z.object({ action: z.literal("SKIP"), note }).strict(),
]);
export type RowResolution = z.infer<typeof resolutionSchema>;
export const resolutionRequestSchema = z
  .object({ expectedRevision: revisionSchema, resolution: resolutionSchema })
  .strict();
export const publicationSchema = z
  .object({
    expectedRevision: revisionSchema,
    publicContentConfirmed: z.literal(true),
  })
  .strict();
export const catalogDataSchema = z.object({
  name: z.string().min(1).max(240),
  unit: z.string().min(1).max(80),
  category: z.string().min(1).max(120),
  packSize: z.number().int().min(1).max(1_000_000),
  brand: z.string().max(120).nullable(),
  description: z.string().max(8000).nullable(),
  reference: z.string().max(128).nullable(),
  referenceScope: z.string().max(120).nullable(),
});
export type CatalogData = z.infer<typeof catalogDataSchema>;
export const normalizeCatalogText = (value: string) =>
  value.normalize("NFKC").trim().replace(/\s+/g, " ");
export function validateMappingColumns(
  mapping: CatalogMapping,
  headers: string[],
) {
  for (const source of Object.values(mapping.columns))
    if (!headers.includes(source))
      throw new Error(`Colonne source inconnue : ${source}`);
}
export function mapCatalogRow(
  raw: Record<string, string>,
  mapping: CatalogMapping,
): { data: CatalogData | null; issues: string[] } {
  const value = (field: CatalogField) => {
    const source = mapping.columns[field];
    return source && Object.hasOwn(raw, source)
      ? normalizeCatalogText(raw[source])
      : "";
  };
  const pack = value("packSize");
  const parsed = catalogDataSchema.safeParse({
    name: value("name"),
    unit: value("unit"),
    category: mapping.columns.category
      ? value("category")
      : mapping.categoryDefault,
    packSize: mapping.columns.packSize
      ? /^\d+$/.test(pack)
        ? Number(pack)
        : NaN
      : mapping.packSizeDefault,
    brand: value("brand") || null,
    description: value("description") || null,
    reference: value("reference") || null,
    referenceScope: mapping.referenceScope ?? null,
  });
  if (!parsed.success)
    return {
      data: null,
      issues: parsed.error.issues.map(
        (i) => `Champ ${i.path.join(".")} invalide ou manquant.`,
      ),
    };
  return { data: parsed.data, issues: [] };
}
export function isCompatibleVariant(
  data: CatalogData,
  variant: { unit: string; packSize: number },
) {
  return (
    normalizeCatalogText(data.unit).toLocaleLowerCase("fr") ===
      normalizeCatalogText(variant.unit).toLocaleLowerCase("fr") &&
    data.packSize === variant.packSize
  );
}
