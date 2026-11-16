import "server-only";
import { catalogSearch } from "@/features/catalog/search";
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
