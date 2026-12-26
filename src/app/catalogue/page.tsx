import Link from "next/link";
import { z } from "zod";
import { Header } from "@/components/layout/header";
import { comparisonHref } from "@/features/comparison/criteria";
import { browseCatalog, listFamilies } from "@/server/services/public-catalog";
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
  let catalog, families;
  try {
    const input = await searchParams;
    [catalog, families] = await Promise.all([
      browseCatalog({
        q: input.q,
        page: input.page,
        famille: input.famille || undefined,
      }),
      listFamilies(),
    ]);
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
  const href = (page: number, famille = catalog.famille) => {
    const query = new URLSearchParams({
      ...(catalog.q ? { q: catalog.q } : {}),
      ...(famille ? { famille } : {}),
      ...(page > 1 ? { page: String(page) } : {}),
    });
    return `/catalogue${query.size ? `?${query}` : ""}`;
  };
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-14">
        <p className="text-xs font-bold uppercase tracking-widest text-primary">
          Trouver votre référence
        </p>
        <h1 className="mt-3 text-4xl font-bold">Le catalogue Atoutprix</h1>
        <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
          Le prix et le stock dépendent des offres et de votre ville : ils
          s’affichent dans le comparateur. Les caractéristiques sont lues dans
          les fiches, à confirmer avec l’offre.
        </p>
        <form
          action="/catalogue"
          className="my-8 flex flex-wrap items-end gap-3"
        >
          {catalog.famille && (
            <input type="hidden" name="famille" value={catalog.famille} />
          )}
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
        {families.length > 1 && (
          <nav
            aria-label="Types de produits"
            className="mb-8 flex flex-wrap gap-2"
          >
            {families.map(({ key, label, count }) => {
              const active = catalog.famille === key;
              return (
                <Link
                  key={key}
                  // Un second clic retire le filtre.
                  href={
                    active
                      ? `/catalogue${catalog.q ? `?${new URLSearchParams({ q: catalog.q })}` : ""}`
                      : href(1, key)
                  }
                  aria-current={active ? "true" : undefined}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm ${active ? "border-primary bg-primary text-white" : "border-border bg-white hover:border-primary"}`}
                >
                  {label} <span className="opacity-70">{count}</span>
                </Link>
              );
            })}
          </nav>
        )}
        {!catalog.products.length ? (
          <div
            role="status"
            className="rounded-2xl border border-border bg-muted p-8"
          >
            <h2 className="text-xl font-bold">
              {catalog.q || catalog.famille || catalog.page > 1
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
                className="flex min-w-0 flex-col rounded-2xl border border-border bg-white p-6"
              >
                <p className="text-xs font-semibold text-primary">
                  {product.familyLabel}
                </p>
                <h2 className="mt-2 break-words text-lg font-bold">
                  <Link
                    href={`/catalogue/${encodeURIComponent(product.slug)}`}
                    className="hover:text-primary hover:underline"
                  >
                    {product.title}
                  </Link>
                </h2>
                {product.specs.length > 0 && (
                  <ul
                    aria-label="Caractéristiques"
                    className="mt-3 flex flex-wrap gap-2 text-sm"
                  >
                    {product.specs.map(({ key, value }) => (
                      <li key={key} className="rounded-lg bg-muted px-2.5 py-1">
                        {key === "ram" ? `RAM ${value}` : value}
                      </li>
                    ))}
                  </ul>
                )}
                <Link
                  href={comparisonHref({ produit: product.slug })}
                  aria-label={`Comparer les offres : ${product.title}`}
                  className="mt-auto pt-5 text-sm font-semibold text-primary underline"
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
