import { expect, test } from "vitest";
import { compare, products } from "../../src/app/demo/data";
test("scénario chantier et coûts livrés", () => {
  expect(products).toHaveLength(150);
  expect(compare(0, 100, 0, true).map((o) => o.total)).toEqual([
    550000, 570000, 575000,
  ]);
  expect(compare(0, 100, 0, false)[0].total).toBeGreaterThan(550000);
  expect(compare(0, 100, 2, true)[0].total).toBeGreaterThan(550000);
});
