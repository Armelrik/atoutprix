"use client";
import Link from "next/link";
import { comparisonHref } from "@/features/comparison/criteria";
import { matchStatusLabels } from "@/features/purchase-requests/definitions";
import type { RequestDetail } from "./types";
export function RequestResults({
  detail,
  organizationId,
}: {
  detail: RequestDetail;
  organizationId: string;
}) {
  const run = detail.matchRun;
  if (!run)
    return (
      <p className="text-sm text-muted-foreground">
        Aucun rapprochement pour cette version. Enregistrez vos besoins puis
        lancez la recherche.
      </p>
    );
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-xl font-bold">Produits proposés</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Version {detail.viewedRevision + 1} · Recherche du{" "}
          {new Date(run.createdAt).toLocaleString("fr-FR")}. Ces résultats ne
          garantissent aucun prix ni disponibilité.
        </p>
      </div>
      {run.results.map((line) => (
        <div
          key={line.clientId}
          className="rounded-xl border border-border p-4"
        >
          <h3 className="mb-3 font-semibold">
            {
              detail.draft.items.find((item) => item.clientId === line.clientId)
                ?.label
            }
          </h3>
          <div className="space-y-3">
            {[...line.matches]
              .sort(
                (a, b) =>
                  ({
                    EXACT: 0,
                    EQUIVALENT_PROPOSE: 1,
                    INFORMATION_MANQUANTE: 2,
                    INCOMPATIBLE: 3,
                    NOT_FOUND: 4,
                  })[a.status] -
                  {
                    EXACT: 0,
                    EQUIVALENT_PROPOSE: 1,
                    INFORMATION_MANQUANTE: 2,
                    INCOMPATIBLE: 3,
                    NOT_FOUND: 4,
                  }[b.status],
              )
              .map((match, i) => (
                <article
                  key={`${match.variantId}-${i}`}
                  className={`rounded-lg border p-4 ${match.status === "EXACT" ? "border-teal-200 bg-teal-50" : match.status === "INCOMPATIBLE" ? "border-red-200 bg-red-50" : "border-border bg-background"}`}
                >
                  <p className="text-sm font-semibold">{match.name}</p>
                  <p className="my-2 text-sm font-medium">
                    {matchStatusLabels[match.status]}
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                    {match.reasons.map((reason, index) => (
                      <li key={index}>{reason}</li>
                    ))}
                  </ul>
                  {match.variantId && match.status !== "INCOMPATIBLE" && (
                    <Link
                      className="mt-3 inline-block text-sm font-semibold text-primary underline"
                      aria-label={`Comparer les offres : ${match.name}`}
                      href={comparisonHref({
                        variante: match.variantId,
                        quantite: detail.draft.items.find(
                          (item) => item.clientId === line.clientId,
                        )?.quantity,
                        entreprise: organizationId,
                      })}
                    >
                      Comparer les offres
                    </Link>
                  )}
                  {match.evidence.length > 0 && (
                    <details className="mt-3 text-xs">
                      <summary className="cursor-pointer">
                        Provenance des caractéristiques vérifiées
                      </summary>
                      <ul className="mt-2 space-y-1">
                        {match.evidence.map((e) => (
                          <li key={e.definitionId}>
                            {e.value} — {e.source} ·{" "}
                            {new Date(e.verifiedAt).toLocaleDateString("fr-FR")}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </article>
              ))}
          </div>
        </div>
      ))}
    </section>
  );
}
