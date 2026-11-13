import "server-only";
import { getDb } from "@/lib/db";
import {
  compareOffers,
  type ComparisonCandidate,
} from "@/features/comparison/engine";
import type { ComparisonQuery } from "@/features/comparison/schema";
import { requireProfessionalBuyer } from "@/lib/permissions";
export async function getComparison(query: ComparisonQuery) {
  if (query.buyerType === "PROFESSIONAL")
    await requireProfessionalBuyer(query.organizationId, query.demo);
  const db = getDb();
  const zone = await db.deliveryZone.findFirst({
    where: {
      id: query.zoneId,
      cityId: query.cityId,
      ...(query.demo ? {} : { active: true }),
      city: {
        ...(query.demo
          ? { name: { contains: "DÉMO" } }
          : { active: true, NOT: { name: { contains: "DÉMO" } } }),
        countryCode: query.country,
      },
    },
    select: { id: true },
  });
  if (!zone) return [];
  const now = new Date();
  const offers = await db.supplierOffer.findMany({
    where: {
      variantId: query.variantId,
      ...(query.demo
        ? { supplierSku: { startsWith: "ATP-SEED-ML-V1" } }
        : { active: true }),
      deletedAt: null,
      organization: {
        ...(query.demo
          ? { legalName: { startsWith: "DÉMO" } }
          : { NOT: { legalName: { startsWith: "DÉMO" } } }),
        deletedAt: null,
        ...(query.demo ? {} : { supplier: { status: "APPROVED" } }),
      },
      variant: {
        ...(query.demo ? {} : { active: true }),
        product: {
          deletedAt: null,
          ...(query.demo
            ? { name: { startsWith: "DÉMO" } }
            : { active: true, NOT: { name: { startsWith: "DÉMO" } } }),
        },
      },
      deliveryRules: {
        some: { zoneId: query.zoneId, ...(query.demo ? {} : { active: true }) },
      },
    },
    select: {
      publicToken: true,
      variantId: true,
      active: true,
      inventory: { select: { onHand: true, reserved: true } },
      prices: {
        where: {
          cityId: query.cityId,
          currency: "XOF",
          audience:
            query.buyerType === "PUBLIC"
              ? "PUBLIC"
              : { in: ["PUBLIC", "PROFESSIONAL"] },
          minQuantity: { lte: query.quantity },
          OR: [{ maxQuantity: null }, { maxQuantity: { gte: query.quantity } }],
          validFrom: { lte: now },
          AND: [{ OR: [{ validUntil: null }, { validUntil: { gt: now } }] }],
        },
        select: {
          cityId: true,
          audience: true,
          currency: true,
          minQuantity: true,
          maxQuantity: true,
          unitNet: true,
          taxRate: true,
          validFrom: true,
          validUntil: true,
        },
      },
      deliveryRules: {
        where: {
          zoneId: query.zoneId,
          ...(query.demo ? {} : { active: true }),
        },
        select: {
          zoneId: true,
          active: true,
          currency: true,
          fixedNet: true,
          perUnitNet: true,
          taxRate: true,
          minDays: true,
          maxDays: true,
          zone: { select: { cityId: true } },
        },
      },
    },
  });
  const candidates: ComparisonCandidate[] = offers.map((o) => ({
    publicToken: o.publicToken,
    variantId: o.variantId,
    active: query.demo || o.active,
    supplierApproved: true,
    stockAvailable: o.inventory ? o.inventory.onHand - o.inventory.reserved : 0,
    prices: o.prices.map((p) => ({
      ...p,
      unitNet: p.unitNet.toString(),
      taxRate: p.taxRate.toString(),
    })),
    delivery: o.deliveryRules.map((d) => ({
      zoneId: d.zoneId,
      cityId: d.zone.cityId,
      active: query.demo || d.active,
      currency: d.currency,
      fixedNet: d.fixedNet.toString(),
      perUnitNet: d.perUnitNet.toString(),
      taxRate: d.taxRate.toString(),
      minDays: d.minDays,
      maxDays: d.maxDays,
    })),
  }));
  return compareOffers(candidates, query, now).map((offer) => ({
    ...offer,
    isDemo: query.demo,
  }));
}
