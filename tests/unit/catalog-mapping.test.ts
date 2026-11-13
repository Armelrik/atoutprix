import { describe, it, expect } from "vitest";
import {
  catalogMappingSchema,
  mapCatalogRow,
  validateMappingColumns,
  isCompatibleVariant,
  resolutionSchema,
  publicationSchema,
} from "@/features/imports/catalog-schema";
const mapping = catalogMappingSchema.parse({
  columns: { name: "Produit", unit: "Unité", reference: "Code" },
  categoryDefault: "Papeterie",
  packSizeDefault: 1,
  referenceScope: "Catalogue test",
});
describe("mapping catalogue explicite", () => {
  it("normalise les textes, préserve les références et ignore prix et fournisseur", () => {
    const { data, issues } = mapCatalogRow(
      {
        Produit: "  Papier   A4 ",
        Unité: " paquet ",
        Code: "001.10",
        Prix: "1200",
        Fournisseur: "Confidentiel",
      },
      mapping,
    );
    expect(issues).toEqual([]);
    expect(data).toEqual({
      name: "Papier A4",
      unit: "paquet",
      category: "Papeterie",
      packSize: 1,
      reference: "001.10",
      referenceScope: "Catalogue test",
      brand: null,
      description: null,
    });
  });
  it("exige catégorie, conditionnement et portée des références", () => {
    for (const patch of [
      { categoryDefault: undefined },
      { packSizeDefault: undefined },
      { referenceScope: undefined },
    ])
      expect(
        catalogMappingSchema.safeParse({ ...mapping, ...patch }).success,
      ).toBe(false);
  });
  it("refuse colonnes inconnues et réutilisées", () => {
    expect(() =>
      validateMappingColumns(mapping, ["Produit", "Unité"]),
    ).toThrow();
    expect(
      catalogMappingSchema.safeParse({
        ...mapping,
        columns: { name: "Produit", unit: "Produit" },
      }).success,
    ).toBe(false);
  });
  it.each(["", "2,5", "2.5", "-1", "0", "1000001", "1e2"])(
    "refuse un conditionnement ambigu %s sans repli silencieux",
    (pack) => {
      const result = mapCatalogRow(
        { Produit: "Papier", Unité: "paquet", Pack: pack },
        { ...mapping, columns: { ...mapping.columns, packSize: "Pack" } },
      );
      expect(result.data).toBeNull();
    },
  );
  it("ne remplace pas une catégorie source vide par une valeur commune", () => {
    expect(
      mapCatalogRow(
        { Produit: "Papier", Unité: "paquet", Cat: "" },
        { ...mapping, columns: { ...mapping.columns, category: "Cat" } },
      ).data,
    ).toBeNull();
  });
  it("refuse de rapprocher deux unités ou conditionnements différents", () => {
    const data = mapCatalogRow(
      { Produit: "Papier", Unité: "paquet" },
      mapping,
    ).data!;
    expect(isCompatibleVariant(data, { unit: " PAQUET ", packSize: 1 })).toBe(
      true,
    );
    expect(isCompatibleVariant(data, { unit: "kg", packSize: 1 })).toBe(false);
    expect(isCompatibleVariant(data, { unit: "paquet", packSize: 10 })).toBe(
      false,
    );
  });
  it("exige décisions justifiées, confirmation de création et de publication", () => {
    expect(
      resolutionSchema.safeParse({ action: "CREATE", note: "Vérifié" }).success,
    ).toBe(false);
    expect(
      resolutionSchema.safeParse({ action: "SKIP", note: "" }).success,
    ).toBe(false);
    expect(publicationSchema.safeParse({ expectedRevision: 1 }).success).toBe(
      false,
    );
    expect(
      publicationSchema.safeParse({
        expectedRevision: -1,
        publicContentConfirmed: true,
      }).success,
    ).toBe(false);
  });
});
