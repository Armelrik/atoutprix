import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { comparisonHref } from "@/features/comparison/criteria";
import { ordersEnabled } from "@/features/orders/config";
import { ORDER_HOLD_HOURS, orderSelection } from "@/features/orders/schema";
import { currentUserId } from "@/lib/permissions";
import { formatXof } from "@/lib/utils";
import { getSelectedOffer } from "@/server/services/orders";
import { OrderForm } from "./order-form";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Commander",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!ordersEnabled()) notFound();
  const parsed = orderSelection.safeParse(await searchParams);
  if (!parsed.success) redirect("/comparaison");
  const selection = parsed.data;
  if (!(await currentUserId())) {
    const query = new URLSearchParams(
      Object.entries(selection).map(([k, v]) => [k, String(v)]),
    );
    redirect(
      `/connexion?${new URLSearchParams({ suite: `/commander?${query}` })}`,
    );
  }
  const selected = await getSelectedOffer(selection);
  // Revient aux mêmes critères : la comparaison est rejouée.
  const comparison = comparisonHref({
    variante: selection.variante,
    ville: selection.ville,
    zone: selection.zone,
    quantite: selection.quantite,
  });
  return (
    <DashboardShell active="orders">
      <main id="contenu" className="workspace-content space-y-6">
        <Link
          href={comparison}
          className="text-sm font-semibold text-primary underline"
        >
          Retour à la comparaison
        </Link>
        <h1>Réserver cette offre</h1>
        {!selected ? (
          <section className="tour-card">
            <h2 className="font-bold">Cette offre n’est plus disponible</h2>
            <p className="my-4">
              Le stock ou le tarif a changé pour cette quantité et cette zone.
            </p>
            <Link className="cta" href={comparison}>
              Relancer la comparaison
            </Link>
          </section>
        ) : (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <section className="tour-card space-y-4">
              <h2 className="text-xl font-semibold">
                {selected.variant.product.name}
              </h2>
              <p className="text-sm text-muted-foreground">
                {selected.variant.label} · {selected.variant.unit} ×{" "}
                {selected.variant.packSize}
              </p>
              <dl className="space-y-3 text-sm">
                {[
                  ["Quantité", String(selection.quantite)],
                  ["Livraison à", selected.destination],
                  [
                    "Délai annoncé",
                    `${selected.offer.deliveryMinDays} à ${selected.offer.deliveryMaxDays} jours`,
                  ],
                  [
                    "Accessoires inclus",
                    selected.offer.accessories.join(", ") || "Non précisés",
                  ],
                  ["Produits HT", formatXof(selected.offer.merchandiseNet)],
                  ["Livraison HT", formatXof(selected.offer.deliveryNet)],
                  ["Taxes", formatXof(selected.offer.totalTax)],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex justify-between gap-4 border-b border-border pb-2"
                  >
                    <dt>{label}</dt>
                    <dd className="text-right font-semibold">{value}</dd>
                  </div>
                ))}
              </dl>
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <span>Total TTC livré</span>
                <strong className="text-2xl text-primary">
                  {formatXof(selected.offer.total)}
                </strong>
              </p>
              <p className="rounded-xl bg-teal-50 p-4 text-sm leading-6">
                Le stock vous est réservé pendant {ORDER_HOLD_HOURS} heures.
                Atoutprix vous appelle pour confirmer. Sans confirmation, la
                réservation s’annule d’elle-même.
              </p>
            </section>
            <OrderForm
              selection={selection}
              total={selected.offer.total}
              orderKey={randomUUID()}
            />
          </div>
        )}
      </main>
    </DashboardShell>
  );
}
