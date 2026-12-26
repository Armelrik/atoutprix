import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/db", () => ({
  databaseConfigured: () => true,
  getDb: () => ({ product: { findMany: mocks.findMany } }),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true }));
import { GET } from "@/app/api/public/catalog/route";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.findMany.mockResolvedValue([]);
});
describe("recherche catalogue publique", () => {
  it("applique le terme au catalogue en base avant la limite de résultats", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/public/catalog?q=Imprimante"),
    );
    expect(response.status).toBe(200);
    const query = mocks.findMany.mock.calls[0][0];
    expect(query.where).toMatchObject({
      active: true,
      deletedAt: null,
      variants: { some: { active: true } },
      AND: [
        {
          OR: [
            { name: { contains: "Imprimante", mode: "insensitive" } },
            { description: { contains: "Imprimante", mode: "insensitive" } },
          ],
        },
      ],
      NOT: { name: { startsWith: "DÉMO" } },
    });
    expect(query.take).toBe(50);
    expect(query.select).not.toHaveProperty("offers");
    expect(query.select.variants.select).not.toHaveProperty("offers");
  });
  it("rejette une recherche trop longue avant lecture de données", async () => {
    const response = await GET(
      new NextRequest(
        `http://localhost/api/public/catalog?q=${"x".repeat(121)}`,
      ),
    );
    expect(response.status).toBe(400);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});

it("recherche chaque mot séparément dans les contenus publics", async () => {
  await GET(
    new NextRequest("http://localhost/api/public/catalog?q=ordinateur%20HP"),
  );
  expect(mocks.findMany.mock.calls[0][0].where.AND).toEqual([
    {
      OR: [
        { name: { contains: "ordinateur", mode: "insensitive" } },
        { description: { contains: "ordinateur", mode: "insensitive" } },
      ],
    },
    {
      OR: [
        { name: { contains: "HP", mode: "insensitive" } },
        { description: { contains: "HP", mode: "insensitive" } },
      ],
    },
  ]);
});

it("lit directement le produit d’un lien de comparaison, sans exposer la démo", async () => {
  const id = "00000000-0000-4000-8000-000000000001";
  await GET(
    new NextRequest(
      `http://localhost/api/public/catalog?variante=${id}&demo=true`,
    ),
  );
  expect(mocks.findMany.mock.calls[0][0].where).toMatchObject({
    active: true,
    NOT: { name: { startsWith: "DÉMO" } },
    variants: { some: { id, active: true } },
  });
  await GET(
    new NextRequest("http://localhost/api/public/catalog?produit=pc-bureau"),
  );
  expect(mocks.findMany.mock.calls[1][0].where).toMatchObject({
    active: true,
    slug: "pc-bureau",
  });
});
