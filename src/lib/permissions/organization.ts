import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AccessError, currentUserId } from "@/lib/permissions";
import {
  effectivePermissions,
  type OrganizationPermission,
} from "@/features/organizations/roles";
import type { Prisma } from "@/generated/prisma/client";
export async function requireOrganizationPermission(
  organizationId: string,
  permission?: OrganizationPermission,
  connection?: Prisma.TransactionClient,
  actorId?: string,
) {
  z.uuid().parse(organizationId);
  const userId = actorId ?? (await currentUserId());
  if (!userId) throw new AccessError(401, "Connexion requise");
  const db = connection ?? getDb();
  const member = await db.organizationMember.findFirst({
    where: {
      userId,
      organizationId,
      active: true,
      organization: { deletedAt: null },
    },
    include: {
      organization: {
        select: {
          legalName: true,
          buyer: { select: { organizationId: true } },
        },
      },
      roles: {
        include: {
          role: { include: { permissions: { include: { permission: true } } } },
        },
      },
      overrides: { include: { permission: true } },
    },
  });
  if (!member) throw new AccessError(403, "Organisation inaccessible");
  const permissions = effectivePermissions(
    member.roles.map(({ role }) => ({
      platform: role.platform,
      permissions: role.permissions.map((p) => p.permission.key),
    })),
    member.overrides.map((o) => ({ key: o.permission.key, effect: o.effect })),
  );
  if (permission && !permissions.has(permission))
    throw new AccessError(403, "Permission insuffisante");
  return { member, permissions, userId };
}

export async function requireOrganizationCreation(
  countryCode: string,
  connection?: Prisma.TransactionClient,
  actorId?: string,
) {
  const userId = actorId ?? (await currentUserId());
  if (!userId) throw new AccessError(401, "Connexion requise");
  const db = connection ?? getDb();
  const grant = await db.platformUserRole.findFirst({
    where: {
      userId,
      role: { platform: true },
      OR: [
        {
          role: {
            permissions: {
              some: { permission: { key: "organizations:manage" } },
            },
          },
        },
        {
          role: {
            permissions: {
              some: { permission: { key: "organizations:manage-country" } },
            },
          },
          countryGrants: { some: { countryCode } },
        },
      ],
    },
    select: { userId: true },
  });
  if (!grant)
    throw new AccessError(
      403,
      "Gestion des entreprises non autorisée pour ce pays",
    );
  return userId;
}
