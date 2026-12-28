import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/catalog/product-card";
import { Header } from "@/components/layout/header";
import { comparisonHref } from "@/features/comparison/criteria";
import { absoluteUrl } from "@/lib/site";
import {
  getPublicProduct,
  listSimilarProducts,
} from "@/server/services/public-catalog";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

const summary = (text: string | null, name: string) =>
  (text?.split("\n")[0] || `${name} : comparez les offres disponibles.`)
    .replace(/\s+/g, " ")
    .slice(0, 160);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getPublicProduct(
    decodeURIComponent((await params).slug),
  );
  if (!product)
    return { title: "Produit introuvable", robots: { index: false } };
  const path = `/catalogue/${encodeURIComponent(product.slug)}`;
  const description = summary(product.description, product.name);
  // Plusieurs références partagent un même titre court.
  const title = [product.title, ...product.specs.map((s) => s.value)]
    .slice(0, 5)
    .join(" · ");
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      title,
      description,
      url: path,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const product = await getPublicProduct(
    decodeURIComponent((await params).slug),
  );
  if (!product) notFound();
  // Complément facultatif : une panne ici ne masque pas la fiche.
  const similar = await listSimilarProducts(product).catch(() => []);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: summary(product.description, product.name),
    category: product.path.map((c) => c.name).join(" > "),
    ...(product.brand
      ? { brand: { "@type": "Brand", name: product.brand.name } }
      : {}),
    url: absoluteUrl(`/catalogue/${encodeURIComponent(product.slug)}`),
  };
  return (
    <>
      <Header />
      <main id="contenu" className="site-container py-14">
        <nav aria-label="Fil d’Ariane" className="text-sm">
          <Link href="/catalogue" className="text-primary underline">
            Catalogue
          </Link>
          {product.path.map(({ slug, name }) => (
            <span key={slug}>
              {" "}
              /{" "}
              <Link
                href={`/catalogue?categorie=${slug}`}
                className="text-primary underline"
              >
                {name}
              </Link>
            </span>
          ))}
        </nav>
        <h1 className="mt-4 max-w-3xl break-words text-3xl font-bold md:text-4xl">
          {product.title}
        </h1>
        {product.specs.length > 0 && (
          <section className="mt-6 max-w-3xl">
            <h2 className="text-xl font-semibold">Caractéristiques</h2>
            <dl className="mt-3 grid gap-x-8 sm:grid-cols-2">
              {product.specs.map(({ key, label, value }) => (
                <div
                  key={key}
                  className="flex justify-between gap-4 border-b border-border py-3"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right font-semibold">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-sm text-muted-foreground">
              Lues dans la fiche du produit, à confirmer avec l’offre.
            </p>
          </section>
        )}
        <section className="mt-8 max-w-3xl">
          <h2 className="text-xl font-semibold">Variantes référencées</h2>
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
            {product.variants.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <span className="min-w-0 break-words">
                  {v.label}
                  <span className="block text-sm text-muted-foreground">
                    {[
                      v.packSize > 1 && `Lot de ${v.packSize}`,
                      v.unit !== v.label && v.unit,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </span>
                <Link
                  href={comparisonHref({ variante: v.id })}
                  aria-label={`Comparer les offres : ${v.label}`}
                  className="cta"
                >
                  Comparer les offres
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <details className="mt-8 max-w-3xl">
          <summary className="cursor-pointer font-semibold text-primary">
            Désignation complète
          </summary>
          <p className="mt-3 whitespace-pre-line break-words leading-7 text-muted-foreground">
            {product.description || product.name}
          </p>
        </details>
        <div className="mt-8 max-w-3xl rounded-2xl border border-border bg-muted p-6 leading-7">
          <p>
            Les prix dépendent de votre ville, de la quantité et de la zone de
            livraison. Le comparateur calcule le total TTC livré de chaque offre
            disponible.
          </p>
        </div>
        {similar.length > 0 && (
          <section className="mt-12">
            <h2 className="text-2xl font-semibold">Produits similaires</h2>
            <div className="mt-5 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {similar.map((p) => (
                <ProductCard key={p.id} product={p} heading="h3" />
              ))}
            </div>
          </section>
        )}
        <script
          type="application/ld+json"
          // Données structurées : texte échappé, aucun script exécutable.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      </main>
    </>
  );
}
