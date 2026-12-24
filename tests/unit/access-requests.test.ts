import { expect, vi, test } from "vitest";
import { requestAccess } from "@/app/demande/actions";
import { getAuthOptions } from "@/lib/auth/options";
const db = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  accessRequest: { findFirst: vi.fn(), createMany: vi.fn() },
  organizationInvitation: { findFirst: vi.fn() },
}));
const rateLimit = vi.hoisted(() => vi.fn(async () => true));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/lib/db", () => ({ getDb: () => db }));
vi.mock("@/lib/rate-limit", () => ({ rateLimit }));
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
    // Invitation d'entreprise en cours : même filtre que son acceptation.
    db.organizationInvitation.findFirst.mockClear();
    db.organizationInvitation.findFirst.mockResolvedValueOnce({ id: "invite" });
    expect(await signIn(input)).toBe(true);
    expect(db.organizationInvitation.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          email: input.user.email,
          status: "PENDING",
          expiresAt: { gt: expect.any(Date) },
          organization: { deletedAt: null },
        },
      }),
    );
    // Limite par adresse : refus avant de consulter les comptes.
    db.user.findUnique.mockClear();
    rateLimit.mockResolvedValueOnce(false);
    expect(
      await signIn({ ...input, email: { verificationRequest: true } }),
    ).toContain("/connexion?error=RateLimited");
    expect(db.user.findUnique).not.toHaveBeenCalled();
    // Ouvrir un lien déjà reçu ne consomme pas la limite.
    rateLimit.mockClear();
    await signIn(input);
    expect(rateLimit).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
