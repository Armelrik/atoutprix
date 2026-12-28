import Link from "next/link";
import type { CategoryNode } from "@/features/catalog/taxonomy";
import { comparisonHref } from "@/features/comparison/criteria";

/** Première étape de la recherche, dès l'accueil : un raccourci par type. */
export function CategoryLinks({ categories }: { categories: CategoryNode[] }) {
  const links = categories.flatMap((rayon) =>
    rayon.children.length ? rayon.children : [rayon],
  );
  if (!links.length) return null;
  return (
    <nav aria-label="Types de produits" className="mt-4">
      <ul className="flex flex-wrap gap-2">
        {links
          .toSorted((a, b) => b.count - a.count)
          .slice(0, 6)
          .map(({ slug, name }) => (
            <li key={slug}>
              <Link
                href={comparisonHref({ categorie: slug })}
                className="stage-chip"
              >
                {name}
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  );
}
