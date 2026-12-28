import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AccessError, currentUserId } from "@/lib/permissions";
import { requireOrganizationPermission } from "@/lib/permissions/organization";
import { Prisma } from "@/generated/prisma/client";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
import { catalogSearch } from "@/features/catalog/search";
import { pathTo, withDescendants } from "@/features/catalog/taxonomy";
import { listCategoryRows } from "@/server/services/public-catalog";
import {
  createRequestSchema,
  requestMutationSchema,
  requirementProblem,
  type PurchaseDraft,
  type RequestItemInput,
} from "@/features/purchase-requests/schema";
import type { AttributeDefinition } from "@/features/purchase-requests/definitions";
import {
  matchCandidate,
  noCandidate,
  type MatchResult,
} from "@/features/purchase-requests/matching";
import { previewNeedsCsv } from "@/features/purchase-requests/csv";
const json = (v: unknown) =>
  JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const hash = (v: PurchaseDraft) =>
  createHash("sha256")
    .update(
      JSON.stringify({
        ...v,
        items: v.items.map((item) => ({
          ...item,
          requirements: [...item.requirements].sort((a, b) =>
            a.definitionId.localeCompare(b.definitionId),
          ),
        })),
      }),
    )
    .digest("hex");
const conflict = (): never => {
  throw new ImportConflictError(
    "La liste a changé. Rechargez la version courante avant de réessayer.",
  );
};
async function transaction<T>(
  work: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  try {
    return await getDb().$transaction(work, {
      isolationLevel: "Serializable",
      timeout: 60000,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2034"].includes(error.code)
    )
      conflict();
    throw error;
  }
}
async function actor() {
  const id = await currentUserId();
  if (!id) throw new AccessError(401, "Connexion requise");
  return id;
}
async function context(
  organizationId: string,
  db: Prisma.TransactionClient,
  userId: string,
  write = false,
) {
  const result = await requireOrganizationPermission(
    organizationId,
    "requests:read",
    db,
    userId,
  );
  if (!result.member.organization.buyer)
    throw new AccessError(403, "Profil entreprise acheteuse requis");
  if (write && !result.permissions.has("requests:write"))
    throw new AccessError(403, "Modification des besoins non autorisée");
  return result;
}
async function requestAccess(
  organizationId: string,
  requestId: string,
  db: Prisma.TransactionClient,
  userId: string,
  write = false,
) {
  z.uuid().parse(requestId);
  const access = await context(organizationId, db, userId, write);
  const request = await db.purchaseRequest.findFirst({
    where: {
      id: requestId,
      organizationId,
      ...(access.permissions.has("requests:read-all")
        ? {}
        : { authorId: access.member.id }),
    },
  });
  if (!request) throw new AccessError(403, "Liste inaccessible");
  if (
    write &&
    request.authorId !== access.member.id &&
    !access.permissions.has("requests:write-all")
  )
    throw new AccessError(
      403,
      "Modification réservée à l’auteur ou à un acheteur habilité",
    );
  return { ...access, request };
}
async function definitions(
  db: Prisma.TransactionClient,
): Promise<AttributeDefinition[]> {
  return (
    await db.productAttributeDefinition.findMany({
      orderBy: [{ productType: "asc" }, { position: "asc" }],
    })
  ).map((d) => ({ ...d, options: z.array(z.string()).parse(d.options) }));
}
const publicProduct = {
  active: true,
  deletedAt: null,
  NOT: { name: { startsWith: "DÉMO" } },
} satisfies Prisma.ProductWhereInput;
const candidateSelect = {
  id: true,
  label: true,
  unit: true,
  packSize: true,
  product: { select: { name: true, categoryId: true } },
  verifiedAttributes: {
    select: { definitionId: true, value: true, source: true, verifiedAt: true },
  },
} as const;
async function validateDraft(
  db: Prisma.TransactionClient,
  draft: PurchaseDraft,
) {
  const defs = await definitions(db);
  const categoryIds = [
    ...new Set(
      draft.items.flatMap((i) => (i.categoryId ? [i.categoryId] : [])),
    ),
  ];
  const variantIds = [
    ...new Set(draft.items.flatMap((i) => (i.variantId ? [i.variantId] : []))),
  ];
  const [rows, variants] = await Promise.all([
    listCategoryRows(db),
    db.productVariant.findMany({
      where: { id: { in: variantIds }, active: true, product: publicProduct },
      select: { id: true, product: { select: { categoryId: true } } },
    }),
  ]);
  if (
    categoryIds.some((id) => !rows.some((row) => row.id === id)) ||
    variants.length !== variantIds.length
  )
    throw new ImportValidationError(
      "Une catégorie ou référence sélectionnée n’est plus disponible dans le catalogue public",
    );
  for (const item of draft.items) {
    if (
      item.variantId &&
      item.categoryId &&
      !withDescendants(rows, item.categoryId).includes(
        variants.find((v) => v.id === item.variantId)!.product.categoryId,
      )
    )
      throw new ImportValidationError(
        "La référence sélectionnée n’appartient pas à la catégorie choisie",
      );
    for (const requirement of item.requirements) {
      const problem = requirementProblem(
        requirement,
        defs.find((d) => d.id === requirement.definitionId),
        item.productType,
      );
      if (problem)
        throw new ImportValidationError(`${item.label} : ${problem}`);
    }
  }
}
async function writeVersion(
  db: Prisma.TransactionClient,
  organizationId: string,
  requestId: string,
  revision: number,
  draft: PurchaseDraft,
) {
  const version = await db.purchaseRequestVersion.create({
    data: {
      organizationId,
      requestId,
      revision,
      title: draft.title,
      contentHash: hash(draft),
    },
  });
  if (draft.items.length) {
    const rows = await db.purchaseRequestItem.createManyAndReturn({
      data: draft.items.map((item, position) => {
        const { requirements: _requirements, neededBy, ...fields } = item;
        void _requirements;
        return {
          ...fields,
          organizationId,
          versionId: version.id,
          position,
          neededBy: neededBy ? new Date(`${neededBy}T00:00:00.000Z`) : null,
        };
      }),
      select: { id: true, clientId: true },
    });
    const ids = new Map(rows.map((row) => [row.clientId, row.id]));
    const requirements = draft.items.flatMap((item) =>
      item.requirements.map((r) => ({
        ...r,
        organizationId,
        versionId: version.id,
        itemId: ids.get(item.clientId)!,
      })),
    );
    if (requirements.length)
      await db.purchaseItemRequirement.createMany({ data: requirements });
  }
  return version;
}
async function audit(
  db: Prisma.TransactionClient,
  userId: string,
  organizationId: string,
  action: string,
  requestId: string,
  details: unknown,
) {
  await db.auditLog.create({
    data: {
      actorId: userId,
      entityId: requestId,
      action: `procurement.requests.${action}`,
      metadata: json({ organizationId, details }),
    },
  });
}
export async function listPurchaseRequests(
  organizationId: string,
  raw: Record<string, unknown>,
) {
  const userId = await actor();
  const { page } = z
    .object({ page: z.coerce.number().int().min(1).max(10000).default(1) })
    .parse(raw);
  const db = getDb();
  const access = await context(organizationId, db, userId);
  const rows = await db.purchaseRequest.findMany({
    where: {
      organizationId,
      ...(access.permissions.has("requests:read-all")
        ? {}
        : { authorId: access.member.id }),
    },
    select: {
      id: true,
      title: true,
      revision: true,
      updatedAt: true,
      authorId: true,
    },
    orderBy: [{ updatedAt: "desc" }, { id: "asc" }],
    skip: (page - 1) * 20,
    take: 21,
  });
  return {
    requests: rows.slice(0, 20),
    hasNext: rows.length > 20,
    page,
    canCreate: access.permissions.has("requests:write"),
  };
}
export async function purchaseReferenceData(
  organizationId: string,
  raw: Record<string, unknown>,
) {
  const userId = await actor();
  const db = getDb();
  await context(organizationId, db, userId);
  const query = z
    .object({
      q: z.string().trim().max(120).default(""),
      categoryId: z.uuid().optional(),
    })
    .parse(raw);
  const rows = await listCategoryRows(db);
  const [defs, used, candidates] = await Promise.all([
    definitions(db),
    db.product.findMany({
      where: { ...publicProduct, variants: { some: { active: true } } },
      distinct: ["categoryId"],
      select: { categoryId: true },
    }),
    query.q.length >= 2 || query.categoryId
      ? db.productVariant.findMany({
          where: {
            active: true,
            product: {
              ...publicProduct,
              ...catalogSearch(query.q),
              ...(query.categoryId
                ? {
                    categoryId: {
                      in: withDescendants(rows, query.categoryId),
                    },
                  }
                : {}),
            },
          },
          select: {
            id: true,
            label: true,
            unit: true,
            packSize: true,
            product: { select: { name: true, categoryId: true } },
          },
          orderBy: { id: "asc" },
          take: 21,
        })
      : [],
  ]);
  // Un rayon se choisit aussi : il contient toutes ses sous-catégories.
  const filled = new Set(
    used.flatMap((u) => pathTo(rows, u.categoryId).map((c) => c.id)),
  );
  const categories = rows
    .filter((row) => filled.has(row.id))
    .map(({ id }) => ({
      id,
      name: pathTo(rows, id)
        .map((c) => c.name)
        .join(" › "),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
  return {
    definitions: defs,
    categories: categories.slice(0, 500),
    categoriesTruncated: categories.length > 500,
    candidates: candidates.slice(0, 20),
    candidatesTruncated: candidates.length > 20,
  };
}
export async function importPurchaseCsv(
  organizationId: string,
  bytes: Uint8Array,
) {
  const userId = await actor();
  await context(organizationId, getDb(), userId, true);
  return previewNeedsCsv(bytes);
}
export async function createPurchaseRequest(
  organizationId: string,
  input: unknown,
) {
  const userId = await actor();
  const command = createRequestSchema.parse(input);
  return transaction(async (tx) => {
    const access = await context(organizationId, tx, userId, true);
    const existing = await tx.purchaseRequest.findUnique({
      where: {
        organizationId_authorId_idempotencyKey: {
          organizationId,
          authorId: access.member.id,
          idempotencyKey: command.idempotencyKey,
        },
      },
    });
    if (existing) {
      const first = await tx.purchaseRequestVersion.findUniqueOrThrow({
        where: { requestId_revision: { requestId: existing.id, revision: 0 } },
      });
      if (first.contentHash !== hash(command.draft)) conflict();
      return { id: existing.id, revision: existing.revision };
    }
    await validateDraft(tx, command.draft);
    const request = await tx.purchaseRequest.create({
      data: {
        organizationId,
        authorId: access.member.id,
        title: command.draft.title,
        idempotencyKey: command.idempotencyKey,
      },
    });
    const version = await writeVersion(
      tx,
      organizationId,
      request.id,
      0,
      command.draft,
    );
    await audit(tx, userId, organizationId, "create", request.id, {
      versionId: version.id,
      revision: 0,
    });
    return { id: request.id, revision: 0 };
  });
}
export async function getPurchaseRequest(
  organizationId: string,
  requestId: string,
  revision?: number,
) {
  const userId = await actor();
  return transaction(async (tx) => {
    const access = await requestAccess(organizationId, requestId, tx, userId);
    if (revision !== undefined) z.number().int().nonnegative().parse(revision);
    const version = await tx.purchaseRequestVersion.findFirst({
      where: {
        organizationId,
        requestId,
        revision: revision ?? access.request.revision,
      },
      include: {
        items: {
          orderBy: { position: "asc" },
          include: { requirements: { orderBy: { definitionId: "asc" } } },
        },
        matchRuns: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          include: {
            matches: {
              orderBy: { id: "asc" },
              select: { itemId: true, status: true, snapshot: true },
            },
          },
        },
      },
    });
    if (!version) throw new AccessError(403, "Version inaccessible");
    const history = await tx.purchaseRequestVersion.findMany({
      where: { organizationId, requestId },
      select: { revision: true, createdAt: true },
      orderBy: { revision: "desc" },
      take: 50,
    });
    return {
      id: requestId,
      revision: access.request.revision,
      viewedRevision: version.revision,
      versionId: version.id,
      history,
      canWrite:
        access.permissions.has("requests:write") &&
        (access.request.authorId === access.member.id ||
          access.permissions.has("requests:write-all")),
      draft: {
        title: version.title,
        items: version.items.map((item) => ({
          clientId: item.clientId,
          label: item.label,
          productType: item.productType,
          categoryId: item.categoryId,
          variantId: item.variantId,
          quantity: item.quantity,
          unit: item.unit,
          packSize: item.packSize,
          budget: item.budget?.toString() ?? null,
          neededBy: item.neededBy?.toISOString().slice(0, 10) ?? null,
          notes: item.notes,
          requirements: item.requirements.map((r) => ({
            definitionId: r.definitionId,
            operator: r.operator,
            importance: r.importance,
            value: r.value,
          })),
        })),
      },
      matchRun: version.matchRuns[0]
        ? {
            createdAt: version.matchRuns[0].createdAt,
            results: version.items.map((item) => ({
              clientId: item.clientId,
              matches: version.matchRuns[0].matches
                .filter((m) => m.itemId === item.id)
                .map((m) => m.snapshot),
            })),
          }
        : null,
    };
  });
}
export async function mutatePurchaseRequest(
  organizationId: string,
  requestId: string,
  input: unknown,
) {
  const userId = await actor();
  const command = requestMutationSchema.parse(input);
  return transaction(async (tx) => {
    const access = await requestAccess(
      organizationId,
      requestId,
      tx,
      userId,
      true,
    );
    if (command.kind === "save") {
      const current = await tx.purchaseRequestVersion.findUniqueOrThrow({
        where: {
          requestId_revision: { requestId, revision: access.request.revision },
        },
      });
      if (
        access.request.revision === command.revision + 1 &&
        current.contentHash === hash(command.draft)
      )
        return { id: requestId, revision: access.request.revision };
      if (access.request.revision !== command.revision) conflict();
      await validateDraft(tx, command.draft);
      if (current.contentHash === hash(command.draft))
        return { id: requestId, revision: access.request.revision };
      const changed = await tx.purchaseRequest.updateMany({
        where: { id: requestId, organizationId, revision: command.revision },
        data: { revision: { increment: 1 }, title: command.draft.title },
      });
      if (changed.count !== 1) conflict();
      const version = await writeVersion(
        tx,
        organizationId,
        requestId,
        command.revision + 1,
        command.draft,
      );
      await audit(tx, userId, organizationId, "save", requestId, {
        versionId: version.id,
        revision: version.revision,
      });
      return { id: requestId, revision: version.revision };
    }
    if (access.request.revision !== command.revision) conflict();
    const version = await tx.purchaseRequestVersion.findUniqueOrThrow({
      where: { requestId_revision: { requestId, revision: command.revision } },
      include: {
        items: {
          orderBy: { position: "asc" },
          include: { requirements: true },
        },
      },
    });
    if (!version.items.length)
      throw new ImportValidationError(
        "Ajoutez au moins une ligne avant de rechercher des produits",
      );
    const defs = await definitions(tx);
    const rows = await listCategoryRows(tx);
    const run = await tx.purchaseMatchRun.create({
      data: { organizationId, versionId: version.id },
    });
    for (const item of version.items) {
      const allowed = item.categoryId
        ? withDescendants(rows, item.categoryId)
        : [];
      const inputItem: RequestItemInput = {
        ...item,
        productType: item.productType as RequestItemInput["productType"],
        budget: item.budget?.toString() ?? null,
        neededBy: item.neededBy?.toISOString().slice(0, 10) ?? null,
        requirements: item.requirements.map((r) => ({
          definitionId: r.definitionId,
          value: r.value,
          operator: r.operator as "EQUAL" | "MIN" | "MAX",
          importance: r.importance as "REQUIRED" | "PREFERRED",
        })),
      };
      const candidates = await tx.productVariant.findMany({
        where: {
          active: true,
          product: {
            ...publicProduct,
            ...(item.categoryId ? { categoryId: { in: allowed } } : {}),
          },
          OR: [
            ...(item.variantId ? [{ id: item.variantId }] : []),
            { product: catalogSearch(item.label) },
          ],
        },
        select: candidateSelect,
        orderBy: { id: "asc" },
        take: 21,
      });
      // Retrouver une référence explicitement choisie même si elle sort du premier lot de candidats.
      if (item.variantId && !candidates.some((c) => c.id === item.variantId)) {
        const exact = await tx.productVariant.findFirst({
          where: { id: item.variantId, active: true, product: publicProduct },
          select: candidateSelect,
        });
        if (exact) candidates.unshift(exact);
      }
      candidates.sort(
        (a, b) =>
          Number(b.id === item.variantId) - Number(a.id === item.variantId),
      );
      const results: MatchResult[] = candidates.slice(0, 20).map((candidate) =>
        matchCandidate(
          inputItem,
          {
            id: candidate.id,
            name: `${candidate.product.name} — ${candidate.label}`,
            // Une sous-catégorie répond à la catégorie demandée.
            categoryId:
              item.categoryId && allowed.includes(candidate.product.categoryId)
                ? item.categoryId
                : candidate.product.categoryId,
            unit: candidate.unit,
            packSize: candidate.packSize,
            evidence: candidate.verifiedAttributes.map((v) => ({
              ...v,
              verifiedAt: v.verifiedAt.toISOString(),
            })),
          },
          defs,
        ),
      );
      if (!results.length) results.push(noCandidate());
      if (candidates.length > 20)
        for (const result of results)
          result.reasons.push(
            "Recherche limitée aux 20 premiers candidats ; affinez la désignation ou la catégorie.",
          );
      await tx.productMatch.createMany({
        data: results.map((result) => ({
          organizationId,
          versionId: version.id,
          runId: run.id,
          itemId: item.id,
          variantId: result.variantId,
          status: result.status,
          snapshot: json(result),
        })),
      });
    }
    await audit(tx, userId, organizationId, "match", requestId, {
      versionId: version.id,
      runId: run.id,
    });
    return { id: requestId, revision: command.revision, runId: run.id };
  });
}
