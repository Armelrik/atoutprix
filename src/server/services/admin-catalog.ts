import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { requirePlatformPermission } from "@/lib/permissions";

export async function listAdminCatalog(input: Record<string, unknown>) {
  await requirePlatformPermission("imports:review");
  const query = z
    .object({
      q: z.string().trim().max(120).default(""),
      page: z.coerce.number().int().min(1).max(100000).default(1),
    })
    .parse(input);
  const rows = await getDb().productVariant.findMany({
    where: {
      product: { deletedAt: null },
      ...(query.q
        ? {
            OR: [
              { sku: { contains: query.q, mode: "insensitive" as const } },
              { label: { contains: query.q, mode: "insensitive" as const } },
              {
                product: {
                  name: { contains: query.q, mode: "insensitive" as const },
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      sku: true,
      label: true,
      unit: true,
      packSize: true,
      active: true,
      product: {
        select: {
          name: true,
          active: true,
          category: { select: { name: true } },
        },
      },
    },
    orderBy: [{ product: { name: "asc" } }, { id: "asc" }],
    skip: (query.page - 1) * 20,
    take: 21,
  });
  return { rows: rows.slice(0, 20), hasNext: rows.length > 20, ...query };
}
