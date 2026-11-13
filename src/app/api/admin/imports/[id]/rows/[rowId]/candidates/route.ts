import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/permissions";
import { apiError, privateHeaders } from "@/lib/http";
import { findCatalogCandidates } from "@/server/services/catalog-imports";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; rowId: string }> },
) {
  try {
    await requirePlatformPermission("imports:review");
    const params = await context.params;
    const q = z
      .string()
      .trim()
      .max(120)
      .optional()
      .parse(new URL(request.url).searchParams.get("q") ?? undefined);
    return NextResponse.json(
      await findCatalogCandidates(
        z.uuid().parse(params.id),
        z.uuid().parse(params.rowId),
        q,
      ),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
