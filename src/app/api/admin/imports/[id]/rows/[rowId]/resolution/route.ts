import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/permissions";
import {
  apiError,
  privateHeaders,
  requireSameOrigin,
  readLimitedJson,
} from "@/lib/http";
import { resolutionRequestSchema } from "@/features/imports/catalog-schema";
import { resolveCatalogRow } from "@/server/services/catalog-imports";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; rowId: string }> },
) {
  try {
    requireSameOrigin(request);
    const actor = await requirePlatformPermission("imports:review");
    const params = await context.params;
    const id = z.uuid().parse(params.id);
    const input = resolutionRequestSchema.parse(await readLimitedJson(request));
    return NextResponse.json(
      await resolveCatalogRow(
        id,
        z.uuid().parse(params.rowId),
        input.expectedRevision,
        input.resolution,
        actor,
      ),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
