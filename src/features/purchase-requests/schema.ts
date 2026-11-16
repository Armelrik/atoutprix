import { z } from "zod";
import { productTypes, type AttributeDefinition } from "./definitions";
export const MAX_REQUEST_ITEMS = 100;
export const requirementSchema = z
  .object({
    definitionId: z.uuid(),
    operator: z.enum(["EQUAL", "MIN", "MAX"]),
    importance: z.enum(["REQUIRED", "PREFERRED"]),
    value: z.string().trim().min(1).max(300),
  })
  .strict();
export const requestItemSchema = z
  .object({
    clientId: z.uuid(),
    label: z.string().trim().min(2).max(200),
    productType: z.enum(productTypes),
    categoryId: z.uuid().nullable(),
    variantId: z.uuid().nullable(),
    quantity: z.number().int().min(1).max(100000),
    unit: z.string().trim().min(1).max(60),
    packSize: z.number().int().min(1).max(100000),
    budget: z
      .string()
      .regex(/^(0|[1-9]\d{0,14})$/)
      .nullable(),
    neededBy: z.iso.date().nullable(),
    notes: z.string().trim().max(2000),
    requirements: z
      .array(requirementSchema)
      .max(20)
      .refine(
        (r) => new Set(r.map((x) => x.definitionId)).size === r.length,
        "Attribut présent plusieurs fois",
      ),
  })
  .strict();
export const draftSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    items: z
      .array(requestItemSchema)
      .max(MAX_REQUEST_ITEMS)
      .refine(
        (items) => new Set(items.map((i) => i.clientId)).size === items.length,
        "Ligne présente plusieurs fois",
      ),
  })
  .strict();
export const createRequestSchema = z
  .object({ idempotencyKey: z.uuid(), draft: draftSchema })
  .strict();
export const requestMutationSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("save"),
      revision: z.number().int().nonnegative(),
      draft: draftSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("match"),
      revision: z.number().int().nonnegative(),
    })
    .strict(),
]);
export type RequestItemInput = z.infer<typeof requestItemSchema>;
export type PurchaseDraft = z.infer<typeof draftSchema>;
export function requirementProblem(
  requirement: z.infer<typeof requirementSchema>,
  definition: AttributeDefinition | undefined,
  productType: string,
): string | null {
  if (!definition || definition.productType !== productType)
    return "Attribut incompatible avec le type de produit";
  if (definition.valueType === "NUMBER") {
    if (!/^(0|[1-9]\d{0,11})(\.\d{1,6})?$/.test(requirement.value))
      return "Valeur numérique positive, sans unité dans la valeur, requise";
  } else {
    if (requirement.operator !== "EQUAL")
      return "Un attribut texte ou à choix utilise une égalité";
    if (
      definition.valueType === "CHOICE" &&
      !definition.options.includes(requirement.value)
    )
      return "Valeur absente des choix autorisés";
  }
  return null;
}
