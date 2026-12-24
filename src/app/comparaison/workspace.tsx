"use client";
import { Comparator } from "@/components/comparison/comparator";
import { useCountry } from "@/features/countries/selection";
export function ComparisonWorkspace({ ordersOpen }: { ordersOpen: boolean }) {
  const country = useCountry();
  return <Comparator key={country} country={country} ordersOpen={ordersOpen} />;
}
