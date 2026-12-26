import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { sendServiceMails } from "@/lib/mail";
import { absoluteUrl } from "@/lib/site";
import {
  AccessError,
  currentUserId,
  requirePlatformPermission,
} from "@/lib/permissions";
import { requireOrganizationPermission } from "@/lib/permissions/organization";
import type { OrganizationPermission } from "@/features/organizations/roles";
import { ordersEnabled } from "@/features/orders/config";
import { supplierPortalEnabled } from "@/features/supplier-portal/config";
import {
  invitationInput,
  offerUpdate,
  supplierRoles,
  type SupplierRole,
} from "@/features/supplier-portal/schema";
import { Prisma } from "@/generated/prisma/client";

/** Refus attendu, dont le message peut être montré au fournisseur. */
export class SupplierPortalError extends Error {}
type Tx = Prisma.TransactionClient;
const json = (v: unknown) =>
  JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;

function requirePortal() {
  if (!supplierPortalEnabled())
    throw new AccessError(403, "L’espace fournisseur n’est pas encore ouvert");
}
/** Toute lecture ou écriture du portail passe par ce contrôle. */
export async function requireSupplier(
  organizationId: string,
  permission?: OrganizationPermission,
  tx?: Tx,
  actorId?: string,
) {
  requirePortal();
  if (!z.uuid().safeParse(organizationId).success)
    throw new AccessError(403, "Organisation inaccessible");
  const context = await requireOrganizationPermission(
    organizationId,
    permission,
    tx,
    actorId,
  );
  if (![...context.permissions].some((p) => p.startsWith("supplier:")))
    throw new AccessError(403, "Organisation inaccessible");
  const supplier = await (tx ?? getDb()).supplierProfile.findUnique({
    where: { organizationId },
    select: { status: true },
  });
  if (!supplier) throw new AccessError(403, "Organisation inaccessible");
  return {
    ...context,
    name: context.member.organization.legalName,
    status: supplier.status,
    can: (p: OrganizationPermission) => context.permissions.has(p),
  };
}
const blocked = (status: string) =>
  status === "SUSPENDED" || status === "REJECTED";
/** Écriture : refusée si Atoutprix a suspendu ou refusé le fournisseur. */
export async function requireActiveSupplier(
  ...args: Parameters<typeof requireSupplier>
) {
  const context = await requireSupplier(...args);
  if (blocked(context.status))
    throw new AccessError(403, "Votre compte fournisseur est suspendu");
  return context;
}
async function transaction<T>(work: (tx: Tx) => Promise<T>) {
  try {
    return await getDb().$transaction(work, {
      isolationLevel: "Serializable",
      timeout: 15000,
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(e.code)
    )
      throw new SupplierPortalError(
        "Données modifiées entre-temps. Rechargez la page puis réessayez.",
      );
    throw e;
  }
}
const audit = (
  tx: Tx,
  actorId: string,
  organizationId: string,
  action: string,
  entityId: string,
  details: unknown = null,
) =>
  tx.auditLog.create({
    data: {
      actorId,
      entityId,
      action: `supplier.${action}`,
      metadata: json({ organizationId, details }),
    },
  });

// --- Accès et équipe ---

const rolesOf = (value: unknown): SupplierRole[] | null => {
  const parsed = z.array(z.enum(supplierRoles)).min(1).safeParse(value);
  return parsed.success ? parsed.data : null;
};

export async function listMySuppliers() {
  requirePortal();
  const userId = await currentUserId();
  if (!userId) throw new AccessError(401, "Connexion requise");
  const db = getDb();
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerified: true },
  });
  const memberships = await db.organizationMember.findMany({
    where: {
      userId,
      active: true,
      organization: { deletedAt: null, supplier: { isNot: null } },
      roles: { some: { role: { key: { startsWith: "supplier:" } } } },
    },
    select: { organization: { select: { id: true, legalName: true } } },
    orderBy: { organizationId: "asc" },
    take: 100,
  });
  const invitations =
    user?.email && user.emailVerified
      ? await db.organizationInvitation.findMany({
          where: {
            email: user.email.toLowerCase(),
            status: "PENDING",
            expiresAt: { gt: new Date() },
            organization: { deletedAt: null, supplier: { isNot: null } },
          },
          select: {
            id: true,
            roleKeys: true,
            organization: { select: { legalName: true } },
          },
          take: 100,
        })
      : [];
  return {
    suppliers: memberships.map((m) => m.organization),
    invitations: invitations.flatMap((i) => {
      const roles = rolesOf(i.roleKeys);
      return roles ? [{ id: i.id, name: i.organization.legalName, roles }] : [];
    }),
  };
}

async function createInvitation(
  tx: Tx,
  organizationId: string,
  actorId: string,
  input: z.infer<typeof invitationInput>,
) {
  if (
    await tx.organizationMember.findFirst({
      where: {
        organizationId,
        user: { email: input.email },
        OR: [
          { active: false },
          { roles: { some: { role: { key: { startsWith: "supplier:" } } } } },
        ],
      },
      select: { id: true },
    })
  )
    throw new SupplierPortalError("Ce compte fait déjà partie de l’équipe.");
  if (
    await tx.organizationInvitation.findFirst({
      where: {
        organizationId,
        email: input.email,
        status: "PENDING",
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    })
  )
    throw new SupplierPortalError(
      "Une invitation est déjà en cours pour cette adresse.",
    );
  const invitation = await tx.organizationInvitation.create({
    data: {
      organizationId,
      email: input.email,
      roleKeys: [input.role],
      createdById: actorId,
      expiresAt: new Date(Date.now() + 7 * 86_400_000),
    },
  });
  await audit(tx, actorId, organizationId, "invite", invitation.id, input);
}
const mailInvitation = (email: string) =>
  after(() =>
    sendServiceMails("supplier-invitation", [
      {
        to: email,
        subject: "Votre accès à l’espace fournisseur Atoutprix",
        text: `Vous êtes invité à gérer vos offres sur Atoutprix.\n\nConnectez-vous avec cette adresse e-mail pour accepter : ${absoluteUrl("/connexion?suite=/fournisseur")}\n\nL’invitation est valable 7 jours. Si vous ne l’attendiez pas, ignorez ce message.`,
      },
    ]),
  );

/** Premier accès, ouvert par Atoutprix. */
export async function inviteSupplierAdmin(
  organizationId: string,
  email: unknown,
) {
  requirePortal();
  const actorId = await requirePlatformPermission("offers:manage");
  const input = invitationInput.parse({ email, role: "supplier:admin" });
  await transaction(async (tx) => {
    const supplier = await tx.supplierProfile.findFirst({
      where: {
        organizationId: z.uuid().parse(organizationId),
        organization: { deletedAt: null },
      },
      select: { status: true },
    });
    if (!supplier || blocked(supplier.status))
      throw new SupplierPortalError("Fournisseur introuvable ou suspendu.");
    await createInvitation(tx, organizationId, actorId, input);
  });
  mailInvitation(input.email);
}
export async function inviteTeamMember(organizationId: string, raw: unknown) {
  const input = invitationInput.parse(raw);
  // Avant la transaction : la session occupe sa propre connexion.
  const actorId = (await currentUserId()) ?? undefined;
  await transaction(async (tx) => {
    const { userId } = await requireActiveSupplier(
      organizationId,
      "supplier:members:manage",
      tx,
      actorId,
    );
    await createInvitation(tx, organizationId, userId, input);
  });
  mailInvitation(input.email);
}

export async function acceptSupplierInvitation(id: string) {
  requirePortal();
  const userId = await currentUserId();
  if (!userId) throw new AccessError(401, "Connexion requise");
  return transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { email: true, emailVerified: true },
    });
    if (!user?.email || !user.emailVerified)
      throw new AccessError(403, "E-mail vérifié requis");
    const invitation = await tx.organizationInvitation.findFirst({
      where: {
        id: z.uuid().parse(id),
        email: user.email.toLowerCase(),
        status: "PENDING",
        expiresAt: { gt: new Date() },
        organization: { deletedAt: null, supplier: { isNot: null } },
      },
    });
    const keys = invitation && rolesOf(invitation.roleKeys);
    if (!invitation || !keys)
      throw new SupplierPortalError("Invitation expirée ou déjà utilisée.");
    const { organizationId, createdById } = invitation;
    // L'invitation cesse de valoir si son auteur a perdu ses droits.
    const fromPlatform = await tx.platformUserRole.findFirst({
      where: {
        userId: createdById,
        role: {
          platform: true,
          permissions: { some: { permission: { key: "offers:manage" } } },
        },
      },
      select: { userId: true },
    });
    if (!fromPlatform)
      await requireActiveSupplier(
        organizationId,
        "supplier:members:manage",
        tx,
        createdById,
      );
    const roles = await tx.role.findMany({
      where: { key: { in: keys }, platform: false },
      select: { id: true },
    });
    if (roles.length !== new Set(keys).size)
      throw new SupplierPortalError("Rôle indisponible.");
    const existing = await tx.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId, userId } },
      select: { id: true, active: true },
    });
    if (existing && !existing.active)
      throw new AccessError(403, "Votre accès a été désactivé");
    // Une entreprise peut acheter et vendre : ses rôles s'additionnent.
    const member =
      existing ??
      (await tx.organizationMember.create({
        data: { organizationId, userId },
        select: { id: true },
      }));
    await tx.memberRole.createMany({
      data: roles.map((r) => ({ memberId: member.id, roleId: r.id })),
      skipDuplicates: true,
    });
    const used = await tx.organizationInvitation.updateMany({
      where: { id: invitation.id, status: "PENDING" },
      data: { status: "ACCEPTED" },
    });
    if (used.count !== 1)
      throw new SupplierPortalError("Invitation déjà utilisée.");
    await audit(tx, userId, organizationId, "invitation.accept", invitation.id);
    return organizationId;
  });
}

export async function supplierTeam(organizationId: string) {
  const context = await requireSupplier(
    organizationId,
    "supplier:members:manage",
  );
  const db = getDb();
  const members = await db.organizationMember.findMany({
    where: {
      organizationId,
      roles: { some: { role: { key: { startsWith: "supplier:" } } } },
    },
    select: {
      id: true,
      active: true,
      user: { select: { email: true } },
      roles: {
        where: { role: { key: { startsWith: "supplier:" } } },
        select: { role: { select: { key: true } } },
      },
    },
    orderBy: { id: "asc" },
    take: 100,
  });
  const invitations = await db.organizationInvitation.findMany({
    where: {
      organizationId,
      status: "PENDING",
      expiresAt: { gt: new Date() },
    },
    select: { id: true, email: true, roleKeys: true, expiresAt: true },
    take: 100,
  });
  return {
    ...context,
    members: members.map((m) => ({
      id: m.id,
      active: m.active,
      email: m.user.email,
      roles: m.roles.map((r) => r.role.key),
      self: m.id === context.member.id,
    })),
    invitations: invitations.filter((i) => rolesOf(i.roleKeys)),
  };
}
export async function revokeSupplierInvitation(
  organizationId: string,
  id: string,
) {
  const actorId = (await currentUserId()) ?? undefined;
  await transaction(async (tx) => {
    const { userId } = await requireActiveSupplier(
      organizationId,
      "supplier:members:manage",
      tx,
      actorId,
    );
    const invitation = await tx.organizationInvitation.findFirst({
      where: { id: z.uuid().parse(id), organizationId, status: "PENDING" },
    });
    if (!invitation || !rolesOf(invitation.roleKeys))
      throw new SupplierPortalError("Invitation déjà utilisée ou annulée.");
    await tx.organizationInvitation.update({
      where: { id: invitation.id },
      data: { status: "REVOKED" },
    });
    await audit(tx, userId, organizationId, "invitation.revoke", id);
  });
}
/** Retire les rôles fournisseur ; un éventuel accès acheteur est conservé. */
export async function removeTeamMember(organizationId: string, id: string) {
  const actorId = (await currentUserId()) ?? undefined;
  await transaction(async (tx) => {
    const { member, userId } = await requireActiveSupplier(
      organizationId,
      "supplier:members:manage",
      tx,
      actorId,
    );
    // Il reste donc toujours au moins un administrateur : l'auteur.
    if (id === member.id)
      throw new SupplierPortalError(
        "Vous ne pouvez pas retirer votre propre accès.",
      );
    const { count } = await tx.memberRole.deleteMany({
      where: {
        member: { id: z.uuid().parse(id), organizationId },
        role: { key: { startsWith: "supplier:" } },
      },
    });
    if (!count) throw new SupplierPortalError("Membre introuvable.");
    await audit(tx, userId, organizationId, "member.remove", id);
  });
}

// --- Offres ---

const offerSelect = {
  id: true,
  supplierSku: true,
  active: true,
  accessories: true,
  variant: {
    select: {
      sku: true,
      label: true,
      unit: true,
      packSize: true,
      active: true,
      product: { select: { name: true, active: true } },
    },
  },
  inventory: { select: { onHand: true, reserved: true } },
  prices: {
    select: {
      id: true,
      cityId: true,
      audience: true,
      minQuantity: true,
      maxQuantity: true,
      unitNet: true,
      taxRate: true,
      validFrom: true,
      validUntil: true,
      city: { select: { name: true } },
    },
    orderBy: [{ audience: "asc" }, { minQuantity: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.SupplierOfferSelect;
type Offer = Prisma.SupplierOfferGetPayload<{ select: typeof offerSelect }>;
/** Empreinte des valeurs modifiables ; une réservation ne la change pas. */
const versionOf = (o: Offer) =>
  createHash("sha256")
    .update(
      JSON.stringify([
        o.active,
        o.accessories,
        o.inventory?.onHand ?? 0,
        o.prices.map((p) => [p.id, p.unitNet.toString(), p.validUntil]),
      ]),
    )
    .digest("hex");

export async function listSupplierOffers(
  organizationId: string,
  rawPage: unknown,
  rawQuery: unknown,
) {
  const context = await requireSupplier(
    organizationId,
    "supplier:catalog:manage",
  );
  const page = z.coerce.number().int().min(1).max(1000).catch(1).parse(rawPage);
  const q = z.string().trim().max(100).catch("").parse(rawQuery);
  const contains = {
    contains: q.replace(/[\\%_]/g, "\\$&"),
    mode: "insensitive" as const,
  };
  const offers = await getDb().supplierOffer.findMany({
    where: {
      organizationId,
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { supplierSku: contains },
              { variant: { product: { name: contains } } },
            ],
          }
        : {}),
    },
    select: offerSelect,
    orderBy: [{ supplierSku: "asc" }, { id: "asc" }],
    skip: (page - 1) * 20,
    take: 21,
  });
  const now = new Date();
  return {
    ...context,
    q,
    page,
    hasNext: offers.length > 20,
    offers: offers.slice(0, 20).map((o) => {
      const onHand = o.inventory?.onHand ?? 0;
      const reserved = o.inventory?.reserved ?? 0;
      const current = o.prices.some(
        (p) => p.validFrom <= now && (!p.validUntil || p.validUntil > now),
      );
      return {
        id: o.id,
        version: versionOf(o),
        supplierSku: o.supplierSku,
        product: o.variant.product.name,
        label: `${o.variant.label} · ${o.variant.unit} × ${o.variant.packSize}`,
        active: o.active,
        accessories: o.accessories,
        onHand,
        reserved,
        // Pourquoi l'offre n'apparaît pas dans le comparateur.
        hiddenBecause: !o.active
          ? "Offre désactivée"
          : context.status !== "APPROVED"
            ? "Compte en attente d’approbation"
            : !o.variant.active || !o.variant.product.active
              ? "Produit pas encore publié par Atoutprix"
              : !current
                ? "Tarif expiré"
                : onHand <= reserved
                  ? "Plus de stock disponible"
                  : null,
        prices: o.prices.map((p) => ({
          id: p.id,
          city: p.city.name,
          audience: p.audience,
          minQuantity: p.minQuantity,
          unitNet: p.unitNet.toString(),
          taxRate: p.taxRate.toString(),
          validUntil: p.validUntil?.toISOString().slice(0, 10) ?? "",
        })),
      };
    }),
  };
}

export async function updateSupplierOffer(
  organizationId: string,
  raw: unknown,
) {
  const input = offerUpdate.parse(raw);
  const actorId = (await currentUserId()) ?? undefined;
  await transaction(async (tx) => {
    const { userId, status } = await requireActiveSupplier(
      organizationId,
      "supplier:catalog:manage",
      tx,
      actorId,
    );
    const offer = await tx.supplierOffer.findFirst({
      where: { id: input.id, organizationId, deletedAt: null },
      select: offerSelect,
    });
    if (!offer) throw new AccessError(403, "Offre inaccessible");
    if (versionOf(offer) !== input.expectedVersion)
      throw new SupplierPortalError(
        "Cette offre a changé entre-temps. Rechargez la page puis réessayez.",
      );
    if (input.active && !offer.active && status !== "APPROVED")
      throw new SupplierPortalError(
        "Votre compte doit être approuvé par Atoutprix avant d’activer une offre.",
      );
    const reserved = offer.inventory?.reserved ?? 0;
    if (input.onHand < reserved)
      throw new SupplierPortalError(
        `${reserved} unité(s) sont réservées par des clients : le stock ne peut pas être inférieur.`,
      );
    const wanted = new Map(input.prices.map((p) => [p.id, p]));
    if (
      wanted.size !== offer.prices.length ||
      offer.prices.some((p) => !wanted.has(p.id))
    )
      throw new SupplierPortalError("Tarifs incomplets. Rechargez la page.");
    const next = offer.prices.map((p) => {
      const w = wanted.get(p.id)!;
      const sameDay =
        (p.validUntil?.toISOString().slice(0, 10) ?? null) === w.validUntil;
      return {
        ...p,
        unitNet: w.unitNet,
        validUntil: sameDay
          ? p.validUntil
          : w.validUntil
            ? new Date(`${w.validUntil}T23:59:59.000Z`)
            : null,
      };
    });
    for (const [i, a] of next.entries()) {
      if (a.validUntil && a.validUntil <= a.validFrom)
        throw new SupplierPortalError(
          "La fin de validité doit suivre le début du tarif.",
        );
      for (const b of next.slice(i + 1))
        if (
          a.cityId === b.cityId &&
          a.audience === b.audience &&
          a.minQuantity === b.minQuantity &&
          (!b.validUntil || a.validFrom < b.validUntil) &&
          (!a.validUntil || b.validFrom < a.validUntil)
        )
          throw new SupplierPortalError(
            "Deux tarifs identiques se chevauchent. Vérifiez les dates.",
          );
    }
    for (const p of next)
      await tx.supplierOfferPrice.update({
        where: { id: p.id },
        data: { unitNet: p.unitNet, validUntil: p.validUntil },
      });
    await tx.supplierOffer.update({
      where: { id: offer.id },
      data: { active: input.active, accessories: input.accessories },
    });
    await tx.supplierInventory.upsert({
      where: { offerId: offer.id },
      create: { offerId: offer.id, onHand: input.onHand },
      update: { onHand: input.onHand },
    });
    await tx.priceHistory.create({
      data: {
        offerId: offer.id,
        snapshot: json({
          source: "supplier-portal",
          actorId: userId,
          before: offer,
          after: input,
        }),
      },
    });
    await audit(tx, userId, organizationId, "offer.update", offer.id, input);
  });
}

/** Références à recopier dans le fichier d'import. */
export async function catalogReferences(organizationId: string) {
  const context = await requireSupplier(
    organizationId,
    "supplier:catalog:manage",
  );
  const variants = await getDb().productVariant.findMany({
    where: {
      active: true,
      product: {
        active: true,
        deletedAt: null,
        NOT: { name: { startsWith: "DÉMO" } },
      },
    },
    select: { sku: true, label: true, product: { select: { name: true } } },
    orderBy: [{ product: { name: "asc" } }, { sku: "asc" }],
    take: 500,
  });
  return { ...context, variants };
}

// --- Commandes reçues ---

export async function listSupplierOrders(organizationId: string) {
  const context = await requireSupplier(
    organizationId,
    "supplier:logistics:manage",
  );
  if (!ordersEnabled()) return { ...context, orders: [] };
  const orders = await getDb().supplierOrder.findMany({
    where: {
      organizationId,
      order: {
        seedTag: null,
        // Avant l'accord du client et d'Atoutprix, rien à préparer.
        status: { in: ["CONFIRMED", "DELIVERED"] },
      },
    },
    select: {
      id: true,
      total: true,
      lines: {
        select: {
          id: true,
          productName: true,
          variantLabel: true,
          accessories: true,
          quantity: true,
          offer: { select: { supplierSku: true } },
        },
      },
      order: {
        select: {
          id: true,
          status: true,
          createdAt: true,
          city: { select: { name: true } },
          zone: { select: { name: true } },
          contact: true,
          events: {
            where: { status: "READY" },
            select: { createdAt: true },
            take: 1,
          },
        },
      },
    },
    orderBy: { order: { createdAt: "desc" } },
    take: 100,
  });
  return {
    ...context,
    orders: orders.map(({ order, ...o }) => ({
      ...o,
      orderId: order.id,
      status: order.status,
      createdAt: order.createdAt,
      ready: order.events.length > 0,
      destination: `${order.zone.name}, ${order.city.name}`,
      // Coordonnées visibles seulement tant que la livraison est à faire.
      contact: order.status === "CONFIRMED" ? order.contact : null,
    })),
  };
}
export async function markOrderReady(organizationId: string, id: string) {
  const actorId = (await currentUserId()) ?? undefined;
  await transaction(async (tx) => {
    const { userId } = await requireActiveSupplier(
      organizationId,
      "supplier:logistics:manage",
      tx,
      actorId,
    );
    const supplierOrder = await tx.supplierOrder.findFirst({
      where: { id: z.uuid().parse(id), organizationId },
      select: { orderId: true },
    });
    if (!supplierOrder) throw new AccessError(403, "Commande inaccessible");
    const { orderId } = supplierOrder;
    await tx.$queryRaw`SELECT id FROM purchase_orders WHERE id=${orderId}::uuid FOR UPDATE`;
    const order = await tx.purchaseOrder.findUniqueOrThrow({
      where: { id: orderId },
      select: {
        status: true,
        events: { where: { status: "READY" }, select: { id: true } },
      },
    });
    if (order.events.length) return;
    if (order.status !== "CONFIRMED")
      throw new SupplierPortalError(
        "Cette commande n’est plus à préparer. Rechargez la page.",
      );
    await tx.purchaseOrderEvent.create({
      data: { id: randomUUID(), orderId, status: "READY", actorId: userId },
    });
  });
}

// --- Administration ---

export async function listSuppliersForAdmin() {
  requirePortal();
  await requirePlatformPermission("offers:manage");
  return getDb().organization.findMany({
    where: {
      deletedAt: null,
      supplier: { isNot: null },
      NOT: { legalName: { startsWith: "DÉMO" } },
    },
    select: {
      id: true,
      legalName: true,
      supplier: { select: { status: true } },
      members: {
        where: {
          active: true,
          roles: { some: { role: { key: { startsWith: "supplier:" } } } },
        },
        select: { id: true, user: { select: { email: true } } },
      },
      invitations: {
        where: { status: "PENDING", expiresAt: { gt: new Date() } },
        select: { id: true, email: true, roleKeys: true },
      },
      _count: { select: { offers: { where: { deletedAt: null } } } },
    },
    orderBy: { legalName: "asc" },
    take: 100,
  });
}
