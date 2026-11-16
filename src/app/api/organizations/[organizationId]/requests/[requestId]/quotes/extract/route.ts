import { NextResponse } from "next/server";
import {
  apiError,
  limitSignedInUser,
  privateHeaders,
  readLimitedBody,
  requireSameOrigin,
} from "@/lib/http";
import { extractQuoteFile } from "@/server/services/procurement/quotes";
type Context = {
  params: Promise<{ organizationId: string; requestId: string }>;
};
// Extraction CSV d'un devis : renvoie des lignes à vérifier, n'enregistre rien.
export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    await limitSignedInUser("quotes:extract", 20);
    const { organizationId, requestId } = await context.params;
    const form = await new Response(
      new Uint8Array(await readLimitedBody(request, 1024 * 1024 + 65536)),
      {
        headers: { "Content-Type": request.headers.get("content-type") ?? "" },
      },
    ).formData();
    const file = form.get("file");
    if (!(file instanceof File))
      return NextResponse.json(
        { error: "Fichier CSV requis" },
        { status: 400 },
      );
    return NextResponse.json(
      await extractQuoteFile(
        organizationId,
        requestId,
        Buffer.from(await file.arrayBuffer()),
        file.name,
      ),
      { headers: privateHeaders },
    );
  } catch (e) {
    return apiError(e);
  }
}
