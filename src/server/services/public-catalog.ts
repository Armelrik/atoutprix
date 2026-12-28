import "server-only";
import { catalogSearch } from "@/features/catalog/search";
import {
  describeFacets,
  displayName,
  facetsOf,
  familyKeys,
  familyOf,
  getFamily,
  type FamilyKey,
} from "@/features/catalog/guide";
import { z } from "zod";
import { databaseConfigured, getDb } from "@/lib/db";
export async function browseCatalog(input: Record<string, unknown>) {
  const query = z
    .object({
      q: z.string().trim().max(120).default(""),
      page: z.coerce.number().int().min(1).max(10000).default(1),
      famille: z.enum(familyKeys).optional(),
    })
    .parse(input);
  if (!databaseConfigured()) return { ...query, products: [], hasNext: false };
  const products = await getDb().product.findMany({
    where: {
      active: true,
      NOT: { name: { startsWith: "DÉMO" } },
      deletedAt: null,
      variants: { some: { active: true } },
      ...catalogSearch(query.q),
      ...(query.famille ? { id: { in: await familyIds(query.famille) } } : {}),
    },
    select: { ...sheetSelect, slug: true },
    // Les références récentes d'abord.
    orderBy: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
    skip: (query.page - 1) * 12,
    take: 13,
  });
  return {
    ...query,
    products: products.slice(0, 12).map((product) => ({
      id: product.id,
      slug: product.slug,
      ...sheetSummary(product),
    })),
    hasNext: products.length > 12,
  };
}

const publicProduct = {
  active: true,
  deletedAt: null,
  NOT: { name: { startsWith: "DÉMO" } },
  variants: { some: { active: true } },
} as const;

/** Fiche produit publique : jamais de prix ni d'identité fournisseur ici. */
export async function getPublicProduct(slug: string) {
  if (!databaseConfigured() || slug.length > 200) return null;
  const product = await getDb().product.findFirst({
    where: { slug, ...publicProduct },
    select: {
      ...sheetSelect,
      slug: true,
      category: { select: { name: true } },
    },
  });
  return product && { ...product, ...sheetSummary(product) };
}

export type CatalogCard = ReturnType<typeof sheetSummary> & {
  id: string;
  slug: string;
};
/** Même type de produit, le plus de caractéristiques communes d'abord. */
export async function listSimilarProducts(
  product: Pick<CatalogCard, "id" | "family" | "specs">,
  count = 3,
): Promise<CatalogCard[]> {
  if (!databaseConfigured()) return [];
  const ids = (await familyIds(product.family))
    .filter((id) => id !== product.id)
    .slice(0, FAMILY_LIMIT);
  if (!ids.length) return [];
  const products = await getDb().product.findMany({
    where: { ...publicProduct, id: { in: ids } },
    select: { ...sheetSelect, slug: true },
    // À égalité, les références récentes.
    orderBy: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
  });
  const own = new Set(product.specs.map((s) => `${s.key}:${s.value}`));
  return products
    .map((p) => {
      const card = { id: p.id, slug: p.slug, ...sheetSummary(p) };
      const common = card.specs.filter((s) => own.has(`${s.key}:${s.value}`));
      return { card, common: common.length };
    })
    .sort((a, b) => b.common - a.common)
    .slice(0, count)
    .map(({ card }) => card);
}

export async function listPublicProductSlugs() {
  if (!databaseConfigured()) return [];
  return getDb().product.findMany({
    where: publicProduct,
    select: { slug: true, createdAt: true },
    orderBy: { slug: "asc" },
    take: 5000,
  });
}

/** Champs lus pour les caractéristiques ; la description n'est pas renvoyée. */
export const sheetSelect = {
  id: true,
  name: true,
  description: true,
  brand: { select: { name: true } },
  variants: {
    where: { active: true },
    select: {
      id: true,
      label: true,
      unit: true,
      packSize: true,
      verifiedAttributes: {
        select: {
          value: true,
          definition: { select: { key: true, unit: true } },
        },
      },
    },
    orderBy: { label: "asc" },
  },
} as const;
type Sheet = {
  name: string;
  description: string | null;
  brand: { name: string } | null;
  variants: {
    id: string;
    label: string;
    unit: string;
    packSize: number;
    verifiedAttributes: {
      value: string;
      definition: { key: string; unit: string | null };
    }[];
  }[];
};
/** Ce qu'une carte du catalogue montre : titre court, famille, caractéristiques. */
const sheetSummary = (sheet: Sheet) => {
  const facets = toItems(sheet).map((item) => describeFacets(item.facets));
  const family = familyOf(sheet.name);
  return {
    title: displayName(sheet.name),
    family,
    familyLabel: getFamily(family).label,
    // Des variantes différentes ne se résument pas en une seule liste.
    specs: (facets[0] ?? []).filter(({ key, value }) =>
      facets.every((f) => f.some((x) => x.key === key && x.value === value)),
    ),
  };
};
export const toItems = (sheet: Sheet) =>
  sheet.variants.map(({ verifiedAttributes, ...variant }) => ({
    ...variant,
    name: displayName(sheet.name),
    facets: facetsOf({
      ...sheet,
      verified: verifiedAttributes.map((v) => ({
        value: v.value,
        ...v.definition,
      })),
    }),
  }));

/** Première étape : uniquement les familles qui ont des produits publiés. */
export async function listFamilies() {
  if (!databaseConfigured()) return [];
  const products = await getDb().product.findMany({
    where: publicProduct,
    select: { name: true },
    take: 5000,
  });
  const counts = new Map<FamilyKey, number>();
  for (const { name } of products) {
    const key = familyOf(name);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return familyKeys.flatMap((key) => {
    const count = counts.get(key);
    return count ? [{ key, label: getFamily(key).label, count }] : [];
  });
}

const FAMILY_LIMIT = 300;
/** Deuxième étape : les références d'une famille et leurs caractéristiques. */
async function familyIds(key: FamilyKey) {
  const { terms } = getFamily(key);
  const names = await getDb().product.findMany({
    where: {
      ...publicProduct,
      ...(terms
        ? {
            OR: terms.map((term) => ({
              name: { contains: term, mode: "insensitive" as const },
            })),
          }
        : {}),
    },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    take: 5000,
  });
  return names.filter((p) => familyOf(p.name) === key).map((p) => p.id);
}
export async function listFamilyItems(key: FamilyKey) {
  if (!databaseConfigured()) return { items: [], truncated: false };
  const ids = await familyIds(key);
  const products = await getDb().product.findMany({
    where: { ...publicProduct, id: { in: ids.slice(0, FAMILY_LIMIT) } },
    select: sheetSelect,
    orderBy: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
  });
  return {
    items: products.flatMap(toItems),
    truncated: ids.length > FAMILY_LIMIT,
  };
}
