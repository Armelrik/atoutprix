import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ configured: vi.fn(), find: vi.fn() }));
vi.mock("@/lib/db", () => ({
  databaseConfigured: mocks.configured,
  getDb: () => ({ product: { findMany: mocks.find } }),
}));
import { browseCatalog } from "@/server/services/public-catalog";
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
  expect(args.select).toEqual({
    id: true,
    name: true,
    description: true,
    category: { select: { name: true } },
  });
  expect(args.skip).toBe(12);
  expect(args.take).toBe(13);
});
it("borne la page et indique la présence de résultats suivants", async () => {
  mocks.find.mockResolvedValue(Array.from({ length: 13 }, (_, id) => ({ id })));
  const result = await browseCatalog({});
  expect(result.products).toHaveLength(12);
  expect(result.hasNext).toBe(true);
});
it("refuse les paramètres invalides sans interroger la base", async () => {
  for (const input of [{ page: 0 }, { q: ["a", "b"] }, { q: "a".repeat(121) }])
    await expect(browseCatalog(input)).rejects.toThrow();
  expect(mocks.find).not.toHaveBeenCalled();
});
it("affiche un catalogue vide sans base configurée", async () => {
  mocks.configured.mockReturnValue(false);
  expect((await browseCatalog({})).products).toEqual([]);
  expect(mocks.find).not.toHaveBeenCalled();
});
