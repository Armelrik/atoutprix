import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({
  findOffers: vi.fn(),
  zone: vi.fn(),
  professional: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  databaseConfigured: () => true,
  getDb: () => ({
    supplierOffer: { findMany: mocks.findOffers },
    deliveryZone: { findFirst: mocks.zone },
  }),
}));
vi.mock("@/lib/permissions", () => ({
  requireProfessionalBuyer: mocks.professional,
  AccessError: class extends Error {},
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true }));
import { GET } from "@/app/api/public/comparison/route";
const ids = {
  variantId: "00000000-0000-4000-8000-000000000001",
  cityId: "00000000-0000-4000-8000-000000000002",
  zoneId: "00000000-0000-4000-8000-000000000003",
};
const request = (extra = {}) =>
  new NextRequest(
    `http://localhost/api/public/comparison?${new URLSearchParams({ ...ids, quantity: "1", ...extra })}`,
  );
beforeEach(() => {
  vi.clearAllMocks();
  mocks.zone.mockResolvedValue({ id: ids.zoneId });
  mocks.findOffers.mockResolvedValue([
    {
      publicToken: crypto.randomUUID(),
      variantId: ids.variantId,
      active: true,
      organizationId: "ID-PRIVE",
      organization: { legalName: "NOM-PRIVE", email: "CONTACT-PRIVE" },
      inventory: { onHand: 10, reserved: 0 },
      prices: [
        {
          cityId: ids.cityId,
          audience: "PUBLIC",
          currency: "XOF",
          minQuantity: 1,
          maxQuantity: null,
          unitNet: "100",
          taxRate: "0",
          validFrom: new Date("2020-01-01"),
          validUntil: null,
        },
      ],
      deliveryRules: [
        {
          zoneId: ids.zoneId,
          active: true,
          currency: "XOF",
          fixedNet: "0",
          perUnitNet: "0",
          taxRate: "0",
          minDays: 1,
          maxDays: 2,
          zone: { cityId: ids.cityId },
        },
      ],
    },
  ]);
});
describe("API publique et confidentialité", () => {
  it("ne sérialise jamais les informations fournisseur, même présentes en entrée", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    const body = await response.text();
    expect(body).not.toMatch(
      /ID-PRIVE|NOM-PRIVE|CONTACT-PRIVE|organizationId|supplierId|legalName|email/,
    );
    expect(JSON.parse(body).offers[0]).toMatchObject({
      label: "Offre A",
      total: "100",
    });
    expect(response.headers.get("Cache-Control")).toContain("no-store");
  });
  it("ne sélectionne pas les champs confidentiels dans la requête Prisma", async () => {
    await GET(request());
    const select = mocks.findOffers.mock.calls[0][0].select;
    expect(select).not.toHaveProperty("organization");
    expect(select).not.toHaveProperty("organizationId");
    expect(select).not.toHaveProperty("id");
  });
  it("contrôle le profil professionnel avant de charger les offres", async () => {
    mocks.professional.mockRejectedValueOnce(new Error("SECRET-DATABASE-URL"));
    const response = await GET(request({ buyerType: "PROFESSIONAL" }));
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("SECRET-DATABASE-URL");
    expect(mocks.findOffers).not.toHaveBeenCalled();
  });
  it("rejette une zone d’une autre ville", async () => {
    mocks.zone.mockResolvedValueOnce(null);
    const response = await GET(request());
    expect((await response.json()).offers).toEqual([]);
    expect(mocks.findOffers).not.toHaveBeenCalled();
  });
  it("valide les paramètres avant toute lecture", async () => {
    const response = await GET(request({ quantity: "-1" }));
    expect(response.status).toBe(400);
    expect(mocks.zone).not.toHaveBeenCalled();
  });
});

it("vérifie le pays de la destination avant de lire les offres", async () => {
  mocks.zone.mockResolvedValue(null);
  const response = await GET(request({ country: "SN" }));
  expect(response.status).toBe(200);
  expect(mocks.zone.mock.calls[0][0].where.city).toEqual({
    active: true,
    countryCode: "SN",
    NOT: { name: { contains: "DÉMO" } },
  });
  expect(mocks.findOffers).not.toHaveBeenCalled();
});
