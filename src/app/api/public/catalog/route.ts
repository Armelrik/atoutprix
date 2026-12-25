import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDb, databaseConfigured } from "@/lib/db";
import { apiError, privateHeaders } from "@/lib/http";
import { parseCriteria } from "@/features/comparison/criteria";
import { catalogSearch } from "@/features/catalog/search";
import { limitVisitor } from "@/lib/visitor-limit";
export async function GET(request: NextRequest) {
  try {
    const q = z
      .string()
      .trim()
      .max(120)
      .parse(request.nextUrl.searchParams.get("q") ?? "");
    // Produit déjà choisi (lien de comparaison) : lecture directe, hors recherche.
    const { produit, variante } = parseCriteria(request.nextUrl.searchParams);
    if (!databaseConfigured())
      return NextResponse.json(
        { products: [], configured: false },
        { headers: privateHeaders },
      );
    if (!(await limitVisitor("public:catalog", request.headers, 120)))
      return NextResponse.json(
        { error: "Trop de recherches" },
        { status: 429 },
      );
    const products = await getDb().product.findMany({
      where: {
        active: true,
        NOT: { name: { startsWith: "DÉMO" } },
        deletedAt: null,
        ...(produit ? { slug: produit } : {}),
        variants: {
          some: { active: true, ...(variante ? { id: variante } : {}) },
        },
        ...catalogSearch(q),
      },
      select: {
        id: true,
        name: true,
        slug: true,
        category: { select: { name: true } },
        variants: {
          where: { active: true },
          select: { id: true, label: true, unit: true, packSize: true },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: 50,
    });
    return NextResponse.json(
      { products, configured: true },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
