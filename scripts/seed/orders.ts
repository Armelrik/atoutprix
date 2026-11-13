// Adaptateur proposé : utilise seulement les tables commandes de la proposition.
import { z } from "zod";
import { uid, type Plan } from "./plan";
import type { Sql } from "./store";
const draftSchema = z.object({
  id: z.uuid(),
  tag: z.string(),
  buyerOrganizationId: z.uuid(),
  offerId: z.uuid(),
  variantId: z.uuid(),
  cityId: z.uuid(),
  zoneId: z.uuid(),
  currency: z.literal("XOF"),
  quantity: z.number().int().positive(),
  merchandiseNet: z.number(),
  deliveryNet: z.number(),
  tax: z.number(),
  total: z.number(),
  createdAt: z.iso.datetime(),
});
export async function stageOrderDrafts(db: Sql, plan: Plan) {
  let created = 0,
    reused = 0;
  for (const value of plan.orderDrafts) {
    const draft = draftSchema.parse(value);
    const price = plan.tables.supplier_offer_prices.find(
      (p) =>
        p.offerId === draft.offerId &&
        p.cityId === draft.cityId &&
        p.audience === "PUBLIC" &&
        p.minQuantity === 1,
    );
    const delivery = plan.tables.supplier_delivery_rules.find(
      (p) => p.offerId === draft.offerId && p.zoneId === draft.zoneId,
    );
    const offer = plan.tables.supplier_offers.find(
      (p) => p.id === draft.offerId,
    );
    const variant = plan.tables.product_variants.find(
      (p) => p.id === draft.variantId,
    );
    const product = plan.tables.products.find(
      (p) => p.id === variant?.productId,
    );
    const member = plan.tables.organization_members.find(
      (p) => p.organizationId === draft.buyerOrganizationId,
    );
    if (!price || !delivery || !offer || !variant || !product || !member)
      throw new Error("Relations de commande incomplètes");
    const expectedTotal =
      Number(price.unitNet) * draft.quantity +
      Math.round(
        Number(price.unitNet) * draft.quantity * Number(price.taxRate),
      ) +
      Number(delivery.fixedNet) +
      Number(delivery.perUnitNet) * draft.quantity +
      Math.round(
        (Number(delivery.fixedNet) +
          Number(delivery.perUnitNet) * draft.quantity) *
          Number(delivery.taxRate),
      );
    if (expectedTotal !== draft.total)
      throw new Error("Montant du brouillon incohérent");
    const old = await db.query(
      'SELECT "seedTag",status,total FROM purchase_orders WHERE id=$1',
      [draft.id],
    );
    if (old.rows.length) {
      if (
        old.rows[0].seedTag !== plan.tag ||
        old.rows[0].status !== "DRAFT" ||
        Number(old.rows[0].total) !== draft.total
      )
        throw new Error("Commande existante modifiée");
      reused++;
      continue;
    }
    const sub = uid("supplier-order-" + draft.id),
      line = uid("order-line-" + draft.id);
    await db.query(
      'INSERT INTO purchase_orders (id,"userId","buyerOrganizationId","cityId","zoneId","idempotencyKey","seedTag",currency,total,"createdAt","expiresAt") VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
      [
        draft.id,
        member.userId,
        draft.buyerOrganizationId,
        draft.cityId,
        draft.zoneId,
        plan.tag + ":" + draft.id,
        plan.tag,
        "XOF",
        draft.total,
        draft.createdAt,
        "2027-11-13T12:00:00.000Z",
      ],
    );
    await db.query(
      'INSERT INTO supplier_orders (id,"orderId","organizationId",total) VALUES ($1,$2,$3,$4)',
      [sub, draft.id, offer.organizationId, draft.total],
    );
    await db.query(
      'INSERT INTO purchase_order_lines (id,"supplierOrderId","offerId","productName","variantLabel",unit,"packSize",quantity,"unitNet","taxRate","deliveryFixedNet","deliveryPerUnitNet","deliveryTaxRate","merchandiseNet","merchandiseTax","deliveryNet","deliveryTax",total) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)',
      [
        line,
        sub,
        draft.offerId,
        product.name,
        variant.label,
        variant.unit,
        variant.packSize,
        draft.quantity,
        price.unitNet,
        price.taxRate,
        delivery.fixedNet,
        delivery.perUnitNet,
        delivery.taxRate,
        draft.merchandiseNet,
        Math.round(draft.merchandiseNet * Number(price.taxRate)),
        draft.deliveryNet,
        Math.round(draft.deliveryNet * Number(delivery.taxRate)),
        draft.total,
      ],
    );
    created++;
  }
  return { created, reused };
}
