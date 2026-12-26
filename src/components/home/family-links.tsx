import Link from "next/link";
import type { FamilyKey } from "@/features/catalog/guide";
import { comparisonHref } from "@/features/comparison/criteria";

/** Première étape de la recherche, dès l'accueil. */
export function FamilyLinks({
  families,
}: {
  families: { key: FamilyKey; label: string }[];
}) {
  if (!families.length) return null;
  return (
    <nav aria-label="Types de produits" className="mt-4">
      <ul className="flex flex-wrap gap-2">
        {families.slice(0, 6).map(({ key, label }) => (
          <li key={key}>
            <Link
              href={comparisonHref({ famille: key })}
              className="stage-chip"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
