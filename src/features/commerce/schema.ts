import { z } from "zod";
import { countrySchema } from "@/features/countries";
import { accessoryNames, sortAccessories } from "./accessories";
/** Absent : la liste de l'offre reste inchangée. */
export const accessoriesInput = z
  .array(z.enum(accessoryNames, "Accessoire inconnu."))
  .max(20)
  .transform(sortAccessories)
  .optional();
const text = z.string().trim().min(1).max(160);
const money = z
  .string()
  .regex(
    /^\d{1,12}(\.\d{1,6})?$/,
    "Montant positif, avec au maximum 6 décimales.",
  );
const tax = z
  .string()
  .regex(
    /^(0(\.\d{1,6})?|1(\.0{1,6})?)$/,
    "Taux entre 0 et 1 (ex. 0.18 pour 18 %).",
  );
const integer = z.number().int().min(0).max(1_000_000_000);
const price = z
  .object({
    audience: z.enum(["PUBLIC", "PROFESSIONAL"]),
    minQuantity: integer.min(1),
    maxQuantity: integer.min(1).nullable(),
    unitNet: money,
    taxRate: tax,
    validFrom: z.iso.datetime(),
    validUntil: z.iso.datetime().nullable(),
  })
  .strict()
  .superRefine((p, c) => {
    if (p.maxQuantity !== null && p.maxQuantity < p.minQuantity)
      c.addIssue({
        code: "custom",
        message: "Quantité maximale inférieure au seuil.",
      });
    if (p.validUntil && p.validUntil <= p.validFrom)
      c.addIssue({
        code: "custom",
        message: "La fin doit suivre le début de validité.",
      });
  });
export const offerSchema = z
  .object({
    kind: z.literal("offer"),
    id: z.uuid().optional(),
    expectedVersion: z.string().length(64).optional(),
    organizationId: z.uuid(),
    variantId: z.uuid(),
    supplierSku: text,
    active: z.boolean(),
    onHand: integer,
    accessories: accessoriesInput,
    zoneId: z.uuid(),
    fixedNet: money,
    perUnitNet: money,
    deliveryTaxRate: tax,
    minDays: integer.max(365),
    maxDays: integer.max(365),
    prices: z.array(price).min(1).max(30),
  })
  .strict()
  .superRefine((o, c) => {
    if (o.id && !o.expectedVersion)
      c.addIssue({
        code: "custom",
        message: "Version requise pour modifier une offre.",
      });
    if (o.maxDays < o.minDays)
      c.addIssue({
        code: "custom",
        message: "Délai maximum inférieur au délai minimum.",
      });
    for (let i = 0; i < o.prices.length; i++)
      for (let j = i + 1; j < o.prices.length; j++) {
        const a = o.prices[i],
          b = o.prices[j];
        if (
          a.audience === b.audience &&
          a.minQuantity === b.minQuantity &&
          (!b.validUntil || a.validFrom < b.validUntil) &&
          (!a.validUntil || b.validFrom < a.validUntil)
        )
          c.addIssue({
            code: "custom",
            message: "Deux tarifs de même audience et seuil se chevauchent.",
          });
      }
  });
export const commerceCommand = z.union([
  z
    .object({
      kind: z.literal("supplier"),
      legalName: text,
      registrationNumber: text.nullable(),
      countryCode: countrySchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("supplierStatus"),
      organizationId: z.uuid(),
      expectedStatus: z.enum(["PENDING", "APPROVED", "SUSPENDED", "REJECTED"]),
      status: z.enum(["APPROVED", "SUSPENDED", "REJECTED"]),
      note: z.string().trim().min(5).max(1000),
    })
    .strict(),
  z
    .object({
      kind: z.literal("zone"),
      countryCode: countrySchema,
      cityName: text,
      cityCode: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9-]{1,40}$/),
      zoneName: text,
      zoneCode: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9-]{1,40}$/),
    })
    .strict(),
  offerSchema,
]);
export type OfferInput = z.infer<typeof offerSchema>;
