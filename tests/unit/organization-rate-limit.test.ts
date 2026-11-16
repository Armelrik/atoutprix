import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  current: vi.fn<() => Promise<string | null>>(),
  rateLimit: vi.fn<(key: string, limit: number) => Promise<boolean>>(),
}));
vi.mock("@/lib/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/permissions")>()),
  currentUserId: mocks.current,
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
import { apiError, limitSignedInUser } from "@/lib/http";

describe("limitation des API organisations", () => {
  beforeEach(() => {
    mocks.current.mockReset();
    mocks.rateLimit.mockReset();
  });

  it("refuse sans session avant de consommer le quota", async () => {
    mocks.current.mockResolvedValue(null);
    const error = await limitSignedInUser("requests:csv", 20).catch((e) => e);
    const response = apiError(error);
    expect(response.status).toBe(401);
    expect(mocks.rateLimit).not.toHaveBeenCalled();
  });

  it("compte par utilisateur et par portée", async () => {
    mocks.current.mockResolvedValue("user-a");
    mocks.rateLimit.mockResolvedValue(true);
    await expect(
      limitSignedInUser("requests:csv", 20),
    ).resolves.toBeUndefined();
    expect(mocks.rateLimit).toHaveBeenCalledWith("requests:csv:user-a", 20);
  });

  it("répond 429 avec Retry-After quand le quota est dépassé", async () => {
    mocks.current.mockResolvedValue("user-a");
    mocks.rateLimit.mockResolvedValue(false);
    const response = apiError(
      await limitSignedInUser("requests:mutate", 60).catch((e) => e),
    );
    expect(response.status).toBe(429);
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
