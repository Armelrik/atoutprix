import "server-only";
import Decimal from "decimal.js";
import { getDb } from "@/lib/db";
import { AccessError, currentUserId } from "@/lib/permissions";
import {
  requireOrganizationPermission,
  requireOrganizationCreation,
} from "@/lib/permissions/organization";
import { Prisma } from "@/generated/prisma/client";
import {
  organizationCommand,
  createOrganizationSchema,
} from "@/features/organizations/schema";
import {
  buyerRoleKeys,
  type OrganizationPermission,
} from "@/features/organizations/roles";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
import { z } from "zod";
const json = (v: unknown) =>
  JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const invalid = (message: string): never => {
  throw new ImportValidationError(message);
};
const conflict = (): never => {
  throw new ImportConflictError(
    "Données modifiées. Rechargez avant de réessayer.",
  );
};
async function actor() {
  const id = await currentUserId();
  if (!id) throw new AccessError(401, "Connexion requise");
  return id;
}
async function transaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  try {
    return await getDb().$transaction(work, {
      isolationLevel: "Serializable",
      timeout: 15000,
    });
  } catch (e) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(e.code)
    )
      conflict();
    throw e;
  }
}
async function audit(
  tx: Prisma.TransactionClient,
  actorId: string,
  organizationId: string,
  action: string,
  entityId: string,
  metadata: unknown,
) {
  await tx.auditLog.create({
    data: {
      actorId,
      entityId,
      action: `procurement.${action}`,
      metadata: json({ organizationId, details: metadata }),
    },
  });
}
async function selectedRoles(tx: Prisma.TransactionClient, keys: string[]) {
  const roles = await tx.role.findMany({
    where: { key: { in: keys }, platform: false },
    select: { id: true, key: true },
  });
  if (
    roles.length !== keys.length ||
    keys.some(
      (key) => !buyerRoleKeys.includes(key as (typeof buyerRoleKeys)[number]),
    )
  )
    invalid("Rôle entreprise non disponible");
  return roles;
}
export async function listMyOrganizations() {
  const userId = await actor();
  const db = getDb();
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerified: true },
  });
  const [memberships, invitations] = await Promise.all([
    db.organizationMember.findMany({
      where: {
        userId,
        active: true,
        organization: {
          deletedAt: null,
          // Un pur fournisseur a son propre espace (/fournisseur).
          OR: [{ buyer: { isNot: null } }, { supplier: { is: null } }],
        },
      },
      select: { organization: { select: { id: true, legalName: true } } },
      orderBy: { organizationId: "asc" },
      take: 100,
    }),
    user?.email && user.emailVerified
      ? db.organizationInvitation.findMany({
          where: {
            email: user.email.toLowerCase(),
            status: "PENDING",
            expiresAt: { gt: new Date() },
            organization: { deletedAt: null },
          },
          select: {
            id: true,
            expiresAt: true,
            roleKeys: true,
            organization: { select: { legalName: true } },
          },
          take: 100,
        })
      : [],
  ]);
  return {
    organizations: memberships.map((m) => m.organization),
    invitations: invitations.flatMap(({ roleKeys, ...i }) =>
      JSON.stringify(roleKeys).includes("supplier:") ? [] : [i],
    ),
  };
}
export async function acceptInvitation(input: unknown) {
  const id = z.uuid().parse(input);
  const userId = await actor();
  return transaction(async (tx) => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { email: true, emailVerified: true },
    });
    if (!user?.email || !user.emailVerified)
      throw new AccessError(403, "E-mail vérifié requis");
    const invitation = await tx.organizationInvitation.findFirst({
      where: {
        id,
        email: user.email.toLowerCase(),
        status: "PENDING",
        expiresAt: { gt: new Date() },
        organization: { deletedAt: null },
      },
    });
    if (!invitation)
      throw new AccessError(403, "Invitation inaccessible ou expirée");
    // L'invitation cesse d'accorder des accès si son auteur a perdu ses droits.
    await requireOrganizationPermission(
      invitation.organizationId,
      "members:manage",
      tx,
      invitation.createdById,
    );
    const exists = await tx.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: invitation.organizationId,
          userId,
        },
      },
    });
    if (exists)
      invalid(
        "Ce compte possède déjà une appartenance. Contactez l'administrateur.",
      );
    const roles = await selectedRoles(
      tx,
      z.array(z.string()).parse(invitation.roleKeys),
    );
    const member = await tx.organizationMember.create({
      data: {
        organizationId: invitation.organizationId,
        userId,
        roles: { create: roles.map((r) => ({ roleId: r.id })) },
      },
    });
    const updated = await tx.organizationInvitation.updateMany({
      where: { id, status: "PENDING" },
      data: { status: "ACCEPTED" },
    });
    if (updated.count !== 1) conflict();
    await audit(
      tx,
      userId,
      invitation.organizationId,
      "invitation.accept",
      id,
      { memberId: member.id },
    );
    return { organizationId: invitation.organizationId };
  });
}
export async function createOrganization(input: unknown) {
  const command = createOrganizationSchema.parse(input);
  const userId = await actor();
  return transaction(async (tx) => {
    await requireOrganizationCreation(command.countryCode, tx, userId);
    const admin = await tx.user.findFirst({
      where: {
        email: command.administratorEmail,
        emailVerified: { not: null },
      },
      select: { id: true },
    });
    if (!admin)
      invalid("L'administrateur doit déjà disposer d'un compte vérifié.");
    const duplicate = await tx.organization.findFirst({
      where: {
        countryCode: command.countryCode,
        deletedAt: null,
        legalName: { equals: command.legalName, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (duplicate)
      invalid("Une organisation de ce nom existe déjà dans ce pays");
    const [role] = await selectedRoles(tx, ["buyer:admin"]);
    const organization = await tx.organization.create({
      data: {
        legalName: command.legalName,
        countryCode: command.countryCode,
        registrationNumber: command.registrationNumber,
        buyer: { create: {} },
        members: {
          create: { userId: admin!.id, roles: { create: { roleId: role.id } } },
        },
      },
    });
    await audit(
      tx,
      userId,
      organization.id,
      "organization.create",
      organization.id,
      { administratorId: admin!.id },
    );
    return { id: organization.id };
  });
}
export async function organizationWorkspace(organizationId: string) {
  const { member, permissions } =
    await requireOrganizationPermission(organizationId);
  const db = getDb();
  const canReadRequests = permissions.has("approvals:read");
  const [departments, members, policies, requests, invitations, logs] =
    await Promise.all([
      db.department.findMany({
        where: { organizationId },
        orderBy: { name: "asc" },
        take: 100,
      }),
      permissions.has("members:read")
        ? db.organizationMember.findMany({
            where: { organizationId },
            include: {
              user: { select: { name: true, email: true } },
              roles: { include: { role: { select: { key: true } } } },
              overrides: { include: { permission: { select: { key: true } } } },
            },
            orderBy: { id: "asc" },
            take: 100,
          })
        : [],
      permissions.has("policies:manage")
        ? db.approvalPolicy.findMany({
            where: { organizationId },
            include: {
              steps: {
                orderBy: { position: "asc" },
                include: { role: { select: { key: true } } },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          })
        : [],
      canReadRequests
        ? db.approvalRequest.findMany({
            where: {
              organizationId,
              ...(permissions.has("approvals:read-all")
                ? {}
                : { requesterId: member.id }),
            },
            include: {
              decisions: { orderBy: { createdAt: "asc" } },
              policy: {
                include: {
                  steps: {
                    orderBy: { position: "asc" },
                    include: { role: { select: { key: true } } },
                  },
                },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          })
        : [],
      permissions.has("members:manage")
        ? db.organizationInvitation.findMany({
            where: {
              organizationId,
              status: "PENDING",
              expiresAt: { gt: new Date() },
            },
            select: { id: true, email: true, expiresAt: true, roleKeys: true },
            take: 100,
          })
        : [],
      permissions.has("audit:read")
        ? db.auditLog.findMany({
            where: {
              action: { startsWith: "procurement." },
              metadata: { path: ["organizationId"], equals: organizationId },
            },
            select: {
              id: true,
              action: true,
              createdAt: true,
              actorId: true,
              entityId: true,
            },
            orderBy: { createdAt: "desc" },
            take: 100,
          })
        : [],
    ]);
  return JSON.parse(
    JSON.stringify({
      organization: { id: organizationId, name: member.organization.legalName },
      memberId: member.id,
      permissions: [...permissions],
      departments,
      members,
      policies,
      requests,
      invitations,
      logs,
      limit: 100,
    }),
  );
}
export async function mutateOrganization(
  organizationId: string,
  input: unknown,
) {
  z.uuid().parse(organizationId);
  const command = organizationCommand.parse(input);
  const userId = await actor();
  const required: Record<typeof command.kind, OrganizationPermission> = {
    department: "departments:manage",
    invite: "members:manage",
    revokeInvitation: "members:manage",
    member: "members:manage",
    policy: "policies:manage",
    archivePolicy: "policies:manage",
    submit: "approvals:submit",
    decide: "approvals:decide",
  };
  return transaction(async (tx) => {
    const context = await requireOrganizationPermission(
      organizationId,
      required[command.kind],
      tx,
      userId,
    );
    if (!context.member.organization.buyer)
      invalid("Un profil entreprise acheteuse est requis");
    let result: { id: string };
    let auditDetails: unknown = command;
    if (command.kind === "department") {
      result = await tx.department.create({
        data: { organizationId, name: command.name },
      });
    } else if (command.kind === "invite") {
      await selectedRoles(tx, command.roles);
      const exists = await tx.organizationMember.findFirst({
        where: { organizationId, user: { email: command.email } },
        select: { id: true },
      });
      if (exists) invalid("Ce compte possède déjà une appartenance");
      const pending = await tx.organizationInvitation.findFirst({
        where: {
          organizationId,
          email: command.email,
          status: "PENDING",
          expiresAt: { gt: new Date() },
        },
      });
      if (pending) invalid("Une invitation est déjà en cours");
      // In-app seulement : aucun e-mail n'est envoyé automatiquement.
      result = await tx.organizationInvitation.create({
        data: {
          organizationId,
          email: command.email,
          roleKeys: command.roles,
          createdById: userId,
          expiresAt: new Date(Date.now() + 7 * 86400000),
        },
      });
    } else if (command.kind === "revokeInvitation") {
      const changed = await tx.organizationInvitation.updateMany({
        where: { organizationId, id: command.id, status: "PENDING" },
        data: { status: "REVOKED" },
      });
      if (changed.count !== 1) conflict();
      result = { id: command.id };
    } else if (command.kind === "member") {
      if (command.id === context.member.id)
        invalid(
          "Un administrateur ne peut pas modifier ses propres habilitations",
        );
      await requireOrganizationPermission(
        organizationId,
        "policies:manage",
        tx,
        userId,
      );
      const target = await tx.organizationMember.findFirst({
        where: { organizationId, id: command.id },
        include: { roles: { include: { role: true } } },
      });
      if (!target) throw new AccessError(403, "Membre inaccessible");
      if (
        command.departmentId &&
        !(await tx.department.findFirst({
          where: { id: command.departmentId, organizationId },
        }))
      )
        invalid("Département inaccessible");
      auditDetails = {
        before: {
          active: target.active,
          departmentId: target.departmentId,
          approvalLimit: target.approvalLimit,
          revision: target.revision,
          roles: target.roles.map((r) => r.role.key),
          overrides: await tx.memberPermission.findMany({
            where: { memberId: target.id },
            select: { permissionId: true, effect: true },
          }),
        },
        after: command,
      };
      const roles = await selectedRoles(tx, command.roles);
      // Ne pas effacer les rôles historiques/fournisseur sans parcours explicite.
      if (
        target.roles.some(
          (r) =>
            !buyerRoleKeys.includes(
              r.role.key as (typeof buyerRoleKeys)[number],
            ),
        )
      )
        invalid(
          "Ce membre possède des rôles hors du périmètre entreprise ; modification dédiée requise",
        );
      if (
        command.overrides.some(
          (o) =>
            o.key.startsWith("supplier:") ||
            o.key === "comparison:professional",
        )
      )
        invalid(
          "Les permissions fournisseur et les exceptions de tarif professionnel ne sont pas attribuables dans cet espace",
        );
      const remainsAdmin =
        command.active &&
        command.roles.includes("buyer:admin") &&
        !command.overrides.some(
          (o) =>
            o.effect === "DENY" &&
            ["members:manage", "policies:manage"].includes(o.key),
        );
      if (!remainsAdmin) {
        const otherAdmin = await tx.organizationMember.findFirst({
          where: {
            organizationId,
            active: true,
            id: { not: command.id },
            roles: { some: { role: { key: "buyer:admin", platform: false } } },
            NOT: {
              overrides: {
                some: {
                  effect: "DENY",
                  permission: {
                    key: { in: ["members:manage", "policies:manage"] },
                  },
                },
              },
            },
          },
        });
        if (!otherAdmin)
          invalid(
            "Conservez au moins un administrateur actif capable de gérer les habilitations",
          );
      }
      const changed = await tx.organizationMember.updateMany({
        where: { organizationId, id: command.id, revision: command.revision },
        data: {
          active: command.active,
          departmentId: command.departmentId,
          approvalLimit: command.approvalLimit,
          revision: { increment: 1 },
        },
      });
      if (changed.count !== 1) conflict();
      await tx.memberRole.deleteMany({ where: { memberId: command.id } });
      await tx.memberRole.createMany({
        data: roles.map((r) => ({ memberId: command.id, roleId: r.id })),
      });
      await tx.memberPermission.deleteMany({ where: { memberId: command.id } });
      for (const override of command.overrides) {
        const permission = await tx.permission.findUniqueOrThrow({
          where: { key: override.key },
        });
        await tx.memberPermission.create({
          data: {
            memberId: command.id,
            permissionId: permission.id,
            effect: override.effect,
          },
        });
      }
      result = { id: command.id };
    } else if (command.kind === "policy") {
      if (
        command.maximum !== null &&
        new Decimal(command.maximum).lt(command.minimum)
      )
        invalid("Le maximum doit être supérieur ou égal au minimum");
      if (
        command.departmentId &&
        !(await tx.department.findFirst({
          where: { id: command.departmentId, organizationId },
        }))
      )
        invalid("Département inaccessible");
      const overlap = await tx.approvalPolicy.findFirst({
        where: {
          organizationId,
          active: true,
          departmentId: command.departmentId,
          ...(command.maximum === null
            ? {}
            : { minimum: { lte: command.maximum } }),
          OR: [{ maximum: null }, { maximum: { gte: command.minimum } }],
        },
      });
      if (overlap)
        invalid("Une politique active couvre déjà ce seuil et ce département");
      const roles = await selectedRoles(tx, [...new Set(command.steps)]);
      result = await tx.approvalPolicy.create({
        data: {
          organizationId,
          departmentId: command.departmentId,
          name: command.name,
          minimum: command.minimum,
          maximum: command.maximum,
          steps: {
            create: command.steps.map((key, i) => ({
              position: i + 1,
              roleId: roles.find((r) => r.key === key)!.id,
            })),
          },
        },
      });
    } else if (command.kind === "archivePolicy") {
      const changed = await tx.approvalPolicy.updateMany({
        where: { id: command.id, organizationId, active: true },
        data: { active: false },
      });
      if (changed.count !== 1) conflict();
      result = { id: command.id };
    } else if (command.kind === "submit") {
      const existing = await tx.approvalRequest.findUnique({
        where: {
          organizationId_requesterId_idempotencyKey: {
            organizationId,
            requesterId: context.member.id,
            idempotencyKey: command.idempotencyKey,
          },
        },
      });
      if (existing) {
        if (
          existing.title !== command.title ||
          existing.description !== command.description ||
          !existing.amount.equals(command.amount) ||
          existing.comparisonId !== (command.comparisonId ?? null)
        )
          conflict();
        return { id: existing.id };
      }
      if (command.comparisonId) {
        if (!context.permissions.has("quotes:read"))
          throw new AccessError(403, "Lecture des dossiers de devis requise");
        const dossier = await tx.quoteComparison.findFirst({
          where: { id: command.comparisonId, organizationId },
          select: { validatedAt: true, selectedTotal: true, currency: true },
        });
        if (!dossier?.validatedAt || !dossier.selectedTotal)
          return invalid(
            "Le dossier doit être validé et désigner une offre retenue",
          );
        if (!dossier.selectedTotal.equals(command.amount))
          invalid(
            "Le montant doit être le total TTC livré de l'offre retenue dans le dossier",
          );
      }
      const policies = await tx.approvalPolicy.findMany({
        where: {
          organizationId,
          active: true,
          currency: "XOF",
          minimum: { lte: command.amount },
          OR: [{ maximum: null }, { maximum: { gte: command.amount } }],
          departmentId: context.member.departmentId
            ? { in: [context.member.departmentId] }
            : null,
        },
        include: { steps: true },
      });
      // Une politique départementale prime sur la politique générale.
      if (!policies.length && context.member.departmentId)
        policies.push(
          ...(await tx.approvalPolicy.findMany({
            where: {
              organizationId,
              active: true,
              departmentId: null,
              currency: "XOF",
              minimum: { lte: command.amount },
              OR: [{ maximum: null }, { maximum: { gte: command.amount } }],
            },
            include: { steps: true },
          })),
        );
      if (policies.length !== 1 || !policies[0].steps.length)
        invalid(
          "Aucune politique unique applicable : contactez l'administrateur",
        );
      result = await tx.approvalRequest.create({
        data: {
          organizationId,
          requesterId: context.member.id,
          departmentId: context.member.departmentId,
          policyId: policies[0].id,
          title: command.title,
          description: command.description,
          amount: command.amount,
          idempotencyKey: command.idempotencyKey,
          comparisonId: command.comparisonId ?? null,
        },
      });
    } else {
      if (
        !context.permissions.has("approvals:read") ||
        !context.permissions.has("approvals:read-all")
      )
        throw new AccessError(403, "Lecture des demandes requise pour décider");
      const request = await tx.approvalRequest.findFirst({
        where: { id: command.id, organizationId },
        include: {
          policy: { include: { steps: { orderBy: { position: "asc" } } } },
          decisions: true,
        },
      });
      if (!request) throw new AccessError(403, "Demande inaccessible");
      if (
        request.status !== "IN_REVIEW" ||
        request.revision !== command.revision
      )
        conflict();
      if (request.requesterId === context.member.id)
        invalid("L'auto-approbation est interdite");
      if (request.decisions.some((d) => d.memberId === context.member.id))
        invalid("Chaque niveau exige un approbateur distinct");
      if (
        context.member.approvalLimit === null ||
        context.member.approvalLimit.lt(request.amount)
      )
        throw new AccessError(403, "Plafond d'approbation insuffisant");
      if (
        request.departmentId !== null &&
        context.member.departmentId !== request.departmentId
      )
        throw new AccessError(403, "Département hors de votre périmètre");
      const step = request.policy.steps.find(
        (s) => s.position === request.currentStep,
      );
      if (
        !step ||
        !context.member.roles.some(
          (r) => !r.role.platform && r.roleId === step.roleId,
        )
      )
        throw new AccessError(403, "Rôle non autorisé pour cette étape");
      const final =
        command.decision !== "APPROVED" ||
        request.currentStep === request.policy.steps.length;
      const changed = await tx.approvalRequest.updateMany({
        where: {
          id: command.id,
          organizationId,
          revision: command.revision,
          status: "IN_REVIEW",
        },
        data: {
          status: final ? command.decision : "IN_REVIEW",
          currentStep: final ? request.currentStep : request.currentStep + 1,
          revision: { increment: 1 },
        },
      });
      if (changed.count !== 1) conflict();
      await tx.approvalDecision.create({
        data: {
          organizationId,
          requestId: request.id,
          memberId: context.member.id,
          step: request.currentStep,
          decision: command.decision,
          reason: command.reason,
        },
      });
      result = { id: command.id };
    }
    await audit(
      tx,
      userId,
      organizationId,
      command.kind,
      result.id,
      auditDetails,
    );
    return { id: result.id };
  });
}
