"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  isCompatibleVariant,
  type RowResolution,
} from "@/features/imports/catalog-schema";
import type { ImportPreview, CatalogCandidate } from "@/features/imports/types";
export function CatalogRow({
  row,
  batchId,
  disabled,
  onResolve,
}: {
  row: ImportPreview["rows"][number];
  batchId: string;
  disabled: boolean;
  onResolve: (resolution: RowResolution) => Promise<void>;
}) {
  const [action, setAction] = useState<"CREATE" | "MATCH" | "SKIP">(
    row.resolution?.action ?? "SKIP",
  );
  const [note, setNote] = useState(row.resolution?.note ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [variantId, setVariantId] = useState(
    row.resolution?.action === "MATCH" ? row.resolution.variantId : "",
  );
  const [q, setQ] = useState("");
  const [candidates, setCandidates] = useState<CatalogCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const data = row.catalog?.data;
  async function search() {
    setSearching(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/imports/${batchId}/rows/${row.id}/candidates?q=${encodeURIComponent(q)}`,
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setCandidates(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Recherche impossible");
    } finally {
      setSearching(false);
    }
  }
  return (
    <article className="space-y-3 rounded-xl border border-border p-5">
      <h3 className="font-bold">
        Ligne {row.rowNumber} ·{" "}
        {row.resolution ? `Décision : ${row.resolution.action}` : "À examiner"}
      </h3>
      <details>
        <summary className="cursor-pointer text-sm">
          Valeurs source et avertissements
        </summary>
        <dl className="mt-2 text-sm">
          {Object.entries(row.normalized).map(([k, v]) => (
            <div key={k}>
              <dt className="inline font-semibold">{k} : </dt>
              <dd className="inline break-all">{v || "—"}</dd>
            </div>
          ))}
        </dl>
        <p>{row.issues.join(" ")}</p>
      </details>
      {data ? (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p>
            <strong>{data.name}</strong> · {data.unit} × {data.packSize}
          </p>
          <p>
            Catégorie : {data.category} · Marque :{" "}
            {data.brand ?? "Non renseignée"}
          </p>
          {data.description && <p>{data.description}</p>}
          {data.reference && (
            <p>
              Référence privée : {data.referenceScope} / {data.reference}
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-red-800">
          {row.catalog?.issues.join(" ") ?? "Enregistrez d’abord le mapping."}
        </p>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (action === "CREATE")
            await onResolve({ action, note, distinctProductConfirmed: true });
          else if (action === "MATCH")
            await onResolve({ action, note, variantId });
          else await onResolve({ action, note });
        }}
      >
        <fieldset disabled={disabled || !row.catalog} className="space-y-3">
          <label>
            Décision
            <select
              value={action}
              onChange={(e) => setAction(e.target.value as typeof action)}
            >
              <option value="SKIP">Écarter cette ligne</option>
              <option value="CREATE" disabled={!data}>
                Créer un produit distinct
              </option>
              <option value="MATCH" disabled={!data}>
                Rattacher à une variante existante
              </option>
            </select>
          </label>
          {action === "CREATE" && (
            <label className="flex gap-2">
              <input
                className="w-auto"
                type="checkbox"
                required
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              <span>
                J’ai vérifié les doublons : ce produit est distinct des produits
                existants.
              </span>
            </label>
          )}
          {(action === "CREATE" || action === "MATCH") && (
            <div className="space-y-2">
              <label>
                Rechercher un produit existant
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  maxLength={120}
                  placeholder={data?.name}
                />
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={searching}
                onClick={search}
              >
                {searching ? "Recherche…" : "Rechercher les rapprochements"}
              </Button>
              <p className="text-xs">
                20 résultats maximum ; affinez la recherche. Un rattachement
                conserve le contenu et l’état de publication du produit
                existant.
              </p>
              {candidates.map((c) => (
                <label
                  key={c.id}
                  className="block rounded border border-border p-2 text-sm"
                >
                  {action === "MATCH" && (
                    <input
                      className="mr-2 w-auto"
                      type="radio"
                      name={`variant-${row.id}`}
                      value={c.id}
                      checked={variantId === c.id}
                      disabled={!data || !isCompatibleVariant(data, c)}
                      onChange={() => setVariantId(c.id)}
                    />
                  )}{" "}
                  {c.product.name} · {c.unit} × {c.packSize}{" "}
                  {data && !isCompatibleVariant(data, c) && "— incompatible"}
                </label>
              ))}
              {action === "MATCH" && variantId && (
                <p className="break-all text-xs">
                  Variante sélectionnée : {variantId}
                </p>
              )}
              {error && <p role="alert">{error}</p>}
            </div>
          )}
          <label>
            Motif de la décision
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required
              minLength={5}
              maxLength={1000}
            />
          </label>
          <Button
            disabled={
              note.trim().length < 5 ||
              (action === "CREATE" && !confirmed) ||
              (action === "MATCH" && !variantId)
            }
          >
            Enregistrer la décision
          </Button>
        </fieldset>
      </form>
    </article>
  );
}
