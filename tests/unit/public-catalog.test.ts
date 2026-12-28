import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ configured: vi.fn(), find: vi.fn() }));
vi.mock("@/lib/db", () => ({
  databaseConfigured: mocks.configured,
  getDb: () => ({ product: { findMany: mocks.find, findFirst: mocks.find } }),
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
    familyLabel: "Ordinateurs",
    specs: [{ value: "HP" }, { value: "8 Go" }],
  });
});
it("refuse les paramètres invalides sans interroger la base", async () => {
  for (const input of [
    { page: 0 },
    { famille: "x" },
    { q: ["a", "b"] },
    { q: "a".repeat(121) },
  ])
    await expect(browseCatalog(input)).rejects.toThrow();
  expect(mocks.find).not.toHaveBeenCalled();
});
it("filtre par type de produit", async () => {
  mocks.find.mockResolvedValueOnce([
    { id: "pc", name: "Ordinateur portable" },
    { id: "souris", name: "Souris pour ordinateur" },
  ]);
  await browseCatalog({ famille: "ordinateur" });
  expect(mocks.find.mock.calls[1][0].where.id).toEqual({ in: ["pc"] });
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

it("propose des produits similaires du même type, sans la fiche elle-même", async () => {
  const sheet = (id: string, name: string) => ({
    id,
    slug: id,
    name,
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
  const all = [
    sheet("soi", "Ordinateur HP RAM 8 Go, SSD 512 Go"),
    sheet("loin", "Ordinateur Dell RAM 32 Go"),
    sheet("proche", "Ordinateur HP RAM 8 Go, SSD 256 Go"),
    sheet("souris", "Souris pour ordinateur HP"),
  ];
  mocks.find.mockResolvedValueOnce(all);
  mocks.find.mockImplementationOnce(async ({ where }) =>
    all.filter((p) => where.id.in.includes(p.id)),
  );
  const similar = await listSimilarProducts({
    id: "soi",
    family: "ordinateur",
    specs: [
      { key: "marque", label: "Marque", value: "HP" },
      { key: "ram", label: "Mémoire RAM", value: "8 Go" },
    ],
  });
  expect(similar.map((p) => p.id)).toEqual(["proche", "loin"]);
  expect(JSON.stringify(mocks.find.mock.calls)).not.toMatch(/offer|supplier/);
});
