import Link from "next/link";
import { z } from "zod";
import { AccessError } from "@/lib/permissions";
import { getDossier } from "@/server/services/procurement/quotes";
import { coverageLabel, money } from "../../types";
import { PrintButton } from "./print-button";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Dossier de comparaison",
  robots: { index: false, follow: false },
};
// Vue imprimable d'un dossier figé (PDF via l'impression du navigateur).
export default async function DossierPage({
  params,
  searchParams,
}: {
  params: Promise<{ organizationId: string; comparisonId: string }>;
  searchParams: Promise<{ liste?: string }>;
}) {
  const { organizationId, comparisonId } = await params;
  const { liste } = await searchParams;
  let dossier: Awaited<ReturnType<typeof getDossier>>;
  try {
    dossier = await getDossier(
      organizationId,
      z.uuid().parse(liste),
      comparisonId,
    );
  } catch (e) {
    if (!(e instanceof AccessError) && !(e instanceof z.ZodError)) throw e;
    return (
      <main id="contenu" className="site-container py-12">
        <p role="alert">Dossier inaccessible.</p>
      </main>
    );
  }
  const { needs, result, selection, request } = dossier.snapshot;
  const label = new Map(needs.map((n) => [n.clientId, n.label]));
  return (
    <main id="contenu" className="site-container space-y-6 py-10 print:py-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          href={`/entreprise/${organizationId}/devis?liste=${liste}`}
          className="text-sm text-primary underline"
        >
          Retour aux devis
        </Link>
        <PrintButton />
      </div>
      <header>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary">
          Dossier de comparaison n° {dossier.number} — confidentiel
        </p>
        <h1 className="mt-2 text-3xl font-bold">{request.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Besoins version {request.revision} · figé le{" "}
          {new Date(dossier.createdAt).toLocaleString("fr-FR")} par{" "}
          {dossier.createdBy} · règles {dossier.rulesVersion} · empreinte{" "}
          <code className="break-all">{dossier.contentHash}</code>
        </p>
        <p className="mt-1 text-sm">
          {dossier.validatedAt
            ? `Validé le ${new Date(dossier.validatedAt).toLocaleString("fr-FR")} par ${dossier.validatedBy} : « ${dossier.validationNote} »`
            : "Non validé."}
        </p>
      </header>
      <section>
        <h2 className="text-xl font-semibold">Décision</h2>
        <p className="mt-2">
          {selection.quoteId
            ? `Offre retenue : ${result.quotes.find((q) => q.quoteId === selection.quoteId)?.supplierName}. `
            : "Aucune offre retenue. "}
          {selection.reason}
        </p>
        {result.partial && (
          <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
            Comparaison partielle : certains besoins n’ont pas d’offre
            comparable.
          </p>
        )}
      </section>
      <section>
        <h2 className="text-xl font-semibold">Besoins</h2>
        <ul className="mt-2 list-disc pl-6 text-sm">
          {needs.map((n) => (
            <li key={n.clientId}>
              {n.label} — {n.quantity} {n.unit}
              {n.packSize > 1 ? ` de ${n.packSize}` : ""}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Classement expliqué</h2>
        <table className="mt-2 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="p-2">Rang</th>
              <th className="p-2">Fournisseur déclaré</th>
              <th className="p-2">HT</th>
              <th className="p-2">Taxes</th>
              <th className="p-2">Livraison HT</th>
              <th className="p-2">Total TTC livré</th>
            </tr>
          </thead>
          <tbody>
            {result.quotes.map((q) => (
              <tr key={q.quoteId} className="border-b border-border align-top">
                <td className="p-2">
                  {q.rank ?? "hors classement"}
                  {q.tied ? " (ex æquo)" : ""}
                </td>
                <td className="p-2">
                  {q.supplierName}
                  {q.reference && ` · ${q.reference}`}
                  {q.reasons.length > 0 && (
                    <ul className="list-disc pl-4 text-xs">
                      {q.reasons.map((r, i) => (
                        <li key={i}>{r.message}</li>
                      ))}
                    </ul>
                  )}
                  <ul className="mt-1 text-xs text-muted-foreground">
                    {q.coverage.map((c) => (
                      <li key={c.needClientId}>
                        {label.get(c.needClientId)} : {coverageLabel[c.status]}{" "}
                        — {money(c.total ?? c.net, q.currency)}
                      </li>
                    ))}
                  </ul>
                </td>
                <td className="p-2">{money(q.net, q.currency)}</td>
                <td className="p-2">{money(q.tax, q.currency)}</td>
                <td className="p-2">{money(q.deliveryNet, q.currency)}</td>
                <td className="p-2 font-semibold">
                  {money(q.total, q.currency)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-muted-foreground">
          Règles : totaux TTC livrés en {result.currency}, arrondi au franc par
          ligne ; coût inconnu jamais compté comme nul ; livraison comptée une
          fois par devis ; devises étrangères non converties ; devis périmés à
          la date du dossier exclus du classement. Données issues de devis
          externes, sans commission Atoutprix.
        </p>
      </section>
    </main>
  );
}
