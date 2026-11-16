import "server-only";
import { getDb } from "@/lib/db";
import { requirePlatformPermission } from "@/lib/permissions";
import {
  importSourceKey,
  putPrivateObject,
  storageConfigured,
} from "@/lib/storage";
import { Prisma } from "@/generated/prisma/client";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
import {
  OFFER_IMPORT_VERSION,
  parseOfferCsv,
  planOfferImport,
  type OfferImportContext,
  type ParsedOfferCsv,
} from "@/features/commerce/offer-import";

type Tx = Prisma.TransactionClient;
const json = (value: unknown) =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

async function loadContext(
  tx: Tx,
  organizationId: string,
  parsed: ParsedOfferCsv,
  now: Date,
): Promise<OfferImportContext> {
  const org = await tx.organization.findFirst({
    where: { id: organizationId, deletedAt: null },
    select: {
      id: true,
      legalName: true,
      countryCode: true,
      supplier: { select: { status: true } },
    },
  });
  if (!org?.supplier)
    throw new ImportValidationError("Fournisseur introuvable.");
  const skus = [...new Set(parsed.rows.map((r) => r.variantSku))];
  const supplierSkus = [...new Set(parsed.rows.map((r) => r.supplierSku))];
  const [variants, cities, offers] = await Promise.all([
    tx.productVariant.findMany({
      where: { sku: { in: skus }, product: { deletedAt: null } },
      select: {
        id: true,
        sku: true,
        active: true,
        product: { select: { name: true, active: true } },
      },
    }),
    tx.city.findMany({
      where: { countryCode: org.countryCode, active: true },
      select: {
        id: true,
        code: true,
        name: true,
        zones: {
          where: { active: true },
          select: { id: true, code: true, name: true },
        },
      },
    }),
    tx.supplierOffer.findMany({
      where: { organizationId, supplierSku: { in: supplierSkus } },
      select: {
        id: true,
        supplierSku: true,
        variantId: true,
        active: true,
        deletedAt: true,
        inventory: { select: { onHand: true, reserved: true } },
        prices: {
          where: {
            audience: "PUBLIC",
            minQuantity: 1,
            validFrom: { lte: now },
            OR: [{ validUntil: null }, { validUntil: { gt: now } }],
          },
          select: { cityId: true, unitNet: true },
        },
      },
    }),
  ]);
  return {
    supplier: {
      id: org.id,
      legalName: org.legalName,
      countryCode: org.countryCode,
      status: org.supplier.status,
    },
    variants: variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      active: v.active,
      productName: v.product.name,
      productActive: v.product.active,
    })),
    cities,
    offers: offers.map((o) => ({
      id: o.id,
      supplierSku: o.supplierSku,
      variantId: o.variantId,
      active: o.active,
      deleted: o.deletedAt !== null,
      reserved: o.inventory?.reserved ?? 0,
      onHand: o.inventory?.onHand ?? 0,
      publicNet: Object.fromEntries(
        o.prices.map((p) => [p.cityId, p.unitNet.toString()]),
      ),
    })),
  };
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Analyse sans écriture : diagnostics ligne à ligne et différences prévues. */
export async function previewOfferImport(
  buffer: Buffer,
  fileName: string,
  organizationId: string,
) {
  await requirePlatformPermission("offers:manage");
  if (!uuid.test(organizationId))
    throw new ImportValidationError("Fournisseur requis.");
  const parsed = parseOfferCsv(buffer, fileName);
  const db = getDb();
  const context = await db.$transaction(
    (tx) => loadContext(tx, organizationId, parsed, new Date()),
    { isolationLevel: "RepeatableRead" },
  );
  return {
    sha256: parsed.sha256,
    encoding: parsed.encoding,
    supplier: {
      name: context.supplier.legalName,
      status: context.supplier.status,
    },
    ...planOfferImport(parsed, context),
  };
}

/**
 * Publication tout ou rien. Le fichier est ré-analysé dans la transaction et
 * doit être exactement celui prévisualisé (empreinte SHA-256).
 */
export async function applyOfferImport(
  buffer: Buffer,
  fileName: string,
  organizationId: string,
  expectedSha256: string,
) {
  const actorId = await requirePlatformPermission("offers:manage");
  return writeOfferImport(
    actorId,
    buffer,
    fileName,
    organizationId,
    expectedSha256,
  );
}

/**
 * Écriture sans contrôle de session : réservée aux appelants qui ont déjà
 * vérifié l'acteur (route ci-dessus, scripts de recette avec compte vérifié).
 */
export async function writeOfferImport(
  actorId: string,
  buffer: Buffer,
  fileName: string,
  organizationId: string,
  expectedSha256: string,
) {
  if (!uuid.test(organizationId))
    throw new ImportValidationError("Fournisseur requis.");
  const parsed = parseOfferCsv(buffer, fileName);
  if (parsed.sha256 !== expectedSha256)
    throw new ImportConflictError(
      "Le fichier diffère de celui prévisualisé. Relancez l'aperçu.",
    );
  if (storageConfigured())
    await putPrivateObject(importSourceKey(parsed.sha256), buffer, "text/csv");
  try {
    return await getDb().$transaction(
      async (tx) => {
        // Un seul import à la fois par fournisseur.
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(20261117, hashtext(${organizationId}))`;
        const now = new Date();
        const plan = planOfferImport(
          parsed,
          await loadContext(tx, organizationId, parsed, now),
        );
        if (plan.summary.blocked)
          throw new ImportValidationError(
            `Import bloqué : ${plan.issues.length} problème(s), dont « ${plan.issues[0].message} ». Relancez l'aperçu.`,
          );
        for (const offer of plan.offers) {
          const id = offer.existingId
            ? (
                await tx.supplierOffer.update({
                  where: { id: offer.existingId },
                  data: { active: offer.active },
                  select: { id: true },
                })
              ).id
            : (
                await tx.supplierOffer.create({
                  data: {
                    organizationId,
                    variantId: offer.variantId,
                    supplierSku: offer.supplierSku,
                    active: offer.active,
                  },
                  select: { id: true },
                })
              ).id;
          const cityIds = offer.cities.map((c) => c.cityId);
          const before = await tx.supplierOfferPrice.findMany({
            where: { offerId: id, cityId: { in: cityIds } },
            orderBy: { id: "asc" },
          });
          await tx.supplierOfferPrice.deleteMany({
            where: { offerId: id, cityId: { in: cityIds } },
          });
          await tx.supplierOfferPrice.createMany({
            data: offer.cities.flatMap((c) =>
              c.prices.map((p) => ({
                offerId: id,
                cityId: c.cityId,
                audience: p.audience,
                minQuantity: p.minQuantity,
                unitNet: p.unitNet,
                taxRate: p.taxRate,
                currency: "XOF",
                validFrom: now,
                validUntil: p.validUntil ? new Date(p.validUntil) : null,
              })),
            ),
          });
          for (const z of offer.zones) {
            const rule = {
              active: true,
              currency: "XOF",
              fixedNet: z.fixedNet,
              perUnitNet: z.perUnitNet,
              taxRate: z.taxRate,
              minDays: z.minDays,
              maxDays: z.maxDays,
            };
            await tx.supplierDeliveryRule.upsert({
              where: { offerId_zoneId: { offerId: id, zoneId: z.zoneId } },
              create: { offerId: id, zoneId: z.zoneId, ...rule },
              update: rule,
            });
          }
          await tx.supplierInventory.upsert({
            where: { offerId: id },
            create: { offerId: id, onHand: offer.onHand },
            update: { onHand: offer.onHand },
          });
          await tx.priceHistory.create({
            data: {
              offerId: id,
              snapshot: json({
                source: OFFER_IMPORT_VERSION,
                sha256: parsed.sha256,
                actorId,
                before,
                after: offer,
              }),
            },
          });
        }
        await tx.auditLog.create({
          data: {
            actorId,
            action: "commerce.offer-import",
            entityId: organizationId,
            metadata: json({
              version: OFFER_IMPORT_VERSION,
              fileName: fileName.slice(0, 200),
              sha256: parsed.sha256,
              summary: plan.summary,
              supplierSkus: plan.offers.map((o) => o.supplierSku),
            }),
          },
        });
        return {
          sha256: parsed.sha256,
          summary: plan.summary,
          warnings: plan.warnings,
        };
      },
      { isolationLevel: "Serializable", timeout: 60000 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(error.code)
    )
      throw new ImportConflictError(
        "Modification concurrente des offres. Relancez l'aperçu.",
      );
    throw error;
  }
}
