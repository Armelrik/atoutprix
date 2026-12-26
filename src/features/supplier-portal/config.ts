import "server-only";
import { databaseConfigured } from "@/lib/db";
// Voir docs/supplier-portal.md.
export const supplierPortalEnabled = () =>
  databaseConfigured() && process.env.SUPPLIER_PORTAL_ENABLED === "true";
