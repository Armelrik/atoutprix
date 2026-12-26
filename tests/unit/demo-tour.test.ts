import { expect, test } from "vitest";
import { compare, products } from "../../src/app/demo/data";
test("scénario chantier et coûts livrés", () => {
  expect(products).toHaveLength(500);
  expect(compare(0, 100, 0, true).map((o) => o.total)).toEqual([
    550000, 563000, 570000, 575000,
  ]);
  expect(compare(0, 100, 0, false)[0].total).toBeGreaterThan(550000);
  expect(compare(0, 100, 2, true)[0].total).toBeGreaterThan(550000);
});
import {
  suppliers,
  historyFor,
  zones,
  categories,
} from "../../src/app/demo/data";
test("catalogue fictif : références, couverture et totaux livrés", () => {
  expect(new Set(products.map((p) => p.name)).size).toBe(500);
  expect(categories).toHaveLength(10);
  expect(new Set(zones.map((z) => z.split(" · ")[0])).size).toBe(10);
  const seen = new Set<string>();
  products.forEach((p, id) => {
    expect(p.base).toBeGreaterThan(0);
    expect(historyFor(id)).toHaveLength(12);
    const offers = compare(id, 10, id % zones.length, true);
    expect(new Set(offers.map((o) => o.name)).size).toBe(4);
    for (const offer of offers) {
      seen.add(offer.name);
      expect(offer.total).toBe(10 * offer.unit + offer.delivery);
    }
  });
  expect(seen.size).toBe(50);
  expect(seen).toEqual(new Set(suppliers));
});
import { configure, optionsFor } from "../../src/app/demo/options";
test("options de démo : base inchangée, supplément et accessoires facturés ou inclus", () => {
  const id = products.findIndex((p) =>
    p.name.startsWith("Ordinateur portable"),
  );
  expect(configure(id, { picks: [], accessories: [] }).supplement).toBe(0);
  const { supplement, wanted, summary } = configure(id, {
    picks: [1, 1, 0],
    accessories: ["Sacoche"],
  });
  expect(summary).toBe("Core i7, 16 Go, SSD 256 Go, Sacoche");
  const plain = compare(id, 2, 0, false, supplement);
  const equipped = compare(id, 2, 0, false, supplement, wanted);
  expect(plain[0].total).toBeGreaterThan(compare(id, 2, 0, false)[0].total);
  for (const offer of equipped) {
    const before = plain.find((o) => o.name === offer.name)!;
    expect(offer.unit - before.unit).toBe(
      offer.accessories[0].offered ? 0 : wanted[0].price,
    );
    expect(offer.total).toBe(2 * offer.unit + offer.delivery);
  }
  expect(new Set(equipped.map((o) => o.accessories[0].offered)).size).toBe(2);
  // Chaque nom configuré existe bien dans le catalogue fictif.
  expect(
    products.filter((_, i) => optionsFor(i).characteristics.length),
  ).toHaveLength(7);
});
