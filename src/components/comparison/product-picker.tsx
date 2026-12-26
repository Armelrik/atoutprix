"use client";
import { useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  applyFacets,
  describeFacets,
  facetChoices,
  facetLabels,
  getFamily,
  type FacetFilter,
  type FacetKey,
  type Facets,
  type FamilyKey,
} from "@/features/catalog/guide";
import type { ComparisonCriteria } from "@/features/comparison/criteria";
import { errorMessage, getJson } from "./api";
import { StepTitle } from "./step-title";

export interface SelectedVariant {
  id: string;
  name: string;
  label: string;
  unit: string;
  packSize: number;
  facets: Facets;
}
type Family = { key: FamilyKey; label: string; count: number };
type Lookup = Pick<
  ComparisonCriteria,
  "q" | "famille" | "produit" | "variante"
>;

const VISIBLE = 6;
/** Critères montrés d’emblée ; les autres se déplient. */
const MAIN_FACETS = 3;
const pack = (v: SelectedVariant) =>
  `${v.label === v.unit ? "" : `${v.label} · `}${v.unit} × ${v.packSize}`;
const plural = (n: number) =>
  `${n} référence${n > 1 ? "s" : ""} trouvée${n > 1 ? "s" : ""}`;
const focus = (id: string) =>
  requestAnimationFrame(() => document.getElementById(id)?.focus());

/** Étapes 1 et 2 : la famille (ou une recherche), puis les caractéristiques. */
export function ProductPicker({
  initial,
  selected,
  onSelect,
  onConfigured,
}: {
  initial: ComparisonCriteria;
  selected: SelectedVariant | null;
  onSelect: (variant: SelectedVariant | null) => void;
  onConfigured: (configured: boolean) => void;
}) {
  const [lookup, setLookup] = useState<Lookup>(() =>
    initial.variante
      ? { variante: initial.variante }
      : initial.produit
        ? { produit: initial.produit }
        : initial.q
          ? { q: initial.q }
          : { famille: initial.famille },
  );
  const [typed, setTyped] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [families, setFamilies] = useState<Family[]>([]);
  const [items, setItems] = useState<SelectedVariant[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [filter, setFilter] = useState<FacetFilter>({});
  const [searching, setSearching] = useState(true);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [all, showAll] = useState(false);
  const [allFacets, showAllFacets] = useState(false);

  function search(next: Lookup, typing = false) {
    setTyped(typing);
    setSearching(true);
    setError("");
    setItems([]);
    setFilter({});
    showAll(false);
    showAllFacets(false);
    setLookup(next);
  }

  useEffect(() => {
    const abort = new AbortController();
    const { q, famille, produit, variante } = lookup;
    const term = q?.trim();
    // Chaque étape ne charge que ce qu'elle affiche.
    const url = variante
      ? `/api/public/catalog?${new URLSearchParams({ variante })}`
      : produit
        ? `/api/public/catalog?${new URLSearchParams({ produit })}`
        : term
          ? `/api/public/catalog?${new URLSearchParams({ q: term })}`
          : famille
            ? `/api/public/guide?famille=${famille}`
            : "/api/public/guide";
    const timer = setTimeout(
      async () => {
        try {
          const data = await getJson<{
            configured: boolean;
            families?: Family[];
            items?: SelectedVariant[];
            truncated?: boolean;
          }>(url, abort.signal);
          onConfigured(data.configured);
          const found = data.items ?? [];
          if ((variante || produit) && !found.length) {
            setMissing(data.configured);
            setLookup({});
            return;
          }
          if (data.families) setFamilies(data.families);
          setItems(found);
          setTruncated(Boolean(data.truncated));
          setSearching(false);
          const direct = variante
            ? found.find((v) => v.id === variante)
            : produit && found.length === 1
              ? found[0]
              : undefined;
          if (direct) onSelect(direct);
        } catch (e) {
          if (abort.signal.aborted) return;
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

  if (selected) {
    const known = Object.entries(selected.facets).filter(
      ([key]) => key !== "accessoires",
    );
    return (
      <section aria-labelledby="etape-produit">
        <StepTitle id="etape-produit" done>
          Produit
        </StepTitle>
        <div
          id="produit-choisi"
          tabIndex={-1}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4 outline-none"
        >
          <div className="min-w-0">
            <p className="break-words font-semibold">{selected.name}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              {pack(selected)}
            </p>
            {known.length > 0 && (
              <p className="mt-1 text-sm text-muted-foreground">
                {known
                  .map(
                    ([key, values]) =>
                      `${facetLabels[key as FacetKey]} : ${values.join(", ")}`,
                  )
                  .join(" · ")}
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              onSelect(null);
              if (lookup.variante || lookup.produit) search({});
              focus("etape-produit");
            }}
          >
            Changer de produit
          </Button>
        </div>
      </section>
    );
  }

  const term = lookup.q?.trim() ?? "";
  const family = !term && lookup.famille ? getFamily(lookup.famille) : null;
  const listing = Boolean(term || family || lookup.produit);
  const choices = family ? facetChoices(family.key, items, filter) : [];
  const shown = applyFacets(items, filter);
  const unknown = Object.keys(filter).length
    ? items.filter((i) =>
        Object.entries(filter).some(([key]) => !i.facets[key as FacetKey]),
      ).length
    : 0;
  const status = (
    <>
      <p role="status" className="text-sm text-muted-foreground">
        {searching
          ? "Recherche en cours…"
          : error
            ? ""
            : listing
              ? shown.length
                ? plural(shown.length) +
                  (truncated
                    ? " — précisez votre recherche pour tout voir"
                    : "")
                : term
                  ? "Aucun produit ne correspond à votre recherche. Essayez une marque ou un autre mot."
                  : "Aucune référence pour ce choix."
              : families.length
                ? ""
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
      {listing && shown.length > 0 && (
        <ul
          aria-label="Références disponibles"
          className="grid gap-2 sm:grid-cols-2"
        >
          {shown.slice(0, all ? undefined : VISIBLE).map((variant) => (
            <li key={variant.id}>
              <button
                type="button"
                className="h-full w-full rounded-xl border border-border p-3 text-left text-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() => {
                  onSelect(variant);
                  focus("produit-choisi");
                }}
              >
                <span className="line-clamp-3 font-medium">{variant.name}</span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  {[
                    ...describeFacets(variant.facets).map((f) => f.value),
                    pack(variant),
                  ].join(" · ")}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {listing && !all && shown.length > VISIBLE && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => showAll(true)}
        >
          Afficher les {shown.length} références
        </Button>
      )}
    </>
  );

  if (family)
    return (
      <>
        <section aria-labelledby="etape-produit">
          <StepTitle id="etape-produit" done>
            Produit
          </StepTitle>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 p-4">
            <p className="font-semibold">{family.label}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                search({});
                focus("etape-produit");
              }}
            >
              Changer
            </Button>
          </div>
        </section>
        <section
          aria-labelledby="etape-caracteristiques"
          className="space-y-5 border-t border-border pt-6"
        >
          <StepTitle id="etape-caracteristiques" step={2}>
            Caractéristiques
          </StepTitle>
          {choices.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Lues dans les fiches du catalogue, à confirmer avec l’offre.
            </p>
          )}
          {choices
            .filter(
              ({ key }, i) =>
                allFacets || i < MAIN_FACETS || filter[key] !== undefined,
            )
            .map(({ key, options }) => (
              <fieldset key={key}>
                <legend className="mb-2 text-sm font-semibold">
                  {facetLabels[key]}
                </legend>
                <div className="flex flex-wrap gap-2">
                  {options.map(({ value, count }) => {
                    const active = filter[key] === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={active}
                        aria-label={`${facetLabels[key]} : ${value}, ${count}`}
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${active ? "border-primary bg-primary text-white" : "border-border bg-white hover:border-primary"}`}
                        onClick={() => {
                          const next = { ...filter };
                          if (active) delete next[key];
                          else next[key] = value;
                          setFilter(next);
                          showAll(false);
                        }}
                      >
                        {active && <Check size={15} aria-hidden />}
                        {value}
                        <span className={active ? "" : "text-muted-foreground"}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          {!allFacets && choices.length > MAIN_FACETS && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => showAllFacets(true)}
            >
              Plus de critères
            </Button>
          )}
          {unknown > 0 && (
            <p className="text-sm text-muted-foreground">
              {unknown} autre{unknown > 1 ? "s" : ""} référence
              {unknown > 1 ? "s" : ""} ne précise{unknown > 1 ? "nt" : ""} pas
              ces caractéristiques.{" "}
              <button
                type="button"
                className="text-primary underline"
                onClick={() => setFilter({})}
              >
                Tout afficher
              </button>
            </p>
          )}
          {status}
        </section>
      </>
    );

  return (
    <section aria-labelledby="etape-produit" className="space-y-4">
      <StepTitle id="etape-produit" step={1}>
        Produit
      </StepTitle>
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
            onChange={(e) => {
              setMissing(false);
              search({ q: e.target.value }, true);
            }}
            // Entrée dans la recherche ne doit pas lancer la comparaison.
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
          />
        </div>
      </div>
      {!listing && families.length > 0 && (
        <div>
          <p className="mb-2 text-sm font-semibold">Ou choisissez un type</p>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {families.map(({ key, label, count }) => (
              <li key={key}>
                <button
                  type="button"
                  className="flex h-full min-h-16 w-full flex-col justify-center rounded-xl border border-border px-4 py-3 text-left hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                  onClick={() => {
                    setMissing(false);
                    search({ famille: key });
                    focus("etape-caracteristiques");
                  }}
                >
                  <span className="font-semibold">{label}</span>
                  <span className="text-xs text-muted-foreground">
                    {count} produit{count > 1 ? "s" : ""}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {status}
    </section>
  );
}
