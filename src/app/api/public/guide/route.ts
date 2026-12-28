import { NextRequest, NextResponse } from "next/server";
import { categorySlug, readCategory } from "@/features/comparison/criteria";
import { databaseConfigured } from "@/lib/db";
import { apiError, privateHeaders } from "@/lib/http";
import { limitVisitor } from "@/lib/visitor-limit";
import {
  listCategories,
  listCategoryItems,
} from "@/server/services/public-catalog";
/** Étapes de la recherche : les catégories, puis les références de l'une d'elles. */
export async function GET(request: NextRequest) {
  try {
    const category = categorySlug
      .optional()
      .parse(readCategory(request.nextUrl.searchParams));
    const configured = databaseConfigured();
    if (
      configured &&
      !(await limitVisitor("public:catalog", request.headers, 120))
    )
      return NextResponse.json(
        { error: "Trop de recherches. Réessayez dans une minute." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    return NextResponse.json(
      category
        ? { configured, ...(await listCategoryItems(category)) }
        : { configured, categories: await listCategories() },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
