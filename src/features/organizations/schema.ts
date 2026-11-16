import { z } from "zod";
import { approverRoles, buyerRoleKeys, organizationPermissions } from "./roles";
const id = z.uuid();
export const money = z
  .string()
  .regex(/^(0|[1-9]\d{0,14})$/, "Montant entier XOF positif ou nul requis");
const roles = z
  .array(z.enum(buyerRoleKeys as [string, ...string[]]))
  .min(1)
  .max(6)
  .refine((v) => new Set(v).size === v.length);
export const organizationCommand = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("department"),
      name: z.string().trim().min(2).max(120),
    })
    .strict(),
  z
    .object({
      kind: z.literal("invite"),
      email: z
        .email()
        .max(254)
        .transform((v) => v.trim().toLowerCase()),
      roles,
    })
    .strict(),
  z.object({ kind: z.literal("revokeInvitation"), id }).strict(),
  z
    .object({
      kind: z.literal("member"),
      id,
      revision: z.number().int().nonnegative(),
      active: z.boolean(),
      roles,
      departmentId: id.nullable(),
      approvalLimit: money.nullable(),
      overrides: z
        .array(
          z
            .object({
              key: z.enum(organizationPermissions),
              effect: z.enum(["ALLOW", "DENY"]),
            })
            .strict(),
        )
        .max(organizationPermissions.length)
        .refine((v) => new Set(v.map((x) => x.key)).size === v.length),
    })
    .strict(),
  z
    .object({
      kind: z.literal("policy"),
      name: z.string().trim().min(2).max(120),
      departmentId: id.nullable(),
      minimum: money,
      maximum: money.nullable(),
      steps: z.array(z.enum(approverRoles)).min(1).max(5),
    })
    .strict(),
  z.object({ kind: z.literal("archivePolicy"), id }).strict(),
  z
    .object({
      kind: z.literal("submit"),
      title: z.string().trim().min(3).max(160),
      description: z.string().trim().min(10).max(2000),
      amount: money,
      idempotencyKey: id,
      // Dossier de comparaison validé justifiant le montant (phase 3).
      comparisonId: id.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("decide"),
      id,
      revision: z.number().int().nonnegative(),
      decision: z.enum(["APPROVED", "REJECTED", "CHANGES_REQUESTED"]),
      reason: z.string().trim().min(5).max(1000),
    })
    .strict(),
]);
export const createOrganizationSchema = z
  .object({
    legalName: z.string().trim().min(2).max(160),
    registrationNumber: z.string().trim().min(1).max(100).optional(),
    countryCode: z.literal("ML"),
    administratorEmail: z
      .email()
      .max(254)
      .transform((v) => v.trim().toLowerCase()),
  })
  .strict();
