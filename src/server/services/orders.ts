import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { after } from "next/server";
import { getDb } from "@/lib/db";
import { sendServiceMails } from "@/lib/mail";
import { supplierPortalEnabled } from "@/features/supplier-portal/config";
import { absoluteUrl } from "@/lib/site";
import {
  AccessError,
  currentUserId,
  requirePlatformPermission,
} from "@/lib/permissions";
import { ordersEnabled } from "@/features/orders/config";
import {
  MAX_PENDING_ORDERS,
  ORDER_HOLD_HOURS,
  adminTransitions,
  orderNumber,
  orderStatuses,
  type OrderInput,
  type OrderSelection,
} from "@/features/orders/schema";
import type { ComparisonQuery } from "@/features/comparison/schema";
import { getComparison } from "./comparison";

/** Refus attendu, dont le message peut être montré au client. */
export class OrderError extends Error {}
const PERMISSION = "offers:manage";

function requireOrders() {
  if (!ordersEnabled())
    throw new AccessError(403, "Les commandes ne sont pas encore ouvertes");
}
async function requireUser() {
  requireOrders();
  const userId = await currentUserId();
  if (!userId) throw new AccessError(401, "Connexion requise");
  return userId;
}

/** Offre publique recalculée maintenant, ou null si elle n'est plus proposée. */
export async function getSelectedOffer(selection: OrderSelection) {
  requireOrders();
  const db = getDb();
  const zone = await db.deliveryZone.findFirst({
    where: { id: selection.zone, cityId: selection.ville },
    select: {
      name: true,
      city: { select: { name: true, countryCode: true } },
    },
  });
  if (!zone) return null;
  const offers = await getComparison({
    country: zone.city.countryCode as ComparisonQuery["country"],
    variantId: selection.variante,
    cityId: selection.ville,
    zoneId: selection.zone,
    quantity: selection.quantite,
    buyerType: "PUBLIC",
  });
  const offer = offers.find((o) => o.token === selection.offre);
  if (!offer || offer.sample) return null;
  const variant = await db.productVariant.findUniqueOrThrow({
    where: { id: selection.variante },
    select: {
      label: true,
      unit: true,
      packSize: true,
      product: { select: { name: true } },
    },
  });
  return {
    offer,
    variant,
    destination: `${zone.city.name} — ${zone.name}`,
  };
}

/** Rend le stock des commandes jamais confirmées. Sans effet si rejoué. */
export async function expireOrders() {
  requireOrders();
  return getDb().$executeRaw`
    WITH expired AS (
      UPDATE purchase_orders SET status='EXPIRED'
      WHERE status='RESERVED' AND "seedTag" IS NULL AND "expiresAt"<=now()
      RETURNING id
    )
    INSERT INTO purchase_order_events (id,"orderId",status)
    SELECT gen_random_uuid(),id,'EXPIRED' FROM expired`;
}

export async function createOrder(input: OrderInput) {
  const userId = await requireUser();
  const db = getDb();
  const again = () =>
    db.purchaseOrder.findUnique({
      where: { userId_idempotencyKey: { userId, idempotencyKey: input.cle } },
      select: { id: true },
    });
  const existing = await again();
  if (existing) return existing;
  await expireOrders();
  const selected = await getSelectedOffer(input);
  if (!selected) {
    // Le même envoi, reçu deux fois, a pu réserver ce stock entre-temps.
    const twin = await again();
    if (twin) return twin;
    throw new OrderError(
      "Cette offre n’est plus disponible pour cette quantité. Relancez la comparaison.",
    );
  }
  const { offer, variant } = selected;
  if (offer.total !== input.total)
    throw new OrderError(
      "Le prix de cette offre vient de changer. Vérifiez le nouveau total avant de commander.",
    );
  const source = await db.supplierOffer.findUniqueOrThrow({
    where: { publicToken: input.offre },
    select: {
      id: true,
      organizationId: true,
      deliveryRules: { where: { zoneId: input.zone } },
    },
  });
  const rule = source.deliveryRules[0];
  if (!rule)
    throw new OrderError("Cette offre n’est plus livrée dans cette zone.");
  const expiresAt = new Date(Date.now() + ORDER_HOLD_HOURS * 3_600_000);
  const id = randomUUID();
  const lineId = randomUUID();
  try {
    await db.$transaction(async (tx) => {
      // Sérialise les commandes d'un même client : la limite tient aussi en parallèle.
      await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;
      const pending = await tx.purchaseOrder.count({
        where: { userId, status: "RESERVED", seedTag: null },
      });
      if (pending >= MAX_PENDING_ORDERS)
        throw new OrderError(
          `Vous avez déjà ${MAX_PENDING_ORDERS} commandes à confirmer. Annulez-en une ou attendez leur confirmation.`,
        );
      await tx.purchaseOrder.create({
        data: {
          id,
          userId,
          cityId: input.ville,
          zoneId: input.zone,
          idempotencyKey: input.cle,
          total: offer.total,
          expiresAt,
        },
      });
      const supplierOrder = await tx.supplierOrder.create({
        data: {
          orderId: id,
          organizationId: source.organizationId,
          total: offer.total,
        },
      });
      // Les CHECK de la base recalculent chaque montant : un tarif ou des frais
      // modifiés entre-temps font échouer l'ensemble.
      await tx.purchaseOrderLine.create({
        data: {
          id: lineId,
          supplierOrderId: supplierOrder.id,
          offerId: source.id,
          productName: variant.product.name,
          variantLabel: variant.label,
          accessories: offer.accessories,
          unit: variant.unit,
          packSize: variant.packSize,
          quantity: input.quantite,
          unitNet: offer.unitNet,
          taxRate: offer.taxRate,
          deliveryFixedNet: rule.fixedNet,
          deliveryPerUnitNet: rule.perUnitNet,
          deliveryTaxRate: rule.taxRate,
          merchandiseNet: offer.merchandiseNet,
          merchandiseTax: offer.merchandiseTax,
          deliveryNet: offer.deliveryNet,
          deliveryTax: offer.deliveryTax,
          total: offer.total,
        },
      });
      await tx.stockReservation.create({
        data: {
          lineId,
          offerId: source.id,
          quantity: input.quantite,
          expiresAt,
        },
      });
      await tx.purchaseOrderContact.create({
        data: {
          orderId: id,
          name: input.nom,
          phone: input.telephone,
          address: input.adresse,
          note: input.note || null,
        },
      });
      await tx.purchaseOrderEvent.create({
        data: { orderId: id, status: "RESERVED", actorId: userId },
      });
      await tx.purchaseOrder.update({
        where: { id },
        data: { status: "RESERVED" },
      });
    });
  } catch (error) {
    if (error instanceof OrderError) throw error;
    // Double envoi simultané : la première commande fait foi.
    const twin = await again();
    if (twin) return twin;
    if (String(error).includes("Stock insuffisant"))
      throw new OrderError(
        "Le stock vient d’être réservé par un autre client. Relancez la comparaison.",
      );
    throw error;
  }
  after(() => notify(id, "RESERVED"));
  return { id };
}

const summary = {
  id: true,
  status: true,
  total: true,
  createdAt: true,
  expiresAt: true,
  city: { select: { name: true } },
  zone: { select: { name: true } },
  supplierOrders: {
    select: {
      lines: {
        select: {
          id: true,
          productName: true,
          variantLabel: true,
          accessories: true,
          unit: true,
          packSize: true,
          quantity: true,
          merchandiseNet: true,
          deliveryNet: true,
          merchandiseTax: true,
          deliveryTax: true,
        },
      },
    },
  },
  contact: true,
  events: {
    orderBy: { createdAt: "asc" },
    select: { id: true, status: true, note: true, createdAt: true },
  },
} as const;

export async function listMyOrders() {
  const userId = await requireUser();
  await expireOrders();
  return getDb().purchaseOrder.findMany({
    where: { userId, seedTag: null },
    select: summary,
    orderBy: { createdAt: "desc" },
    take: 50,
  });
}
/** Le nom du fournisseur n'est jamais renvoyé au client. */
export async function getMyOrder(id: string) {
  const userId = await requireUser();
  if (!z.uuid().safeParse(id).success) return null;
  await expireOrders();
  return getDb().purchaseOrder.findFirst({
    where: { id, userId, seedTag: null },
    select: summary,
  });
}

async function move(
  id: string,
  from: readonly string[],
  to: keyof typeof adminTransitions,
  actorId: string,
  note: string | null,
  userId?: string,
) {
  await expireOrders();
  await getDb().$transaction(async (tx) => {
    const { count } = await tx.purchaseOrder.updateMany({
      where: { id, status: { in: [...from] }, seedTag: null, userId },
      data: { status: to },
    });
    if (!count)
      throw new OrderError(
        "Cette commande a changé entre-temps. Vérifiez son état actuel.",
      );
    await tx.purchaseOrderEvent.create({
      data: { orderId: id, status: to, actorId, note },
    });
  });
}
export async function cancelMyOrder(id: string) {
  const userId = await requireUser();
  await move(
    z.uuid().parse(id),
    ["RESERVED"],
    "CANCELLED",
    userId,
    "Annulée par le client",
    userId,
  );
}

export async function listOrders(status: string) {
  requireOrders();
  await requirePlatformPermission(PERMISSION);
  await expireOrders();
  const where = {
    seedTag: null,
    ...(status in orderStatuses
      ? { status }
      : { status: { not: "DRAFT" as const } }),
  };
  return getDb().purchaseOrder.findMany({
    where,
    select: {
      ...summary,
      user: { select: { email: true } },
      supplierOrders: {
        select: {
          organization: { select: { legalName: true } },
          lines: {
            select: {
              ...summary.supplierOrders.select.lines.select,
              offer: { select: { supplierSku: true } },
            },
          },
        },
      },
    },
    // Les plus anciennes à confirmer d'abord : leur réservation expire.
    orderBy: { createdAt: status === "RESERVED" ? "asc" : "desc" },
    take: 100,
  });
}
export async function countOrdersToConfirm() {
  if (!ordersEnabled()) return 0;
  return getDb().purchaseOrder.count({
    where: {
      status: "RESERVED",
      seedTag: null,
      expiresAt: { gt: new Date() },
    },
  });
}
export async function moveOrder(
  id: string,
  to: keyof typeof adminTransitions,
  note: string,
) {
  requireOrders();
  const actorId = await requirePlatformPermission(PERMISSION);
  if (to === "CANCELLED" && note.trim().length < 3)
    throw new OrderError("Indiquez au client la raison de l’annulation.");
  await move(
    z.uuid().parse(id),
    adminTransitions[to],
    to,
    actorId,
    note.trim().slice(0, 500) || null,
  );
  after(() => notify(id, to, note.trim()));
}

const mails: Record<string, [subject: string, text: string]> = {
  RESERVED: [
    "Votre commande est enregistrée",
    `Votre commande est enregistrée et le stock vous est réservé pendant ${ORDER_HOLD_HOURS} heures. Atoutprix vous appelle pour la confirmer. Aucun paiement n’est demandé en ligne.`,
  ],
  CONFIRMED: [
    "Votre commande est confirmée",
    "Votre commande est confirmée. La livraison est en préparation.",
  ],
  DELIVERED: ["Votre commande est livrée", "Votre commande est livrée. Merci."],
  CANCELLED: ["Votre commande est annulée", "Votre commande est annulée."],
};
/** Après la réponse : un envoi lent ou en échec ne touche jamais la commande. */
async function notify(id: string, status: string, note = "") {
  try {
    const db = getDb();
    const order = await db.purchaseOrder.findUniqueOrThrow({
      where: { id },
      select: {
        user: { select: { email: true } },
        supplierOrders: { select: { organizationId: true } },
      },
    });
    const number = orderNumber(id);
    const [subject, text] = mails[status];
    const messages: Parameters<typeof sendServiceMails>[1] = [];
    if (order.user.email)
      messages.push({
        to: order.user.email,
        subject: `${subject} · ${number}`,
        text: `${text}${note ? `\n\n${note}` : ""}\n\nSuivre la commande : ${absoluteUrl(`/commandes/${id}`)}`,
      });
    if (status === "RESERVED") {
      const operators = await db.user.findMany({
        where: {
          email: { not: null },
          platformRoles: {
            some: {
              role: {
                platform: true,
                permissions: { some: { permission: { key: PERMISSION } } },
              },
            },
          },
        },
        select: { email: true },
        take: 10,
      });
      for (const o of operators)
        messages.push({
          to: o.email!,
          subject: `Nouvelle commande à confirmer · ${number}`,
          text: `Une commande attend votre confirmation sous ${ORDER_HOLD_HOURS} heures : ${absoluteUrl("/admin/commandes")}`,
        });
    }
    if (status === "CONFIRMED" && supplierPortalEnabled()) {
      const members = await db.organizationMember.findMany({
        where: {
          active: true,
          organizationId: {
            in: order.supplierOrders.map((s) => s.organizationId),
          },
          user: { email: { not: null } },
          roles: {
            some: {
              role: {
                permissions: {
                  some: { permission: { key: "supplier:logistics:manage" } },
                },
              },
            },
          },
        },
        select: { organizationId: true, user: { select: { email: true } } },
        take: 20,
      });
      // Sans les coordonnées du client : elles restent dans l'espace protégé.
      for (const m of members)
        messages.push({
          to: m.user.email!,
          subject: `Commande à préparer · ${number}`,
          text: `Une commande confirmée est à préparer : ${absoluteUrl(`/fournisseur/${m.organizationId}/commandes`)}`,
        });
    }
    await sendServiceMails(`order-${status}`, messages);
  } catch {
    console.error("atoutprix.order_mail", { id, status });
  }
}
