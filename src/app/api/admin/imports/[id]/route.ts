import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/permissions";
import { apiError, privateHeaders } from "@/lib/http";
import { getImportPreview } from "@/server/services/imports";
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePlatformPermission("imports:review");
    const id = z.uuid().parse((await context.params).id);
    const batch = await getImportPreview(
      id,
      z.coerce
        .number()
        .int()
        .min(1)
        .max(500)
        .parse(new URL(request.url).searchParams.get("page") ?? 1),
    );
    return NextResponse.json(batch ?? { error: "Lot introuvable" }, {
      status: batch ? 200 : 404,
      headers: privateHeaders,
    });
  } catch (error) {
    return apiError(error);
  }
}
