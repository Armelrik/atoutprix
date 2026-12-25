import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { familyKeys } from "@/features/catalog/guide";
import { databaseConfigured } from "@/lib/db";
import { apiError, privateHeaders } from "@/lib/http";
import { limitVisitor } from "@/lib/visitor-limit";
import {
  listFamilies,
  listFamilyItems,
} from "@/server/services/public-catalog";
/** Étapes de la recherche : les familles, puis les références d'une famille. */
export async function GET(request: NextRequest) {
  try {
    const family = z
      .enum(familyKeys)
      .optional()
      .parse(request.nextUrl.searchParams.get("famille") ?? undefined);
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
      family
        ? { configured, ...(await listFamilyItems(family)) }
        : { configured, families: await listFamilies() },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
