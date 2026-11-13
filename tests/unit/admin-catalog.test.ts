import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), find: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requirePlatformPermission: mocks.permission,
}));
vi.mock("@/lib/db", () => ({
  getDb: () => ({ productVariant: { findMany: mocks.find } }),
}));
import { listAdminCatalog } from "@/server/services/admin-catalog";
beforeEach(() => {
  vi.resetAllMocks();
  mocks.permission.mockResolvedValue("admin");
  mocks.find.mockResolvedValue([]);
});
it("refuse l’accès avant toute lecture du catalogue", async () => {
  mocks.permission.mockRejectedValue(new Error("Accès refusé"));
  await expect(listAdminCatalog({})).rejects.toThrow("Accès refusé");
  expect(mocks.find).not.toHaveBeenCalled();
});
it("borne les pages et conserve une sélection sans fournisseur", async () => {
  mocks.find.mockResolvedValue(Array.from({ length: 21 }, (_, id) => ({ id })));
  const result = await listAdminCatalog({ q: " Papier ", page: "2" });
  expect(result.rows).toHaveLength(20);
  expect(result.hasNext).toBe(true);
  expect(result.q).toBe("Papier");
  expect(mocks.permission).toHaveBeenCalledWith("imports:review");
  const args = mocks.find.mock.calls[0][0];
  expect(args.skip).toBe(20);
  expect(args.take).toBe(21);
  expect(args.where.product.deletedAt).toBeNull();
  expect(Object.keys(args.select).sort()).toEqual([
    "active",
    "id",
    "label",
    "packSize",
    "product",
    "sku",
    "unit",
  ]);
});
it("refuse les paramètres invalides avant la requête", async () => {
  for (const input of [
    { page: -1 },
    { page: "oops" },
    { q: "a".repeat(121) },
    { q: ["a", "b"] },
  ]) {
    await expect(listAdminCatalog(input)).rejects.toThrow();
  }
  expect(mocks.find).not.toHaveBeenCalled();
});
