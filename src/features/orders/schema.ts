import { z } from "zod";

export const ORDER_HOLD_HOURS = 48;
/** Commandes en attente par client : évite de bloquer le stock d'un fournisseur. */
export const MAX_PENDING_ORDERS = 5;

/** Offre choisie dans le comparateur, relue et recalculée par le serveur. */
export const orderSelection = z.object({
  offre: z.uuid(),
  variante: z.uuid(),
  ville: z.uuid(),
  zone: z.uuid(),
  quantite: z.coerce.number().int().min(1).max(100_000),
});
export type OrderSelection = z.infer<typeof orderSelection>;

export const orderInput = orderSelection.extend({
  cle: z.uuid(),
  /** Total affiché au client : la commande est refusée s'il a changé. */
  total: z.string().regex(/^\d{1,18}$/),
  nom: z.string().trim().min(2).max(100),
  telephone: z
    .string()
    .trim()
    .max(24)
    .regex(/^[+\d\s().-]+$/)
    .refine((v) => v.replace(/\D/g, "").length >= 8),
  adresse: z.string().trim().min(4).max(300),
  note: z.string().trim().max(500).default(""),
});
export type OrderInput = z.infer<typeof orderInput>;

export const orderStatuses = {
  RESERVED: "À confirmer",
  CONFIRMED: "Confirmée",
  DELIVERED: "Livrée",
  CANCELLED: "Annulée",
  EXPIRED: "Expirée",
} as const;
export type OrderStatus = keyof typeof orderStatuses;
/** READY est une étape du journal, pas un état de la commande. */
export const statusLabel = (status: string) =>
  status === "READY"
    ? "Prête à livrer"
    : (orderStatuses[status as OrderStatus] ?? "Brouillon");

/** Transitions d'un opérateur. La base refuse toute autre transition. */
export const adminTransitions = {
  CONFIRMED: ["RESERVED"],
  DELIVERED: ["CONFIRMED"],
  CANCELLED: ["RESERVED", "CONFIRMED"],
} as const;
export const orderNumber = (id: string) => id.slice(0, 8).toUpperCase();
