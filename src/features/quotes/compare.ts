import Decimal from "decimal.js";

/**
 * Comparaison de devis externes à périmètre identique (phase 3).
 *
 * Principes (functional-specifications §5) :
 * - un coût inconnu n'est jamais zéro : le total devient inconnu ;
 * - devise différente, taxe ou livraison inconnue, couverture partielle ou
 *   excédentaire, unité incompatible, devis périmé : l'offre reste affichée
 *   avec ses raisons mais sort du classement global ;
 * - la livraison d'un devis est comptée une seule fois, puis répartie au
 *   prorata pour l'affichage par besoin (somme exacte, sans duplication) ;
 * - les lignes non associées à un besoin sont exclues des totaux et listées ;
 * - égalité de totaux : même rang, signalée, jamais départagée arbitrairement.
 *
 * Arrondi XOF : au franc, demi vers le haut, par ligne HT puis par taxe de
 * ligne, comme le moteur du comparateur public.
 */
export const QUOTE_RULES_VERSION = "quotes-compare-v1";

export interface NeedInput {
  clientId: string;
  label: string;
  quantity: number;
  unit: string;
  packSize: number;
}
export interface QuoteLineInput {
  id: string;
  label: string;
  quantity: number;
  unit: string;
  packSize: number;
  unitNet: string | null;
  taxRate: string | null;
  needClientId: string | null;
}
export interface QuoteInput {
  id: string;
  supplierName: string;
  reference: string;
  issuedAt: string; // AAAA-MM-JJ
  validUntil: string | null;
  currency: string;
  deliveryNet: string | null;
  deliveryTaxRate: string | null;
  warrantyMonths: number | null;
  leadDays: number | null;
  items: QuoteLineInput[];
}

export type ReasonCode =
  | "CURRENCY"
  | "EXPIRED"
  | "UNKNOWN_PRICE"
  | "UNKNOWN_TAX"
  | "UNKNOWN_DELIVERY"
  | "MISSING_NEED"
  | "PARTIAL"
  | "EXCESS"
  | "UNIT"
  | "NO_LINES";
export interface Reason {
  code: ReasonCode;
  message: string;
  needClientId?: string;
}

export interface NeedCoverage {
  needClientId: string;
  status: "COMPLETE" | "PARTIAL" | "EXCESS" | "MISSING" | "UNIT";
  quotedUnits: number;
  neededUnits: number;
  net: string | null;
  tax: string | null;
  deliveryShare: string | null;
  total: string | null;
  lineIds: string[];
}
export interface QuoteResult {
  quoteId: string;
  supplierName: string;
  reference: string;
  currency: string;
  validUntil: string | null;
  warrantyMonths: number | null;
  leadDays: number | null;
  comparable: boolean;
  rank: number | null;
  tied: boolean;
  net: string | null;
  tax: string | null;
  deliveryNet: string | null;
  deliveryTax: string | null;
  total: string | null;
  coverage: NeedCoverage[];
  excludedLines: { id: string; label: string; reason: string }[];
  reasons: Reason[];
  warnings: string[];
}
export interface ComparisonResult {
  rulesVersion: string;
  asOf: string;
  currency: string;
  quotes: QuoteResult[];
  /** Besoins couverts intégralement par au moins un devis comparable. */
  uncoveredNeeds: string[];
  partial: boolean;
  bestQuoteIds: string[];
}

const xof = (d: Decimal) => d.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/s$/, "");

export function compareQuotes(
  needs: NeedInput[],
  quotes: QuoteInput[],
  asOf: Date,
  currency = "XOF",
): ComparisonResult {
  const today = asOf.toISOString().slice(0, 10);
  const needIds = new Set(needs.map((n) => n.clientId));
  const results: QuoteResult[] = quotes.map((quote) => {
    const reasons: Reason[] = [];
    const warnings: string[] = [];
    if (quote.currency !== currency)
      reasons.push({
        code: "CURRENCY",
        message: `Devise ${quote.currency} sans conversion approuvée (référence ${currency}).`,
      });
    if (quote.validUntil && quote.validUntil < today)
      reasons.push({
        code: "EXPIRED",
        message: `Devis périmé depuis le ${quote.validUntil}.`,
      });
    if (!quote.validUntil) warnings.push("Durée de validité non précisée.");

    const excludedLines = quote.items
      .filter((l) => !l.needClientId || !needIds.has(l.needClientId))
      .map((l) => ({
        id: l.id,
        label: l.label,
        reason: l.needClientId
          ? "Besoin absent de la version comparée"
          : "Ligne non associée à un besoin",
      }));
    if (excludedLines.length)
      warnings.push(
        `${excludedLines.length} ligne(s) hors périmètre exclue(s) des totaux.`,
      );

    let netKnown = true;
    let taxKnown = true;
    let net = new Decimal(0);
    let tax = new Decimal(0);
    const coverage: NeedCoverage[] = needs.map((need) => {
      const lines = quote.items.filter((l) => l.needClientId === need.clientId);
      const neededUnits = need.quantity * need.packSize;
      const quotedUnits = lines.reduce(
        (s, l) => s + l.quantity * l.packSize,
        0,
      );
      let priceUnknown = false;
      let taxUnknown = false;
      let netSum = new Decimal(0);
      let taxSum = new Decimal(0);
      for (const l of lines) {
        if (l.unitNet === null) {
          priceUnknown = true;
          continue;
        }
        const n = xof(new Decimal(l.unitNet).mul(l.quantity));
        netSum = netSum.add(n);
        if (l.taxRate === null) taxUnknown = true;
        else taxSum = taxSum.add(xof(n.mul(l.taxRate)));
      }
      const lineNet = priceUnknown ? null : netSum;
      const lineTax = priceUnknown || taxUnknown ? null : taxSum;
      const unitMismatch = lines.some((l) => fold(l.unit) !== fold(need.unit));
      const status: NeedCoverage["status"] = !lines.length
        ? "MISSING"
        : unitMismatch
          ? "UNIT"
          : quotedUnits < neededUnits
            ? "PARTIAL"
            : quotedUnits > neededUnits
              ? "EXCESS"
              : "COMPLETE";
      if (status === "MISSING")
        reasons.push({
          code: "MISSING_NEED",
          message: `« ${need.label} » n'est pas chiffré.`,
          needClientId: need.clientId,
        });
      else if (status === "UNIT")
        reasons.push({
          code: "UNIT",
          message: `« ${need.label} » : unité du devis différente de « ${need.unit} ».`,
          needClientId: need.clientId,
        });
      else if (status === "PARTIAL")
        reasons.push({
          code: "PARTIAL",
          message: `« ${need.label} » : ${quotedUnits} unité(s) chiffrée(s) sur ${neededUnits}.`,
          needClientId: need.clientId,
        });
      else if (status === "EXCESS")
        reasons.push({
          code: "EXCESS",
          message: `« ${need.label} » : ${quotedUnits} unité(s) chiffrée(s) pour ${neededUnits} demandée(s), conditionnement à vérifier.`,
          needClientId: need.clientId,
        });
      if (lines.length && lineNet === null) {
        netKnown = false;
        reasons.push({
          code: "UNKNOWN_PRICE",
          message: `« ${need.label} » : prix unitaire inconnu.`,
          needClientId: need.clientId,
        });
      } else if (lines.length && lineTax === null) {
        taxKnown = false;
        reasons.push({
          code: "UNKNOWN_TAX",
          message: `« ${need.label} » : taxe non précisée.`,
          needClientId: need.clientId,
        });
      }
      if (lineNet) net = net.add(lineNet);
      if (lineTax) tax = tax.add(lineTax);
      return {
        needClientId: need.clientId,
        status,
        quotedUnits,
        neededUnits,
        net: lines.length && lineNet ? lineNet.toFixed(0) : null,
        tax: lines.length && lineTax ? lineTax.toFixed(0) : null,
        deliveryShare: null,
        total: null,
        lineIds: lines.map((l) => l.id),
      };
    });
    if (!coverage.some((c) => c.lineIds.length))
      reasons.push({
        code: "NO_LINES",
        message: "Aucune ligne associée aux besoins.",
      });

    // Livraison : une seule fois par devis.
    let deliveryNet: Decimal | null = null;
    let deliveryTax: Decimal | null = null;
    if (quote.deliveryNet === null)
      reasons.push({
        code: "UNKNOWN_DELIVERY",
        message:
          "Frais de livraison non précisés (0 doit être saisi explicitement).",
      });
    else {
      deliveryNet = xof(new Decimal(quote.deliveryNet));
      if (deliveryNet.isZero()) deliveryTax = new Decimal(0);
      else if (quote.deliveryTaxRate === null)
        reasons.push({
          code: "UNKNOWN_TAX",
          message: "Taxe sur la livraison non précisée.",
        });
      else deliveryTax = xof(deliveryNet.mul(quote.deliveryTaxRate));
    }

    const known =
      netKnown && taxKnown && deliveryNet !== null && deliveryTax !== null;
    const total = known
      ? net.add(tax).add(deliveryNet!).add(deliveryTax!)
      : null;

    // Répartition de la livraison au prorata du HT des besoins chiffrés.
    if (known && deliveryNet && deliveryTax) {
      const base = coverage.filter((c) => c.net !== null && c.lineIds.length);
      const sum = base.reduce((s, c) => s.add(c.net!), new Decimal(0));
      let restNet = deliveryNet;
      let restTax = deliveryTax;
      base.forEach((c, i) => {
        const last = i === base.length - 1;
        const share = sum.isZero()
          ? new Decimal(1).div(base.length)
          : new Decimal(c.net!).div(sum);
        const n = last ? restNet : xof(deliveryNet.mul(share));
        const t = last ? restTax : xof(deliveryTax.mul(share));
        restNet = restNet.sub(n);
        restTax = restTax.sub(t);
        c.deliveryShare = n.add(t).toFixed(0);
        c.total = new Decimal(c.net!).add(c.tax!).add(n).add(t).toFixed(0);
      });
    }

    const blocking = reasons.length > 0;
    return {
      quoteId: quote.id,
      supplierName: quote.supplierName,
      reference: quote.reference,
      currency: quote.currency,
      validUntil: quote.validUntil,
      warrantyMonths: quote.warrantyMonths,
      leadDays: quote.leadDays,
      comparable: !blocking && total !== null,
      rank: null,
      tied: false,
      net: netKnown ? net.toFixed(0) : null,
      tax: netKnown && taxKnown ? tax.toFixed(0) : null,
      deliveryNet: deliveryNet?.toFixed(0) ?? null,
      deliveryTax: deliveryTax?.toFixed(0) ?? null,
      total: total?.toFixed(0) ?? null,
      coverage,
      excludedLines,
      reasons,
      warnings,
    };
  });

  // Classement des seuls devis comparables, ex aequo au même rang.
  const ranked = results
    .filter((r) => r.comparable)
    .sort((a, b) => new Decimal(a.total!).cmp(b.total!));
  ranked.forEach((r, i) => {
    const previous = ranked[i - 1];
    r.rank =
      previous && new Decimal(previous.total!).eq(r.total!)
        ? previous.rank
        : i + 1;
  });
  for (const r of ranked)
    r.tied = ranked.some((o) => o !== r && o.rank === r.rank);
  const order = (r: QuoteResult) => (r.rank === null ? Infinity : r.rank);
  results.sort((a, b) => order(a) - order(b));

  const uncoveredNeeds = needs
    .filter(
      (n) =>
        !results.some(
          (r) =>
            r.comparable &&
            r.coverage.some(
              (c) => c.needClientId === n.clientId && c.status === "COMPLETE",
            ),
        ),
    )
    .map((n) => n.clientId);
  return {
    rulesVersion: QUOTE_RULES_VERSION,
    asOf: asOf.toISOString(),
    currency,
    quotes: results,
    uncoveredNeeds,
    partial: ranked.length === 0 || uncoveredNeeds.length > 0,
    bestQuoteIds: ranked.filter((r) => r.rank === 1).map((r) => r.quoteId),
  };
}
