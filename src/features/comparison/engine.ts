import Decimal from "decimal.js";
import type { ComparisonQuery } from "./schema";

// Ces objets sont internes au serveur. L'API n'en sérialise jamais une instance.
export interface ComparisonCandidate {
  publicToken: string;
  variantId: string;
  active: boolean;
  supplierApproved: boolean;
  stockAvailable: number;
  accessories: string[];
  /** Offre fictive, montrée faute d'offre réelle. */
  sample: boolean;
  prices: {
    cityId: string;
    audience: "PUBLIC" | "PROFESSIONAL";
    currency: string;
    minQuantity: number;
    maxQuantity: number | null;
    unitNet: string;
    taxRate: string;
    validFrom: Date;
    validUntil: Date | null;
  }[];
  delivery: {
    zoneId: string;
    cityId: string;
    active: boolean;
    currency: string;
    fixedNet: string;
    perUnitNet: string;
    taxRate: string;
    minDays: number;
    maxDays: number;
  }[];
}
export interface PublicComparisonOffer {
  token: string;
  label: string;
  currency: "XOF";
  quantity: number;
  unitNet: string;
  taxRate: string;
  merchandiseNet: string;
  merchandiseTax: string;
  deliveryNet: string;
  deliveryTax: string;
  totalTax: string;
  total: string;
  deliveryMinDays: number;
  deliveryMaxDays: number;
  lowestPrice: boolean;
  fastestDelivery: boolean;
  /** Inclus dans le prix ; vide : non précisé par le vendeur. */
  accessories: string[];
  /** Exemple fictif : à étiqueter, jamais réservable. */
  sample: boolean;
}
const money = (value: Decimal) =>
  value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
const validRate = (s: string) => {
  const d = new Decimal(s);
  return d.isFinite() && d.gte(0) && d.lte(1);
};
const validAmount = (s: string) => {
  const d = new Decimal(s);
  return d.isFinite() && d.gte(0);
};

/** XOF : arrondi demi-supérieur par sous-total HT/taxe ; total = somme des postes arrondis.
 * Le tarif professionnel n'est autorisé qu'après contrôle serveur du profil de l'organisation.
 * Aucune conversion monétaire et aucun coût inconnu assimilé à zéro.
 */
export function compareOffers(
  candidates: ComparisonCandidate[],
  query: ComparisonQuery,
  now = new Date(),
): PublicComparisonOffer[] {
  if (
    !Number.isSafeInteger(query.quantity) ||
    query.quantity < 1 ||
    query.quantity > 100_000
  )
    throw new Error("Quantité invalide");
  const results: Omit<
    PublicComparisonOffer,
    "label" | "lowestPrice" | "fastestDelivery"
  >[] = [];
  // Une offre réelle, même indisponible, suffit à écarter les exemples.
  const real = candidates.some(
    (o) =>
      !o.sample &&
      o.active &&
      o.supplierApproved &&
      o.variantId === query.variantId,
  );
  for (const offer of candidates) {
    if (real && offer.sample) continue;
    if (
      !offer.active ||
      !offer.supplierApproved ||
      offer.variantId !== query.variantId ||
      offer.stockAvailable < query.quantity
    )
      continue;
    const delivery = offer.delivery.find(
      (d) =>
        d.active &&
        d.cityId === query.cityId &&
        d.zoneId === query.zoneId &&
        d.currency === "XOF",
    );
    if (
      !delivery ||
      !validAmount(delivery.fixedNet) ||
      !validAmount(delivery.perUnitNet) ||
      !validRate(delivery.taxRate) ||
      delivery.minDays < 0 ||
      delivery.maxDays < delivery.minDays
    )
      continue;
    const prices = offer.prices.filter(
      (p) =>
        p.cityId === query.cityId &&
        p.currency === "XOF" &&
        (p.audience === "PUBLIC" || query.buyerType === "PROFESSIONAL") &&
        p.minQuantity <= query.quantity &&
        (p.maxQuantity === null || p.maxQuantity >= query.quantity) &&
        p.validFrom <= now &&
        (p.validUntil === null || p.validUntil > now) &&
        validAmount(p.unitNet) &&
        validRate(p.taxRate),
    );
    // Tous les paliers applicables sont évalués, y compris le tarif public pour un professionnel.
    const choices = prices
      .map((p) => {
        const merchandiseNet = money(
          new Decimal(p.unitNet).mul(query.quantity),
        );
        const merchandiseTax = money(merchandiseNet.mul(p.taxRate));
        const deliveryNet = money(
          new Decimal(delivery.fixedNet).add(
            new Decimal(delivery.perUnitNet).mul(query.quantity),
          ),
        );
        const deliveryTax = money(deliveryNet.mul(delivery.taxRate));
        const totalTax = merchandiseTax.add(deliveryTax);
        return {
          token: offer.publicToken,
          accessories: offer.accessories,
          sample: offer.sample,
          currency: "XOF" as const,
          quantity: query.quantity,
          unitNet: p.unitNet,
          taxRate: p.taxRate,
          merchandiseNet: merchandiseNet.toFixed(0),
          merchandiseTax: merchandiseTax.toFixed(0),
          deliveryNet: deliveryNet.toFixed(0),
          deliveryTax: deliveryTax.toFixed(0),
          totalTax: totalTax.toFixed(0),
          total: merchandiseNet.add(deliveryNet).add(totalTax).toFixed(0),
          deliveryMinDays: delivery.minDays,
          deliveryMaxDays: delivery.maxDays,
        };
      })
      .sort(
        (a, b) =>
          new Decimal(a.total).cmp(b.total) ||
          new Decimal(a.unitNet).cmp(b.unitNet),
      );
    if (choices[0]) results.push(choices[0]);
  }
  results.sort(
    (a, b) =>
      new Decimal(a.total).cmp(b.total) ||
      a.deliveryMaxDays - b.deliveryMaxDays ||
      a.token.localeCompare(b.token),
  );
  const fastest = Math.min(...results.map((o) => o.deliveryMaxDays));
  return results.map((o, i) => ({
    ...o,
    label: `Offre ${alphabetLabel(i)}`,
    lowestPrice: o.total === results[0].total,
    fastestDelivery: o.deliveryMaxDays === fastest,
  }));
}
function alphabetLabel(index: number): string {
  let label = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26))
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
  return label;
}
