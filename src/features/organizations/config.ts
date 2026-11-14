import "server-only";
import { AccessError } from "@/lib/permissions";
export const procurementEnabled = () =>
  process.env.PROCUREMENT_ENABLED === "true";
export function requireProcurementEnabled() {
  if (!procurementEnabled())
    throw new AccessError(403, "L'espace entreprise n'est pas encore activé");
}
