import "server-only";
import { catalogSearch } from "@/features/catalog/search";
import {
  describeFacets,
  displayName,
  facetsOf,
} from "@/features/catalog/guide";
import {
  buildTree,
  pathTo,
  withDescendants,
  type CategoryRow,
} from "@/features/catalog/taxonomy";
import { categorySlug } from "@/features/comparison/criteria";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { databaseConfigured, getDb } from "@/lib/db";
export async function browseCatalog(input: Record<string, unknown>) {
  const query = z
    .object({
      q: z.string().trim().max(120).default(""),
      page: z.coerce.number().int().min(1).max(10000).default(1),
      categorie: categorySlug.optional(),
    })
    .parse(input);
  if (!databaseConfigured())
    return { ...query, category: null, products: [], hasNext: false };
  // Une catégorie disparue est ignorée : l'ancien lien reste utilisable.
  const category = query.categorie ? await findCategory(query.categorie) : null;
  const products = await getDb().product.findMany({
    where: {
      active: true,
      NOT: { name: { startsWith: "DÉMO" } },
      deletedAt: null,
      variants: { some: { active: true } },
      ...catalogSearch(query.q),
      ...(category ? { categoryId: { in: category.ids } } : {}),
    },
    select: { ...sheetSelect, slug: true },
    // Les références récentes d'abord.
    orderBy: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
    skip: (query.page - 1) * 12,
    take: 13,
  });
  return {
    ...query,
    category,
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
    select: { ...sheetSelect, slug: true, categoryId: true },
  });
  if (!product) return null;
  const path = pathTo(await listCategoryRows(), product.categoryId);
  return {
    ...product,
    ...sheetSummary(product),
    path: path.map(({ slug, name }) => ({ slug, name })),
  };
}

export type CatalogCard = ReturnType<typeof sheetSummary> & {
  id: string;
  slug: string;
};
/** Même catégorie d'abord, puis les voisines qui se ressemblent le plus. */
export async function listSimilarProducts(
  product: Pick<CatalogCard, "id" | "specs"> & { categoryId: string },
  count = 3,
): Promise<CatalogCard[]> {
  if (!databaseConfigured()) return [];
  const rows = await listCategoryRows();
  // « Ordinateurs portables » s'élargit à « Ordinateurs », jamais au rayon.
  const path = pathTo(rows, product.categoryId);
  const branch = path[1]?.id ?? product.categoryId;
  const products = await getDb().product.findMany({
    where: {
      ...publicProduct,
      id: { not: product.id },
      categoryId: { in: withDescendants(rows, branch) },
    },
    select: { ...sheetSelect, slug: true, categoryId: true },
    // À égalité, les références récentes.
    orderBy: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
    take: CATEGORY_LIMIT,
  });
  const own = new Set(product.specs.map((s) => `${s.key}:${s.value}`));
  return products
    .map((p) => {
      const card = { id: p.id, slug: p.slug, ...sheetSummary(p) };
      const common = card.specs.filter((s) => own.has(`${s.key}:${s.value}`));
      return {
        card,
        same: Number(p.categoryId === product.categoryId),
        common: common.length,
      };
    })
    .sort((a, b) => b.same - a.same || b.common - a.common)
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
  category: { select: { name: true } },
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
  category: { name: string };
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
/** Ce qu'une carte du catalogue montre : titre court, catégorie, caractéristiques. */
const sheetSummary = (sheet: Sheet) => {
  const facets = toItems(sheet).map((item) => describeFacets(item.facets));
  return {
    title: displayName(sheet.name),
    categoryLabel: sheet.category.name,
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

export const listCategoryRows = (
  db: Prisma.TransactionClient = getDb(),
): Promise<CategoryRow[]> =>
  db.category.findMany({
    select: { id: true, name: true, slug: true, parentId: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });

/** Première étape : uniquement les catégories qui ont des produits publiés. */
export async function listCategories() {
  if (!databaseConfigured()) return [];
  const [rows, counts] = await Promise.all([
    listCategoryRows(),
    getDb().product.groupBy({
      by: ["categoryId"],
      where: publicProduct,
      _count: { _all: true },
    }),
  ]);
  return buildTree(
    rows,
    new Map(counts.map((c) => [c.categoryId, c._count._all])),
  );
}

async function findCategory(slug: string) {
  const rows = await listCategoryRows();
  const row = rows.find((r) => r.slug === slug);
  if (!row) return null;
  return {
    slug,
    path: pathTo(rows, row.id).map(({ slug, name }) => ({ slug, name })),
    ids: withDescendants(rows, row.id),
  };
}

const CATEGORY_LIMIT = 300;
/** Deuxième étape : les références d'une catégorie et leurs caractéristiques. */
export async function listCategoryItems(slug: string) {
  const category = databaseConfigured() ? await findCategory(slug) : null;
  if (!category) return { category: null, items: [], truncated: false };
  const products = await getDb().product.findMany({
    where: { ...publicProduct, categoryId: { in: category.ids } },
    select: sheetSelect,
    orderBy: [{ createdAt: "desc" }, { name: "asc" }, { id: "asc" }],
    take: CATEGORY_LIMIT + 1,
  });
  return {
    category: { slug, path: category.path.map((c) => c.name) },
    items: products.slice(0, CATEGORY_LIMIT).flatMap(toItems),
    truncated: products.length > CATEGORY_LIMIT,
  };
}
