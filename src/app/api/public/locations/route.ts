import { z } from "zod";
import { NextResponse } from "next/server";
import { getDb, databaseConfigured } from "@/lib/db";
import { apiError, privateHeaders } from "@/lib/http";
import { limitVisitor } from "@/lib/visitor-limit";
import { countrySchema } from "@/features/countries";
export async function GET(request: Request) {
  try {
    const demo =
      z
        .enum(["true", "false"])
        .optional()
        .parse(new URL(request.url).searchParams.get("demo") ?? undefined) ===
      "true";
    const country = countrySchema.parse(
      new URL(request.url).searchParams.get("country") ?? "ML",
    );
    if (!databaseConfigured())
      return NextResponse.json(
        { cities: [], configured: false },
        { headers: privateHeaders },
      );
    if (!(await limitVisitor("public:locations", request.headers, 120)))
      return NextResponse.json(
        { error: "Trop de recherches" },
        { status: 429 },
      );
    const cities = await getDb().city.findMany({
      where: {
        countryCode: country,
        ...(demo
          ? { code: { startsWith: "ATP-SEED-ML-" } }
          : { active: true, NOT: { name: { contains: "DÉMO" } } }),
      },
      select: {
        id: true,
        name: true,
        zones: {
          where: demo ? {} : { active: true },
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        },
      },
      orderBy: { name: "asc" },
      take: 200,
    });
    return NextResponse.json(
      { cities, demo, configured: true },
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
