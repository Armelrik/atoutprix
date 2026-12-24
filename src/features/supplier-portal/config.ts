import "server-only";
import { databaseConfigured } from "@/lib/db";
// Aucune migration requise. Voir docs/supplier-portal.md.
export const supplierPortalEnabled = () =>
  databaseConfigured() && process.env.SUPPLIER_PORTAL_ENABLED === "true";
