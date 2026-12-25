"use client";
import { useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Comparator } from "@/components/comparison/comparator";
import {
  comparisonHref,
  criteriaQuery,
  parseCriteria,
  type ComparisonCriteria,
} from "@/features/comparison/criteria";
import { useCountry } from "@/features/countries/selection";

/** Relie le comparateur à l'adresse : un lien rejoue la comparaison, une comparaison met à jour le lien. */
export function ComparisonWorkspace({ ordersOpen }: { ordersOpen: boolean }) {
  const country = useCountry();
  const query = useSearchParams().toString();
  // `written` : adresse posée par le comparateur lui-même, qui ne doit pas le
  // réinitialiser. Toute autre adresse ouvre une nouvelle comparaison.
  const [page, setPage] = useState({
    id: 0,
    start: query,
    seen: query,
    written: query,
  });
  if (query !== page.seen)
    setPage(
      query === page.written
        ? { ...page, seen: query }
        : { id: page.id + 1, start: query, seen: query, written: query },
    );
  const initial = useMemo(
    () => parseCriteria(new URLSearchParams(page.start)),
    [page.start],
  );
  const compared = useCallback((criteria: ComparisonCriteria) => {
    setPage((p) => ({ ...p, written: criteriaQuery(criteria) }));
    window.history.replaceState(null, "", comparisonHref(criteria));
  }, []);
  return (
    <Comparator
      key={`${country}-${page.id}`}
      initial={initial}
      country={country}
      ordersOpen={ordersOpen}
      onCompared={compared}
    />
  );
}
