"use client";
import { useEffect, useState } from "react";
import type { QuoteInputData } from "@/features/quotes/schema";
import {
  buttonStyle,
  inputStyle,
  needsApi,
  type RequestList,
} from "../besoins/types";
import { coverageLabel, money, positionLabel, type Workspace } from "./types";

type Line = QuoteInputData["items"][number];
type Editor = {
  quoteId?: string;
  expectedRevision?: number;
  quote: QuoteInputData;
};
const today = () => new Date().toISOString().slice(0, 10);
const emptyLine = (): Line => ({
  label: "",
  quantity: 1,
  unit: "unité",
  packSize: 1,
  unitNet: null,
  taxRate: "0.18",
  needClientId: null,
});
const emptyQuote = (): QuoteInputData => ({
  supplierName: "",
  reference: "",
  issuedAt: today(),
  validUntil: null,
  currency: "XOF",
  deliveryNet: "0",
  deliveryTaxRate: "0.18",
  warrantyMonths: null,
  leadDays: null,
  conditions: "",
  documentId: null,
  source: "MANUAL",
  items: [emptyLine()],
});
const outline =
  "rounded-lg border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50";

async function upload<T>(path: string, file: File): Promise<T> {
  const form = new FormData();
  form.set("file", file);
  const response = await fetch(path, { method: "POST", body: form });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Envoi impossible");
  return data;
}

export function QuotesPanel({
  organizationId,
  initialRequestId,
}: {
  organizationId: string;
  initialRequestId?: string;
}) {
  const requestsBase = `/api/organizations/${organizationId}/requests`;
  const [lists, setLists] = useState<RequestList | null>(null);
  const [requestId, setRequestId] = useState(initialRequestId ?? "");
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [version, setVersion] = useState(0);
  const base = `${requestsBase}/${requestId}/quotes`;

  useEffect(() => {
    const controller = new AbortController();
    needsApi<RequestList>(requestsBase, undefined, controller.signal)
      .then(setLists)
      .catch((e) => !controller.signal.aborted && setError(e.message));
    return () => controller.abort();
  }, [requestsBase]);
  useEffect(() => {
    if (!requestId) return;
    const controller = new AbortController();
    needsApi<Workspace>(base, undefined, controller.signal)
      .then(setWorkspace)
      .catch((e) => !controller.signal.aborted && setError(e.message));
    return () => controller.abort();
  }, [base, requestId, version]);

  async function run(work: () => Promise<string | void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const message = await work();
      if (message) setNotice(message);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action impossible");
    } finally {
      setBusy(false);
    }
  }
  const command = (body: unknown) => needsApi(base, body);
  const needLabel = new Map(workspace?.needs.map((n) => [n.clientId, n.label]));
  const setQuote = (patch: Partial<QuoteInputData>) =>
    setEditor((e) => (e ? { ...e, quote: { ...e.quote, ...patch } } : e));
  const setLine = (i: number, patch: Partial<Line>) =>
    setEditor((e) =>
      e
        ? {
            ...e,
            quote: {
              ...e.quote,
              items: e.quote.items.map((l, j) =>
                j === i ? { ...l, ...patch } : l,
              ),
            },
          }
        : e,
    );
  const nullable = (v: string) =>
    v.trim() === "" ? null : v.trim().replace(",", ".");
  const intOrNull = (v: string) => (v.trim() === "" ? null : Number(v));

  return (
    <div className="space-y-8">
      <label className="block max-w-xl text-sm font-medium">
        Liste de besoins
        <select
          className={inputStyle}
          value={requestId}
          onChange={(e) => {
            setRequestId(e.target.value);
            setWorkspace(null);
            setEditor(null);
          }}
        >
          <option value="">Choisir une liste…</option>
          {lists?.requests.map((r) => (
            <option key={r.id} value={r.id}>
              {r.title}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-destructive/10 p-3 text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-lg bg-muted p-3">
          {notice}
        </p>
      )}

      {workspace && (
        <>
          <section aria-labelledby="besoins">
            <h2 id="besoins" className="text-xl font-semibold">
              Besoins (version {workspace.request.versionRevision})
            </h2>
            <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
              {workspace.needs.map((n) => (
                <li key={n.clientId} className="p-3 text-sm">
                  <div className="flex justify-between gap-3">
                    <span>{n.label}</span>
                    <span className="text-muted-foreground">
                      {n.quantity} × {n.unit}
                      {n.packSize > 1 ? ` de ${n.packSize}` : ""}
                    </span>
                  </div>
                  {workspace.references
                    .filter((r) => r.needClientId === n.clientId)
                    .map((r, i) => (
                      <p key={i} className="mt-1 text-xs text-muted-foreground">
                        Repère INSTAT {r.year}, {r.city}, TTC par{" "}
                        {r.unit ?? "unité non précisée"} :{" "}
                        {money(r.minimum, r.currency)} –{" "}
                        {money(r.maximum, r.currency)} (moyenne{" "}
                        {money(r.mean, r.currency)})
                        {!r.validated && " · non validé"}
                        {r.alerts.includes("periode_a_revoir_notes_source") &&
                          " · période à revoir"}
                      </p>
                    ))}
                </li>
              ))}
            </ul>
            {workspace.references.length > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Les repères INSTAT sont des prix de détail historiques, hors
                livraison. Ils servent à repérer un écart, pas à juger un devis
                ni à calculer une économie, et n&apos;entrent ni dans le
                classement ni dans les dossiers figés.
              </p>
            )}
          </section>

          <section aria-labelledby="devis" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="devis" className="text-xl font-semibold">
                Devis reçus ({workspace.quotes.length})
              </h2>
              {workspace.can.write && !editor && (
                <button
                  className={buttonStyle}
                  onClick={() => setEditor({ quote: emptyQuote() })}
                >
                  Ajouter un devis
                </button>
              )}
            </div>
            {workspace.quotes.map((q) => (
              <article
                key={q.id}
                className="rounded-xl border border-border p-4 text-sm"
              >
                <div className="flex flex-wrap justify-between gap-2">
                  <h3 className="font-semibold">
                    {q.supplierName} {q.reference && `· ${q.reference}`}
                  </h3>
                  <span className="text-muted-foreground">
                    du {q.issuedAt} ·{" "}
                    {q.validUntil
                      ? `valable au ${q.validUntil}`
                      : "validité non précisée"}
                  </span>
                </div>
                <p className="mt-1 text-muted-foreground">
                  {q.items.length} ligne(s) · livraison{" "}
                  {money(q.deliveryNet, q.currency)} HT
                  {q.leadDays !== null && ` · ${q.leadDays} j`}
                  {q.warrantyMonths !== null &&
                    ` · garantie ${q.warrantyMonths} mois`}
                  {q.document && (
                    <>
                      {" · "}
                      <a
                        className="text-primary underline"
                        href={`${base}/documents/${q.document.id}`}
                      >
                        pièce {q.document.kind}
                      </a>
                    </>
                  )}
                </p>
                {workspace.can.write && (
                  <div className="mt-3 flex gap-3">
                    <button
                      className={outline}
                      disabled={busy}
                      onClick={() =>
                        setEditor({
                          quoteId: q.id,
                          expectedRevision: q.revision,
                          quote: {
                            supplierName: q.supplierName,
                            reference: q.reference,
                            issuedAt: q.issuedAt,
                            validUntil: q.validUntil,
                            currency: q.currency,
                            deliveryNet: q.deliveryNet,
                            deliveryTaxRate: q.deliveryTaxRate,
                            warrantyMonths: q.warrantyMonths,
                            leadDays: q.leadDays,
                            conditions: q.conditions,
                            documentId: q.document?.id ?? null,
                            source: q.source,
                            items: q.items.map(({ id: _id, ...l }) => {
                              void _id;
                              return l;
                            }),
                          },
                        })
                      }
                    >
                      Modifier
                    </button>
                    <button
                      className={outline}
                      disabled={busy}
                      onClick={() =>
                        window.confirm(
                          `Retirer le devis de ${q.supplierName} ?`,
                        ) &&
                        run(async () => {
                          await command({
                            kind: "delete",
                            quoteId: q.id,
                            expectedRevision: q.revision,
                          });
                          return "Devis retiré (les dossiers figés le conservent).";
                        })
                      }
                    >
                      Retirer
                    </button>
                  </div>
                )}
              </article>
            ))}
          </section>

          {editor && (
            <form
              className="space-y-4 rounded-2xl border-2 border-primary/30 p-5"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await command({
                    kind: "save",
                    quoteId: editor.quoteId,
                    expectedRevision: editor.expectedRevision,
                    quote: editor.quote,
                  });
                  setEditor(null);
                  return "Devis enregistré.";
                });
              }}
            >
              <h2 className="text-lg font-semibold">
                {editor.quoteId ? "Modifier le devis" : "Nouveau devis"}
              </h2>
              <div className="grid gap-3 md:grid-cols-3">
                <label className="text-sm font-medium">
                  Fournisseur déclaré
                  <input
                    required
                    maxLength={160}
                    className={inputStyle}
                    value={editor.quote.supplierName}
                    onChange={(e) => setQuote({ supplierName: e.target.value })}
                  />
                </label>
                <label className="text-sm font-medium">
                  Numéro du devis
                  <input
                    maxLength={80}
                    className={inputStyle}
                    value={editor.quote.reference}
                    onChange={(e) => setQuote({ reference: e.target.value })}
                  />
                </label>
                <label className="text-sm font-medium">
                  Devise
                  <input
                    required
                    pattern="[A-Z]{3}"
                    maxLength={3}
                    className={inputStyle}
                    value={editor.quote.currency}
                    onChange={(e) =>
                      setQuote({ currency: e.target.value.toUpperCase() })
                    }
                  />
                </label>
                <label className="text-sm font-medium">
                  Date du devis
                  <input
                    required
                    type="date"
                    className={inputStyle}
                    value={editor.quote.issuedAt}
                    onChange={(e) => setQuote({ issuedAt: e.target.value })}
                  />
                </label>
                <label className="text-sm font-medium">
                  Valable jusqu’au
                  <input
                    type="date"
                    className={inputStyle}
                    value={editor.quote.validUntil ?? ""}
                    onChange={(e) =>
                      setQuote({ validUntil: e.target.value || null })
                    }
                  />
                </label>
                <label className="text-sm font-medium">
                  Livraison HT (vide = inconnue)
                  <input
                    inputMode="decimal"
                    className={inputStyle}
                    value={editor.quote.deliveryNet ?? ""}
                    onChange={(e) =>
                      setQuote({ deliveryNet: nullable(e.target.value) })
                    }
                  />
                </label>
                <label className="text-sm font-medium">
                  TVA livraison (0.18 ; vide = inconnue)
                  <input
                    inputMode="decimal"
                    className={inputStyle}
                    value={editor.quote.deliveryTaxRate ?? ""}
                    onChange={(e) =>
                      setQuote({ deliveryTaxRate: nullable(e.target.value) })
                    }
                  />
                </label>
                <label className="text-sm font-medium">
                  Délai (jours)
                  <input
                    type="number"
                    min={0}
                    max={730}
                    className={inputStyle}
                    value={editor.quote.leadDays ?? ""}
                    onChange={(e) =>
                      setQuote({ leadDays: intOrNull(e.target.value) })
                    }
                  />
                </label>
                <label className="text-sm font-medium">
                  Garantie (mois)
                  <input
                    type="number"
                    min={0}
                    max={240}
                    className={inputStyle}
                    value={editor.quote.warrantyMonths ?? ""}
                    onChange={(e) =>
                      setQuote({ warrantyMonths: intOrNull(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label className="block text-sm font-medium">
                Conditions (paiement, livraison…)
                <textarea
                  maxLength={2000}
                  className={inputStyle}
                  value={editor.quote.conditions}
                  onChange={(e) => setQuote({ conditions: e.target.value })}
                />
              </label>
              <div className="flex flex-wrap gap-4 text-sm">
                <label className="font-medium">
                  Préremplir les lignes depuis un CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="mt-1 block"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      run(async () => {
                        const result = await upload<{
                          lines: (Line & { rowNumber: number })[];
                          issues: { rowNumber: number; message: string }[];
                        }>(`${base}/extract`, file);
                        setEditor((ed) =>
                          ed
                            ? {
                                ...ed,
                                quote: {
                                  ...ed.quote,
                                  source: "CSV",
                                  items: result.lines.map(
                                    ({ rowNumber: _r, ...l }) => {
                                      void _r;
                                      return l;
                                    },
                                  ),
                                },
                              }
                            : ed,
                        );
                        return `${result.lines.length} ligne(s) extraite(s) à vérifier${
                          result.issues.length
                            ? ` ; ignorées : ${result.issues.map((i) => `ligne ${i.rowNumber} (${i.message})`).join(", ")}`
                            : ""
                        }.`;
                      });
                    }}
                  />
                </label>
                <label className="font-medium">
                  Joindre la pièce (PDF, XLSX, XLS, CSV — 10 Mo)
                  <input
                    type="file"
                    accept=".pdf,.xlsx,.xls,.csv"
                    className="mt-1 block"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      run(async () => {
                        const doc = await upload<{ id: string }>(
                          `${base}/documents`,
                          file,
                        );
                        setQuote({ documentId: doc.id });
                        return "Pièce déposée dans l’espace privé de l’entreprise.";
                      });
                    }}
                  />
                  {editor.quote.documentId && (
                    <span className="text-muted-foreground">
                      Pièce jointe ✓
                    </span>
                  )}
                </label>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[56rem] text-left text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="p-1">Désignation</th>
                      <th className="p-1">Qté</th>
                      <th className="p-1">Unité</th>
                      <th className="p-1">Cond.</th>
                      <th className="p-1">PU HT</th>
                      <th className="p-1">TVA</th>
                      <th className="p-1">Besoin couvert</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {editor.quote.items.map((l, i) => (
                      <tr key={i} className="border-b border-border align-top">
                        <td className="p-1">
                          <input
                            aria-label={`Désignation ligne ${i + 1}`}
                            required
                            maxLength={200}
                            className={inputStyle}
                            value={l.label}
                            onChange={(e) =>
                              setLine(i, { label: e.target.value })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <input
                            aria-label={`Quantité ligne ${i + 1}`}
                            type="number"
                            min={1}
                            required
                            className={`${inputStyle} w-20`}
                            value={l.quantity}
                            onChange={(e) =>
                              setLine(i, { quantity: Number(e.target.value) })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <input
                            aria-label={`Unité ligne ${i + 1}`}
                            required
                            maxLength={60}
                            className={`${inputStyle} w-24`}
                            value={l.unit}
                            onChange={(e) =>
                              setLine(i, { unit: e.target.value })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <input
                            aria-label={`Conditionnement ligne ${i + 1}`}
                            type="number"
                            min={1}
                            required
                            className={`${inputStyle} w-20`}
                            value={l.packSize}
                            onChange={(e) =>
                              setLine(i, { packSize: Number(e.target.value) })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <input
                            aria-label={`Prix unitaire HT ligne ${i + 1}`}
                            inputMode="decimal"
                            placeholder="inconnu"
                            className={`${inputStyle} w-28`}
                            value={l.unitNet ?? ""}
                            onChange={(e) =>
                              setLine(i, { unitNet: nullable(e.target.value) })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <input
                            aria-label={`TVA ligne ${i + 1}`}
                            inputMode="decimal"
                            placeholder="inconnue"
                            className={`${inputStyle} w-20`}
                            value={l.taxRate ?? ""}
                            onChange={(e) =>
                              setLine(i, { taxRate: nullable(e.target.value) })
                            }
                          />
                        </td>
                        <td className="p-1">
                          <select
                            aria-label={`Besoin couvert ligne ${i + 1}`}
                            className={inputStyle}
                            value={l.needClientId ?? ""}
                            onChange={(e) =>
                              setLine(i, {
                                needClientId: e.target.value || null,
                              })
                            }
                          >
                            <option value="">Hors périmètre</option>
                            {workspace.needs.map((n) => (
                              <option key={n.clientId} value={n.clientId}>
                                {n.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1">
                          <button
                            type="button"
                            className="px-2 py-2 text-destructive"
                            aria-label={`Supprimer la ligne ${i + 1}`}
                            disabled={editor.quote.items.length === 1}
                            onClick={() =>
                              setQuote({
                                items: editor.quote.items.filter(
                                  (_, j) => j !== i,
                                ),
                              })
                            }
                          >
                            ×
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className={outline}
                  onClick={() =>
                    setQuote({ items: [...editor.quote.items, emptyLine()] })
                  }
                >
                  Ajouter une ligne
                </button>
                <button className={buttonStyle} disabled={busy}>
                  Enregistrer le devis
                </button>
                <button
                  type="button"
                  className={outline}
                  onClick={() => setEditor(null)}
                >
                  Annuler
                </button>
              </div>
            </form>
          )}

          <section aria-labelledby="comparaison" className="space-y-3">
            <h2 id="comparaison" className="text-xl font-semibold">
              Comparaison actuelle
            </h2>
            {workspace.comparison.partial && (
              <p
                role="note"
                className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm"
              >
                Comparaison partielle :{" "}
                {workspace.comparison.bestQuoteIds.length
                  ? `besoin(s) sans offre comparable : ${workspace.comparison.uncoveredNeeds.map((id) => needLabel.get(id)).join(", ")}.`
                  : "aucun devis ne couvre tout le périmètre avec des coûts connus."}
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-2">Rang</th>
                    <th className="p-2">Fournisseur déclaré</th>
                    <th className="p-2">HT</th>
                    <th className="p-2">Taxes</th>
                    <th className="p-2">Livraison TTC</th>
                    <th className="p-2">Total TTC livré</th>
                    <th className="p-2">Délai / garantie</th>
                  </tr>
                </thead>
                <tbody>
                  {workspace.comparison.quotes.map((q) => (
                    <tr
                      key={q.quoteId}
                      className="border-b border-border align-top"
                    >
                      <td className="p-2 font-semibold">
                        {q.rank ?? "—"}
                        {q.tied && (
                          <span className="block text-xs font-normal">
                            ex æquo
                          </span>
                        )}
                      </td>
                      <td className="p-2">
                        {q.supplierName}
                        {!q.comparable && (
                          <ul className="mt-1 list-disc pl-4 text-xs text-destructive">
                            {q.reasons.map((r, i) => (
                              <li key={i}>{r.message}</li>
                            ))}
                          </ul>
                        )}
                        {q.warnings.length > 0 && (
                          <ul className="mt-1 list-disc pl-4 text-xs text-muted-foreground">
                            {q.warnings.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        )}
                        <details className="mt-1 text-xs">
                          <summary className="cursor-pointer text-primary">
                            Détail par besoin
                          </summary>
                          <ul className="mt-1 space-y-1">
                            {q.coverage.map((c) => (
                              <li key={c.needClientId}>
                                {needLabel.get(c.needClientId)} :{" "}
                                {coverageLabel[c.status]} ({c.quotedUnits}/
                                {c.neededUnits}) —{" "}
                                {money(c.total ?? c.net, q.currency)}
                                {workspace.benchmarks
                                  .filter(
                                    (b) =>
                                      b.quoteId === q.quoteId &&
                                      b.needClientId === c.needClientId,
                                  )
                                  .map((b) => (
                                    <span
                                      key={b.city}
                                      className={`block ${b.position === "ABOVE" ? "text-amber-700" : "text-muted-foreground"}`}
                                    >
                                      {money(b.unitGross, q.currency)} TTC
                                      l&apos;unité, {positionLabel[b.position]}{" "}
                                      INSTAT ({b.city})
                                      {b.gapPercent !== null &&
                                        ` : ${b.gapPercent > 0 ? "+" : ""}${b.gapPercent} %`}
                                    </span>
                                  ))}
                              </li>
                            ))}
                          </ul>
                        </details>
                      </td>
                      <td className="p-2">{money(q.net, q.currency)}</td>
                      <td className="p-2">{money(q.tax, q.currency)}</td>
                      <td className="p-2">
                        {q.deliveryNet !== null && q.deliveryTax !== null
                          ? money(
                              String(
                                Number(q.deliveryNet) + Number(q.deliveryTax),
                              ),
                              q.currency,
                            )
                          : "inconnu"}
                      </td>
                      <td className="p-2 font-semibold">
                        {money(q.total, q.currency)}
                      </td>
                      <td className="p-2">
                        {q.leadDays ?? "?"} j / {q.warrantyMonths ?? "?"} mois
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="dossiers" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="dossiers" className="text-xl font-semibold">
                Dossiers figés
              </h2>
              {workspace.can.write && workspace.quotes.length > 0 && (
                <button
                  className={buttonStyle}
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const d = await command({
                        kind: "capture",
                        expectedRequestRevision: workspace.request.revision,
                      });
                      return `Dossier n° ${(d as { number: number }).number} figé.`;
                    })
                  }
                >
                  Figer un dossier
                </button>
              )}
            </div>
            {!workspace.dossiers.length && (
              <p className="text-sm text-muted-foreground">
                Aucun dossier. Un dossier fige besoins, devis, règles de calcul
                et classement ; une mise à jour ultérieure des devis ne le
                modifie pas.
              </p>
            )}
            <ul className="space-y-3">
              {workspace.dossiers.map((d) => (
                <li
                  key={d.id}
                  className="rounded-xl border border-border p-4 text-sm"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>Dossier n° {d.number}</strong>
                    <span>
                      {new Date(d.createdAt).toLocaleString("fr-FR")} · besoins
                      v{d.requestRevision} ·{" "}
                      {d.selectedTotal
                        ? `retenu ${money(d.selectedTotal, d.currency)}`
                        : "aucune offre retenue"}{" "}
                      ·{" "}
                      {d.validatedAt
                        ? `validé le ${new Date(d.validatedAt).toLocaleDateString("fr-FR")}`
                        : "non validé"}
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    <a
                      className="text-primary underline"
                      href={`/entreprise/${organizationId}/devis/dossiers/${d.id}?liste=${requestId}`}
                    >
                      Consulter / imprimer
                    </a>
                    {workspace.can.export && (
                      <a
                        className="text-primary underline"
                        href={`${base}/dossiers/${d.id}`}
                      >
                        Exporter en CSV
                      </a>
                    )}
                    {workspace.can.validate &&
                      !d.validatedAt &&
                      !d.ownCapture &&
                      d.selectedTotal && (
                        <>
                          <input
                            aria-label={`Motif de validation du dossier ${d.number}`}
                            placeholder="Motif de validation"
                            maxLength={1000}
                            className={`${inputStyle} max-w-xs`}
                            value={notes[d.id] ?? ""}
                            onChange={(e) =>
                              setNotes((n) => ({
                                ...n,
                                [d.id]: e.target.value,
                              }))
                            }
                          />
                          <button
                            className={buttonStyle}
                            disabled={
                              busy || (notes[d.id] ?? "").trim().length < 5
                            }
                            onClick={() =>
                              run(async () => {
                                await command({
                                  kind: "validate",
                                  comparisonId: d.id,
                                  note: notes[d.id],
                                });
                                return `Dossier n° ${d.number} validé.`;
                              })
                            }
                          >
                            Valider
                          </button>
                        </>
                      )}
                    {!d.validatedAt && d.ownCapture && (
                      <span className="text-muted-foreground">
                        Validation par une autre personne requise.
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
