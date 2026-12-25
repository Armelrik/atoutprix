import Link from "next/link";
import { z } from "zod";
import { Header } from "@/components/layout/header";
import { comparisonHref } from "@/features/comparison/criteria";
import { browseCatalog } from "@/server/services/public-catalog";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Catalogue",
  description: "Parcourez les références du catalogue Atoutprix.",
  alternates: { canonical: "/catalogue" },
};
export default async function Catalogue({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  let catalog;
  try {
    const input = await searchParams;
    catalog = await browseCatalog({ q: input.q, page: input.page });
  } catch (error) {
    if (!(error instanceof z.ZodError)) throw error;
    return (
      <>
        <Header />
        <main id="contenu" className="site-container py-14">
          <h1 className="text-3xl font-bold">Recherche invalide</h1>
          <p className="my-4">
            Limitez la recherche à 120 caractères et choisissez une page valide.
          </p>
          <Link className="text-primary underline" href="/catalogue">
            Revenir au catalogue
          </Link>
        </main>
      </>
    );
  }
  const href = (page: number) =>
    `/catalogue?${new URLSearchParams({ q: catalog.q, page: String(page) })}`;
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-14">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">
          Trouver votre référence
        </p>
        <h1 className="mt-3 text-4xl font-bold">Le catalogue Atoutprix</h1>
        <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
          Explorez les produits référencés. La présence au catalogue ne garantit
          ni un stock disponible ni un prix actuel : la comparaison dépend des
          offres et de votre destination.
        </p>
        <form
          action="/catalogue"
          className="my-8 flex flex-wrap items-end gap-3"
        >
          <div className="min-w-0 flex-1">
            <label
              htmlFor="catalogue-search"
              className="mb-2 block text-sm font-semibold"
            >
              Rechercher un produit
            </label>
            <input
              className="w-full rounded-lg border border-border p-3"
              id="catalogue-search"
              name="q"
              defaultValue={catalog.q}
              maxLength={120}
              placeholder="Ordinateur, imprimante…"
            />
          </div>
          <button className="rounded-lg bg-primary px-5 py-3 font-semibold text-white">
            Rechercher
          </button>
          <Link href="/catalogue" className="px-3 py-3 text-primary underline">
            Tout afficher
          </Link>
        </form>
        {!catalog.products.length ? (
          <div
            role="status"
            className="rounded-2xl border border-border bg-muted p-8"
          >
            <h2 className="text-xl font-bold">
              {catalog.q || catalog.page > 1
                ? "Aucun produit sur cette page"
                : "Le catalogue se prépare"}
            </h2>
            <p className="mt-3">
              {catalog.q
                ? "Essayez un autre terme de recherche."
                : "Les références apparaîtront ici après leur publication."}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {catalog.products.map((product) => (
              <article
                key={product.id}
                className="min-w-0 rounded-2xl border border-border bg-white p-6"
              >
                <p className="text-xs font-semibold text-primary">
                  {product.category.name}
                </p>
                <h2 className="mt-3 break-words text-lg font-bold">
                  <Link
                    href={`/catalogue/${encodeURIComponent(product.slug)}`}
                    className="hover:text-primary hover:underline"
                  >
                    {product.name}
                  </Link>
                </h2>
                {product.description && (
                  <details className="mt-5 text-sm">
                    <summary className="cursor-pointer font-semibold text-primary">
                      Description de la référence
                    </summary>
                    <p className="mt-3 whitespace-pre-line break-words leading-6 text-muted-foreground">
                      {product.description}
                    </p>
                  </details>
                )}
                <Link
                  href={comparisonHref({ produit: product.slug })}
                  aria-label={`Comparer les offres : ${product.name}`}
                  className="mt-5 inline-block text-sm font-semibold text-primary underline"
                >
                  Comparer les offres
                </Link>
              </article>
            ))}
          </div>
        )}
        <nav
          aria-label="Pagination du catalogue"
          className="my-7 flex items-center gap-5"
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
