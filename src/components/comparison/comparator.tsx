"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowRight, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { countries, type CountryCode } from "@/features/countries";
import {
  comparisonHref,
  type ComparisonCriteria,
} from "@/features/comparison/criteria";
import type { PublicComparisonOffer } from "@/features/comparison/engine";
import { errorMessage, getJson } from "./api";
import { OfferResults } from "./offer-results";
import { StepTitle } from "./step-title";
import { ProductPicker, type SelectedVariant } from "./product-picker";

interface City {
  id: string;
  name: string;
  zones: { id: string; name: string }[];
}
interface Organization {
  id: string;
  name: string;
}
const formSchema = z
  .object({
    variantId: z.string().min(1),
    cityId: z.string().min(1, "Choisissez une ville"),
    zoneId: z.string().min(1, "Choisissez une zone"),
    quantity: z
      .number("Quantité entre 1 et 100 000")
      .int("Quantité entière uniquement")
      .min(1, "Quantité entre 1 et 100 000")
      .max(100_000, "Quantité entre 1 et 100 000"),
    buyerType: z.enum(["PUBLIC", "PROFESSIONAL"]),
    organizationId: z.string(),
  })
  .refine((v) => v.buyerType === "PUBLIC" || v.organizationId, {
    path: ["organizationId"],
    message: "Choisissez votre entreprise",
  });
type FormValues = z.infer<typeof formSchema>;

const toCriteria = (v: FormValues): ComparisonCriteria => ({
  variante: v.variantId,
  ville: v.cityId || undefined,
  zone: v.zoneId || undefined,
  quantite: v.quantity,
  entreprise:
    v.buyerType === "PROFESSIONAL" && v.organizationId
      ? v.organizationId
      : undefined,
});

/** Parcours unique : produit, livraison, offres. `initial` vient de l'adresse. */
export function Comparator({
  initial,
  country,
  ordersOpen,
  onCompared,
}: {
  initial: ComparisonCriteria;
  country: CountryCode;
  ordersOpen: boolean;
  /** Critères comparés, à refléter dans l'adresse. */
  onCompared: (criteria: ComparisonCriteria) => void;
}) {
  const [variant, setVariant] = useState<SelectedVariant | null>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [locationError, setLocationError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [configured, setConfigured] = useState({
    catalog: true,
    locations: true,
  });
  const [publicOnly, setPublicOnly] = useState(false);
  const [error, setError] = useState("");
  // Les offres gardent leurs critères : le formulaire peut changer ensuite.
  const [result, setResult] = useState<{
    values: FormValues;
    summary: string;
    offers: PublicComparisonOffer[];
  } | null>(null);
  const running = useRef<AbortController | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    getValues,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      quantity: initial.quantite ?? 1,
      cityId: "",
      zoneId: "",
      variantId: "",
      buyerType: initial.entreprise ? "PROFESSIONAL" : "PUBLIC",
      organizationId: "",
    },
  });
  // Listes contrôlées : la valeur peut être fixée avant l’affichage des options.
  const cityId = useWatch({ control, name: "cityId" });
  const zoneId = useWatch({ control, name: "zoneId" });
  const organizationId = useWatch({ control, name: "organizationId" });
  const buyerType = useWatch({ control, name: "buyerType" });
  const zones = cities.find((city) => city.id === cityId)?.zones ?? [];

  /** Un critère a changé : les offres affichées ne valent plus. */
  const invalidate = useCallback(() => {
    running.current?.abort();
    setResult(null);
    setError("");
  }, []);
  const select = useCallback(
    (next: SelectedVariant | null) => {
      invalidate();
      setVariant(next);
      setValue("variantId", next?.id ?? "");
    },
    [invalidate, setValue],
  );
  const catalogConfigured = useCallback(
    (catalog: boolean) => setConfigured((c) => ({ ...c, catalog })),
    [],
  );
  const chooseCity = useCallback(
    (city: City | undefined, zone?: string) => {
      setValue("cityId", city?.id ?? "");
      // Une ville avec une seule zone (« Toute la ville ») la présélectionne.
      const only = city?.zones.length === 1 ? city.zones[0].id : "";
      setValue("zoneId", city?.zones.some((z) => z.id === zone) ? zone! : only);
      clearErrors(["cityId", "zoneId"]);
    },
    [setValue, clearErrors],
  );

  const { ville, zone: initialZone, entreprise } = initial;
  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const [locations, account] = await Promise.all([
          getJson<{ cities: City[]; configured: boolean }>(
            country === "ML"
              ? "/api/public/locations"
              : `/api/public/locations?country=${country}`,
            abort.signal,
          ),
          // Les tarifs publics restent comparables si le compte est injoignable.
          getJson<{ organizations: Organization[] }>(
            "/api/account/organizations",
            abort.signal,
          ).catch(() => ({ organizations: [] })),
        ]);
        if (abort.signal.aborted) return;
        setCities(locations.cities);
        setConfigured((c) => ({ ...c, locations: locations.configured }));
        setOrganizations(account.organizations);
        const requested = locations.cities.find((c) => c.id === ville);
        const bamako =
          country === "ML"
            ? locations.cities.find(
                (c) => c.name.toLocaleLowerCase("fr") === "bamako",
              )
            : undefined;
        chooseCity(requested ?? bamako, initialZone);
        if (entreprise) {
          const member = account.organizations.some((o) => o.id === entreprise);
          setValue("organizationId", member ? entreprise : "");
          if (!member) setValue("buyerType", "PUBLIC");
          setPublicOnly(!member);
        }
      } catch (e) {
        if (!abort.signal.aborted) setLocationError(errorMessage(e));
      } finally {
        if (!abort.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [country, ville, initialZone, entreprise, attempt, chooseCity, setValue]);

  const compare = useCallback(
    async (values: FormValues) => {
      invalidate();
      const abort = new AbortController();
      running.current = abort;
      try {
        const data = await getJson<{ offers: PublicComparisonOffer[] }>(
          `/api/public/comparison?${new URLSearchParams({ country, variantId: values.variantId, cityId: values.cityId, zoneId: values.zoneId, buyerType: values.buyerType, quantity: String(values.quantity), ...(values.buyerType === "PROFESSIONAL" ? { organizationId: values.organizationId } : {}) })}`,
          abort.signal,
        );
        if (abort.signal.aborted) return;
        const city = cities.find((c) => c.id === values.cityId);
        setResult({
          values,
          offers: data.offers,
          summary: [
            `${variant?.name} × ${values.quantity}`,
            `${city?.name}, ${city?.zones.find((z) => z.id === values.zoneId)?.name}`,
            values.buyerType === "PUBLIC"
              ? "tarifs publics"
              : "tarifs professionnels",
          ].join(" · "),
        });
        onCompared(toCriteria(values));
        requestAnimationFrame(() => document.getElementById("offres")?.focus());
      } catch (e) {
        if (!abort.signal.aborted) setError(errorMessage(e));
      }
    },
    [cities, country, invalidate, onCompared, variant],
  );
  useEffect(() => () => running.current?.abort(), []);

  // Un lien complet affiche directement ses offres, une seule fois.
  const replay = useRef(
    Boolean(initial.variante && initial.ville && initial.zone),
  );
  useEffect(() => {
    if (!replay.current || loading || !variant) return;
    replay.current = false;
    const values = getValues();
    if (
      values.variantId === initial.variante &&
      values.cityId === initial.ville &&
      values.zoneId === initial.zone
    )
      void handleSubmit(compare)();
  }, [loading, variant, initial, getValues, handleSubmit, compare]);

  const accessories = variant?.facets.accessoires;
  return (
    <div className="min-w-0 rounded-2xl border border-border bg-white p-5 shadow-[0_8px_32px_-20px_#134e4a40] sm:p-8">
      {!(configured.catalog && configured.locations) && (
        <div className="mb-6 rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-900">
          <strong>Le catalogue se prépare.</strong> Les offres seront
          disponibles après validation des produits, des fournisseurs et de
          leurs tarifs actuels.
        </div>
      )}
      <form
        noValidate
        onChange={invalidate}
        onSubmit={(e) => void handleSubmit(compare)(e)}
        className="space-y-8"
      >
        {locationError && (
          <div
            role="alert"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-red-50 p-4 text-sm text-red-800"
          >
            {locationError}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLoading(true);
                setLocationError("");
                setAttempt(attempt + 1);
              }}
            >
              Réessayer
            </Button>
          </div>
        )}
        {!loading &&
          !locationError &&
          configured.locations &&
          !cities.length && (
            <p
              role="status"
              className="mb-5 rounded-xl bg-muted p-4 text-sm text-muted-foreground"
            >
              Aucune ville de livraison n’est encore disponible pour{" "}
              {countries.find((c) => c.code === country)?.name}. Les offres
              apparaîtront après validation des zones desservies.
            </p>
          )}
        {publicOnly && (
          <p role="status" className="mb-5 rounded-xl bg-muted p-4 text-sm">
            Les tarifs professionnels de ce lien ne sont pas accessibles avec
            votre compte. Les prix publics sont affichés.
          </p>
        )}
        <ProductPicker
          initial={initial}
          selected={variant}
          onSelect={select}
          onConfigured={catalogConfigured}
        />
        {/* La dernière étape n'apparaît qu'une fois la référence choisie. */}
        {variant && (
          <>
            <section
              aria-labelledby="etape-livraison"
              aria-busy={loading}
              className="border-t border-border pt-6"
            >
              <StepTitle id="etape-livraison" step={3}>
                Quantité, accessoires et livraison
              </StepTitle>
              <p className="mb-5 rounded-xl bg-muted p-4 text-sm">
                <strong>Accessoires fournis :</strong>{" "}
                {accessories
                  ? `${accessories.join(", ")} d’après la fiche du produit.`
                  : "non précisés sur la fiche."}{" "}
                Chaque offre indique ensuite ce que le vendeur inclut dans son
                prix.
              </p>
              <div className="grid gap-4 md:grid-cols-[120px_1fr_1fr]">
                <div>
                  <label htmlFor="quantity">Quantité</label>
                  <input
                    id="quantity"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={100000}
                    aria-invalid={Boolean(errors.quantity)}
                    {...register("quantity", {
                      valueAsNumber: true,
                    })}
                  />
                  <FieldError message={errors.quantity?.message} />
                </div>
                <div>
                  <label htmlFor="city">Ville de livraison</label>
                  <select
                    id="city"
                    value={cityId}
                    disabled={!cities.length}
                    aria-invalid={Boolean(errors.cityId)}
                    {...register("cityId", {
                      onChange: (e) => {
                        chooseCity(cities.find((c) => c.id === e.target.value));
                      },
                    })}
                  >
                    <option value="">
                      {loading
                        ? "Chargement…"
                        : cities.length
                          ? "Choisir une ville"
                          : "Aucune ville disponible"}
                    </option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <FieldError message={errors.cityId?.message} />
                </div>
                <div>
                  <label htmlFor="zone">Zone de livraison</label>
                  <select
                    id="zone"
                    value={zoneId}
                    disabled={!zones.length}
                    aria-invalid={Boolean(errors.zoneId)}
                    {...register("zoneId")}
                  >
                    <option value="">
                      {cityId && !zones.length
                        ? "Aucune zone desservie"
                        : "Choisir une zone"}
                    </option>
                    {zones.map((z) => (
                      <option key={z.id} value={z.id}>
                        {z.name}
                      </option>
                    ))}
                  </select>
                  {cityId && !zones.length && (
                    <p
                      role="status"
                      className="mt-2 text-xs text-muted-foreground"
                    >
                      Les zones desservies dans cette ville restent à confirmer.
                    </p>
                  )}
                  <FieldError message={errors.zoneId?.message} />
                </div>
              </div>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="buyerType">Tarifs</label>
                  <select
                    id="buyerType"
                    value={buyerType}
                    {...register("buyerType", {
                      onChange: () => {
                        setPublicOnly(false);
                        if (organizations.length === 1)
                          setValue("organizationId", organizations[0].id);
                      },
                    })}
                  >
                    <option value="PUBLIC">Prix publics</option>
                    <option value="PROFESSIONAL">
                      Tarifs professionnels (entreprise vérifiée)
                    </option>
                  </select>
                </div>
                {buyerType === "PROFESSIONAL" &&
                  (organizations.length ? (
                    <div>
                      <label htmlFor="organization">Entreprise vérifiée</label>
                      <select
                        id="organization"
                        value={organizationId}
                        aria-invalid={Boolean(errors.organizationId)}
                        {...register("organizationId")}
                      >
                        <option value="">Sélectionnez votre entreprise</option>
                        {organizations.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name}
                          </option>
                        ))}
                      </select>
                      <FieldError message={errors.organizationId?.message} />
                    </div>
                  ) : (
                    !loading && (
                      <p className="self-end text-sm text-muted-foreground">
                        <Link
                          href={`/connexion?${new URLSearchParams({ suite: comparisonHref({ variante: variant?.id }) })}`}
                          className="text-primary underline"
                        >
                          Connectez-vous
                        </Link>{" "}
                        avec un compte rattaché à une entreprise vérifiée.
                      </p>
                    )
                  ))}
              </div>
            </section>
            <Button
              type="submit"
              size="lg"
              className="w-full sm:w-auto"
              disabled={
                isSubmitting ||
                loading ||
                !configured.catalog ||
                !cities.length ||
                (Boolean(cityId) && !zones.length) ||
                (buyerType === "PROFESSIONAL" && !organizations.length)
              }
            >
              {isSubmitting && (
                <LoaderCircle size={17} aria-hidden className="animate-spin" />
              )}
              Comparer les offres <ArrowRight size={17} aria-hidden />
            </Button>
          </>
        )}
      </form>
      {error && (
        <p
          role="alert"
          className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {result && (
        <OfferResults
          offers={result.offers}
          summary={result.summary}
          orderHref={
            ordersOpen && result.values.buyerType === "PUBLIC"
              ? (o) =>
                  `/commander?${new URLSearchParams({ offre: o.token, variante: result.values.variantId, ville: result.values.cityId, zone: result.values.zoneId, quantite: String(o.quantity) })}`
              : undefined
          }
        />
      )}
    </div>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="mt-1 text-xs text-red-700">
      {message}
    </p>
  ) : null;
}
