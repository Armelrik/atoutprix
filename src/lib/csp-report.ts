/**
 * Lecture minimale des rapports de violation CSP. On ne garde que la directive
 * et l'origine/chemin des URL : jamais les paramètres, ni l'extrait de script,
 * qui peuvent contenir des jetons ou des données personnelles.
 */
export const MAX_BYTES = 16_384;
type Report = Record<string, unknown>;

const text = (value: unknown) =>
  typeof value === "string" ? value.slice(0, 200) : undefined;

function safeUrl(value: unknown) {
  const raw = text(value);
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    return url.protocol.startsWith("http")
      ? url.origin + url.pathname
      : url.protocol;
  } catch {
    // « inline », « eval », « self »… : mots-clés sans URL.
    return raw.replace(/[?#].*$/, "");
  }
}

export function summarize(report: Report) {
  return {
    directive: text(
      report["effectiveDirective"] ??
        report["effective-directive"] ??
        report["violated-directive"],
    ),
    blocked: safeUrl(report["blockedURL"] ?? report["blocked-uri"]),
    document: safeUrl(report["documentURL"] ?? report["document-uri"]),
    disposition: text(report["disposition"]),
  };
}

export function extractReports(payload: unknown): Report[] {
  const isObject = (v: unknown): v is Report =>
    typeof v === "object" && v !== null && !Array.isArray(v);
  // API Reporting : tableau de { type, body }.
  if (Array.isArray(payload))
    return payload
      .filter((r) => isObject(r) && r.type === "csp-violation")
      .map((r) => (r as Report).body)
      .filter(isObject)
      .slice(0, 20);
  // Ancien format report-uri : { "csp-report": { … } }.
  if (isObject(payload) && isObject(payload["csp-report"]))
    return [payload["csp-report"]];
  return [];
}
