/**
 * Zone de livraison par défaut couvrant toute une ville. Elle rend la ville
 * sélectionnable dans le comparateur ; elle ne crée aucune règle de livraison :
 * une offre reste exclue tant qu'un fournisseur n'a pas de règle active sur cette zone.
 */
export const DEFAULT_ZONE_CODE = "VILLE";
export const DEFAULT_ZONE_NAME = "Toute la ville";

export type CityWithZones = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  zones: { code: string; active: boolean }[];
};

export type DefaultZonePlan = {
  create: { cityId: string; cityName: string }[];
  existing: string[];
  inactive: string[];
  skipped: { cityName: string; reason: "inactive" | "demo" }[];
};

export function isDemoCity(city: Pick<CityWithZones, "code" | "name">) {
  return city.code.startsWith("ATP-SEED-") || city.name.includes("DÉMO");
}

export function planDefaultZones(cities: CityWithZones[]): DefaultZonePlan {
  const plan: DefaultZonePlan = {
    create: [],
    existing: [],
    inactive: [],
    skipped: [],
  };
  for (const city of cities) {
    if (isDemoCity(city)) {
      plan.skipped.push({ cityName: city.name, reason: "demo" });
      continue;
    }
    if (!city.active) {
      plan.skipped.push({ cityName: city.name, reason: "inactive" });
      continue;
    }
    const zone = city.zones.find((z) => z.code === DEFAULT_ZONE_CODE);
    // Une zone par défaut désactivée l'a été volontairement : ne pas la réactiver.
    if (zone) (zone.active ? plan.existing : plan.inactive).push(city.name);
    else plan.create.push({ cityId: city.id, cityName: city.name });
  }
  return plan;
}
