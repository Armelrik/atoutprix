import { apiError } from "@/lib/http";
import { readQuoteDocument } from "@/server/services/procurement/quotes";
type Context = {
  params: Promise<{
    organizationId: string;
    requestId: string;
    documentId: string;
  }>;
};
// Téléchargement privé : toujours en pièce jointe, jamais interprété par le navigateur.
export async function GET(_request: Request, context: Context) {
  try {
    const { organizationId, requestId, documentId } = await context.params;
    const doc = await readQuoteDocument(organizationId, requestId, documentId);
    return new Response(new Uint8Array(doc.body), {
      headers: {
        "Content-Type": doc.contentType,
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "sandbox; default-src 'none'",
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
