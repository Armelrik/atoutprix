import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/permissions";
import {
  apiError,
  privateHeaders,
  requireSameOrigin,
  readLimitedJson,
} from "@/lib/http";
import { mappingRequestSchema } from "@/features/imports/catalog-schema";
import { saveCatalogMapping } from "@/server/services/catalog-imports";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireSameOrigin(request);
    const actor = await requirePlatformPermission("imports:review");
    const params = await context.params;
    const id = z.uuid().parse(params.id);
    const input = mappingRequestSchema.parse(await readLimitedJson(request));
    return NextResponse.json(
      await saveCatalogMapping(
        id,
        input.expectedRevision,
        input.mapping,
        actor,
      ),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
