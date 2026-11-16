import "server-only";
import { purchaseRequestsEnabled } from "@/features/purchase-requests/config";
// Les devis s'appuient sur les listes de besoins : double activation explicite.
export const quotesEnabled = () =>
  purchaseRequestsEnabled() && process.env.QUOTES_ENABLED === "true";
