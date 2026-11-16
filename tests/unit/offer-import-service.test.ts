import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), db: vi.fn() }));
vi.mock("@/lib/permissions", () => ({
  requirePlatformPermission: mocks.permission,
}));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
vi.mock("@/lib/storage", () => ({
  storageConfigured: () => false,
  putPrivateObject: vi.fn(),
  importSourceKey: (s: string) => s,
}));
import {
  applyOfferImport,
  previewOfferImport,
} from "@/server/services/offer-imports";
import { OFFER_CSV_TEMPLATE } from "@/features/commerce/offer-import-format";
const org = "00000000-0000-4000-8000-000000000001";
const file = Buffer.from(OFFER_CSV_TEMPLATE);
beforeEach(() => vi.resetAllMocks());

it("vérifie la permission avant toute lecture", async () => {
  mocks.permission.mockRejectedValue(new Error("Accès refusé"));
  await expect(previewOfferImport(file, "o.csv", org)).rejects.toThrow(
    "Accès refusé",
  );
  await expect(applyOfferImport(file, "o.csv", org, "x")).rejects.toThrow(
    "Accès refusé",
  );
  expect(mocks.db).not.toHaveBeenCalled();
  expect(mocks.permission).toHaveBeenCalledWith("offers:manage");
});

it("refuse de publier un fichier différent de l'aperçu", async () => {
  mocks.permission.mockResolvedValue(org);
  await expect(
    applyOfferImport(file, "o.csv", org, "0".repeat(64)),
  ).rejects.toThrow("diffère de celui prévisualisé");
  await expect(
    previewOfferImport(file, "o.csv", "pas-un-uuid"),
  ).rejects.toThrow("Fournisseur requis");
  expect(mocks.db).not.toHaveBeenCalled();
});
