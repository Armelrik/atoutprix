"use client";
import { importOffers } from "../../convert";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  OFFER_COLUMNS,
  OFFER_CSV_TEMPLATE,
} from "@/features/commerce/offer-import-format";

type Supplier = {
  id: string;
  legalName: string;
  supplier: { status: string } | null;
};
type Preview = {
  sha256: string;
  encoding: string;
  supplier: { name: string; status: string };
  offers: {
    supplierSku: string;
    variantLabel: string;
    active: boolean;
    onHand: number;
    zones: { zoneLabel: string }[];
    changes: string[];
  }[];
  issues: { rowNumber: number; message: string }[];
  warnings: string[];
  summary: {
    rows: number;
    offers: number;
    created: number;
    updated: number;
    activated: number;
    blocked: boolean;
  };
};
type Applied = { summary: Preview["summary"]; warnings: string[] };

async function responseData<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Requête impossible");
  return data;
}
const statusLabel: Record<string, string> = {
  PENDING: "en attente",
  APPROVED: "approuvé",
  SUSPENDED: "suspendu",
  REJECTED: "refusé",
};

/** Sans `supplierId` : administration, avec choix du fournisseur. */
export function OfferImportPanel({ supplierId }: { supplierId?: string }) {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [organizationId, setOrganizationId] = useState(supplierId ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [applied, setApplied] = useState<Applied | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (supplierId) return;
    let active = true;
    fetch("/api/admin/commerce")
      .then((r) => responseData<{ suppliers: Supplier[] }>(r))
      .then((data) => {
        if (active)
          setSuppliers(
            data.suppliers.filter((s) => !s.legalName.startsWith("DÉMO")),
          );
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [supplierId]);

  async function send<T>(mode: "preview" | "apply") {
    if (!file || !organizationId) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.set("file", await importOffers(file));
      form.set("organizationId", organizationId);
      form.set("mode", mode);
      if (mode === "apply" && preview) form.set("sha256", preview.sha256);
      return await responseData<T>(
        await fetch(
          supplierId
            ? `/api/supplier/${supplierId}/offer-imports`
            : "/api/admin/offer-imports",
          { method: "POST", body: form },
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Traitement impossible");
    } finally {
      setBusy(false);
    }
  }
  const reset = () => {
    setPreview(null);
    setApplied(null);
    setConfirmed(false);
  };
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + OFFER_CSV_TEMPLATE)}`;

  return (
    <div className="space-y-6">
      <form
        className="space-y-4 rounded-xl border border-border p-5"
        onSubmit={async (e) => {
          e.preventDefault();
          reset();
          const result = await send<Preview>("preview");
          if (result) setPreview(result);
        }}
      >
        {!supplierId && (
          <label className="block">
            <span className="font-medium">Fournisseur</span>
            <select
              className="mt-1 block w-full rounded-md border border-border bg-background p-2"
              value={organizationId}
              onChange={(e) => {
                setOrganizationId(e.target.value);
                reset();
              }}
              required
            >
              <option value="">Choisir…</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.legalName} ({statusLabel[s.supplier?.status ?? ""] ?? "?"})
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="block">
          <span className="font-medium">
            {supplierId
              ? "Modèle Excel rempli, ou fichier CSV"
              : "Fichier CSV, ou modèle Excel rempli par le fournisseur"}
          </span>
          <input
            className="mt-1 block w-full"
            type="file"
            accept=".csv,text/csv,.xlsx"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              reset();
            }}
            required
          />
        </label>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" disabled={busy || !file || !organizationId}>
            {busy && !preview ? "Analyse…" : "Prévisualiser"}
          </Button>
          <a
            className="text-primary underline"
            href={template}
            download="modele-offres-atoutprix.csv"
          >
            Télécharger le modèle CSV
          </a>
          <a
            className="text-primary underline"
            href="/modeles/atoutprix-modele-fournisseur.xlsx"
            download
          >
            {supplierId
              ? "Télécharger le modèle Excel"
              : "Modèle Excel à envoyer aux fournisseurs"}
          </a>
        </div>
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">Colonnes attendues</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">
            {OFFER_COLUMNS.map((c) => (
              <li key={c.key}>
                <code>{c.key}</code> — {c.label}
                {c.required ? " (obligatoire)" : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2">
            Une ligne par référence et par zone desservie. Montants HT en XOF ;
            TVA en taux (0,18) ou pourcentage (18). Zone par défaut : « VILLE »
            (toute la ville).
          </p>
        </details>
      </form>

      {error && (
        <p
          role="alert"
          className="rounded-md bg-destructive/10 p-3 text-destructive"
        >
          {error}
        </p>
      )}

      {applied && (
        <section
          role="status"
          className="rounded-xl border border-border bg-muted/40 p-5"
        >
          <h2 className="text-xl font-semibold">Import publié</h2>
          <p>
            {applied.summary.created} offre(s) créée(s),{" "}
            {applied.summary.updated} mise(s) à jour,{" "}
            {applied.summary.activated} active(s).
          </p>
          {applied.warnings.length > 0 && (
            <ul className="mt-2 list-disc pl-5 text-sm">
              {applied.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
        </section>
      )}

      {preview && !applied && (
        <section className="space-y-4" aria-label="Aperçu de l’import">
          <h2 className="text-xl font-semibold">
            Aperçu — {preview.supplier.name}
          </h2>
          <p>
            {preview.summary.rows} ligne(s), {preview.summary.offers} offre(s) :{" "}
            {preview.summary.created} à créer, {preview.summary.updated} à
            mettre à jour, {preview.summary.activated} active(s) après import.
            Encodage : {preview.encoding}.
          </p>
          {preview.issues.length > 0 && (
            <div role="alert" className="rounded-md bg-destructive/10 p-3">
              <p className="font-medium text-destructive">
                {preview.issues.length} problème(s) bloquant(s) : corrigez le
                fichier puis relancez l’aperçu.
              </p>
              <ul className="mt-2 max-h-72 list-disc overflow-auto pl-5 text-sm">
                {preview.issues.map((i, n) => (
                  <li key={n}>
                    {i.rowNumber ? `Ligne ${i.rowNumber} : ` : ""}
                    {i.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.warnings.length > 0 && (
            <ul className="list-disc rounded-md bg-muted/40 p-3 pl-8 text-sm">
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {preview.offers.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border">
                    <th className="p-2">Référence</th>
                    <th className="p-2">Produit</th>
                    <th className="p-2">Zones</th>
                    <th className="p-2">Stock</th>
                    <th className="p-2">Changements</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.offers.map((o) => (
                    <tr key={o.supplierSku} className="border-b border-border">
                      <td className="p-2 font-mono">{o.supplierSku}</td>
                      <td className="p-2">{o.variantLabel}</td>
                      <td className="p-2">
                        {o.zones.map((z) => z.zoneLabel).join(", ")}
                      </td>
                      <td className="p-2">{o.onHand}</td>
                      <td className="p-2">
                        {o.changes.join(" · ") || "Aucun"}
                        {!o.active && " · inactive"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!preview.summary.blocked && (
            <div className="space-y-3 rounded-xl border border-border p-5">
              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>
                  {supplierId
                    ? "J’ai vérifié ces prix, stocks et délais"
                    : "J’ai vérifié ces prix, stocks et délais avec le fournisseur"}
                  {" ; ils deviennent visibles dans le comparateur."}
                </span>
              </label>
              <Button
                disabled={!confirmed || busy}
                onClick={async () => {
                  const result = await send<Applied>("apply");
                  if (result) setApplied(result);
                }}
              >
                {busy ? "Publication…" : "Publier l’import"}
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
