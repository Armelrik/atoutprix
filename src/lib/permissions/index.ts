import "server-only";
import { getServerSession } from "next-auth";
import { authConfigured, getAuthOptions } from "@/lib/auth/options";
import { getDb } from "@/lib/db";
export class AccessError extends Error {
  constructor(
    public status: 401 | 403,
    message: string,
  ) {
    super(message);
  }
}
export async function currentUserId() {
  if (!authConfigured()) return null;
  return (await getServerSession(getAuthOptions()))?.user.id ?? null;
}
export async function requirePlatformPermission(permission: string) {
  const userId = await currentUserId();
  if (!userId) throw new AccessError(401, "Connexion requise");
  const role = await getDb().platformUserRole.findFirst({
    where: {
      userId,
      role: {
        platform: true,
        permissions: { some: { permission: { key: permission } } },
      },
    },
    select: { userId: true },
  });
  if (!role) throw new AccessError(403, "Accès refusé");
  return userId;
}
export async function requireProfessionalBuyer(
  organizationId?: string,
  demo = false,
) {
  const userId = await currentUserId();
  if (!userId)
    throw new AccessError(
      401,
      "Connectez-vous pour accéder aux tarifs professionnels",
    );
  if (!organizationId)
    throw new AccessError(403, "Sélectionnez une entreprise vérifiée");
  const member = await getDb().organizationMember.findFirst({
    where: {
      userId,
      organizationId,
      active: true,
      organization: {
        deletedAt: null,
        ...(demo
          ? { legalName: { startsWith: "DÉMO" } }
          : { NOT: { legalName: { startsWith: "DÉMO" } } }),
        buyer: { professionalVerifiedAt: { not: null } },
      },
      roles: {
        some: {
          role: {
            platform: false,
            permissions: {
              some: { permission: { key: "comparison:professional" } },
            },
          },
        },
      },
    },
    select: { id: true },
  });
  if (!member)
    throw new AccessError(
      403,
      "Tarifs réservés aux membres autorisés d’une entreprise vérifiée",
    );
}
