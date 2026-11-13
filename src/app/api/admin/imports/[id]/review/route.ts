import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/permissions";
import {
  apiError,
  privateHeaders,
  requireSameOrigin,
  readLimitedJson,
} from "@/lib/http";
import { reviewImport, reviewSchema } from "@/server/services/imports";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireSameOrigin(request);
    const actor = await requirePlatformPermission("imports:review");
    const id = z.uuid().parse((await context.params).id);
    const result = await reviewImport(
      id,
      reviewSchema.parse(await readLimitedJson(request, 8192)),
      actor,
    );
    return NextResponse.json(result, { headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
