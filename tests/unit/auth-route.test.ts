import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({
  rateLimit: vi.fn<() => Promise<boolean>>(),
  auth: vi.fn(async () => new Response("ok")),
}));
vi.mock("next-auth", () => ({ default: () => mocks.auth }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: mocks.rateLimit }));
vi.mock("@/lib/auth/options", () => ({
  authConfigured: () => true,
  getAuthOptions: () => ({}),
}));
import { GET, POST } from "@/app/api/auth/[...nextauth]/route";
const call = (handler: typeof GET, method: string, ...nextauth: string[]) =>
  handler(
    new NextRequest(`http://localhost/api/auth/${nextauth.join("/")}`, {
      method,
    }),
    { params: Promise.resolve({ nextauth }) },
  );
beforeEach(() => {
  vi.clearAllMocks();
});
it("explique au formulaire que la limite est atteinte", async () => {
  mocks.rateLimit.mockResolvedValue(false);
  const response = await call(POST, "POST", "signin", "email");
  expect(response.status).toBe(429);
  const { url } = await response.json();
  expect(new URL(url).searchParams.get("error")).toBe("RateLimited");
  expect(mocks.auth).not.toHaveBeenCalled();
});
it("laisse passer une demande sous la limite et ne compte pas les lectures", async () => {
  mocks.rateLimit.mockResolvedValue(true);
  expect((await call(POST, "POST", "signin", "email")).status).toBe(200);
  expect(mocks.rateLimit).toHaveBeenCalledOnce();
  expect((await call(GET, "GET", "session")).status).toBe(200);
  expect(mocks.rateLimit).toHaveBeenCalledOnce();
});
