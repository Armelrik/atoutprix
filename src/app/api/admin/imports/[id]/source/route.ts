import { z } from "zod";
import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/permissions";
import { apiError, privateHeaders } from "@/lib/http";
import { getDb } from "@/lib/db";
import {
  importSourceKey,
  readPrivateObject,
  storageConfigured,
} from "@/lib/storage";
export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requirePlatformPermission("imports:review");
    const id = z.uuid().parse((await context.params).id);
    if (!storageConfigured())
      return NextResponse.json(
        { error: "Stockage non configuré" },
        { status: 503, headers: privateHeaders },
      );
    const batch = await getDb().importBatch.findUnique({
      where: { id },
      select: { sha256: true },
    });
    const bytes = batch
      ? await readPrivateObject(importSourceKey(batch.sha256))
      : null;
    if (!bytes)
      return NextResponse.json(
        { error: "Source archivée introuvable" },
        { status: 404, headers: privateHeaders },
      );
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...privateHeaders,
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="source-${id}.csv"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
