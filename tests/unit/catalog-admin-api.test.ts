import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ permission: vi.fn(), apply: vi.fn() }));
vi.mock("@/lib/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/permissions")>()),
  requirePlatformPermission: mocks.permission,
}));
vi.mock("@/server/services/catalog-imports", () => ({
  applyCatalogImport: mocks.apply,
}));
import { POST } from "@/app/api/admin/imports/[id]/apply/route";
import { AccessError } from "@/lib/permissions";
const id = "00000000-0000-4000-8000-000000000001";
const context = { params: Promise.resolve({ id }) };
const request = (data: unknown) =>
  new Request(`http://localhost/api/admin/imports/${id}/apply`, {
    method: "POST",
    headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify(data),
  });
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXTAUTH_URL", "http://localhost");
  mocks.permission.mockResolvedValue("actor");
  mocks.apply.mockResolvedValue({ status: "APPLIED" });
});
it("exige la permission de publication, même pour un réviseur connecté", async () => {
  mocks.permission.mockRejectedValue(
    new AccessError(403, "Permission absente"),
  );
  const response = await POST(
    request({ expectedRevision: 1, publicContentConfirmed: true }),
    context,
  );
  expect(response.status).toBe(403);
  expect(mocks.permission).toHaveBeenCalledWith("catalog:publish");
  expect(mocks.apply).not.toHaveBeenCalled();
});
it("exige la confirmation du contenu public avant d’appeler le service", async () => {
  const response = await POST(request({ expectedRevision: 1 }), context);
  expect(response.status).toBe(400);
  expect(mocks.apply).not.toHaveBeenCalled();
});
it("transmet uniquement l’identité du lot, sa révision et l’acteur de session", async () => {
  const response = await POST(
    request({ expectedRevision: 2, publicContentConfirmed: true }),
    context,
  );
  expect(response.status).toBe(200);
  expect(mocks.apply).toHaveBeenCalledWith(id, 2, "actor");
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("borne le JSON avant parsing", async () => {
  const response = await POST(request({ value: "x".repeat(33000) }), context);
  expect(response.status).toBe(413);
  expect(mocks.apply).not.toHaveBeenCalled();
});
