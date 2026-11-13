import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePlatformPermission } from "@/lib/permissions";
import {
  apiError,
  privateHeaders,
  requireSameOrigin,
  readLimitedJson,
} from "@/lib/http";
import { publicationSchema } from "@/features/imports/catalog-schema";
import { applyCatalogImport } from "@/server/services/catalog-imports";
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    requireSameOrigin(request);
    const actor = await requirePlatformPermission("catalog:publish");
    const params = await context.params;
    const id = z.uuid().parse(params.id);
    const input = publicationSchema.parse(await readLimitedJson(request));
    return NextResponse.json(
      await applyCatalogImport(id, input.expectedRevision, actor),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
