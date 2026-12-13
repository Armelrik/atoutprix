import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, databaseConfigured } from "@/lib/db";
import { apiError, privateHeaders } from "@/lib/http";
import { catalogSearch } from "@/features/catalog/search";
import { rateLimit } from "@/lib/rate-limit";
export async function GET(request: NextRequest) {
  try {
    const demo =
      z
        .enum(["true", "false"])
        .optional()
        .parse(request.nextUrl.searchParams.get("demo") ?? undefined) ===
      "true";
    const q = z
      .string()
      .trim()
      .max(120)
      .parse(request.nextUrl.searchParams.get("q") ?? "");
    // Présélection depuis une fiche produit : la seule fiche portant cette variante.
    const variantId = z
      .uuid()
      .optional()
      .parse(request.nextUrl.searchParams.get("variantId") ?? undefined);
    if (!databaseConfigured())
      return NextResponse.json(
        { products: [], configured: false },
        { headers: privateHeaders },
      );
    if (!(await rateLimit("public:catalog", 300)))
      return NextResponse.json(
        { error: "Trop de recherches" },
        { status: 429 },
      );
    const products = await getDb().product.findMany({
      where: {
        ...(demo
          ? {
              name: { startsWith: "DÉMO" },
              slug: { startsWith: "atp-seed-ml-" },
            }
          : { active: true, NOT: { name: { startsWith: "DÉMO" } } }),
        deletedAt: null,
        variants: {
          some: {
            ...(demo ? {} : { active: true }),
            ...(variantId ? { id: variantId } : {}),
          },
        },
        ...(variantId ? {} : catalogSearch(q)),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        category: { select: { name: true } },
        variants: {
          where: demo ? {} : { active: true },
          select: { id: true, label: true, unit: true, packSize: true },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 50,
    });
    return NextResponse.json(
      { products, demo, configured: true },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
