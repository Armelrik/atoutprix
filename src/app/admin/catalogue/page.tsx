import Link from "next/link";
import { Header } from "@/components/layout/header";
import { accountAccess } from "@/lib/permissions/account";
import { listAdminCatalog } from "@/server/services/admin-catalog";
import { z } from "zod";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Catalogue — Administration",
  robots: { index: false, follow: false },
};

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await accountAccess();
  if (!access.canReviewImports)
    return (
      <>
        <Header />
        <main id="contenu" className="site-container py-14">
          <h1 className="text-3xl font-bold">Accès administrateur requis</h1>
          <Link
            className="mt-6 inline-block text-primary underline"
            href="/connexion"
          >
            Se connecter
          </Link>
        </main>
      </>
    );
  const input = await searchParams;
  let catalog;
  try {
    catalog = await listAdminCatalog({ q: input.q, page: input.page });
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    return (
      <>
        <Header />
        <main id="contenu" className="site-container py-14">
          <h1 className="text-3xl font-bold">Recherche invalide</h1>
          <p className="my-4">
            Utilisez une recherche de 120 caractères maximum et un numéro de
            page valide.
          </p>
          <Link href="/admin/catalogue" className="text-primary underline">
            Revenir au catalogue
          </Link>
        </main>
      </>
    );
  }
  const href = (page: number) =>
    `/admin/catalogue?${new URLSearchParams({ q: catalog.q, page: String(page) })}`;
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-14">
        <Link href="/admin" className="text-sm text-primary underline">
          Retour à l’administration
        </Link>
        <h1 className="mt-5 text-3xl font-bold">Catalogue</h1>
        <p className="mt-3 text-muted-foreground">
          Consultez les références et leur état. Une référence visible au
          catalogue ne garantit pas la disponibilité d’une offre fournisseur.
        </p>
        <form
          action="/admin/catalogue"
          className="my-8 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-0 flex-1">
            <label
              htmlFor="catalog-search"
              className="mb-2 block text-sm font-semibold"
            >
              Produit, variante ou SKU
            </label>
            <input
              id="catalog-search"
              name="q"
              defaultValue={catalog.q}
              maxLength={120}
              className="w-full rounded-lg border border-border p-3"
            />
          </div>
          <button className="rounded-lg bg-primary px-5 py-3 font-semibold text-white">
            Rechercher
          </button>
          <Link
            href="/admin/catalogue"
            className="px-3 py-3 text-primary underline"
          >
            Réinitialiser
          </Link>
        </form>
        {!catalog.rows.length ? (
          <div className="rounded-xl border border-border p-8">
            <h2 className="font-bold">
              {catalog.q || catalog.page > 1
                ? "Aucune référence sur cette page"
                : "Le catalogue est encore vide"}
            </h2>
            <p className="my-3">
              Les références apparaissent après validation et publication d’un
              import.
            </p>
            <Link className="text-primary underline" href="/admin/imports">
              Ouvrir les imports CSV
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Références du catalogue — page {catalog.page}
              </caption>
              <thead className="bg-muted">
                <tr>
                  {[
                    "Produit / variante",
                    "Catégorie",
                    "SKU",
                    "Conditionnement",
                    "Visibilité catalogue",
                  ].map((label) => (
                    <th scope="col" className="p-4" key={label}>
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {catalog.rows.map((row) => (
                  <tr key={row.id} className="border-t border-border">
                    <td className="p-4">
                      <p className="font-semibold">{row.product.name}</p>
                      <p className="text-muted-foreground">{row.label}</p>
                    </td>
                    <td className="p-4">{row.product.category.name}</td>
                    <td className="break-all p-4">{row.sku}</td>
                    <td className="p-4">
                      {row.packSize} × {row.unit}
                    </td>
                    <td className="p-4">
                      {row.active && row.product.active
                        ? "Visible"
                        : "Inactive"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <nav
          aria-label="Pagination du catalogue"
          className="mt-6 flex items-center gap-5"
        >
          {catalog.page > 1 && (
            <Link
              className="text-primary underline"
              href={href(catalog.page - 1)}
            >
              Précédent
            </Link>
          )}
          <span>Page {catalog.page}</span>
          {catalog.hasNext && (
            <Link
              className="text-primary underline"
              href={href(catalog.page + 1)}
            >
              Suivant
            </Link>
          )}
        </nav>
      </main>
    </>
  );
}
