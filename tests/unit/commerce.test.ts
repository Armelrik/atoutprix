import { beforeEach, expect, it, vi } from "vitest";
import { commerceCommand, offerSchema } from "@/features/commerce/schema";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), db: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requirePlatformPermission: mocks.permission,
}));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
import { listCommerce, mutateCommerce } from "@/server/services/commerce";
const uuid = "00000000-0000-4000-8000-000000000001";
const offer = {
  kind: "offer",
  organizationId: uuid,
  variantId: uuid,
  supplierSku: "private-ref",
  active: false,
  onHand: 10,
  zoneId: uuid,
  fixedNet: "1000",
  perUnitNet: "0",
  deliveryTaxRate: "0.18",
  minDays: 1,
  maxDays: 3,
  prices: [
    {
      audience: "PUBLIC",
      minQuantity: 1,
      maxQuantity: null,
      unitNet: "500",
      taxRate: "0.18",
      validFrom: "2026-01-01T00:00:00.000Z",
      validUntil: null,
    },
  ],
};
beforeEach(() => vi.resetAllMocks());
it("refuse lecture et écriture avant tout accès base sans permission", async () => {
  mocks.permission.mockRejectedValue(new Error("Accès refusé"));
  await expect(listCommerce({})).rejects.toThrow("Accès refusé");
  await expect(mutateCommerce(offer)).rejects.toThrow("Accès refusé");
  expect(mocks.db).not.toHaveBeenCalled();
  expect(mocks.permission).toHaveBeenCalledWith("offers:manage");
});
it("exige taxes explicites, quantités entières, montants positifs et délai cohérent", () => {
  expect(offerSchema.safeParse(offer).success).toBe(true);
  for (const patch of [
    { onHand: -1 },
    { onHand: 1.5 },
    { fixedNet: "-1" },
    { deliveryTaxRate: "18" },
    { deliveryTaxRate: "" },
    { maxDays: 0 },
  ])
    expect(offerSchema.safeParse({ ...offer, ...patch }).success).toBe(false);
});
it("refuse les tarifs concurrents au même seuil et les périodes inversées", () => {
  expect(
    offerSchema.safeParse({
      ...offer,
      prices: [offer.prices[0], offer.prices[0]],
    }).success,
  ).toBe(false);
  expect(
    offerSchema.safeParse({
      ...offer,
      prices: [{ ...offer.prices[0], validUntil: "2025-01-01T00:00:00.000Z" }],
    }).success,
  ).toBe(false);
  expect(
    offerSchema.safeParse({
      ...offer,
      prices: [
        offer.prices[0],
        { ...offer.prices[0], minQuantity: 10, unitNet: "450" },
      ],
    }).success,
  ).toBe(true);
});
it("exige une version pour éditer et refuse les champs fournisseurs injectés dans une offre", () => {
  expect(offerSchema.safeParse({ ...offer, id: uuid }).success).toBe(false);
  expect(
    offerSchema.safeParse({
      ...offer,
      id: uuid,
      expectedVersion: "a".repeat(64),
    }).success,
  ).toBe(true);
  expect(offerSchema.safeParse({ ...offer, approvedAt: "now" }).success).toBe(
    false,
  );
});
it("refuse un fournisseur approuvé à la création et un pays non pris en charge", () => {
  expect(
    commerceCommand.safeParse({
      kind: "supplier",
      legalName: "Test",
      countryCode: "ML",
      registrationNumber: null,
      status: "APPROVED",
    }).success,
  ).toBe(false);
  expect(
    commerceCommand.safeParse({
      kind: "supplier",
      legalName: "Test",
      countryCode: "ZZ",
      registrationNumber: null,
    }).success,
  ).toBe(false);
});
