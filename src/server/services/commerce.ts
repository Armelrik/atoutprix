import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { requirePlatformPermission } from "@/lib/permissions";
import { Prisma } from "@/generated/prisma/client";
import { commerceCommand } from "@/features/commerce/schema";
import { countries } from "@/features/countries";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
const include = {
  prices: { orderBy: { id: "asc" as const } },
  inventory: true,
  deliveryRules: { orderBy: { id: "asc" as const } },
} as const;
const version = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export async function listCommerce(input: Record<string, unknown>) {
  await requirePlatformPermission("offers:manage");
  const query = z
    .object({
      page: z.coerce.number().int().min(1).max(10000).default(1),
      q: z.string().trim().max(120).default(""),
    })
    .parse(input);
  const db = getDb();
  const [suppliers, zones, variants, offers] = await Promise.all([
    db.organization.findMany({
      where: { deletedAt: null, supplier: { isNot: null } },
      select: {
        id: true,
        legalName: true,
        countryCode: true,

        registrationNumber: true,
        supplier: { select: { status: true } },
      },
      orderBy: [{ legalName: "asc" }, { id: "asc" }],
      take: 100,
    }),
    db.deliveryZone.findMany({
      where: { active: true, city: { active: true } },
      select: {
        id: true,
        name: true,
        city: { select: { id: true, name: true, countryCode: true } },
      },
      orderBy: { id: "asc" },
      take: 100,
    }),
    db.productVariant.findMany({
      where: {
        product: { deletedAt: null },
        ...(query.q
          ? {
              product: {
                deletedAt: null,
                name: { contains: query.q, mode: "insensitive" as const },
              },
            }
          : {}),
      },
      select: {
        id: true,
        label: true,
        unit: true,
        packSize: true,
        active: true,
        product: { select: { name: true, active: true } },
      },
      orderBy: { id: "asc" },
      take: 50,
    }),
    db.supplierOffer.findMany({
      where: { deletedAt: null },
      include,
      orderBy: { id: "asc" },
      skip: (query.page - 1) * 20,
      take: 21,
    }),
  ]);
  return {
    suppliers,
    zones,
    variants,
    offers: offers.slice(0, 20).map((o) => ({
      kind: "offer" as const,
      id: o.id,
      expectedVersion: version(o),
      organizationId: o.organizationId,
      variantId: o.variantId,
      supplierSku: o.supplierSku,
      active: o.active,
      accessories: o.accessories,
      onHand: o.inventory?.onHand ?? 0,
      zoneId: o.deliveryRules[0]?.zoneId ?? "",
      fixedNet: o.deliveryRules[0]?.fixedNet.toString() ?? "",
      perUnitNet: o.deliveryRules[0]?.perUnitNet.toString() ?? "",
      deliveryTaxRate: o.deliveryRules[0]?.taxRate.toString() ?? "",
      minDays: o.deliveryRules[0]?.minDays ?? 0,
      maxDays: o.deliveryRules[0]?.maxDays ?? 0,
      multiZone: o.deliveryRules.length > 1,
      prices: o.prices.map((p) => ({
        audience: p.audience,
        minQuantity: p.minQuantity,
        maxQuantity: p.maxQuantity,
        unitNet: p.unitNet.toString(),
        taxRate: p.taxRate.toString(),
        validFrom: p.validFrom.toISOString(),
        validUntil: p.validUntil?.toISOString() ?? null,
      })),
    })),
    page: query.page,
    hasNext: offers.length > 20,
    limits: {
      suppliers: suppliers.length === 100,
      zones: zones.length === 100,
      variants: variants.length === 50,
    },
  };
}
export async function mutateCommerce(input: unknown) {
  const actorId = await requirePlatformPermission("offers:manage");
  const command = commerceCommand.parse(input);
  try {
    return await getDb().$transaction(
      async (tx) => {
        let result: { id: string };
        if (command.kind === "supplier") {
          const duplicate = await tx.organization.findFirst({
            where: {
              deletedAt: null,
              countryCode: command.countryCode,
              legalName: { equals: command.legalName, mode: "insensitive" },
            },
            select: { id: true },
          });
          if (duplicate)
            throw new ImportValidationError(
              "Une organisation de ce nom existe déjà dans ce pays.",
            );
          result = await tx.organization.create({
            data: {
              legalName: command.legalName,
              countryCode: command.countryCode,
              registrationNumber: command.registrationNumber,
              supplier: { create: { status: "PENDING" } },
            },
            select: { id: true },
          });
        } else if (command.kind === "supplierStatus") {
          const changed = await tx.supplierProfile.updateMany({
            where: {
              organizationId: command.organizationId,
              status: command.expectedStatus,
              organization: { deletedAt: null },
            },
            data: {
              status: command.status,
              approvedAt: command.status === "APPROVED" ? new Date() : null,
            },
          });
          if (changed.count !== 1)
            throw new ImportConflictError(
              "Fournisseur modifié. Rechargez la liste.",
            );
          result = { id: command.organizationId };
        } else if (command.kind === "zone") {
          await tx.country.upsert({
            where: { code: command.countryCode },
            create: {
              code: command.countryCode,
              name: countries.find((c) => c.code === command.countryCode)!.name,
            },
            update: {},
          });
          const existing = await tx.city.findUnique({
            where: {
              countryCode_code: {
                countryCode: command.countryCode,
                code: command.cityCode,
              },
            },
          });
          if (
            existing &&
            (existing.name !== command.cityName || !existing.active)
          )
            throw new ImportValidationError(
              "Ce code ville existe avec un autre nom ou est inactif.",
            );
          const city =
            existing ??
            (await tx.city.create({
              data: {
                countryCode: command.countryCode,
                code: command.cityCode,
                name: command.cityName,
              },
            }));
          result = await tx.deliveryZone.create({
            data: {
              cityId: city.id,
              code: command.zoneCode,
              name: command.zoneName,
            },
            select: { id: true },
          });
        } else {
          const [supplier, variant, zone] = await Promise.all([
            tx.supplierProfile.findFirst({
              where: {
                organizationId: command.organizationId,
                organization: { deletedAt: null },
              },
              include: { organization: { select: { legalName: true } } },
            }),
            tx.productVariant.findFirst({
              where: { id: command.variantId, product: { deletedAt: null } },
              select: { id: true, product: { select: { name: true } } },
            }),
            tx.deliveryZone.findFirst({
              where: {
                id: command.zoneId,
                active: true,
                city: { active: true },
              },
              select: {
                id: true,
                cityId: true,
                city: { select: { name: true } },
              },
            }),
          ]);
          if (!supplier || !variant || !zone)
            throw new ImportValidationError(
              "Fournisseur, variante ou zone introuvable.",
            );
          if (
            supplier.organization.legalName.startsWith("DÉMO") !==
              variant.product.name.startsWith("DÉMO") ||
            zone.city.name.includes("DÉMO") !==
              variant.product.name.startsWith("DÉMO")
          )
            throw new ImportValidationError(
              "Les données DÉMO et réelles ne peuvent pas être mélangées.",
            );
          if (command.active && supplier.status !== "APPROVED")
            throw new ImportValidationError(
              "Approuvez le fournisseur avant d’activer son offre.",
            );
          const old = command.id
            ? await tx.supplierOffer.findFirst({
                where: { id: command.id, deletedAt: null },
                include,
              })
            : null;
          if (command.id && (!old || version(old) !== command.expectedVersion))
            throw new ImportConflictError(
              "Offre modifiée. Rechargez-la avant de réessayer.",
            );
          if (
            old &&
            (old.organizationId !== command.organizationId ||
              old.variantId !== command.variantId)
          )
            throw new ImportValidationError(
              "Le fournisseur et la variante d’une offre existante ne peuvent pas changer.",
            );
          if (old && old.deliveryRules.length > 1)
            throw new ImportValidationError(
              "Cette offre comporte plusieurs zones ; édition multi-zone non prise en charge ici.",
            );
          if (command.onHand < (old?.inventory?.reserved ?? 0))
            throw new ImportValidationError(
              "Le stock ne peut pas être inférieur aux quantités réservées.",
            );
          result = old
            ? await tx.supplierOffer.update({
                where: { id: old.id },
                data: {
                  supplierSku: command.supplierSku,
                  active: command.active,
                  accessories: command.accessories,
                },
                select: { id: true },
              })
            : await tx.supplierOffer.create({
                data: {
                  organizationId: command.organizationId,
                  variantId: command.variantId,
                  supplierSku: command.supplierSku,
                  active: command.active,
                  accessories: command.accessories,
                },
                select: { id: true },
              });
          await tx.supplierOfferPrice.deleteMany({
            where: { offerId: result.id },
          });
          await tx.supplierDeliveryRule.deleteMany({
            where: { offerId: result.id },
          });
          await tx.supplierOfferPrice.createMany({
            data: command.prices.map((p) => ({
              ...p,
              offerId: result.id,
              cityId: zone.cityId,
              currency: "XOF",
              validFrom: new Date(p.validFrom),
              validUntil: p.validUntil ? new Date(p.validUntil) : null,
            })),
          });
          await tx.supplierDeliveryRule.create({
            data: {
              offerId: result.id,
              zoneId: zone.id,
              active: true,
              currency: "XOF",
              fixedNet: command.fixedNet,
              perUnitNet: command.perUnitNet,
              taxRate: command.deliveryTaxRate,
              minDays: command.minDays,
              maxDays: command.maxDays,
            },
          });
          await tx.supplierInventory.upsert({
            where: { offerId: result.id },
            create: { offerId: result.id, onHand: command.onHand },
            update: { onHand: command.onHand },
          });
          await tx.priceHistory.create({
            data: {
              offerId: result.id,
              snapshot: json({ before: old, after: command, actorId }),
            },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId,
            action: `commerce.${command.kind}`,
            entityId: result.id,
            metadata: json(command),
          },
        });
        return result;
      },
      { isolationLevel: "Serializable", timeout: 30000 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(error.code)
    )
      throw new ImportConflictError(
        "Doublon ou modification concurrente. Rechargez puis vérifiez vos données.",
      );
    throw error;
  }
}
