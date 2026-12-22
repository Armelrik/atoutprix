import { expect, vi, test } from "vitest";
import { requestAccess } from "@/app/demande/actions";
import { getAuthOptions } from "@/lib/auth/options";
const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  accessRequest: { findFirst: vi.fn(), createMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ getDb: () => db }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => true }));
test("demande professionnelle validée et normalisée sans accepter de statut client", async () => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    email: "User@example.com",
    name: "Exemple Test",
    phone: "+223 12345678",
    city: "Bamako",
    profile: "Entreprise",
    status: "approved",
  }))
    f.set(k, v);
  expect(await requestAccess("", f)).not.toBe("ok");
  expect(db.accessRequest.createMany).not.toHaveBeenCalled();
  f.set("company", "Kanu");
  expect(await requestAccess("", f)).toBe("ok");
  const data = db.accessRequest.createMany.mock.calls[0][0].data[0];
  expect(data.email).toBe("user@example.com");
  expect(data.status).toBeUndefined();
});
test("accès réservé aux comptes existants et demandes acceptées", async () => {
  for (const key of [
    "DATABASE_URL",
    "NEXTAUTH_SECRET",
    "EMAIL_SERVER",
    "EMAIL_FROM",
  ])
    vi.stubEnv(key, "test");
  try {
    const signIn = getAuthOptions().callbacks!.signIn!;
    const input = {
      user: { id: "user", email: "test@example.com" },
      account: null,
    };
    expect(await signIn(input)).toBe(false);
    expect(db.accessRequest.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: input.user.email, status: "approved" },
      }),
    );
    db.accessRequest.findFirst.mockResolvedValueOnce({ id: "approved" });
    expect(await signIn(input)).toBe(true);
    db.user.findUnique.mockResolvedValueOnce({ id: "existing" });
    expect(await signIn(input)).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }
});
