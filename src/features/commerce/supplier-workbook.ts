import { OFFER_COLUMNS } from "./offer-import-format";

// Classeur rempli par un fournisseur (public/modeles/atoutprix-modele-fournisseur.xlsx) :
// chaque produit est croisé avec chaque ville livrée pour donner les lignes de
// l'import des offres. Rien n'est supposé : une valeur obligatoire absente bloque.
export const PRODUCT_SHEET = "Produits";
export const DELIVERY_SHEET = "Livraison";
export type SheetCell = string | number | boolean | Date | null | undefined;

const productHeaders = {
  sku: "Votre référence *",
  name: "Produit *",
  stock: "Stock disponible *",
  net: "Prix unitaire HT (F CFA) *",
  tax: "TVA *",
  pro: "Prix HT réservé aux entreprises",
  tierQuantity: "Prix dégressif : à partir de (quantité)",
  tierNet: "Prix dégressif : prix HT unitaire",
  until: "Prix valables jusqu’au",
  accessories: "Accessoires inclus dans le prix",
  variant: "Référence Atoutprix (réservé)",
};
const deliveryHeaders = {
  city: "Ville",
  served: "Livrez-vous ici ? *",
  fixed: "Frais fixes par commande HT (F CFA) *",
  perUnit: "Frais HT par article (F CFA)",
  min: "Délai minimum (jours) *",
  max: "Délai maximum (jours) *",
};

const text = (cell: SheetCell) =>
  cell instanceof Date
    ? cell.toISOString().slice(0, 10)
    : String(cell ?? "").trim();

function table<K extends string>(
  rows: SheetCell[][],
  headers: Record<K, string>,
  sheet: string,
  optional: NoInfer<K>[] = [],
) {
  const keys = Object.keys(headers) as K[];
  const top = rows.findIndex((row) =>
    row.some((cell) => text(cell) === headers[keys[0]]),
  );
  const at = keys.map((key) =>
    top < 0 ? -1 : rows[top].findIndex((cell) => text(cell) === headers[key]),
  );
  const missing = keys.filter((key, i) => at[i] < 0 && !optional.includes(key));
  if (missing.length)
    throw Error(
      `Onglet « ${sheet} » : colonnes introuvables (${missing.map((k) => headers[k]).join(", ")}). Repartez du modèle.`,
    );
  return rows.slice(top + 1).map((row, i) => ({
    line: top + i + 2,
    ...(Object.fromEntries(keys.map((k, j) => [k, text(row[at[j]])])) as Record<
      K,
      string
    >),
  }));
}

/** Lignes d'import, en-tête comprise. Lève une erreur qui liste tout ce qui manque. */
export function supplierOfferRows(
  productRows: SheetCell[][],
  deliveryRows: SheetCell[][],
): string[][] {
  const problems: string[] = [];
  const require = (
    sheet: string,
    line: number,
    values: Record<string, string>,
  ) => {
    const empty = Object.keys(values).filter((label) => !values[label]);
    if (empty.length)
      problems.push(`${sheet}, ligne ${line} : ${empty.join(", ")} à remplir.`);
  };
  const products = table(
    productRows,
    productHeaders,
    PRODUCT_SHEET,
    // Absente des modèles déjà envoyés.
    ["accessories"],
  ).filter((p) => p.sku !== "EXEMPLE" && (p.sku || p.name || p.net || p.stock));
  const cities = table(deliveryRows, deliveryHeaders, DELIVERY_SHEET).filter(
    (d) => {
      if (d.city === "EXEMPLE" || /^non$/i.test(d.served)) return false;
      const filled = d.fixed || d.perUnit || d.min || d.max;
      if (!d.served && filled)
        problems.push(
          `${DELIVERY_SHEET}, ligne ${d.line} : indiquez oui ou non pour ${d.city}.`,
        );
      return Boolean(d.served);
    },
  );
  if (!products.length) problems.push("Aucun produit rempli.");
  if (!cities.length) problems.push("Aucune ville livrée.");
  for (const p of products)
    require(PRODUCT_SHEET, p.line, {
      "votre référence": p.sku,
      "stock disponible": p.stock,
      "prix unitaire HT": p.net,
      TVA: p.tax,
      "référence Atoutprix (à compléter par Atoutprix)": p.variant,
    });
  for (const d of cities)
    require(DELIVERY_SHEET, d.line, {
      "frais fixes": d.fixed,
      "délai minimum": d.min,
      "délai maximum": d.max,
    });
  if (problems.length)
    throw Error(
      problems.slice(0, 10).join(" ") +
        (problems.length > 10 ? ` Et ${problems.length - 10} autres.` : ""),
    );
  return [
    OFFER_COLUMNS.map((c) => c.key),
    ...products.flatMap((p) =>
      cities.map((d) => {
        const row: Record<(typeof OFFER_COLUMNS)[number]["key"], string> = {
          sku_fournisseur: p.sku,
          sku_variante: p.variant,
          ville: d.city,
          zone: "",
          stock: p.stock,
          prix_public_ht: p.net,
          prix_pro_ht: p.pro,
          quantite_palier: p.tierQuantity,
          prix_palier_ht: p.tierNet,
          tva: p.tax,
          livraison_fixe_ht: d.fixed,
          livraison_unite_ht: d.perUnit,
          delai_min: d.min,
          delai_max: d.max,
          valide_jusqu_au: p.until,
          actif: "",
          accessoires: p.accessories,
        };
        return OFFER_COLUMNS.map((c) => row[c.key]);
      }),
    ),
  ];
}
