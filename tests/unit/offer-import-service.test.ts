import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), db: vi.fn() }));
vi.mock("@/lib/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/permissions")>()),
  requirePlatformPermission: mocks.permission,
}));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
vi.mock("@/lib/storage", () => ({
  storageConfigured: () => false,
  putPrivateObject: vi.fn(),
  importSourceKey: (s: string) => s,
}));
import {
  analyzeOfferImport,
  writeOfferImport,
} from "@/server/services/offer-imports";
import { POST } from "@/app/api/admin/offer-imports/route";
import { AccessError } from "@/lib/permissions";
import { OFFER_CSV_TEMPLATE } from "@/features/commerce/offer-import-format";
const org = "00000000-0000-4000-8000-000000000001";
const file = Buffer.from(OFFER_CSV_TEMPLATE);
beforeEach(() => vi.resetAllMocks());

it("vérifie la permission avant toute lecture", async () => {
  vi.stubEnv("NEXTAUTH_URL", "https://atp.test");
  mocks.permission.mockRejectedValue(new AccessError(403, "Accès refusé"));
  for (const mode of ["preview", "apply"]) {
    const body = new FormData();
    body.set("file", new File([file], "o.csv"));
    body.set("organizationId", org);
    body.set("mode", mode);
    const response = await POST(
      new Request("https://atp.test/api/admin/offer-imports", {
        method: "POST",
        headers: { origin: "https://atp.test" },
        body,
      }),
    );
    expect(response.status).toBe(403);
  }
  vi.unstubAllEnvs();
  expect(mocks.db).not.toHaveBeenCalled();
  expect(mocks.permission).toHaveBeenCalledWith("offers:manage");
});

it("refuse de publier un fichier différent de l'aperçu", async () => {
  await expect(
    writeOfferImport(org, file, "o.csv", org, "0".repeat(64)),
  ).rejects.toThrow("diffère de celui prévisualisé");
  await expect(
    analyzeOfferImport(file, "o.csv", "pas-un-uuid"),
  ).rejects.toThrow("Fournisseur requis");
  expect(mocks.db).not.toHaveBeenCalled();
});
