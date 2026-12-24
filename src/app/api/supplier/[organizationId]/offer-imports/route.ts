import { handleOfferImport } from "@/server/http/offer-import";
import { requireActiveSupplier } from "@/server/services/supplier-portal";
export const maxDuration = 120;
// L'organisation vient de l'URL vérifiée ; celle du formulaire est ignorée.
export async function POST(
  request: Request,
  { params }: { params: Promise<{ organizationId: string }> },
) {
  const { organizationId } = await params;
  return handleOfferImport(request, async () => ({
    actorId: (
      await requireActiveSupplier(organizationId, "supplier:catalog:manage")
    ).userId,
    organizationId,
  }));
}
