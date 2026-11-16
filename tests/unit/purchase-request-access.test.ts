import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  permission: vi.fn(),
  find: vi.fn(),
  list: vi.fn(),
  version: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
}));
vi.mock("@/lib/permissions", async (load) => ({
  ...(await load<typeof import("@/lib/permissions")>()),
  currentUserId: mocks.actor,
}));
vi.mock("@/lib/permissions/organization", () => ({
  requireOrganizationPermission: mocks.permission,
}));
vi.mock("@/lib/db", () => ({
  getDb: () => ({
    purchaseRequest: {
      findFirst: mocks.find,
      findMany: mocks.list,
      updateMany: mocks.update,
      create: mocks.create,
    },
    $transaction: (work: (tx: unknown) => unknown) =>
      work({
        purchaseRequest: {
          findFirst: mocks.find,
          updateMany: mocks.update,
          create: mocks.create,
        },
        purchaseRequestVersion: { findUniqueOrThrow: mocks.version },
      }),
  }),
}));
import {
  listPurchaseRequests,
  getPurchaseRequest,
  mutatePurchaseRequest,
  importPurchaseCsv,
} from "@/server/services/procurement/purchase-requests";
const org = "40000000-0000-4000-8000-000000000001",
  requestId = "40000000-0000-4000-8000-000000000002";
const access = (permissions = ["requests:read", "requests:write"]) => ({
  userId: "actor",
  member: { id: "member", organization: { buyer: {} } },
  permissions: new Set(permissions),
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.actor.mockResolvedValue("actor");
  mocks.permission.mockResolvedValue(access());
  mocks.list.mockResolvedValue([]);
});
describe("Isolation des listes de besoins", () => {
  it("refuse un visiteur avant de consulter les listes", async () => {
    mocks.actor.mockResolvedValue(null);
    await expect(listPurchaseRequests(org, {})).rejects.toMatchObject({
      status: 401,
    });
    expect(mocks.list).not.toHaveBeenCalled();
  });
  it("borne les listes du demandeur à sa propre appartenance et organisation", async () => {
    await listPurchaseRequests(org, {});
    expect(mocks.list.mock.calls[0][0].where).toEqual({
      organizationId: org,
      authorId: "member",
    });
    expect(mocks.permission.mock.calls[0].slice(0, 2)).toEqual([
      org,
      "requests:read",
    ]);
  });
  it("la lecture globale reste bornée à l'organisation", async () => {
    mocks.permission.mockResolvedValue(
      access(["requests:read", "requests:read-all"]),
    );
    await listPurchaseRequests(org, {});
    expect(mocks.list.mock.calls[0][0].where).toEqual({ organizationId: org });
  });
  it("un identifiant d'une autre organisation n'est pas lu sans portée", async () => {
    mocks.find.mockResolvedValue(null);
    await expect(getPurchaseRequest(org, requestId)).rejects.toMatchObject({
      status: 403,
    });
    expect(mocks.find.mock.calls[0][0].where).toEqual({
      id: requestId,
      organizationId: org,
      authorId: "member",
    });
    expect(mocks.version).not.toHaveBeenCalled();
  });
  it("un auditeur ne peut pas sauvegarder, lancer un matching ou importer", async () => {
    mocks.permission.mockResolvedValue(
      access(["requests:read", "requests:read-all"]),
    );
    for (const command of [
      { kind: "save", revision: 0, draft: { title: "FIXTURE", items: [] } },
      { kind: "match", revision: 0 },
    ])
      await expect(
        mutatePurchaseRequest(org, requestId, command),
      ).rejects.toMatchObject({ status: 403 });
    await expect(
      importPurchaseCsv(org, new Uint8Array()),
    ).rejects.toMatchObject({ status: 403 });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("la lecture globale ne donne pas le droit de modifier la liste d'un collègue", async () => {
    mocks.permission.mockResolvedValue(
      access(["requests:read", "requests:read-all", "requests:write"]),
    );
    mocks.find.mockResolvedValue({ authorId: "colleague", revision: 0 });
    await expect(
      mutatePurchaseRequest(org, requestId, { kind: "match", revision: 0 }),
    ).rejects.toMatchObject({ status: 403 });
  });
  it("refuse une sauvegarde et un matching d'une révision périmée", async () => {
    mocks.find.mockResolvedValue({ authorId: "member", revision: 3 });
    mocks.version.mockResolvedValue({ contentHash: "different" });
    await expect(
      mutatePurchaseRequest(org, requestId, {
        kind: "save",
        revision: 0,
        draft: { title: "FIXTURE", items: [] },
      }),
    ).rejects.toThrow("liste a changé");
    await expect(
      mutatePurchaseRequest(org, requestId, { kind: "match", revision: 0 }),
    ).rejects.toThrow("liste a changé");
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
