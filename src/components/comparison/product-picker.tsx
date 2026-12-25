"use client";
import { useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComparisonCriteria } from "@/features/comparison/criteria";
import { errorMessage, getJson } from "./api";

interface Product {
  id: string;
  name: string;
  variants: { id: string; label: string; unit: string; packSize: number }[];
}
export type SelectedVariant = Product["variants"][number] & { name: string };
type Lookup = Pick<ComparisonCriteria, "q" | "produit" | "variante">;

const VISIBLE = 8;
const pack = (v: Product["variants"][number]) =>
  `${v.label} · ${v.unit} × ${v.packSize}`;
const focus = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Étape 1 : une recherche, une liste, une référence retenue. */
export function ProductPicker({
  initial,
  selected,
  invalid,
  onSelect,
  onConfigured,
}: {
  initial: ComparisonCriteria;
  selected: SelectedVariant | null;
  invalid: boolean;
  onSelect: (variant: SelectedVariant | null) => void;
  onConfigured: (configured: boolean) => void;
}) {
  const [lookup, setLookup] = useState<Lookup>(() =>
    initial.variante
      ? { variante: initial.variante }
      : initial.produit
        ? { produit: initial.produit }
        : { q: initial.q },
  );
  const [typed, setTyped] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [searching, setSearching] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [all, showAll] = useState(false);

  function search(next: Lookup) {
    setSearching(true);
    setError("");
    showAll(false);
    setLookup(next);
  }

  useEffect(() => {
    const abort = new AbortController();
    const { q, produit, variante } = lookup;
    const params = new URLSearchParams(
      variante ? { variante } : produit ? { produit } : { q: q?.trim() ?? "" },
    );
    const timer = setTimeout(
      async () => {
        try {
          const catalog = await getJson<{
            products: Product[];
            configured: boolean;
          }>(`/api/public/catalog?${params}`, abort.signal);
          onConfigured(catalog.configured);
          if ((variante || produit) && !catalog.products.length) {
            setMissing(catalog.configured);
            setLookup({});
            return;
          }
          setProducts(catalog.products);
          setSearching(false);
          const [product] = catalog.products;
          const variant = variante
            ? product.variants.find((v) => v.id === variante)
            : produit && product.variants.length === 1
              ? product.variants[0]
              : undefined;
          if (variant) onSelect({ ...variant, name: product.name });
        } catch (e) {
          if (abort.signal.aborted) return;
          setProducts([]);
          setError(errorMessage(e));
          setSearching(false);
        }
      },
      typed ? 300 : 0,
    );
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [lookup, attempt, typed, onSelect, onConfigured]);

  if (selected)
    return (
      <div
        id="produit-choisi"
        tabIndex={-1}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 outline-none"
      >
        <div className="flex min-w-0 items-start gap-3">
          <Check size={20} aria-hidden className="mt-0.5 text-primary" />
          <div className="min-w-0">
            <p className="break-words font-semibold">{selected.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {pack(selected)}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            onSelect(null);
            if (lookup.variante || lookup.produit) search({});
            focus("search");
          }}
        >
          Changer de produit
        </Button>
      </div>
    );

  const term = lookup.q?.trim() ?? "";
  const variants = products.flatMap((p) =>
    p.variants.map((v) => ({ ...v, name: p.name })),
  );
  return (
    <div className="space-y-3">
      {missing && (
        <p role="status" className="rounded-xl bg-muted p-4 text-sm">
          Ce produit n’est plus proposé au catalogue. Choisissez une autre
          référence.
        </p>
      )}
      <div>
        <label htmlFor="search">Rechercher un produit</label>
        <div className="relative">
          <Search
            aria-hidden
            className="absolute left-3 top-3.5 text-muted-foreground"
            size={18}
          />
          <input
            id="search"
            type="search"
            autoComplete="off"
            className="pl-10"
            placeholder="Ordinateur, tablette, marque…"
            value={lookup.q ?? ""}
            maxLength={120}
            aria-invalid={invalid}
            aria-describedby={invalid ? "search-error" : undefined}
            onChange={(e) => {
              setTyped(true);
              setMissing(false);
              search({ q: e.target.value });
            }}
            // Entrée dans la recherche ne doit pas lancer la comparaison.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
        </div>
        {invalid && (
          <p
            id="search-error"
            role="alert"
            className="mt-1 text-xs text-red-700"
          >
            Choisissez un produit dans la liste
          </p>
        )}
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {searching
          ? "Recherche en cours…"
          : error
            ? ""
            : variants.length
              ? `${variants.length}${products.length === 50 ? "+" : ""} référence${variants.length > 1 ? "s" : ""} trouvée${variants.length > 1 ? "s" : ""}`
              : term
                ? "Aucun produit ne correspond à votre recherche. Essayez une marque ou un autre mot."
                : "Aucun produit validé pour le moment"}
      </p>
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSearching(true);
              setError("");
              setAttempt(attempt + 1);
            }}
          >
            Réessayer
          </Button>
        </div>
      )}
      {variants.length > 0 && (
        <ul
          aria-label="Références disponibles"
          aria-busy={searching}
          className={`grid gap-2 sm:grid-cols-2 ${searching ? "opacity-50" : ""}`}
        >
          {variants.slice(0, all ? undefined : VISIBLE).map((variant) => (
            <li key={variant.id}>
              <button
                type="button"
                disabled={searching}
                className="h-full w-full rounded-xl border border-border p-3 text-left text-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => {
                  onSelect(variant);
                  focus("produit-choisi");
                }}
              >
                <span className="line-clamp-2 font-medium">{variant.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {pack(variant)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!all && variants.length > VISIBLE && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => showAll(true)}
        >
          Afficher les {variants.length} références
        </Button>
      )}
    </div>
  );
}
