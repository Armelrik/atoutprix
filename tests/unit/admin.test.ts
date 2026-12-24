import { expect, test } from "vitest";
import { parseScenario } from "@/app/demo/scenario";
import { toCsv } from "@/app/admin/convert";
test("limite le scénario aux références, quantités et zones connues", () => {
  const sample = { produit: "50", quantite: "20", zone: "3" };
  expect(parseScenario(sample)).toEqual({ produit: 50, quantite: 20, zone: 3 });
  for (const x of [
    { zone: "12" },
    { produit: "500" },
    { quantite: "-1" },
    { zone: ["0"] },
    { quantite: "1.2" },
    { zone: "" },
  ])
    expect(parseScenario({ ...sample, ...x })).toBeUndefined();
});
test("convertit les valeurs Excel en cellules CSV échappées", () => {
  expect(
    toCsv([
      ["sku", "nom", "date", "actif"],
      ["007", 'A;"B"', new Date("2026-03-01"), true],
    ]),
  ).toBe('"sku";"nom";"date";"actif"\n"007";"A;""B""";"2026-03-01";"oui"');
  expect(() => toCsv([])).toThrow();
});
