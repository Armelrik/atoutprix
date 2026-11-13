"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  catalogFields,
  catalogMappingSchema,
  type CatalogField,
  type CatalogMapping,
} from "@/features/imports/catalog-schema";
import type { ImportPreview } from "@/features/imports/types";
export function CatalogMappingEditor({
  preview,
  disabled,
  onSave,
}: {
  preview: ImportPreview;
  disabled: boolean;
  onSave: (mapping: CatalogMapping) => Promise<void>;
}) {
  const [columns, setColumns] = useState<Partial<Record<CatalogField, string>>>(
    preview.catalogMapping?.columns ?? {},
  );
  const [category, setCategory] = useState(
    preview.catalogMapping?.categoryDefault ?? "",
  );
  const [pack, setPack] = useState(
    String(preview.catalogMapping?.packSizeDefault ?? ""),
  );
  const [scope, setScope] = useState(
    preview.catalogMapping?.referenceScope ?? "",
  );
  const [error, setError] = useState("");
  return (
    <form
      className="space-y-4 rounded-xl border border-border p-5"
      onSubmit={async (e) => {
        e.preventDefault();
        const result = catalogMappingSchema.safeParse({
          columns: Object.fromEntries(
            Object.entries(columns).filter(([, v]) => v),
          ),
          categoryDefault: category || undefined,
          packSizeDefault: Number(pack),
          referenceScope: scope || undefined,
        });
        if (!result.success) {
          setError(result.error.issues.map((i) => i.message).join(" "));
          return;
        }
        setError("");
        await onSave(result.data);
      }}
    >
      <h3 className="font-bold">
        Correspondance des colonnes avec le catalogue
      </h3>
      <p className="text-sm text-muted-foreground">
        Seuls les champs ci-dessous seront publiés. Les prix, taxes, coordonnées
        fournisseurs et observations historiques restent en staging. Modifier le
        mapping annule toutes les décisions et la validation du lot.
      </p>
      <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
        {(Object.entries(catalogFields) as [CatalogField, string][]).map(
          ([key, label]) => (
            <label key={key}>
              {label}
              <select
                value={columns[key] ?? ""}
                onChange={(e) =>
                  setColumns({ ...columns, [key]: e.target.value })
                }
                required={key === "name" || key === "unit"}
              >
                <option value="">Choisir une colonne / ne pas importer</option>
                {preview.analysis.headers.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
            </label>
          ),
        )}
        <label>
          Catégorie commune (si aucune colonne)
          <input
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            disabled={!!columns.category}
            required={!columns.category}
            maxLength={120}
          />
        </label>
        <label>
          Conditionnement commun (si aucune colonne)
          <input
            type="number"
            min={1}
            max={1000000}
            value={pack}
            onChange={(e) => setPack(e.target.value)}
            required
          />
          <span className="text-xs">
            Saisir explicitement 1 pour une vente à l’unité. La colonne, si
            choisie, prime sur cette valeur.
          </span>
        </label>
        <label>
          Source des références
          <input
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            required={!!columns.reference}
            maxLength={120}
          />
        </label>
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <Button disabled={disabled}>
        Enregistrer le mapping et réinitialiser les décisions
      </Button>
    </form>
  );
}
