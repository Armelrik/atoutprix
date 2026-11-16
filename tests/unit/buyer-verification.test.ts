import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ creation: vi.fn(), db: vi.fn() }));
vi.mock("@/lib/permissions/organization", () => ({
  requireOrganizationCreation: mocks.creation,
}));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
import {
  listBuyers,
  setBuyerVerification,
} from "@/server/services/procurement/buyer-verification";
import { AccessError } from "@/lib/permissions";
const org = "00000000-0000-4000-8000-000000000001";
const command = {
  organizationId: org,
  verified: true,
  expectedVerifiedAt: null,
  note: "Immatriculation RCCM contrôlée",
};
function fakeDb(count: number, legalName = "Entreprise réelle") {
  const tx = {
    buyerProfile: { updateMany: vi.fn().mockResolvedValue({ count }) },
    auditLog: { create: vi.fn() },
  };
  const db = {
    organization: {
      findFirst: vi.fn().mockResolvedValue({ countryCode: "ML", legalName }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    $transaction: vi.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  mocks.db.mockReturnValue(db);
  return { db, tx };
}
beforeEach(() => vi.resetAllMocks());

it("exige l'habilitation pays avant de lister", async () => {
  mocks.creation.mockRejectedValue(new AccessError(403, "Accès refusé"));
  fakeDb(1);
  await expect(listBuyers({})).rejects.toThrow("Accès refusé");
  expect(mocks.db).not.toHaveBeenCalled();
});

it("vérifie avec motif, contrôle de version et audit", async () => {
  mocks.creation.mockResolvedValue("actor");
  const { tx } = fakeDb(1);
  const result = await setBuyerVerification(command);
  expect(result.verifiedAt).not.toBeNull();
  expect(tx.buyerProfile.updateMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { organizationId: org, professionalVerifiedAt: null },
    }),
  );
  expect(tx.auditLog.create).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "actor",
      action: "organizations.buyer-verify",
      entityId: org,
    }),
  });
  expect(mocks.creation).toHaveBeenLastCalledWith("ML", tx, "actor");
});

it("refuse un motif vide, un conflit et une entreprise DÉMO", async () => {
  mocks.creation.mockResolvedValue("actor");
  fakeDb(1);
  await expect(
    setBuyerVerification({ ...command, note: "ok" }),
  ).rejects.toThrow();
  fakeDb(0);
  await expect(setBuyerVerification(command)).rejects.toThrow("Rechargez");
  const { tx } = fakeDb(1, "DÉMO Acheteur");
  await expect(setBuyerVerification(command)).rejects.toThrow("introuvable");
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});
