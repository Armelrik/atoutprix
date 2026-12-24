import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ current: vi.fn(), roles: vi.fn() }));
vi.mock("@/lib/permissions/index", () => ({ currentUserId: mocks.current }));
vi.mock("@/lib/db", () => ({
  getDb: () => ({ platformUserRole: { findMany: mocks.roles } }),
}));
import { accountAccess } from "@/lib/permissions/account";
beforeEach(() => vi.clearAllMocks());
it("ne consulte aucune permission sans session", async () => {
  mocks.current.mockResolvedValue(null);
  expect(await accountAccess()).toEqual({
    authenticated: false,
    canReviewImports: false,
    canPublishCatalog: false,
    canManageRequests: false,
    canManageOrganizations: false,
    canManageOffers: false,
  });
  expect(mocks.roles).not.toHaveBeenCalled();
});
it("limite les permissions au compte connecté et au périmètre plateforme", async () => {
  mocks.current.mockResolvedValue("user");
  mocks.roles.mockResolvedValue([
    { role: { permissions: [{ permission: { key: "imports:review" } }] } },
  ]);
  expect(await accountAccess()).toEqual({
    authenticated: true,
    canReviewImports: true,
    canPublishCatalog: false,
    canManageRequests: false,
    canManageOrganizations: false,
    canManageOffers: false,
  });
  expect(mocks.roles.mock.calls[0][0].where).toEqual({
    userId: "user",
    role: { platform: true },
  });
});
it("n’attribue aucun privilège à un compte ordinaire", async () => {
  mocks.current.mockResolvedValue("user");
  mocks.roles.mockResolvedValue([]);
  expect((await accountAccess()).canReviewImports).toBe(false);
});
it("autorise les gestionnaires à examiner les demandes sans gérer les imports", async () => {
  mocks.current.mockResolvedValue("user");
  mocks.roles.mockResolvedValue([
    {
      role: {
        permissions: [{ permission: { key: "access-requests:review" } }],
      },
    },
  ]);
  expect(await accountAccess()).toMatchObject({
    canReviewImports: false,
    canManageRequests: true,
  });
});
it("limite la gestion locale aux pays attribués au même rôle", async () => {
  mocks.current.mockResolvedValue("user");
  const role = {
    permissions: [{ permission: { key: "organizations:manage-country" } }],
  };
  mocks.roles.mockResolvedValue([
    { role, countryGrants: [{ countryCode: "SN" }] },
    {
      role: { permissions: [{ permission: { key: "offers:manage" } }] },
      countryGrants: [{ countryCode: "ML" }],
    },
  ]);
  expect(await accountAccess()).toMatchObject({
    canManageOrganizations: false,
    canManageOffers: true,
    canManageRequests: false,
  });
  mocks.roles.mockResolvedValue([
    { role, countryGrants: [{ countryCode: "ML" }] },
  ]);
  expect((await accountAccess()).canManageOrganizations).toBe(true);
});
