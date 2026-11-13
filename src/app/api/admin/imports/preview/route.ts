import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/permissions";
import { apiError, privateHeaders, requireSameOrigin } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { previewImport } from "@/server/services/imports";
import { MAX_FILE_BYTES } from "@/features/imports/analyze";
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requirePlatformPermission("imports:review");
    if (!(await rateLimit(`imports:${actor}`, 10)))
      return NextResponse.json(
        { error: "Limite d’analyses atteinte" },
        { status: 429 },
      );
    // Lecture bornée avant parsing multipart, même sans Content-Length.
    const reader = request.body?.getReader();
    if (!reader)
      return NextResponse.json({ error: "Fichier manquant" }, { status: 400 });
    const parts: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_FILE_BYTES + 65536) {
        await reader.cancel();
        return NextResponse.json(
          { error: "Fichier trop volumineux" },
          { status: 413 },
        );
      }
      parts.push(value);
    }
    const form = await new Response(Buffer.concat(parts), {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
    const file = form.get("file");
    if (!(file instanceof File))
      return NextResponse.json(
        { error: "Fichier CSV requis" },
        { status: 400 },
      );
    return NextResponse.json(
      await previewImport(
        Buffer.from(await file.arrayBuffer()),
        file.name,
        actor,
      ),
      { headers: privateHeaders },
    );
  } catch (error) {
    return apiError(error);
  }
}
