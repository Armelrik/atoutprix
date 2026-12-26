import { z } from "zod";
import { accessoriesInput } from "@/features/commerce/schema";
import { roleDefinitions } from "@/features/organizations/roles";

// Rôles réellement utilisables dans le portail (les devis viendront plus tard).
export const supplierRoles = [
  "supplier:admin",
  "supplier:catalog",
  "supplier:logistics",
] as const;
export type SupplierRole = (typeof supplierRoles)[number];
export const supplierRoleLabel = (key: string) =>
  key in roleDefinitions
    ? roleDefinitions[key as keyof typeof roleDefinitions].label
    : key;

export const invitationInput = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Adresse e-mail invalide.").max(254)),
  role: z.enum(supplierRoles),
});

const amount = z
  .string()
  .transform((v) => v.replace(/\s/g, "").replace(",", "."))
  .pipe(
    z
      .string()
      .regex(/^\d{1,12}(\.\d{1,6})?$/, "Prix invalide.")
      .refine((v) => Number(v) > 0, "Le prix doit être supérieur à zéro."),
  );
export const offerUpdate = z.object({
  id: z.uuid(),
  expectedVersion: z.string().length(64),
  active: z.boolean(),
  accessories: accessoriesInput,
  onHand: z.coerce
    .number("Stock invalide.")
    .int("Stock invalide.")
    .min(0, "Stock invalide.")
    .max(1_000_000_000),
  prices: z
    .array(
      z.object({
        id: z.uuid(),
        unitNet: amount,
        /** Dernier jour de validité inclus, ou null. */
        validUntil: z.iso.date("Date invalide.").nullable(),
      }),
    )
    .min(1)
    .max(100),
});
export type OfferUpdate = z.infer<typeof offerUpdate>;
