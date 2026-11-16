import "server-only";
import { procurementEnabled } from "@/features/organizations/config";
import { AccessError } from "@/lib/permissions";
export const purchaseRequestsEnabled = () =>
  procurementEnabled() && process.env.PURCHASE_REQUESTS_ENABLED === "true";
export function requirePurchaseRequestsEnabled() {
  if (!purchaseRequestsEnabled())
    throw new AccessError(
      403,
      "Les listes de besoins ne sont pas encore activées",
    );
}
