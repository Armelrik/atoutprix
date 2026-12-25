import "server-only";
import { catalogSearch } from "@/features/catalog/search";
import {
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
    },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      category: { select: { name: true } },
    },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    skip: (query.page - 1) * 12,
    take: 13,
  });
  return {
    ...query,
    products: products.slice(0, 12),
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
  return getDb().product.findFirst({
    where: { slug, ...publicProduct },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      createdAt: true,
      category: { select: { name: true } },
      brand: { select: { name: true } },
      variants: {
        where: { active: true },
        select: { id: true, label: true, unit: true, packSize: true },
        orderBy: { label: "asc" },
      },
    },
  });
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
export const toItems = (sheet: Sheet) =>
  sheet.variants.map(({ verifiedAttributes, ...variant }) => ({
    ...variant,
    name: sheet.name,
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
export async function listFamilyItems(key: FamilyKey) {
  if (!databaseConfigured()) return { items: [], truncated: false };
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
  const ids = names.filter((p) => familyOf(p.name) === key).map((p) => p.id);
  const products = await getDb().product.findMany({
    where: { ...publicProduct, id: { in: ids.slice(0, FAMILY_LIMIT) } },
    select: sheetSelect,
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return {
    items: products.flatMap(toItems),
    truncated: ids.length > FAMILY_LIMIT,
  };
}
