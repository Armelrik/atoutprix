import { describe, it, expect } from "vitest";
import {
  compareOffers,
  type ComparisonCandidate,
} from "@/features/comparison/engine";
import {
  comparisonQuerySchema,
  type ComparisonQuery,
} from "@/features/comparison/schema";
const now = new Date("2026-11-10T12:00:00Z");
const query: ComparisonQuery = {
  country: "ML",
  variantId: "00000000-0000-4000-8000-000000000001",
  cityId: "00000000-0000-4000-8000-000000000002",
  zoneId: "00000000-0000-4000-8000-000000000003",
  quantity: 2,
  buyerType: "PUBLIC",
};
function candidate(
  overrides: Partial<ComparisonCandidate> = {},
): ComparisonCandidate {
  return {
    publicToken: crypto.randomUUID(),
    variantId: query.variantId,
    active: true,
    supplierApproved: true,
    accessories: ["Sacoche"],
    sample: false,
    stockAvailable: 10,
    prices: [
      {
        cityId: query.cityId,
        audience: "PUBLIC",
        currency: "XOF",
        minQuantity: 1,
        maxQuantity: null,
        unitNet: "100",
        taxRate: "0.18",
        validFrom: new Date("2026-01-01"),
        validUntil: null,
      },
    ],
    delivery: [
      {
        zoneId: query.zoneId,
        cityId: query.cityId,
        active: true,
        currency: "XOF",
        fixedNet: "50",
        perUnitNet: "10",
        taxRate: "0.18",
        minDays: 1,
        maxDays: 3,
      },
    ],
    ...overrides,
  };
}
describe("comparaison TTC", () => {
  it("additionne quantité, taxes et livraison sans Float", () => {
    expect(compareOffers([candidate()], query, now)[0]).toMatchObject({
      merchandiseNet: "200",
      merchandiseTax: "36",
      deliveryNet: "70",
      deliveryTax: "13",
      totalTax: "49",
      total: "319",
    });
  });
  it("classe le coût livré plutôt que le prix unitaire", () => {
    const a = candidate(),
      b = candidate();
    a.prices[0].unitNet = "50";
    a.delivery[0].fixedNet = "1000";
    expect(compareOffers([a, b], query, now)[0].token).toBe(b.publicToken);
  });
  it.each([
    { active: false },
    { supplierApproved: false },
    { stockAvailable: 1 },
    { variantId: "autre" },
  ])("exclut une offre inéligible %o", (override) => {
    expect(compareOffers([candidate(override)], query, now)).toEqual([]);
  });
  it("n’assimile pas une livraison inconnue à une livraison gratuite", () =>
    expect(compareOffers([candidate({ delivery: [] })], query, now)).toEqual(
      [],
    ));
  it("vérifie à la fois ville et zone", () => {
    const a = candidate();
    a.delivery[0].cityId = "autre";
    expect(compareOffers([a], query, now)).toEqual([]);
  });
  it("exclut prix futurs, expirés et devises étrangères", () => {
    const a = candidate();
    a.prices[0].validUntil = now;
    expect(compareOffers([a], query, now)).toEqual([]);
    a.prices[0].validUntil = null;
    a.prices[0].validFrom = new Date("2027-01-01");
    expect(compareOffers([a], query, now)).toEqual([]);
    a.prices[0].validFrom = new Date("2026-01-01");
    a.prices[0].currency = "EUR";
    expect(compareOffers([a], query, now)).toEqual([]);
  });
  it("réserve les prix professionnels au contexte autorisé", () => {
    const a = candidate();
    a.prices.push({ ...a.prices[0], audience: "PROFESSIONAL", unitNet: "80" });
    expect(compareOffers([a], query, now)[0].unitNet).toBe("100");
    expect(
      compareOffers([a], { ...query, buyerType: "PROFESSIONAL" }, now)[0]
        .unitNet,
    ).toBe("80");
  });
  it("retient le tarif public s’il est meilleur pour le professionnel", () => {
    const a = candidate();
    a.prices.push({ ...a.prices[0], audience: "PROFESSIONAL", unitNet: "150" });
    expect(
      compareOffers([a], { ...query, buyerType: "PROFESSIONAL" }, now)[0]
        .unitNet,
    ).toBe("100");
  });
  it("applique les paliers à leur seuil exact", () => {
    const a = candidate();
    a.prices.push({ ...a.prices[0], minQuantity: 5, unitNet: "60" });
    expect(compareOffers([a], { ...query, quantity: 4 }, now)[0].unitNet).toBe(
      "100",
    );
    expect(compareOffers([a], { ...query, quantity: 5 }, now)[0].unitNet).toBe(
      "60",
    );
  });
  it("exclut taxes invalides et montants négatifs", () => {
    const a = candidate();
    a.prices[0].taxRate = "1.5";
    expect(compareOffers([a], query, now)).toEqual([]);
    a.prices[0].taxRate = "0";
    a.prices[0].unitNet = "-1";
    expect(compareOffers([a], query, now)).toEqual([]);
  });
  it("retourne strictement la liste blanche publique même si l’entrée contient des secrets", () => {
    const a = {
      ...candidate(),
      supplierId: "confidentiel",
      legalName: "secret fournisseur",
      email: "secret@example.test",
      address: "adresse privée",
    };
    const [result] = compareOffers([a], query, now);
    expect(Object.keys(result).sort()).toEqual(
      [
        "taxRate",
        "token",
        "label",
        "currency",
        "quantity",
        "unitNet",
        "merchandiseNet",
        "merchandiseTax",
        "deliveryNet",
        "deliveryTax",
        "totalTax",
        "total",
        "deliveryMinDays",
        "deliveryMaxDays",
        "lowestPrice",
        "accessories",
        "sample",
        "fastestDelivery",
      ].sort(),
    );
    expect(JSON.stringify(result)).not.toMatch(
      /confidentiel|secret|adresse privée/,
    );
  });
  it("attribue les badges indépendamment et gère les ex aequo", () => {
    const a = candidate(),
      b = candidate();
    b.delivery[0].maxDays = 1;
    const result = compareOffers([a, b], query, now);
    expect(result.every((o) => o.lowestPrice)).toBe(true);
    expect(result[0].fastestDelivery).toBe(true);
    expect(result[1].fastestDelivery).toBe(false);
  });
  it("refuse les quantités invalides", () => {
    expect(() => compareOffers([], { ...query, quantity: 0 })).toThrow();
    expect(
      comparisonQuerySchema.safeParse({ ...query, quantity: 1.5 }).success,
    ).toBe(false);
  });
});
