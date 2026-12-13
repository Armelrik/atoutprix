import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Header } from "@/components/layout/header";
import { absoluteUrl } from "@/lib/site";
import { getPublicProduct } from "@/server/services/public-catalog";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const comparisonHref = (variantId: string) =>
  `/comparaison?${new URLSearchParams({ variante: variantId })}`;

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
  return {
    title: product.name,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      title: product.name,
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
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: summary(product.description, product.name),
    category: product.category.name,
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
          </Link>{" "}
          / {product.category.name}
        </nav>
        <h1 className="mt-4 max-w-3xl break-words text-3xl font-bold md:text-4xl">
          {product.name}
        </h1>
        {product.brand && (
          <p className="mt-2 text-muted-foreground">
            Marque : {product.brand.name}
          </p>
        )}
        {product.description && (
          <p className="mt-6 max-w-3xl whitespace-pre-line break-words leading-7 text-muted-foreground">
            {product.description}
          </p>
        )}
        <section className="mt-8 max-w-3xl">
          <h2 className="text-xl font-semibold">Variantes référencées</h2>
          <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
            {product.variants.map((v) => (
              <li
                key={v.id}
                className="flex flex-wrap justify-between gap-2 p-4"
              >
                <span className="break-words">{v.label}</span>
                <span className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
                  {v.packSize > 1 ? `Lot de ${v.packSize} · ` : ""}
                  {v.unit}
                  {product.variants.length > 1 && (
                    <Link
                      href={comparisonHref(v.id)}
                      className="font-semibold text-primary underline"
                    >
                      Comparer<span className="sr-only"> {v.label}</span>
                    </Link>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
        <div className="mt-8 max-w-3xl rounded-2xl border border-border bg-muted p-6">
          <p>
            Les prix dépendent de votre ville, de la quantité et de la zone de
            livraison. Le comparateur calcule le total TTC livré de chaque offre
            disponible.
          </p>
          <Link
            href={
              product.variants.length === 1
                ? comparisonHref(product.variants[0].id)
                : "/comparaison"
            }
            className="mt-4 inline-block rounded-lg bg-primary px-5 py-3 font-semibold text-white"
          >
            Comparer les offres
          </Link>
        </div>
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
