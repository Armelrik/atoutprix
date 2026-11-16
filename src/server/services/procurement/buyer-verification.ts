import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { requireOrganizationCreation } from "@/lib/permissions/organization";
import { ImportConflictError } from "@/features/imports/errors";
import { AccessError } from "@/lib/permissions";

/**
 * Vérification des entreprises acheteuses : elle seule ouvre l'accès aux
 * tarifs professionnels du comparateur. Réservée aux opérateurs habilités à
 * gérer les entreprises du pays ; chaque décision est motivée et auditée.
 */
const PILOT_COUNTRY = "ML";
const listQuery = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", "pending", "verified"]).default("all"),
});
export async function listBuyers(input: Record<string, unknown>) {
  await requireOrganizationCreation(PILOT_COUNTRY);
  const query = listQuery.parse(input);
  const buyers = await getDb().organization.findMany({
    where: {
      deletedAt: null,
      countryCode: PILOT_COUNTRY,
      NOT: { legalName: { startsWith: "DÉMO" } },
      ...(query.q
        ? { legalName: { contains: query.q, mode: "insensitive" as const } }
        : {}),
      buyer: {
        is:
          query.status === "pending"
            ? { professionalVerifiedAt: null }
            : query.status === "verified"
              ? { professionalVerifiedAt: { not: null } }
              : {},
      },
    },
    select: {
      id: true,
      legalName: true,
      registrationNumber: true,
      createdAt: true,
      buyer: { select: { professionalVerifiedAt: true } },
      _count: { select: { members: { where: { active: true } } } },
    },
    orderBy: [{ legalName: "asc" }, { id: "asc" }],
    take: 101,
  });
  return {
    buyers: buyers.slice(0, 100).map((b) => ({
      id: b.id,
      legalName: b.legalName,
      registrationNumber: b.registrationNumber,
      createdAt: b.createdAt.toISOString(),
      verifiedAt: b.buyer?.professionalVerifiedAt?.toISOString() ?? null,
      activeMembers: b._count.members,
    })),
    truncated: buyers.length > 100,
  };
}

export const buyerVerificationCommand = z
  .object({
    organizationId: z.uuid(),
    verified: z.boolean(),
    expectedVerifiedAt: z.iso.datetime().nullable(),
    note: z.string().trim().min(5).max(1000),
  })
  .strict();

export async function setBuyerVerification(input: unknown) {
  const command = buyerVerificationCommand.parse(input);
  const db = getDb();
  const org = await db.organization.findFirst({
    where: { id: command.organizationId, deletedAt: null },
    select: { countryCode: true, legalName: true },
  });
  // Même réponse pour une entreprise inexistante et un pays non autorisé.
  const actorId = await requireOrganizationCreation(
    org?.countryCode ?? PILOT_COUNTRY,
  );
  if (!org || org.legalName.startsWith("DÉMO"))
    throw new AccessError(403, "Entreprise introuvable ou non autorisée");
  return db.$transaction(
    async (tx) => {
      await requireOrganizationCreation(org.countryCode, tx, actorId);
      const verifiedAt = command.verified ? new Date() : null;
      const changed = await tx.buyerProfile.updateMany({
        where: {
          organizationId: command.organizationId,
          professionalVerifiedAt: command.expectedVerifiedAt
            ? new Date(command.expectedVerifiedAt)
            : null,
        },
        data: { professionalVerifiedAt: verifiedAt },
      });
      if (changed.count !== 1)
        throw new ImportConflictError(
          "Statut modifié entre-temps. Rechargez la liste.",
        );
      await tx.auditLog.create({
        data: {
          actorId,
          action: command.verified
            ? "organizations.buyer-verify"
            : "organizations.buyer-unverify",
          entityId: command.organizationId,
          metadata: {
            note: command.note,
            verifiedAt: verifiedAt?.toISOString() ?? null,
          },
        },
      });
      return {
        id: command.organizationId,
        verifiedAt: verifiedAt?.toISOString() ?? null,
      };
    },
    { isolationLevel: "Serializable" },
  );
}
