import "server-only";
import { NextResponse } from "next/server";
import {
  apiError,
  privateHeaders,
  readLimitedBody,
  requireSameOrigin,
} from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";
import { MAX_FILE_BYTES } from "@/features/imports/analyze";
import {
  analyzeOfferImport,
  writeOfferImport,
} from "@/server/services/offer-imports";

/**
 * Formulaire multipart : file, mode (preview | apply), sha256, et
 * organizationId pour l'administration. `authorize` contrôle l'accès avant
 * toute lecture du fichier ; il impose l'organisation d'un fournisseur.
 */
export async function handleOfferImport(
  request: Request,
  authorize: () => Promise<{ actorId: string; organizationId?: string }>,
) {
  try {
    requireSameOrigin(request);
    const access = await authorize();
    if (!(await rateLimit(`offer-imports:${access.actorId}`, 20)))
      return NextResponse.json(
        { error: "Limite d’imports atteinte, réessayez dans une minute" },
        { status: 429 },
      );
    const body = await readLimitedBody(request, MAX_FILE_BYTES + 65536);
    const form = await new Response(new Uint8Array(body), {
      headers: { "Content-Type": request.headers.get("content-type") ?? "" },
    }).formData();
    const file = form.get("file");
    const organizationId =
      access.organizationId ?? String(form.get("organizationId") ?? "");
    if (!(file instanceof File))
      return NextResponse.json(
        { error: "Fichier CSV requis" },
        { status: 400 },
      );
    const buffer = Buffer.from(await file.arrayBuffer());
    const result =
      form.get("mode") === "apply"
        ? await writeOfferImport(
            access.actorId,
            buffer,
            file.name,
            organizationId,
            String(form.get("sha256") ?? ""),
          )
        : await analyzeOfferImport(buffer, file.name, organizationId);
    return NextResponse.json(result, { headers: privateHeaders });
  } catch (error) {
    return apiError(error);
  }
}
