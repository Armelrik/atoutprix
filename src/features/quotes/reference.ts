import Decimal from "decimal.js";
import type { ComparisonResult } from "./compare";

/**
 * Repères de prix historiques (bulletins INSTAT 2021, TTC détail) pour les
 * besoins rattachés à une variante du catalogue.
 *
 * Indicatif uniquement : jamais un prix actuel, jamais une preuve d'économie,
 * hors dossier figé et hors classement. Livraison exclue (le bulletin donne
 * un prix de détail en magasin).
 */
export interface ReferencePrice {
  needClientId: string;
  city: string;
  year: number;
  currency: string;
  unit: string | null;
  minimum: string;
  mean: string;
  maximum: string;
  validated: boolean;
  alerts: string[];
}

export type ReferencePosition = "BELOW" | "WITHIN" | "ABOVE";
export interface ReferenceBenchmark {
  quoteId: string;
  needClientId: string;
  city: string;
  /** Prix unitaire TTC hors livraison du devis, arrondi au franc. */
  unitGross: string;
  position: ReferencePosition;
  /** Écart signé à la borne dépassée, en % arrondi à l'unité ; null dans la fourchette. */
  gapPercent: number | null;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .toLowerCase()
    .replace(/s$/, "");

export function benchmarkQuotes(
  comparison: ComparisonResult,
  needUnits: Map<string, string>,
  references: ReferencePrice[],
): ReferenceBenchmark[] {
  const out: ReferenceBenchmark[] = [];
  for (const quote of comparison.quotes) {
    if (quote.currency !== comparison.currency) continue;
    for (const c of quote.coverage) {
      if (
        c.net === null ||
        c.tax === null ||
        c.quotedUnits <= 0 ||
        c.status === "MISSING" ||
        c.status === "UNIT"
      )
        continue;
      const unitGross = new Decimal(c.net)
        .add(c.tax)
        .div(c.quotedUnits)
        .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
      for (const ref of references) {
        if (ref.needClientId !== c.needClientId) continue;
        if (ref.currency !== quote.currency) continue;
        const needUnit = needUnits.get(c.needClientId);
        // Unité du bulletin absente ou différente : pas de comparaison implicite.
        if (!ref.unit || !needUnit || fold(ref.unit) !== fold(needUnit))
          continue;
        const min = new Decimal(ref.minimum);
        const max = new Decimal(ref.maximum);
        const position: ReferencePosition = unitGross.lt(min)
          ? "BELOW"
          : unitGross.gt(max)
            ? "ABOVE"
            : "WITHIN";
        const bound = position === "BELOW" ? min : max;
        out.push({
          quoteId: quote.quoteId,
          needClientId: c.needClientId,
          city: ref.city,
          unitGross: unitGross.toFixed(0),
          position,
          gapPercent:
            position === "WITHIN" || bound.isZero()
              ? null
              : unitGross
                  .sub(bound)
                  .div(bound)
                  .mul(100)
                  .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
                  .toNumber(),
        });
      }
    }
  }
  return out;
}
