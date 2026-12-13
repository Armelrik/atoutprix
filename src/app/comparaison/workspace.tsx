"use client";
import { Comparator } from "@/components/comparison/comparator";
import { useCountry } from "@/features/countries/selection";
export function ComparisonWorkspace({
  initialVariantId,
}: {
  initialVariantId?: string;
}) {
  const country = useCountry();
  return (
    <Comparator
      key={country}
      country={country}
      initialVariantId={initialVariantId}
    />
  );
}
