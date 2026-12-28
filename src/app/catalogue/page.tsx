import Link from "next/link";
import { z } from "zod";
import { ProductCard } from "@/components/catalog/product-card";
import { Header } from "@/components/layout/header";
import {
  browseCatalog,
  listCategories,
} from "@/server/services/public-catalog";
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
  let catalog, tree;
  try {
    const input = await searchParams;
    [catalog, tree] = await Promise.all([
      browseCatalog({
        q: input.q,
        page: input.page,
        // `famille` : liens partagés avant les catégories.
        categorie: input.categorie || input.famille || undefined,
      }),
      listCategories(),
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
  const path = catalog.category?.path ?? [];
  // On descend d'un niveau à chaque choix ; le fil d'Ariane permet de remonter.
  const level = path.reduce(
    (nodes, { slug }) => nodes.find((n) => n.slug === slug)?.children ?? [],
    tree,
  );
  const href = (page: number, categorie = catalog.category?.slug ?? "") => {
    const query = new URLSearchParams({
      ...(catalog.q ? { q: catalog.q } : {}),
      ...(categorie ? { categorie } : {}),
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
          {catalog.category && (
            <input
              type="hidden"
              name="categorie"
              value={catalog.category.slug}
            />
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
        {path.length > 0 && (
          <nav aria-label="Catégorie choisie" className="mb-4 text-sm">
            <Link href={href(1, "")} className="text-primary underline">
              Tous les rayons
            </Link>
            {path.map(({ slug, name }, i) => (
              <span key={slug}>
                {" › "}
                {i === path.length - 1 ? (
                  <span aria-current="page" className="font-semibold">
                    {name}
                  </span>
                ) : (
                  <Link href={href(1, slug)} className="text-primary underline">
                    {name}
                  </Link>
                )}
              </span>
            ))}
          </nav>
        )}
        {level.length > 0 && (
          <nav aria-label="Catégories" className="mb-8 flex flex-wrap gap-2">
            {level.map(({ slug, name, count }) => (
              <Link
                key={slug}
                href={href(1, slug)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-white px-4 text-sm hover:border-primary"
              >
                {name} <span className="opacity-70">{count}</span>
              </Link>
            ))}
          </nav>
        )}
        {!catalog.products.length ? (
          <div
            role="status"
            className="rounded-2xl border border-border bg-muted p-8"
          >
            <h2 className="text-xl font-bold">
              {catalog.q || catalog.category || catalog.page > 1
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
              <ProductCard key={product.id} product={product} />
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
