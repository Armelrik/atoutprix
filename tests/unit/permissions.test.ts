import { beforeEach, describe, it, expect, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  platform: vi.fn(),
  member: vi.fn(),
}));
vi.mock("next-auth", () => ({ getServerSession: mocks.session }));
vi.mock("@/lib/auth/options", () => ({
  authConfigured: () => true,
  getAuthOptions: () => ({}),
}));
vi.mock("@/lib/db", () => ({
  getDb: () => ({
    platformUserRole: { findFirst: mocks.platform },
    organizationMember: { findFirst: mocks.member },
  }),
}));
import {
  requirePlatformPermission,
  requireProfessionalBuyer,
} from "@/lib/permissions";
beforeEach(() => vi.resetAllMocks());
describe("autorisations serveur", () => {
  it("refuse une action administrateur sans session", async () => {
    mocks.session.mockResolvedValue(null);
    await expect(
      requirePlatformPermission("imports:review"),
    ).rejects.toMatchObject({ status: 401 });
    expect(mocks.platform).not.toHaveBeenCalled();
  });
  it("refuse la permission absente même avec une session", async () => {
    mocks.session.mockResolvedValue({ user: { id: "fixture" } });
    mocks.platform.mockResolvedValue(null);
    await expect(
      requirePlatformPermission("imports:review"),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("recherche une permission plateforme explicite", async () => {
    mocks.session.mockResolvedValue({ user: { id: "fixture" } });
    mocks.platform.mockResolvedValue({ userId: "fixture" });
    await expect(requirePlatformPermission("imports:review")).resolves.toBe(
      "fixture",
    );
    expect(mocks.platform.mock.calls[0][0].where.role).toMatchObject({
      platform: true,
      permissions: { some: { permission: { key: "imports:review" } } },
    });
  });
  it("refuse un tarif professionnel pour un visiteur", async () => {
    mocks.session.mockResolvedValue(null);
    await expect(requireProfessionalBuyer("org")).rejects.toMatchObject({
      status: 401,
    });
  });
  it("vérifie organisation, appartenance active, profil vérifié et permission", async () => {
    mocks.session.mockResolvedValue({ user: { id: "fixture" } });
    mocks.member.mockResolvedValue(null);
    await expect(requireProfessionalBuyer("org-autre")).rejects.toMatchObject({
      status: 403,
    });
    expect(mocks.member.mock.calls[0][0].where).toMatchObject({
      userId: "fixture",
      organizationId: "org-autre",
      active: true,
      organization: {
        deletedAt: null,
        buyer: { professionalVerifiedAt: { not: null } },
      },
    });
  });
});
