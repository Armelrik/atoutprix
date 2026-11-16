import { describe, expect, it } from "vitest";
import {
  DEFAULT_ZONE_CODE,
  planDefaultZones,
  type CityWithZones,
} from "@/features/countries/default-zones";

const city = (over: Partial<CityWithZones>): CityWithZones => ({
  id: "c",
  code: "BAMAKO",
  name: "Bamako",
  active: true,
  zones: [],
  ...over,
});

describe("zones de livraison par défaut", () => {
  it("prévoit une zone pour chaque ville active sans zone par défaut", () => {
    const plan = planDefaultZones([
      city({ id: "a", name: "Bamako" }),
      city({
        id: "b",
        code: "SEGOU",
        name: "Ségou",
        zones: [{ code: "CENTRE", active: true }],
      }),
    ]);
    expect(plan.create).toEqual([
      { cityId: "a", cityName: "Bamako" },
      { cityId: "b", cityName: "Ségou" },
    ]);
  });

  it("est idempotent et ne réactive pas une zone désactivée", () => {
    const plan = planDefaultZones([
      city({
        name: "Bamako",
        zones: [{ code: DEFAULT_ZONE_CODE, active: true }],
      }),
      city({
        code: "GAO",
        name: "Gao",
        zones: [{ code: DEFAULT_ZONE_CODE, active: false }],
      }),
    ]);
    expect(plan.create).toEqual([]);
    expect(plan.existing).toEqual(["Bamako"]);
    expect(plan.inactive).toEqual(["Gao"]);
  });

  it("ignore les villes inactives et de démonstration", () => {
    const plan = planDefaultZones([
      city({ code: "KIDAL", name: "Kidal", active: false }),
      city({
        code: "ATP-SEED-ML-V1-CITY-0",
        name: "Bamako — DÉMO",
        active: false,
      }),
      city({ code: "X", name: "Sikasso — DÉMO ATP", active: true }),
    ]);
    expect(plan.create).toEqual([]);
    expect(plan.skipped).toEqual([
      { cityName: "Kidal", reason: "inactive" },
      { cityName: "Bamako — DÉMO", reason: "demo" },
      { cityName: "Sikasso — DÉMO ATP", reason: "demo" },
    ]);
  });
});
