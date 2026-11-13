import "server-only";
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
      ...(query.q
        ? { name: { contains: query.q, mode: "insensitive" as const } }
        : {}),
    },
    select: {
      id: true,
      name: true,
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
