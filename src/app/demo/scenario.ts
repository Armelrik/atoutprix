import { products, zones } from "./data";
import { z } from "zod";
const schema = z.object({
  produit: z.coerce
    .number()
    .int()
    .min(0)
    .max(products.length - 1),
  quantite: z.coerce.number().int().min(1).max(10000),
  zone: z.coerce
    .number()
    .int()
    .min(0)
    .max(zones.length - 1),
});
export type Scenario = z.infer<typeof schema>;
export function parseScenario(
  input: Record<string, string | string[] | undefined>,
) {
  if (
    ["produit", "quantite", "zone"].some(
      (k) =>
        typeof input[k] !== "string" || !/^\d{1,5}$/.test(String(input[k])),
    )
  )
    return undefined;
  return schema.safeParse(input).data;
}
