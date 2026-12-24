import "server-only";
import { databaseConfigured } from "@/lib/db";
// Activer après la migration order_fulfilment et la recette (docs/orders.md).
export const ordersEnabled = () =>
  databaseConfigured() && process.env.ORDERS_ENABLED === "true";
