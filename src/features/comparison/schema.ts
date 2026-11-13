import { z } from "zod";
import { countrySchema } from "@/features/countries";
export const comparisonQuerySchema = z.object({
  demo: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
  country: countrySchema.default("ML"),
  variantId: z.uuid(),
  cityId: z.uuid(),
  zoneId: z.uuid(),
  quantity: z.coerce.number().int().min(1).max(100_000),
  buyerType: z.enum(["PUBLIC", "PROFESSIONAL"]).default("PUBLIC"),
  organizationId: z.uuid().optional(),
});
export type ComparisonQuery = z.infer<typeof comparisonQuerySchema>;
