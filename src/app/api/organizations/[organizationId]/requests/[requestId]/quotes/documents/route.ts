import { NextResponse } from "next/server";
import {
  apiError,
  limitSignedInUser,
  privateHeaders,
  readLimitedBody,
  requireSameOrigin,
} from "@/lib/http";
import {
  MAX_DOCUMENT_BYTES,
  uploadQuoteDocument,
} from "@/server/services/procurement/quotes";
export const maxDuration = 60;
type Context = {
  params: Promise<{ organizationId: string; requestId: string }>;
};
export async function POST(request: Request, context: Context) {
  try {
    requireSameOrigin(request);
    await limitSignedInUser("quotes:upload", 20);
    const { organizationId, requestId } = await context.params;
    const form = await new Response(
      new Uint8Array(
        await readLimitedBody(request, MAX_DOCUMENT_BYTES + 65536),
      ),
      {
        headers: { "Content-Type": request.headers.get("content-type") ?? "" },
      },
    ).formData();
    const file = form.get("file");
    if (!(file instanceof File))
      return NextResponse.json({ error: "Pièce requise" }, { status: 400 });
    return NextResponse.json(
      await uploadQuoteDocument(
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
