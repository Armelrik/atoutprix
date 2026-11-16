import { NextResponse } from "next/server";
import { requirePlatformPermission } from "@/lib/permissions";
import {
  apiError,
  privateHeaders,
  readLimitedBody,
  requireSameOrigin,
} from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_FILE_BYTES } from "@/features/imports/analyze";
import {
  applyOfferImport,
  previewOfferImport,
} from "@/server/services/offer-imports";
export const maxDuration = 120;
// Formulaire multipart : file, organizationId, mode (preview | apply), sha256.
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requirePlatformPermission("offers:manage");
    if (!(await rateLimit(`offer-imports:${actor}`, 20)))
      return NextResponse.json(
        { error: "Limite d’imports atteinte, réessayez dans une minute" },
        { status: 429 },
      );
    const body = await readLimitedBody(request, MAX_FILE_BYTES + 65536);
    const form = await new Response(new Uint8Array(body), {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
    const file = form.get("file");
    const organizationId = String(form.get("organizationId") ?? "");
    const mode = form.get("mode");
    if (!(file instanceof File))
      return NextResponse.json(
        { error: "Fichier CSV requis" },
        { status: 400 },
      );
    const buffer = Buffer.from(await file.arrayBuffer());
    const result =
      mode === "apply"
        ? await applyOfferImport(
            buffer,
            file.name,
            organizationId,
            String(form.get("sha256") ?? ""),
          )
        : await previewOfferImport(buffer, file.name, organizationId);
    return NextResponse.json(result, { headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
