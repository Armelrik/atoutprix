import { limitVisitor } from "@/lib/visitor-limit";
import { databaseConfigured } from "@/lib/db";
import { MAX_BYTES, extractReports, summarize } from "@/lib/csp-report";

// Rapports de violation CSP (report-uri et API Reporting), journalisés en JSON
// dans les logs Vercel. Voir src/lib/csp-report.ts pour les données conservées.
export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return new Response(null, { status: 413 });
  if (
    databaseConfigured() &&
    !(await limitVisitor("public:csp-report", request.headers, 60))
  )
    return new Response(null, { status: 429 });
  const body = await request.text();
  if (body.length > MAX_BYTES) return new Response(null, { status: 413 });
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  for (const report of extractReports(payload))
    console.warn(
      JSON.stringify({
        event: "atoutprix.csp_violation",
        ...summarize(report),
        at: new Date().toISOString(),
      }),
    );
  return new Response(null, { status: 204 });
}
