import { z } from "zod";

// Critères du parcours unique de comparaison, portés par l'adresse de
// /comparaison. Toutes les pages y mènent avec `comparisonHref`.
/** Slug d'une catégorie du catalogue. */
export const categorySlug = z
  .string()
  .max(140)
  .regex(/^[a-z0-9-]+$/);
/** `famille` est l'ancien nom du critère : les liens déjà partagés l'utilisent. */
export const readCategory = (params: URLSearchParams) =>
  params.get("categorie") ?? params.get("famille") ?? undefined;
const fields = {
  /** Recherche libre. */
  q: z.string().trim().min(1).max(120),
  /** Première étape de la recherche guidée. */
  categorie: categorySlug,
  /** Fiche produit (slug) : la variante reste à choisir s'il y en a plusieurs. */
  produit: z.string().min(1).max(200),
  variante: z.uuid(),
  ville: z.uuid(),
  zone: z.uuid(),
  quantite: z.coerce.number().int().min(1).max(100_000),
  /** Entreprise dont les tarifs professionnels sont demandés. */
  entreprise: z.uuid(),
};
const keys = Object.keys(fields) as (keyof typeof fields)[];
export type ComparisonCriteria = {
  [K in keyof typeof fields]?: z.infer<(typeof fields)[K]>;
};

/** Une valeur absente ou invalide est ignorée : un lien abîmé reste utilisable. */
export function parseCriteria(params: URLSearchParams): ComparisonCriteria {
  return Object.fromEntries(
    keys.flatMap((key) => {
      const parsed = fields[key].safeParse(
        key === "categorie"
          ? readCategory(params)
          : (params.get(key) ?? undefined),
      );
      return parsed.success ? [[key, parsed.data]] : [];
    }),
  );
}

export function criteriaQuery(criteria: ComparisonCriteria) {
  const params = new URLSearchParams();
  for (const key of keys) {
    const value = criteria[key];
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  return params.toString();
}

export function comparisonHref(criteria: ComparisonCriteria = {}) {
  const query = criteriaQuery(criteria);
  return query ? `/comparaison?${query}` : "/comparaison";
}
