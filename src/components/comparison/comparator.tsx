"use client";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  ArrowRight,
  LoaderCircle,
  MapPin,
  PackageSearch,
  Search,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { countries, type CountryCode } from "@/features/countries";
import { formatXof } from "@/lib/utils";
import type { PublicComparisonOffer } from "@/features/comparison/engine";
interface Product {
  id: string;
  name: string;
  variants: { id: string; label: string; unit: string; packSize: number }[];
}
interface City {
  id: string;
  name: string;
  zones: { id: string; name: string }[];
}
const formSchema = z.object({
  variantId: z.string().min(1, "Choisissez un produit"),
  cityId: z.string().min(1, "Choisissez une ville"),
  zoneId: z.string().min(1, "Choisissez une zone"),
  quantity: z.number().int().min(1).max(100_000),
  buyerType: z.enum(["PUBLIC", "PROFESSIONAL"]),
  organizationId: z.string(),
});
type FormValues = z.infer<typeof formSchema>;
export function Comparator({
  initialSearch = "",
  initialVariantId,
  country = "ML",
  demo = false,
}: {
  initialSearch?: string;
  /** Variante présélectionnée depuis une fiche produit publique. */
  initialVariantId?: string;
  country?: CountryCode;
  demo?: boolean;
}) {
  const [catalogSearching, setCatalogSearching] = useState(false);
  const [organizations, setOrganizations] = useState<
    { id: string; name: string }[]
  >([]);
  const [products, setProducts] = useState<Product[]>([]),
    [cities, setCities] = useState<City[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [offers, setOffers] = useState<PublicComparisonOffer[] | null>(null),
    [search, setSearch] = useState(initialSearch),
    // Fiche d'origine, gardée dans la liste tant qu'aucune recherche n'est saisie.
    [pinned, setPinned] = useState<Product | null>(null),
    [configured, setConfigured] = useState(true);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      quantity: 1,
      cityId: "",
      zoneId: "",
      variantId: "",
      buyerType: "PUBLIC",
      organizationId: "",
    },
  });
  const cityId = useWatch({ control, name: "cityId" });
  const selectedZones = cities.find((city) => city.id === cityId)?.zones ?? [];
  // Une ville avec une seule zone (zone par défaut « Toute la ville ») la présélectionne.
  const onlyZoneId = selectedZones.length === 1 ? selectedZones[0].id : "";
  useEffect(() => {
    if (onlyZoneId) setValue("zoneId", onlyZoneId);
  }, [onlyZoneId, setValue]);
  const buyerType = useWatch({ control, name: "buyerType" });
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const responses = await Promise.all([
          fetch(
            demo
              ? `/api/public/catalog?demo=true&q=${encodeURIComponent(initialSearch)}`
              : initialVariantId
                ? `/api/public/catalog?${new URLSearchParams({ variantId: initialVariantId })}`
                : initialSearch
                  ? `/api/public/catalog?${new URLSearchParams({ q: initialSearch })}`
                  : "/api/public/catalog",
            { signal: abort.signal },
          ),
          fetch(
            demo
              ? `/api/public/locations?demo=true&country=${country}`
              : country === "ML"
                ? "/api/public/locations"
                : `/api/public/locations?country=${country}`,
            { signal: abort.signal },
          ),
          fetch(
            demo
              ? "/api/account/organizations?demo=true"
              : "/api/account/organizations",
            { signal: abort.signal },
          ),
        ]);
        if (responses.some((r) => !r.ok))
          throw new Error(
            "Le catalogue est temporairement indisponible. Réessayez plus tard.",
          );
        const [catalog, locations, account] = await Promise.all(
          responses.map((r) => r.json()),
        );
        setOrganizations(account.organizations);
        setProducts(catalog.products);
        if (initialVariantId && !demo)
          setPinned(
            (catalog.products as Product[]).find((p) =>
              p.variants.some((v) => v.id === initialVariantId),
            ) ?? null,
          );
        setCities(locations.cities);
        if (country === "ML" && !demo) {
          const bamako = (locations.cities as City[]).find(
            (city) => city.name.toLocaleLowerCase("fr") === "bamako",
          );
          if (bamako) setValue("cityId", bamako.id);
        }
        setConfigured(catalog.configured && locations.configured);
      } catch (e) {
        if (!abort.signal.aborted)
          setError(e instanceof Error ? e.message : "Chargement impossible");
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [initialSearch, initialVariantId, country, demo, setValue]);
  // Sélection appliquée une fois l'option rendue, pour que la liste l'affiche.
  useEffect(() => {
    if (pinned && initialVariantId)
      setValue("variantId", initialVariantId, { shouldValidate: true });
  }, [pinned, initialVariantId, setValue]);
  const listed = pinned
    ? [pinned, ...products.filter((p) => p.id !== pinned.id)]
    : products;
  useEffect(() => {
    if (loading) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setCatalogSearching(true);
      try {
        const response = await fetch(
          `/api/public/catalog?${new URLSearchParams({ q: search.trim(), ...(demo ? { demo: "true" } : {}) })}`,
          { signal: abort.signal },
        );
        if (!response.ok)
          throw new Error("La recherche est temporairement indisponible.");
        const catalog = await response.json();
        if (!abort.signal.aborted) setProducts(catalog.products);
      } catch (error) {
        if (!abort.signal.aborted) {
          setProducts([]);
          setError(
            error instanceof Error ? error.message : "Recherche impossible",
          );
        }
      } finally {
        if (!abort.signal.aborted) setCatalogSearching(false);
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [search, loading, demo]);
  async function submit(values: FormValues) {
    setError("");
    setOffers(null);
    try {
      const response = await fetch(
        `/api/public/comparison?${new URLSearchParams({ ...(demo ? { demo: "true" } : {}), country, variantId: values.variantId, cityId: values.cityId, zoneId: values.zoneId, buyerType: values.buyerType, quantity: String(values.quantity), ...(values.organizationId ? { organizationId: values.organizationId } : {}) })}`,
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error ?? "Comparaison indisponible");
      setOffers(data.offers);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Comparaison indisponible");
    }
  }
  return (
    <div
      id="comparer"
      className="scroll-mt-8 min-w-0 rounded-2xl border border-border bg-white p-5 shadow-[0_8px_32px_-20px_#134e4a40] sm:p-8"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">
            Trouvez l’offre qui vous convient
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Le prix total, pour votre quantité et votre lieu de livraison.
          </p>
        </div>
        <span className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-semibold text-primary">
          {buyerType === "PUBLIC" ? "Tarifs publics" : "Tarifs professionnels"}
        </span>
      </div>
      {loading ? (
        <div role="status" className="animate-pulse space-y-3">
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
          <span className="sr-only">Chargement du catalogue</span>
        </div>
      ) : (
        <>
          {!configured && (
            <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
              <strong>Le catalogue se prépare.</strong> Les offres seront
              disponibles après validation des produits, des fournisseurs et de
              leurs tarifs actuels.
            </div>
          )}
          {configured && !cities.length && (
            <p
              role="status"
              className="mb-5 rounded-xl bg-muted p-4 text-sm text-muted-foreground"
            >
              Aucune ville de livraison n’est encore disponible pour{" "}
              {countries.find((c) => c.code === country)?.name}. Les offres
              apparaîtront après validation des zones desservies.
            </p>
          )}
          <form onSubmit={handleSubmit(submit)} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="buyerType">Vous achetez en tant que</label>
                <select id="buyerType" {...register("buyerType")}>
                  <option value="PUBLIC">Particulier — prix publics</option>
                  <option value="PROFESSIONAL">
                    Entreprise — tarifs professionnels
                  </option>
                </select>
              </div>
              {buyerType === "PROFESSIONAL" && (
                <div>
                  <label htmlFor="organization">Entreprise vérifiée</label>
                  <select id="organization" {...register("organizationId")}>
                    <option value="">Sélectionnez votre entreprise</option>
                    {organizations.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                  {!organizations.length && (
                    <p className="mt-2 text-xs text-muted-foreground">
                      <a href="/connexion" className="text-primary underline">
                        Connectez-vous
                      </a>{" "}
                      avec un compte entreprise vérifié.
                    </p>
                  )}
                </div>
              )}
            </div>
            <div>
              <label htmlFor="search">Rechercher un produit</label>
              <div className="relative">
                <Search
                  className="absolute left-3 top-3.5 text-muted-foreground"
                  size={18}
                />
                <input
                  id="search"
                  className="pl-10"
                  placeholder="Papier A4, imprimante, ordinateur…"
                  value={search}
                  maxLength={120}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPinned(null);
                    setValue("variantId", "");
                    setOffers(null);
                    setError("");
                    setCatalogSearching(true);
                  }}
                />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Recherchez plusieurs mots, par exemple « ordinateur HP ».
                Choisissez ensuite une référence parmi les résultats.
              </p>
            </div>
            <div
              role="status"
              aria-live="polite"
              className="text-sm text-muted-foreground"
            >
              {catalogSearching
                ? "Recherche en cours…"
                : `${products.length}${products.length === 50 ? "+" : ""} référence${products.length > 1 ? "s" : ""} trouvée${products.length > 1 ? "s" : ""}`}
              {!catalogSearching &&
                !products.length &&
                search.trim() &&
                " — essayez une marque ou un autre mot. Certains produits ne sont pas encore publiés."}
            </div>
            {!catalogSearching && search.trim() && products.length > 0 && (
              <div
                className="grid gap-2 sm:grid-cols-2"
                aria-label="Résultats de recherche"
              >
                {products.slice(0, 6).flatMap((product) =>
                  product.variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      className="rounded-xl border border-border p-3 text-left text-sm hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
                      onClick={() => {
                        setValue("variantId", variant.id, {
                          shouldValidate: true,
                        });
                        setOffers(null);
                        document.getElementById("variant")?.focus();
                      }}
                    >
                      <span className="line-clamp-2 font-medium">
                        {product.name}
                      </span>
                      <span className="mt-2 block text-xs text-primary">
                        Choisir · {variant.unit} × {variant.packSize}
                      </span>
                    </button>
                  )),
                )}
              </div>
            )}
            <div>
              <label htmlFor="variant">Produit et conditionnement</label>
              <select
                id="variant"
                {...register("variantId")}
                disabled={catalogSearching}
                aria-busy={catalogSearching}
                aria-invalid={Boolean(errors.variantId)}
              >
                <option value="">
                  {catalogSearching
                    ? "Recherche en cours…"
                    : listed.length
                      ? "Sélectionnez un produit"
                      : search.trim()
                        ? "Aucun produit ne correspond à votre recherche"
                        : "Aucun produit validé pour le moment"}
                </option>
                {listed.flatMap((p) =>
                  p.variants.map((v) => (
                    <option key={v.id} value={v.id}>
                      {p.name} · {v.label} · {v.unit} × {v.packSize}
                    </option>
                  )),
                )}
              </select>
              {errors.variantId && (
                <p role="alert" className="mt-1 text-xs text-red-700">
                  {errors.variantId.message}
                </p>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-[1fr_1fr_120px]">
              <div>
                <label htmlFor="city">Ville de livraison</label>
                <select
                  id="city"
                  disabled={!cities.length}
                  {...register("cityId", {
                    onChange: () => setValue("zoneId", ""),
                  })}
                >
                  <option value="">
                    {cities.length
                      ? "Choisir une ville"
                      : "Aucune ville configurée"}
                  </option>
                  {cities.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {errors.cityId && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.cityId.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="zone">Zone de livraison</label>
                <select
                  id="zone"
                  disabled={!cityId || !selectedZones.length}
                  {...register("zoneId")}
                >
                  <option value="">
                    {cityId && !selectedZones.length
                      ? "Aucune zone configurée pour cette ville"
                      : "Choisir une zone"}
                  </option>
                  {cities
                    .find((c) => c.id === cityId)
                    ?.zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                </select>
                {cityId && !selectedZones.length && (
                  <p
                    role="status"
                    className="mt-2 text-xs text-muted-foreground"
                  >
                    Les zones desservies dans cette ville restent à confirmer.
                    La recherche de produits est disponible.
                  </p>
                )}
                {errors.zoneId && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    {errors.zoneId.message}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="quantity">Quantité</label>
                <input
                  id="quantity"
                  type="number"
                  min={1}
                  max={100000}
                  {...register("quantity", { valueAsNumber: true })}
                />
                {errors.quantity && (
                  <p role="alert" className="mt-1 text-xs text-red-700">
                    Quantité entre 1 et 100 000
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-col justify-between gap-4 border-t border-border pt-5 sm:flex-row sm:items-center">
              <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                Vous achetez pour une entreprise ? Les tarifs professionnels
                nécessitent un compte entreprise vérifié.
              </p>
              <Button
                type="submit"
                size="lg"
                disabled={
                  isSubmitting ||
                  catalogSearching ||
                  !products.length ||
                  !cities.length ||
                  (Boolean(cityId) && !selectedZones.length) ||
                  (buyerType === "PROFESSIONAL" && !organizations.length)
                }
              >
                {isSubmitting ? (
                  <LoaderCircle size={17} className="animate-spin" />
                ) : (
                  <Search size={17} />
                )}
                Comparer les offres <ArrowRight size={17} />
              </Button>
            </div>
          </form>
        </>
      )}
      {error && (
        <p
          role="alert"
          className="mt-5 flex items-center gap-2 rounded-xl bg-red-50 p-4 text-sm text-red-800"
        >
          <AlertCircle size={17} />
          {error}
        </p>
      )}
      {offers !== null && (
        <div aria-live="polite" className="mt-7 border-t border-border pt-6">
          {offers.length > 0 && (
            <div
              className="comparison-metrics"
              aria-label="Indicateurs de comparaison"
            >
              {[
                ["Offres comparées", String(offers.length)],
                [
                  "Total livré le plus bas",
                  formatXof(
                    String(Math.min(...offers.map((o) => Number(o.total)))),
                  ),
                ],
                [
                  "Écart entre les offres",
                  formatXof(
                    String(
                      Math.max(...offers.map((o) => Number(o.total))) -
                        Math.min(...offers.map((o) => Number(o.total))),
                    ),
                  ),
                ],
                [
                  "Délai maximum le plus court",
                  `${Math.min(...offers.map((o) => o.deliveryMaxDays))} jours`,
                ],
              ].map(([label, value]) => (
                <div className="metric-card" key={label}>
                  <p>{label}</p>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          )}
          <h3 className="mb-4 font-bold">
            {offers.length} offre{offers.length > 1 ? "s" : ""} éligible
            {offers.length > 1 ? "s" : ""}
          </h3>
          {!offers.length ? (
            <div className="rounded-xl bg-muted p-6 text-center">
              <PackageSearch className="mx-auto mb-3 text-primary" />
              <p>Aucune offre disponible pour ces critères.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Essayez une autre quantité ou une autre zone.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {offers.map((o) => (
                <article
                  key={o.token}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border p-5"
                >
                  <div>
                    <h4 className="font-semibold">
                      {o.label}{" "}
                      {o.lowestPrice && (
                        <span className="ml-2 rounded-full bg-teal-50 px-2 py-1 text-xs text-primary">
                          Prix le plus bas
                        </span>
                      )}
                    </h4>
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Truck size={14} />
                      {o.deliveryMinDays} à {o.deliveryMaxDays} jours
                      {o.fastestDelivery ? " · Livraison la plus rapide" : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-bold text-primary">
                      {formatXof(o.total)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      TTC · {o.quantity} unité(s) · livraison incluse
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Taxes : {formatXof(o.totalTax)} · Livraison HT :{" "}
                      {formatXof(o.deliveryNet)}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
          <p className="mt-4 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin size={12} /> Offres classées par total TTC croissant,
            livraison comprise. Disponibilité à revérifier à la commande.
          </p>
        </div>
      )}
    </div>
  );
}
