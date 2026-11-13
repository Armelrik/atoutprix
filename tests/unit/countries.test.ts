import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ cities: vi.fn() }));
vi.mock("@/lib/db", () => ({
  databaseConfigured: () => true,
  getDb: () => ({ city: { findMany: mocks.cities } }),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true }));
import { GET } from "@/app/api/public/locations/route";
import { countries } from "@/features/countries";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.cities.mockResolvedValue([]);
});
it.each(countries)("filtre les villes du pays $code", async ({ code }) => {
  const response = await GET(
    new Request(`http://localhost/api/public/locations?country=${code}`),
  );
  expect(response.status).toBe(200);
  expect(mocks.cities.mock.calls[0][0].where).toEqual({
    active: true,
    countryCode: code,
    NOT: { name: { contains: "DÉMO" } },
  });
});
it("rejette un pays hors périmètre avant la requête DB", async () => {
  const response = await GET(
    new Request("http://localhost/api/public/locations?country=ZZ"),
  );
  expect(response.status).toBe(400);
  expect(mocks.cities).not.toHaveBeenCalled();
});
it("conserve le Mali par défaut pour les anciens liens", async () => {
  await GET(new Request("http://localhost/api/public/locations"));
  expect(mocks.cities.mock.calls[0][0].where.countryCode).toBe("ML");
});
