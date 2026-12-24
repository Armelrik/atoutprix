import { NextRequest, NextResponse } from "next/server";
import { comparisonQuerySchema } from "@/features/comparison/schema";
import { getComparison } from "@/server/services/comparison";
import { apiError, privateHeaders } from "@/lib/http";
import { databaseConfigured } from "@/lib/db";
import { limitVisitor } from "@/lib/visitor-limit";
export const runtime = "nodejs";
export async function GET(request: NextRequest) {
  try {
    const query = comparisonQuerySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams),
    );
    if (!databaseConfigured())
      return NextResponse.json(
        { error: "Le catalogue n’est pas encore connecté." },
        { status: 503 },
      );
    // Compteur par visiteur, partagé entre instances.
    if (!(await limitVisitor("public:comparison", request.headers, 120)))
      return NextResponse.json(
        { error: "Trop de recherches. Réessayez dans une minute." },
        { status: 429, headers: { "Retry-After": "60" } },
      );
    const offers = await getComparison(query);
    return NextResponse.json(
      { demo: query.demo, currency: "XOF", quantity: query.quantity, offers },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
