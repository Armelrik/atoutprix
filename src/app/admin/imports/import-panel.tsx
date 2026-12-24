"use client";
import { importFile } from "../convert";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ImportPreview } from "@/features/imports/types";
import { CatalogMappingEditor } from "./catalog-mapping";
import { CatalogRow } from "./catalog-row";
type Recent = { id: string; fileName: string; status: string };
async function responseData(response: Response) {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Requête impossible");
  return data;
}
export function ImportPanel({ canPublish = false }: { canPublish?: boolean }) {
  const [preview, setPreview] = useState<ImportPreview | null>(null),
    [recent, setRecent] = useState<Recent[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirmed, setConfirmed] = useState(false),
    [publicConfirmed, setPublicConfirmed] = useState(false),
    [notes, setNotes] = useState("");
  useEffect(() => {
    let active = true;
    fetch("/api/admin/imports")
      .then(responseData)
      .then((data) => {
        if (active) setRecent(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function load(id: string, page = 1) {
    const batch = await responseData(
      await fetch(`/api/admin/imports/${id}?page=${page}`),
    );
    setPreview(batch);
    setConfirmed(false);
    setPublicConfirmed(false);
    setNotes("");
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Traitement impossible");
    } finally {
      setBusy(false);
    }
  }
  async function mutate(path: string, body: Record<string, unknown>) {
    if (!preview) return;
    await run(async () => {
      await responseData(
        await fetch(`/api/admin/imports/${preview.id}/${path}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, expectedRevision: preview.revision }),
        }),
      );
      await load(preview.id, preview.page);
      setRecent(await responseData(await fetch("/api/admin/imports")));
    });
  }
  const review = (decision: string) =>
    mutate("review", {
      decision,
      notes,
      mappingConfirmed: confirmed,
      encodingConfirmed: confirmed,
      duplicatesAcknowledged: confirmed,
    });
  return (
    <div className="space-y-6">
      <form
        className="space-y-3 rounded-xl border border-border p-5"
        onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          void run(async () => {
            form.set("file", await importFile(form.get("file") as File));
            const data = await responseData(
              await fetch("/api/admin/imports/preview", {
                method: "POST",
                body: form,
              }),
            );
            await load(data.batch.id);
            setRecent(await responseData(await fetch("/api/admin/imports")));
          });
        }}
      >
        <label>
          Fichier CSV ou Excel (.xlsx, première feuille) — 5 Mo / 10 000 lignes
          maximum
          <input
            name="file"
            type="file"
            accept=".csv,text/csv,.xlsx"
            required
            disabled={busy}
          />
        </label>
        <p className="text-sm text-muted-foreground">
          Publication limitée à 250 lignes retenues par lot. Les XLS restent
          analysés séparément.
        </p>
        <Button disabled={busy}>Analyser et prévisualiser</Button>
      </form>
      {recent.length > 0 && (
        <label>
          Reprendre un lot récent
          <select
            disabled={busy}
            value={preview?.id ?? ""}
            onChange={(e) => {
              if (e.target.value) void run(() => load(e.target.value));
            }}
          >
            <option value="">Choisir parmi les 50 derniers lots</option>
            {recent.map((r) => (
              <option key={r.id} value={r.id}>
                {r.fileName} · {r.status}
              </option>
            ))}
          </select>
        </label>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-800">
          {error}
        </p>
      )}
      {busy && <p role="status">Traitement en cours…</p>}
      {preview && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold">
              {preview.fileName} · {preview.status}
            </h2>
            <a
              className="text-sm text-primary underline"
              href={`/api/admin/imports/${preview.id}/source`}
            >
              Télécharger la source archivée
            </a>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => run(() => load(preview.id, preview.page))}
            >
              Recharger le lot
            </Button>
          </div>
          <p>
            {preview.totalRows} lignes · {preview.resolvedRows} examinées ·{" "}
            {preview.analysis.duplicateCount} doublons ·{" "}
            {preview.analysis.encoding} · Révision {preview.revision}
          </p>
          <ul className="list-disc pl-5 text-sm">
            {preview.analysis.warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
          <details>
            <summary>Rapport de correspondances proposées</summary>
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th>Colonne CSV</th>
                  <th>Table / champ suggéré</th>
                </tr>
              </thead>
              <tbody>
                {preview.mapping.map((m) => (
                  <tr key={m.column}>
                    <td>{m.column}</td>
                    <td>{m.target ?? "À définir"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          <CatalogMappingEditor
            key={`${preview.id}-${preview.revision}`}
            preview={preview}
            disabled={busy || !["PREVIEW", "READY"].includes(preview.status)}
            onSave={(mapping) => mutate("mapping", { mapping })}
          />
          {preview.rows.map((row) => (
            <CatalogRow
              key={`${row.id}-${preview.revision}`}
              row={row}
              batchId={preview.id}
              disabled={busy || preview.status !== "PREVIEW"}
              onResolve={(resolution) =>
                mutate(`rows/${row.id}/resolution`, { resolution })
              }
            />
          ))}
          <nav
            aria-label="Pages des lignes"
            className="flex items-center gap-4"
          >
            <Button
              variant="outline"
              disabled={busy || preview.page <= 1}
              onClick={() => run(() => load(preview.id, preview.page - 1))}
            >
              Précédent
            </Button>
            <span>
              Page {preview.page} /{" "}
              {Math.max(1, Math.ceil(preview.totalRows / preview.pageSize))}
            </span>
            <Button
              variant="outline"
              disabled={
                busy || preview.page * preview.pageSize >= preview.totalRows
              }
              onClick={() => run(() => load(preview.id, preview.page + 1))}
            >
              Suivant
            </Button>
          </nav>
          {preview.status === "PREVIEW" && (
            <div className="space-y-4 rounded-xl bg-muted p-5">
              <label className="flex gap-2">
                <input
                  className="w-auto"
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  J’ai examiné le mapping, l’encodage, les doublons et les
                  décisions. La validation ne publie pas encore le catalogue.
                </span>
              </label>
              <label>
                Note de revue
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={2000}
                />
              </label>
              <div className="flex gap-3">
                <Button
                  disabled={
                    busy ||
                    !confirmed ||
                    notes.trim().length < 5 ||
                    preview.resolvedRows !== preview.totalRows ||
                    !preview.catalogMapping
                  }
                  onClick={() => review("APPROVE_STAGING")}
                >
                  Valider le lot
                </Button>
                <Button
                  variant="outline"
                  disabled={busy || !confirmed || notes.trim().length < 5}
                  onClick={() => review("REJECT")}
                >
                  Rejeter le lot
                </Button>
              </div>
            </div>
          )}
          {preview.status === "READY" && (
            <div className="space-y-4 rounded-xl bg-teal-50 p-5">
              <p>
                Lot validé. La publication crée les produits retenus et les rend
                consultables dans le catalogue public. Elle n’importe ni prix ni
                offres.
              </p>
              {canPublish ? (
                <>
                  <label className="flex gap-2">
                    <input
                      className="w-auto"
                      type="checkbox"
                      checked={publicConfirmed}
                      onChange={(e) => setPublicConfirmed(e.target.checked)}
                    />
                    <span>
                      Je confirme que les désignations, descriptions, marques et
                      catégories peuvent être publiques et ne contiennent aucune
                      donnée confidentielle fournisseur.
                    </span>
                  </label>
                  <Button
                    disabled={busy || !publicConfirmed}
                    onClick={() =>
                      mutate("apply", { publicContentConfirmed: true })
                    }
                  >
                    Publier le catalogue
                  </Button>
                </>
              ) : (
                <p>
                  La permission de publication du catalogue est nécessaire pour
                  cette étape.
                </p>
              )}
            </div>
          )}
          {preview.status === "APPLIED" && preview.result && (
            <p role="status" className="rounded-xl bg-teal-50 p-5">
              Publication terminée : {preview.result.created} produits créés,{" "}
              {preview.result.matched} rapprochements et{" "}
              {preview.result.skipped} lignes écartées. Aucun prix ni
              fournisseur importé.
            </p>
          )}
        </section>
      )}
    </div>
  );
}
