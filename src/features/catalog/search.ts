import type { Prisma } from "@/generated/prisma/client";

/** Chaque mot doit apparaître dans le titre ou la description publique, quel que soit l’ordre. */
export function catalogSearch(query: string): Prisma.ProductWhereInput {
  const terms = [...new Set(query.trim().split(/\s+/u).filter(Boolean))];
  if (!terms.length) return {};
  return {
    AND: terms.map((term) => ({
      OR: [
        { name: { contains: term, mode: "insensitive" } },
        { description: { contains: term, mode: "insensitive" } },
      ],
    })),
  };
}
