import { apiError } from "@/lib/http";
import { exportDossierCsv } from "@/server/services/procurement/quotes";
type Context = {
  params: Promise<{
    organizationId: string;
    requestId: string;
    comparisonId: string;
  }>;
};
// Export CSV d'un dossier figé : permission vérifiée et auditée à chaque appel.
export async function GET(_request: Request, context: Context) {
  try {
    const { organizationId, requestId, comparisonId } = await context.params;
    const csv = await exportDossierCsv(organizationId, requestId, comparisonId);
    return new Response(csv.body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${csv.fileName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
