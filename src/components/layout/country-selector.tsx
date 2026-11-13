"use client";
import { MapPin } from "lucide-react";
import { countries } from "@/features/countries";
import { selectCountry, useCountry } from "@/features/countries/selection";
export function CountrySelector({
  placement,
}: {
  placement: "en-tête" | "pied de page";
}) {
  const country = useCountry();
  return (
    <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
      <MapPin size={15} aria-hidden className="hidden shrink-0 sm:block" />
      <select
        aria-label={`Pays — ${placement}`}
        className="country-select"
        value={country}
        onChange={(e) => selectCountry(e.target.value)}
      >
        {countries.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name} · {c.currency}
          </option>
        ))}
      </select>
    </div>
  );
}
