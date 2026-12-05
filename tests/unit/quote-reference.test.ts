import { describe, expect, it } from "vitest";
import { compareQuotes } from "@/features/quotes/compare";
import {
  benchmarkQuotes,
  type ReferencePrice,
} from "@/features/quotes/reference";

const need = "00000000-0000-4000-8000-0000000000a1";
const needs = [
  {
    clientId: need,
    label: "Ordinateur",
    quantity: 2,
    unit: "unité",
    packSize: 1,
  },
];
const quote = (id: string, unitNet: string | null, unit = "Unité") => ({
  id,
  supplierName: id,
  reference: "",
  issuedAt: "2026-11-10",
  validUntil: "2026-12-31",
  currency: "XOF",
  deliveryNet: "10000",
  deliveryTaxRate: "0.18",
  warrantyMonths: null,
  leadDays: null,
  items: [
    {
      id: `${id}-l`,
      label: "PC",
      quantity: 2,
      unit,
      packSize: 1,
      unitNet,
      taxRate: "0.18",
      needClientId: need,
    },
  ],
});
const ref: ReferencePrice = {
  needClientId: need,
  city: "Bamako",
  year: 2021,
  currency: "XOF",
  unit: "Unité",
  minimum: "300000",
  mean: "350000",
  maximum: "400000",
  validated: false,
  alerts: [],
};
const units = new Map([[need, "unité"]]);
const run = (quotes: ReturnType<typeof quote>[], refs = [ref]) =>
  benchmarkQuotes(
    compareQuotes(needs, quotes, new Date("2026-11-17T00:00:00Z")),
    units,
    refs,
  );

describe("repères INSTAT dans les devis", () => {
  it("compare le prix unitaire TTC hors livraison aux bornes historiques", () => {
    const result = run([
      quote("bas", "250000"), // 295 000 TTC
      quote("milieu", "300000"), // 354 000 TTC
      quote("haut", "400000"), // 472 000 TTC
    ]);
    const by = Object.fromEntries(result.map((b) => [b.quoteId, b]));
    expect(by.bas).toMatchObject({
      unitGross: "295000",
      position: "BELOW",
      gapPercent: -2,
    });
    expect(by.milieu).toMatchObject({ position: "WITHIN", gapPercent: null });
    expect(by.haut).toMatchObject({
      unitGross: "472000",
      position: "ABOVE",
      gapPercent: 18,
    });
  });

  it("ne compare ni prix inconnu, ni unité différente, ni unité absente", () => {
    expect(run([quote("x", null)])).toEqual([]);
    expect(run([quote("x", "300000", "carton")])).toEqual([]);
    expect(run([quote("x", "300000")], [{ ...ref, unit: null }])).toEqual([]);
    expect(run([quote("x", "300000")], [{ ...ref, currency: "EUR" }])).toEqual(
      [],
    );
  });

  it("n'altère pas le classement ni les totaux", () => {
    const quotes = [quote("a", "300000"), quote("b", "400000")];
    const before = compareQuotes(needs, quotes, new Date("2026-11-17"));
    benchmarkQuotes(before, units, [ref]);
    expect(before).toEqual(
      compareQuotes(needs, quotes, new Date("2026-11-17")),
    );
  });
});
