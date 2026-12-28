import Link from "next/link";
import { comparisonHref } from "@/features/comparison/criteria";
import type { CatalogCard } from "@/server/services/public-catalog";

export function ProductCard({
  product,
  heading: Heading = "h2",
}: {
  product: CatalogCard;
  heading?: "h2" | "h3";
}) {
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-border bg-white p-6">
      <p className="text-xs font-semibold text-primary">
        {product.categoryLabel}
      </p>
      <Heading className="mt-2 break-words text-lg font-bold">
        <Link
          href={`/catalogue/${encodeURIComponent(product.slug)}`}
          className="hover:text-primary hover:underline"
        >
          {product.title}
        </Link>
      </Heading>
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
  );
}
