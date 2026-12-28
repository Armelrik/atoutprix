import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  configured: vi.fn(),
  find: vi.fn(),
  rows: vi.fn(),
}));
vi.mock("@/lib/db", () => ({
  databaseConfigured: mocks.configured,
  getDb: () => ({
    product: { findMany: mocks.find, findFirst: mocks.find },
    category: { findMany: mocks.rows },
  }),
}));
import {
  browseCatalog,
  getPublicProduct,
  listPublicProductSlugs,
  listSimilarProducts,
} from "@/server/services/public-catalog";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.configured.mockReturnValue(true);
  mocks.find.mockResolvedValue([]);
  mocks.rows.mockResolvedValue([
    { id: "info", slug: "informatique", name: "Informatique", parentId: null },
    { id: "pc", slug: "ordinateur", name: "Ordinateurs", parentId: "info" },
    { id: "portable", slug: "portables", name: "Portables", parentId: "pc" },
    { id: "tab", slug: "tablette", name: "Tablettes", parentId: "info" },
  ]);
});
it("exclut les produits non publiés et ne sélectionne aucune donnée fournisseur", async () => {
  await browseCatalog({ q: " HP ", page: 2 });
  const args = mocks.find.mock.calls[0][0];
  expect(args.where).toEqual({
    active: true,
    NOT: { name: { startsWith: "DÉMO" } },
    deletedAt: null,
    variants: { some: { active: true } },
    AND: [
      {
        OR: [
          { name: { contains: "HP", mode: "insensitive" } },
          { description: { contains: "HP", mode: "insensitive" } },
        ],
      },
    ],
  });
  const selected = JSON.stringify(args.select);
  for (const forbidden of ["offers", "prices", "organization", "supplier"])
    expect(selected).not.toContain(forbidden);
  expect(args.skip).toBe(12);
  expect(args.take).toBe(13);
});
it("borne la page et indique la présence de résultats suivants", async () => {
  mocks.find.mockResolvedValue(
    Array.from({ length: 13 }, (_, id) => ({
      id,
      name: "Ordinateur HP RAM 8 Go",
      slug: `pc-${id}`,
      category: { name: "Ordinateurs" },
      variants: [
        {
          id,
          label: "Base",
          unit: "Unité",
          packSize: 1,
          verifiedAttributes: [],
        },
      ],
    })),
  );
  const result = await browseCatalog({});
  expect(result.products).toHaveLength(12);
  expect(result.hasNext).toBe(true);
  expect(result.products[0]).toMatchObject({
    title: "Ordinateur HP RAM 8 Go",
    categoryLabel: "Ordinateurs",
    specs: [{ value: "HP" }, { value: "8 Go" }],
  });
});
it("refuse les paramètres invalides sans interroger la base", async () => {
  for (const input of [
    { page: 0 },
    { categorie: "../x" },
    { q: ["a", "b"] },
    { q: "a".repeat(121) },
  ])
    await expect(browseCatalog(input)).rejects.toThrow();
  expect(mocks.find).not.toHaveBeenCalled();
});
it("filtre par catégorie, sous-catégories comprises", async () => {
  await browseCatalog({ categorie: "ordinateur" });
  expect(mocks.find.mock.calls[0][0].where.categoryId).toEqual({
    in: ["pc", "portable"],
  });
  // Une catégorie disparue montre tout le catalogue au lieu d'une erreur.
  expect((await browseCatalog({ categorie: "ancienne" })).category).toBeNull();
  expect(mocks.find.mock.calls[1][0].where.categoryId).toBeUndefined();
});
it("affiche un catalogue vide sans base configurée", async () => {
  mocks.configured.mockReturnValue(false);
  expect((await browseCatalog({})).products).toEqual([]);
  expect(mocks.find).not.toHaveBeenCalled();
});

it("fiche produit et plan du site : publiés, hors DÉMO, sans prix ni fournisseur", async () => {
  mocks.find.mockResolvedValue(null);
  expect(await getPublicProduct("ordinateur")).toBeNull();
  const product = mocks.find.mock.calls[0][0];
  expect(product.where).toMatchObject({
    slug: "ordinateur",
    active: true,
    deletedAt: null,
    NOT: { name: { startsWith: "DÉMO" } },
  });
  const selected = JSON.stringify(product.select);
  for (const forbidden of ["offers", "prices", "organization", "supplier"])
    expect(selected).not.toContain(forbidden);
  mocks.find.mockResolvedValue([]);
  await listPublicProductSlugs();
  expect(mocks.find.mock.calls[1][0].where).toEqual({
    active: true,
    deletedAt: null,
    NOT: { name: { startsWith: "DÉMO" } },
    variants: { some: { active: true } },
  });
  expect(await getPublicProduct("x".repeat(201))).toBeNull();
});

it("propose des produits de la même catégorie, puis des voisines", async () => {
  const sheet = (id: string, name: string, categoryId: string) => ({
    id,
    slug: id,
    name,
    categoryId,
    category: { name: categoryId },
    variants: [
      {
        id,
        label: "Unité",
        unit: "Unité",
        packSize: 1,
        verifiedAttributes: [],
      },
    ],
  });
  mocks.find.mockResolvedValueOnce([
    sheet("voisin", "Ordinateur HP RAM 8 Go", "pc"),
    sheet("loin", "Ordinateur Dell RAM 32 Go", "portable"),
    sheet("proche", "Ordinateur HP RAM 8 Go, SSD 256 Go", "portable"),
  ]);
  const similar = await listSimilarProducts({
    id: "soi",
    categoryId: "portable",
    specs: [
      { key: "marque", label: "Marque", value: "HP" },
      { key: "ram", label: "Mémoire RAM", value: "8 Go" },
    ],
  });
  expect(similar.map((p) => p.id)).toEqual(["proche", "loin", "voisin"]);
  expect(mocks.find.mock.calls[0][0].where).toMatchObject({
    id: { not: "soi" },
    categoryId: { in: ["pc", "portable"] },
  });
  expect(JSON.stringify(mocks.find.mock.calls)).not.toMatch(/offer|supplier/);
});
