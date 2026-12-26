import Link from "next/link";
import { redirect } from "next/navigation";
import { accessoryNames } from "@/features/commerce/accessories";
import { formatXof } from "@/lib/utils";
import {
  listSupplierOffers,
  requireSupplier,
} from "@/server/services/supplier-portal";
import { ActionForm } from "../action-form";
import { saveOffer } from "../actions";
import { SupplierFrame } from "../frame";
import { guarded } from "../guard";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Mes offres",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { organizationId } = await params;
  const query = await searchParams;
  const data = await guarded(async () => {
    const { can } = await requireSupplier(organizationId);
    // Un rôle logistique seul n'a pas accès aux tarifs.
    if (!can("supplier:catalog:manage") && can("supplier:logistics:manage"))
      redirect(`/fournisseur/${organizationId}/commandes`);
    return listSupplierOffers(organizationId, query.page, query.q);
  });
  const url = (page: number) =>
    `?${new URLSearchParams({ q: data.q, page: String(page) })}`;
  return (
    <SupplierFrame organizationId={organizationId} supplier={data} tab="">
      <form className="flex flex-wrap gap-2">
        <input
          key={data.q}
          className="min-w-0 flex-1 rounded-xl border border-border bg-white p-3"
          type="search"
          name="q"
          maxLength={100}
          defaultValue={data.q}
          aria-label="Rechercher une offre"
          placeholder="Produit ou référence"
        />
        <button className="cta secondary">Rechercher</button>
      </form>
      {!data.offers.length && (
        <section className="tour-card">
          <p className="mb-4">
            {data.q
              ? "Aucune offre ne correspond à cette recherche."
              : "Vous n’avez pas encore d’offre. Importez votre fichier de prix pour commencer."}
          </p>
          {!data.q && (
            <Link
              className="cta"
              href={`/fournisseur/${organizationId}/import`}
            >
              Importer un fichier
            </Link>
          )}
        </section>
      )}
      {data.offers.map((o) => (
        <article key={o.id} className="tour-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="break-words text-lg font-semibold">{o.product}</h2>
              <p className="text-sm text-muted-foreground">
                {o.label} · Réf. {o.supplierSku}
              </p>
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${o.hiddenBecause ? "bg-stone-200 text-stone-800" : "bg-teal-100 text-teal-950"}`}
            >
              {o.hiddenBecause ?? "Visible par les clients"}
            </span>
          </div>
          <p className="mt-3 text-sm">
            Stock : <b>{o.onHand}</b>
            {o.reserved > 0 && ` dont ${o.reserved} réservé(s)`}
            {o.prices[0] &&
              ` · ${o.prices.length > 1 ? "À partir de" : "Prix HT :"} ${formatXof(Math.min(...o.prices.map((p) => Number(p.unitNet))))}`}
          </p>
          <p className="mt-1 text-sm">
            Accessoires inclus :{" "}
            {o.accessories.length ? o.accessories.join(", ") : "non précisés"}
          </p>
          <details className="mt-4">
            <summary className="cta secondary">Modifier</summary>
            <div className="mt-4">
              <ActionForm
                action={saveOffer}
                hidden={{ organizationId, id: o.id, version: o.version }}
                submit="Enregistrer"
              >
                <label className="max-w-56">
                  Stock total
                  <input
                    name="onHand"
                    type="number"
                    min={o.reserved}
                    required
                    defaultValue={o.onHand}
                  />
                </label>
                {o.prices.map((p) => (
                  <fieldset
                    key={p.id}
                    className="grid gap-3 border-t border-border pt-3 sm:grid-cols-2"
                  >
                    <legend className="pr-3 text-sm font-semibold">
                      {p.city} ·{" "}
                      {p.audience === "PUBLIC" ? "Tarif public" : "Tarif pro"}
                      {p.minQuantity > 1 && ` dès ${p.minQuantity}`}
                    </legend>
                    <input type="hidden" name="price" value={p.id} />
                    <label>
                      Prix unitaire HT (F CFA)
                      <input
                        name={`net-${p.id}`}
                        inputMode="decimal"
                        required
                        defaultValue={p.unitNet}
                      />
                    </label>
                    <label>
                      Valable jusqu’au (facultatif)
                      <input
                        name={`until-${p.id}`}
                        type="date"
                        defaultValue={p.validUntil}
                      />
                    </label>
                  </fieldset>
                ))}
                <fieldset className="border-t border-border pt-3">
                  <legend className="pr-3 text-sm font-semibold">
                    Accessoires inclus dans le prix
                  </legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-3">
                    {accessoryNames.map((name) => (
                      <label key={name} className="flex! items-center gap-2">
                        <input
                          name="accessory"
                          type="checkbox"
                          value={name}
                          className="size-5! shrink-0"
                          defaultChecked={o.accessories.includes(name)}
                        />
                        {name}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="flex! items-center gap-3">
                  <input
                    name="active"
                    type="checkbox"
                    className="size-5! shrink-0"
                    defaultChecked={o.active}
                  />
                  Proposer cette offre aux clients
                </label>
              </ActionForm>
            </div>
          </details>
        </article>
      ))}
      {(data.page > 1 || data.hasNext) && (
        <nav aria-label="Pagination" className="flex justify-between gap-3">
          {data.page > 1 && <Link href={url(data.page - 1)}>Précédent</Link>}
          <span>Page {data.page}</span>
          {data.hasNext && <Link href={url(data.page + 1)}>Suivant</Link>}
        </nav>
      )}
    </SupplierFrame>
  );
}
