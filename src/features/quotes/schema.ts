import { z } from "zod";

const money = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,6})?$/, "Montant positif, 6 décimales au plus.");
const rate = z
  .string()
  .trim()
  .regex(
    /^(0(\.\d{1,6})?|1(\.0{1,6})?)$/,
    "Taux entre 0 et 1 (0.18 pour 18 %).",
  );
const day = z.iso.date();
const text = (max: number) => z.string().trim().max(max);

export const quoteItemSchema = z
  .object({
    label: text(200).min(1, "Désignation requise."),
    quantity: z.number().int().min(1).max(1_000_000),
    unit: text(60).min(1, "Unité requise."),
    packSize: z.number().int().min(1).max(100_000),
    unitNet: money.nullable(),
    taxRate: rate.nullable(),
    needClientId: z.uuid().nullable(),
  })
  .strict();

export const quoteSchema = z
  .object({
    supplierName: text(160).min(1, "Fournisseur déclaré requis."),
    reference: text(80),
    issuedAt: day,
    validUntil: day.nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/, "Devise ISO (XOF, EUR…)."),
    deliveryNet: money.nullable(),
    deliveryTaxRate: rate.nullable(),
    warrantyMonths: z.number().int().min(0).max(240).nullable(),
    leadDays: z.number().int().min(0).max(730).nullable(),
    conditions: text(2000),
    documentId: z.uuid().nullable(),
    source: z.enum(["MANUAL", "CSV"]),
    items: z.array(quoteItemSchema).min(1).max(200),
  })
  .strict()
  .superRefine((q, ctx) => {
    if (q.validUntil && q.validUntil < q.issuedAt)
      ctx.addIssue({
        code: "custom",
        path: ["validUntil"],
        message: "La validité doit suivre la date du devis.",
      });
  });
export type QuoteInputData = z.infer<typeof quoteSchema>;

export const quoteCommand = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("save"),
      quoteId: z.uuid().optional(),
      expectedRevision: z.number().int().min(0).optional(),
      quote: quoteSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("delete"),
      quoteId: z.uuid(),
      expectedRevision: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      kind: z.literal("capture"),
      expectedRequestRevision: z.number().int().min(0),
    })
    .strict(),
  z
    .object({
      kind: z.literal("validate"),
      comparisonId: z.uuid(),
      note: text(1000).min(5, "Motif de validation requis (5 caractères)."),
    })
    .strict(),
]);
export type QuoteCommand = z.infer<typeof quoteCommand>;
