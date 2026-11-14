import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  member: vi.fn(),
  platform: vi.fn(),
  request: vi.fn(),
  update: vi.fn(),
  decision: vi.fn(),
  audit: vi.fn(),
  invitation: vi.fn(),
  user: vi.fn(),
  memberCreate: vi.fn(),
}));
vi.mock("@/lib/permissions", async (load) => ({
  ...(await load<typeof import("@/lib/permissions")>()),
  currentUserId: mocks.actor,
}));
const db = {
  organizationMember: { findFirst: mocks.member, create: mocks.memberCreate },
  platformUserRole: { findFirst: mocks.platform },
  approvalRequest: { findFirst: mocks.request, updateMany: mocks.update },
  approvalDecision: { create: mocks.decision },
  auditLog: { create: mocks.audit },
  organizationInvitation: { findFirst: mocks.invitation },
  user: { findUnique: mocks.user },
};
vi.mock("@/lib/db", () => ({
  getDb: () => ({
    ...db,
    $transaction: (fn: (tx: typeof db) => unknown) => fn(db),
  }),
}));
import { effectivePermissions } from "@/features/organizations/roles";
import { organizationCommand } from "@/features/organizations/schema";
import {
  requireOrganizationPermission,
  requireOrganizationCreation,
} from "@/lib/permissions/organization";
import {
  acceptInvitation,
  mutateOrganization,
} from "@/server/services/procurement/organizations";
const org = "20000000-0000-4000-8000-000000000001";
const requestId = "20000000-0000-4000-8000-000000000002";
const actorId = "20000000-0000-4000-8000-000000000003";
const memberId = "20000000-0000-4000-8000-000000000004";
const requestFixture = () => ({
  id: requestId,
  organizationId: org,
  requesterId: "other-member",
  status: "IN_REVIEW",
  revision: 0,
  currentStep: 1,
  amount: 100,
  departmentId: null,
  decisions: [],
  policy: { steps: [{ position: 1, roleId: "manager-role" }] },
});
const memberFixture = (
  permissions = ["approvals:decide", "approvals:read", "approvals:read-all"],
) => ({
  id: memberId,
  userId: actorId,
  organizationId: org,
  departmentId: null,
  approvalLimit: { lt: (amount: number) => amount > 100 },
  organization: { legalName: "Fixture", buyer: { organizationId: org } },
  roles: [
    {
      roleId: "manager-role",
      role: {
        platform: false,
        permissions: permissions.map((key) => ({ permission: { key } })),
      },
    },
  ],
  overrides: [],
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.actor.mockResolvedValue(actorId);
  mocks.member.mockResolvedValue(memberFixture());
  mocks.request.mockResolvedValue(requestFixture());
  mocks.update.mockResolvedValue({ count: 1 });
});
const decide = (patch = {}) =>
  mutateOrganization(org, {
    kind: "decide",
    id: requestId,
    revision: 0,
    decision: "APPROVED",
    reason: "Décision de test",
    ...patch,
  });
describe("Procurement : frontières d'autorisation", () => {
  it("cumule les rôles et fait primer DENY, sans importer les permissions plateforme", () => {
    const permissions = effectivePermissions(
      [
        {
          platform: false,
          permissions: ["approvals:submit", "approvals:read"],
        },
        { platform: true, permissions: ["members:manage"] },
      ],
      [
        { key: "approvals:submit", effect: "DENY" },
        { key: "audit:read", effect: "ALLOW" },
        { key: "unknown", effect: "ALLOW" },
      ],
    );
    expect([...permissions].sort()).toEqual(["approvals:read", "audit:read"]);
  });
  it("refuse les visiteurs avant toute lecture métier", async () => {
    mocks.actor.mockResolvedValue(null);
    await expect(decide()).rejects.toMatchObject({ status: 401 });
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("filtre l'appartenance par utilisateur, organisation active et révocation", async () => {
    mocks.member.mockResolvedValue(null);
    await expect(
      requireOrganizationPermission(org, "approvals:read"),
    ).rejects.toMatchObject({ status: 403 });
    expect(mocks.member.mock.calls[0][0].where).toEqual({
      userId: actorId,
      organizationId: org,
      active: true,
      organization: { deletedAt: null },
    });
  });
  it("un OB sans droit de décision ne peut pas approuver", async () => {
    mocks.member.mockResolvedValue(memberFixture(["approvals:submit"]));
    await expect(decide()).rejects.toMatchObject({ status: 403 });
    expect(mocks.request).not.toHaveBeenCalled();
  });
  it("ne recherche jamais un dossier par son seul identifiant", async () => {
    mocks.request.mockResolvedValue(null);
    await expect(decide()).rejects.toMatchObject({ status: 403 });
    expect(mocks.request.mock.calls[0][0].where).toEqual({
      id: requestId,
      organizationId: org,
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("refuse l'auto-approbation", async () => {
    mocks.request.mockResolvedValue({
      ...requestFixture(),
      requesterId: memberId,
    });
    await expect(decide()).rejects.toThrow("auto-approbation");
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it.each([null, { lt: () => true }])(
    "refuse l'absence ou le dépassement du plafond",
    async (approvalLimit) => {
      mocks.member.mockResolvedValue({ ...memberFixture(), approvalLimit });
      await expect(decide()).rejects.toMatchObject({ status: 403 });
      expect(mocks.update).not.toHaveBeenCalled();
    },
  );
  it("refuse une décision hors département ou hors rôle d'étape", async () => {
    mocks.request.mockResolvedValue({
      ...requestFixture(),
      departmentId: "another-department",
    });
    await expect(decide()).rejects.toMatchObject({ status: 403 });
    mocks.request.mockResolvedValue({
      ...requestFixture(),
      policy: { steps: [{ position: 1, roleId: "finance-role" }] },
    });
    await expect(decide()).rejects.toMatchObject({ status: 403 });
  });
  it("exige un approbateur distinct à chaque niveau", async () => {
    mocks.request.mockResolvedValue({
      ...requestFixture(),
      decisions: [{ memberId }],
    });
    await expect(decide()).rejects.toThrow("distinct");
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("un conflit de révision ne crée aucune décision ni audit", async () => {
    mocks.update.mockResolvedValue({ count: 0 });
    await expect(decide()).rejects.toThrow("Rechargez");
    expect(mocks.decision).not.toHaveBeenCalled();
    expect(mocks.audit).not.toHaveBeenCalled();
  });
  it("refuse de rejouer un dossier déjà décidé", async () => {
    mocks.request.mockResolvedValue({
      ...requestFixture(),
      status: "APPROVED",
    });
    await expect(decide()).rejects.toThrow("Rechargez");
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("accepte le plafond exact et historise la décision finale", async () => {
    await expect(decide()).resolves.toEqual({ id: requestId });
    expect(mocks.update.mock.calls[0][0].data.status).toBe("APPROVED");
    expect(mocks.decision.mock.calls[0][0].data).toMatchObject({
      organizationId: org,
      requestId,
      memberId,
      step: 1,
      decision: "APPROVED",
    });
    expect(mocks.audit.mock.calls[0][0].data.metadata.organizationId).toBe(org);
  });
  it("une étape intermédiaire ne valide pas le dossier complet", async () => {
    mocks.request.mockResolvedValue({
      ...requestFixture(),
      policy: {
        steps: [
          { position: 1, roleId: "manager-role" },
          { position: 2, roleId: "finance-role" },
        ],
      },
    });
    await decide();
    expect(mocks.update.mock.calls[0][0].data).toMatchObject({
      status: "IN_REVIEW",
      currentStep: 2,
    });
  });
  it("un rejet est motivé et terminal sans passer au niveau suivant", async () => {
    await decide({ decision: "REJECTED" });
    expect(mocks.update.mock.calls[0][0].data).toMatchObject({
      status: "REJECTED",
      currentStep: 1,
    });
    expect(
      organizationCommand.safeParse({
        kind: "decide",
        id: requestId,
        revision: 0,
        decision: "REJECTED",
        reason: "",
      }).success,
    ).toBe(false);
  });
  it("borne l'habilitation plateforme au pays explicitement attribué", async () => {
    mocks.platform.mockResolvedValue(null);
    await expect(requireOrganizationCreation("ML")).rejects.toMatchObject({
      status: 403,
    });
    expect(mocks.platform.mock.calls[0][0].where.OR[1].countryGrants).toEqual({
      some: { countryCode: "ML" },
    });
  });
  it("une invitation ne peut être acceptée depuis une autre adresse", async () => {
    mocks.user.mockResolvedValue({
      email: "fixture@example.test",
      emailVerified: new Date(),
    });
    mocks.invitation.mockResolvedValue(null);
    await expect(acceptInvitation(requestId)).rejects.toMatchObject({
      status: 403,
    });
    expect(mocks.invitation.mock.calls[0][0].where).toMatchObject({
      id: requestId,
      email: "fixture@example.test",
      status: "PENDING",
      organization: { deletedAt: null },
    });
    expect(mocks.memberCreate).not.toHaveBeenCalled();
  });
  it("refuse les rôles plateforme et les montants fractionnaires au contrat serveur", () => {
    expect(
      organizationCommand.safeParse({
        kind: "invite",
        email: "fixture@example.test",
        roles: ["platform:superadmin"],
      }).success,
    ).toBe(false);
    expect(
      organizationCommand.safeParse({
        kind: "submit",
        title: "Fixture",
        description: "Description fixture",
        amount: "10.5",
        idempotencyKey: requestId,
      }).success,
    ).toBe(false);
  });
});
