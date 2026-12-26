"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowRight,
  Link2,
  MapPin,
  Package,
  PackageSearch,
  Truck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicComparisonOffer } from "@/features/comparison/engine";
import { sortAccessories } from "@/features/commerce/accessories";
import { formatXof } from "@/lib/utils";

const days = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;
const delay = (o: PublicComparisonOffer) =>
  o.deliveryMinDays === o.deliveryMaxDays
    ? days(o.deliveryMaxDays)
    : `${o.deliveryMinDays} à ${days(o.deliveryMaxDays)}`;

/** Étape 3 : offres éligibles, de la moins chère à la plus chère. */
export function OfferResults({
  offers,
  summary,
  orderHref,
}: {
  offers: PublicComparisonOffer[];
  summary: string;
  /** Absent quand la commande n'est pas ouverte pour ces critères. */
  orderHref?: (offer: PublicComparisonOffer) => string;
}) {
  const [copied, setCopied] = useState("");
  const [wanted, setWanted] = useState<string[]>([]);
  const sample = offers.some((o) => o.sample);
  const accessories = sortAccessories(offers.flatMap((o) => o.accessories));
  const shown = offers.filter((o) =>
    wanted.every((name) => o.accessories.includes(name)),
  );
  const totals = shown.map((o) => Number(o.total));
  const lowest = Math.min(...totals);
  return (
    <section
      aria-labelledby="offres"
      className="mt-7 border-t border-border pt-6"
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="offres"
            tabIndex={-1}
            className="text-lg font-bold outline-none"
          >
            {offers.length
              ? sample
                ? `${offers.length} offre${offers.length > 1 ? "s" : ""} d’exemple`
                : `${offers.length} offre${offers.length > 1 ? "s" : ""} disponible${offers.length > 1 ? "s" : ""}`
              : "Aucune offre disponible"}
          </h2>
          <p className="mt-1 break-words text-sm text-muted-foreground">
            {summary}
          </p>
        </div>
        <div className="max-w-full">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(location.href);
                setCopied("Lien copié");
              } catch {
                setCopied(location.href);
              }
            }}
          >
            <Link2 size={15} aria-hidden /> Copier le lien
          </Button>
          <p role="status" className="mt-1 break-all text-xs text-primary">
            {copied}
          </p>
        </div>
      </div>
      {!offers.length ? (
        <div className="rounded-xl bg-muted p-6 text-center">
          <PackageSearch aria-hidden className="mx-auto mb-3 text-primary" />
          <p>
            Aucun fournisseur ne propose ce produit pour cette quantité et cette
            destination.
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Essayez une autre quantité, une autre zone ou une autre référence.
          </p>
        </div>
      ) : (
        <>
          {sample && (
            <p className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <strong>Exemples fictifs.</strong> Aucun fournisseur ne livre
              encore ce produit dans cette zone. Ces prix, stocks et délais
              montrent le fonctionnement du comparateur : ils ne correspondent à
              aucune offre réelle.
            </p>
          )}
          {accessories.length > 0 && (
            <fieldset className="mb-5">
              <legend className="mb-2 text-sm font-semibold">
                Offres incluant
              </legend>
              <div className="flex flex-wrap gap-2">
                {accessories.map((name) => {
                  const active = wanted.includes(name);
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setWanted(
                          active
                            ? wanted.filter((w) => w !== name)
                            : [...wanted, name],
                        )
                      }
                      className={`min-h-11 rounded-full border px-4 text-sm ${active ? "border-primary bg-primary text-white" : "border-border bg-white"}`}
                    >
                      {name}
                    </button>
                  );
                })}
              </div>
              <p role="status" className="mt-2 text-sm text-muted-foreground">
                {wanted.length > 0 &&
                  (shown.length
                    ? `${shown.length} offre${shown.length > 1 ? "s" : ""} sur ${offers.length}`
                    : "Aucune offre ne réunit tous ces accessoires.")}
              </p>
            </fieldset>
          )}
          {shown.length > 1 && (
            <dl className="comparison-metrics">
              {[
                ["Total livré le plus bas", formatXof(lowest)],
                [
                  "Écart avec la plus chère",
                  formatXof(Math.max(...totals) - lowest),
                ],
                [
                  "Livraison la plus rapide",
                  days(Math.min(...shown.map((o) => o.deliveryMaxDays))),
                ],
              ].map(([label, value]) => (
                <div className="metric-card" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          <ol className="space-y-3">
            {shown.map((o, i) => {
              const cheapest = totals[i] === lowest;
              return (
                <li
                  key={o.token}
                  className={`rounded-xl border p-5 ${cheapest ? "border-primary" : "border-border"}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="font-semibold">
                        {o.label}{" "}
                        {o.sample && (
                          <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-xs text-amber-950">
                            Exemple
                          </span>
                        )}
                        {cheapest && (
                          <span className="ml-2 rounded-full bg-teal-50 px-2 py-1 text-xs text-primary">
                            Prix le plus bas
                          </span>
                        )}
                      </h3>
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Truck size={14} aria-hidden />
                        {delay(o)}
                        {o.fastestDelivery &&
                        offers.some((x) => !x.fastestDelivery)
                          ? " · Livraison la plus rapide"
                          : ""}
                      </p>
                      <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                        <Package size={14} aria-hidden className="shrink-0" />
                        {o.accessories.length
                          ? `Inclus : ${o.accessories.join(", ")}`
                          : "Accessoires non précisés"}
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="text-xl font-bold text-primary">
                        {formatXof(o.total)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        TTC · {o.quantity} unité(s) · livraison incluse
                      </p>
                      {!cheapest && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          + {formatXof(totals[i] - lowest)} par rapport à la
                          moins chère
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                    <details className="min-w-0 grow text-sm">
                      <summary className="cursor-pointer font-semibold text-primary">
                        Détail du prix
                      </summary>
                      <dl className="mt-3 max-w-sm space-y-2">
                        {[
                          [
                            `Produits HT (${o.quantity} × ${formatXof(o.unitNet)})`,
                            o.merchandiseNet,
                          ],
                          ["Livraison HT", o.deliveryNet],
                          ["Taxes", o.totalTax],
                          ["Total TTC livré", o.total],
                        ].map(([label, amount]) => (
                          <div
                            key={label}
                            className="flex justify-between gap-4"
                          >
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd className="shrink-0 font-semibold">
                              {formatXof(amount)}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                    {orderHref && !o.sample && (
                      <Link
                        className="cta"
                        aria-label={`Réserver l’o${o.label.slice(1)}`}
                        href={orderHref(o)}
                      >
                        Réserver <ArrowRight size={16} aria-hidden />
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}
      {offers.length > 0 && (
        <p className="mt-4 flex items-start gap-1 text-xs text-muted-foreground">
          <MapPin size={12} aria-hidden className="mt-0.5 shrink-0" />
          Offres classées par total TTC croissant, livraison comprise.
          {!sample && " Disponibilité à revérifier à la commande."}
        </p>
      )}
    </section>
  );
}
