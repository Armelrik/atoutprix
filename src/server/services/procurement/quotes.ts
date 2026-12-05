import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AccessError, currentUserId } from "@/lib/permissions";
import { requireOrganizationPermission } from "@/lib/permissions/organization";
import {
  putPrivateObject,
  readPrivateObject,
  storageConfigured,
} from "@/lib/storage";
import { Prisma } from "@/generated/prisma/client";
import {
  ImportConflictError,
  ImportValidationError,
} from "@/features/imports/errors";
import type { OrganizationPermission } from "@/features/organizations/roles";
import { quotesEnabled } from "@/features/quotes/config";
import {
  compareQuotes,
  QUOTE_RULES_VERSION,
  type ComparisonResult,
  type NeedInput,
  type QuoteInput,
} from "@/features/quotes/compare";
import { quoteCommand, type QuoteInputData } from "@/features/quotes/schema";
import { csvRow, extractQuoteCsv } from "@/features/quotes/csv";
import {
  benchmarkQuotes,
  type ReferencePrice,
} from "@/features/quotes/reference";

/**
 * Devis externes et dossiers de comparaison (phase 3). Données strictement
 * privées à l'organisation acheteuse : aucune offre publique n'en découle.
 */
type Tx = Prisma.TransactionClient;
const json = (v: unknown) =>
  JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const conflict = (): never => {
  throw new ImportConflictError(
    "Les devis ont changé. Rechargez avant de réessayer.",
  );
};
const invalid = (message: string): never => {
  throw new ImportValidationError(message);
};
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

async function actor() {
  const id = await currentUserId();
  if (!id) throw new AccessError(401, "Connexion requise");
  return id;
}
async function transaction<T>(work: (tx: Tx) => Promise<T>) {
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

/** Accès à une liste de besoins et à ses devis, avec la permission demandée. */
async function access(
  db: Tx,
  userId: string,
  organizationId: string,
  requestId: string,
  permission: OrganizationPermission,
) {
  if (!quotesEnabled())
    throw new AccessError(403, "Les devis ne sont pas encore activés");
  z.uuid().parse(requestId);
  const context = await requireOrganizationPermission(
    organizationId,
    permission,
    db,
    userId,
  );
  if (!context.member.organization.buyer)
    throw new AccessError(403, "Profil entreprise acheteuse requis");
  const request = await db.purchaseRequest.findFirst({
    where: {
      id: requestId,
      organizationId,
      ...(context.permissions.has("requests:read-all")
        ? {}
        : { authorId: context.member.id }),
    },
  });
  if (!request) throw new AccessError(403, "Liste inaccessible");
  return { ...context, request };
}

async function currentNeeds(db: Tx, organizationId: string, requestId: string) {
  const version = await db.purchaseRequestVersion.findFirstOrThrow({
    where: { organizationId, requestId },
    orderBy: { revision: "desc" },
    include: { items: { orderBy: { position: "asc" } } },
  });
  const needs: NeedInput[] = version.items.map((i) => ({
    clientId: i.clientId,
    label: i.label,
    quantity: i.quantity,
    unit: i.unit,
    packSize: i.packSize,
  }));
  return { version, needs };
}

/**
 * Repères historiques des besoins rattachés à une variante du catalogue :
 * seules les entrées de bulletin liées par provenance exacte sont lues.
 */
async function referencePrices(
  db: Tx,
  items: { clientId: string; variantId: string | null }[],
): Promise<ReferencePrice[]> {
  const byVariant = new Map<string, string[]>();
  for (const i of items)
    if (i.variantId)
      byVariant.set(i.variantId, [
        ...(byVariant.get(i.variantId) ?? []),
        i.clientId,
      ]);
  if (!byVariant.size) return [];
  const rows = await db.referencePriceObservation.findMany({
    where: { entry: { variantId: { in: [...byVariant.keys()] } } },
    select: {
      year: true,
      currency: true,
      minimum: true,
      mean: true,
      maximum: true,
      validated: true,
      city: { select: { name: true } },
      entry: { select: { variantId: true, unitRaw: true, context: true } },
    },
    orderBy: [{ year: "desc" }, { city: { name: "asc" } }],
    take: 200,
  });
  return rows.flatMap((r) =>
    (byVariant.get(r.entry.variantId!) ?? []).map((needClientId) => {
      const context = r.entry.context as { alerts?: unknown };
      return {
        needClientId,
        city: r.city.name,
        year: r.year,
        currency: r.currency,
        unit: r.entry.unitRaw,
        minimum: r.minimum.toString(),
        mean: r.mean.toString(),
        maximum: r.maximum.toString(),
        validated: r.validated,
        alerts: Array.isArray(context.alerts)
          ? context.alerts.filter((a): a is string => typeof a === "string")
          : [],
      };
    }),
  );
}

const quoteInclude = {
  items: { orderBy: { position: "asc" as const } },
  document: { select: { id: true, fileName: true, kind: true } },
} satisfies Prisma.ExternalQuoteInclude;
type QuoteRow = Prisma.ExternalQuoteGetPayload<{
  include: typeof quoteInclude;
}>;
const day = (d: Date | null) => d?.toISOString().slice(0, 10) ?? null;
function toInput(q: QuoteRow): QuoteInput {
  return {
    id: q.id,
    supplierName: q.supplierName,
    reference: q.reference,
    issuedAt: day(q.issuedAt)!,
    validUntil: day(q.validUntil),
    currency: q.currency,
    deliveryNet: q.deliveryNet?.toString() ?? null,
    deliveryTaxRate: q.deliveryTaxRate?.toString() ?? null,
    warrantyMonths: q.warrantyMonths,
    leadDays: q.leadDays,
    items: q.items.map((i) => ({
      id: i.id,
      label: i.label,
      quantity: i.quantity,
      unit: i.unit,
      packSize: i.packSize,
      unitNet: i.unitNet?.toString() ?? null,
      taxRate: i.taxRate?.toString() ?? null,
      needClientId: i.needClientId,
    })),
  };
}
async function liveQuotes(db: Tx, organizationId: string, requestId: string) {
  return db.externalQuote.findMany({
    where: { organizationId, requestId, deletedAt: null },
    include: quoteInclude,
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
}

export async function getQuoteWorkspace(
  organizationId: string,
  requestId: string,
) {
  const userId = await actor();
  return getDb().$transaction(
    async (db) => {
      const ctx = await access(
        db,
        userId,
        organizationId,
        requestId,
        "quotes:read",
      );
      const { version, needs } = await currentNeeds(
        db,
        organizationId,
        requestId,
      );
      const quotes = await liveQuotes(db, organizationId, requestId);
      const references = await referencePrices(db, version.items);
      const comparison = compareQuotes(needs, quotes.map(toInput), new Date());
      const [documents, dossiers] = await Promise.all([
        db.quoteDocument.findMany({
          where: { organizationId, requestId },
          select: {
            id: true,
            fileName: true,
            kind: true,
            size: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        }),
        db.quoteComparison.findMany({
          where: { organizationId, requestId },
          select: {
            id: true,
            number: true,
            createdAt: true,
            validatedAt: true,
            selectedTotal: true,
            currency: true,
            rulesVersion: true,
            createdById: true,
            version: { select: { revision: true } },
          },
          orderBy: { number: "desc" },
        }),
      ]);
      return {
        request: {
          id: ctx.request.id,
          title: ctx.request.title,
          revision: ctx.request.revision,
          versionRevision: version.revision,
        },
        needs,
        quotes: quotes.map((q) => ({
          ...toInput(q),
          revision: q.revision,
          conditions: q.conditions,
          source: q.source,
          document: q.document,
        })),
        documents,
        comparison,
        references,
        benchmarks: benchmarkQuotes(
          comparison,
          new Map(needs.map((n) => [n.clientId, n.unit])),
          references,
        ),
        dossiers: dossiers.map((d) => ({
          id: d.id,
          number: d.number,
          createdAt: d.createdAt.toISOString(),
          validatedAt: d.validatedAt?.toISOString() ?? null,
          selectedTotal: d.selectedTotal?.toString() ?? null,
          currency: d.currency,
          requestRevision: d.version.revision,
          ownCapture: d.createdById === ctx.member.id,
        })),
        can: {
          write: ctx.permissions.has("quotes:write"),
          validate: ctx.permissions.has("quotes:validate"),
          export: ctx.permissions.has("quotes:export"),
        },
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

function quoteData(q: QuoteInputData) {
  return {
    supplierName: q.supplierName,
    reference: q.reference,
    issuedAt: new Date(q.issuedAt),
    validUntil: q.validUntil ? new Date(q.validUntil) : null,
    currency: q.currency,
    deliveryNet: q.deliveryNet,
    deliveryTaxRate: q.deliveryTaxRate,
    warrantyMonths: q.warrantyMonths,
    leadDays: q.leadDays,
    conditions: q.conditions,
    documentId: q.documentId,
    source: q.source,
  };
}

export async function mutateQuotes(
  organizationId: string,
  requestId: string,
  input: unknown,
) {
  const userId = await actor();
  const command = quoteCommand.parse(input);
  const permission: OrganizationPermission =
    command.kind === "validate" ? "quotes:validate" : "quotes:write";
  return transaction(async (tx) => {
    const ctx = await access(tx, userId, organizationId, requestId, permission);
    const audit = (action: string, entityId: string, metadata: unknown) =>
      tx.auditLog.create({
        data: { actorId: userId, action, entityId, metadata: json(metadata) },
      });

    if (command.kind === "save") {
      const { needs } = await currentNeeds(tx, organizationId, requestId);
      const known = new Set(needs.map((n) => n.clientId));
      const q = command.quote;
      for (const item of q.items)
        if (item.needClientId && !known.has(item.needClientId))
          invalid(
            "Une ligne est associée à un besoin absent de la liste actuelle.",
          );
      if (
        q.documentId &&
        !(await tx.quoteDocument.findFirst({
          where: { id: q.documentId, organizationId, requestId },
          select: { id: true },
        }))
      )
        invalid("Pièce introuvable pour cette liste.");
      let id: string;
      if (command.quoteId) {
        const changed = await tx.externalQuote.updateMany({
          where: {
            id: command.quoteId,
            organizationId,
            requestId,
            deletedAt: null,
            revision: command.expectedRevision ?? -1,
          },
          data: { ...quoteData(q), revision: { increment: 1 } },
        });
        if (changed.count !== 1) conflict();
        id = command.quoteId;
        await tx.externalQuoteItem.deleteMany({
          where: { organizationId, quoteId: id },
        });
      } else {
        id = (
          await tx.externalQuote.create({
            data: {
              ...quoteData(q),
              organizationId,
              requestId,
              createdById: ctx.member.id,
            },
            select: { id: true },
          })
        ).id;
      }
      await tx.externalQuoteItem.createMany({
        data: q.items.map((item, position) => ({
          ...item,
          organizationId,
          quoteId: id,
          position,
        })),
      });
      await audit("quotes.save", id, {
        requestId,
        supplierName: q.supplierName,
        lines: q.items.length,
        source: q.source,
      });
      return { id };
    }

    if (command.kind === "delete") {
      const changed = await tx.externalQuote.updateMany({
        where: {
          id: command.quoteId,
          organizationId,
          requestId,
          deletedAt: null,
          revision: command.expectedRevision,
        },
        data: { deletedAt: new Date(), revision: { increment: 1 } },
      });
      if (changed.count !== 1) conflict();
      await audit("quotes.delete", command.quoteId, { requestId });
      return { id: command.quoteId };
    }

    if (command.kind === "capture") {
      if (ctx.request.revision !== command.expectedRequestRevision) conflict();
      const { version, needs } = await currentNeeds(
        tx,
        organizationId,
        requestId,
      );
      const quotes = await liveQuotes(tx, organizationId, requestId);
      if (!quotes.length)
        invalid("Ajoutez au moins un devis avant de figer un dossier.");
      const inputs = quotes.map(toInput);
      const result = compareQuotes(needs, inputs, new Date());
      const single =
        result.bestQuoteIds.length === 1 ? result.bestQuoteIds[0] : null;
      const selected = single
        ? result.quotes.find((r) => r.quoteId === single)!
        : null;
      const snapshot = {
        request: {
          id: requestId,
          title: ctx.request.title,
          revision: version.revision,
        },
        needs,
        quotes: quotes.map((q, i) => ({
          ...inputs[i],
          revision: q.revision,
          conditions: q.conditions,
          source: q.source,
          document: q.document,
        })),
        result,
        selection: single
          ? {
              quoteId: single,
              reason: "Meilleur total TTC livré, seul au premier rang.",
            }
          : {
              quoteId: null,
              reason: result.bestQuoteIds.length
                ? "Égalité au premier rang : choix humain requis."
                : "Aucun devis comparable sur tout le périmètre.",
            },
      };
      // Empreinte du contenu (hors horodatage du calcul) : détecte un dossier identique.
      const contentHash = createHash("sha256")
        .update(
          JSON.stringify({
            ...snapshot,
            result: { ...result, asOf: undefined },
          }),
        )
        .digest("hex");
      const last = await tx.quoteComparison.findFirst({
        where: { organizationId, requestId },
        orderBy: { number: "desc" },
        select: { number: true, contentHash: true },
      });
      if (last?.contentHash === contentHash)
        invalid("Rien n'a changé depuis le dernier dossier figé.");
      const created = await tx.quoteComparison.create({
        data: {
          organizationId,
          requestId,
          versionId: version.id,
          number: (last?.number ?? 0) + 1,
          createdById: ctx.member.id,
          rulesVersion: QUOTE_RULES_VERSION,
          snapshot: json(snapshot),
          contentHash,
          selectedQuoteId: selected?.quoteId ?? null,
          selectedTotal: selected?.total ?? null,
        },
        select: { id: true, number: true },
      });
      await audit("quotes.capture", created.id, {
        requestId,
        number: created.number,
        contentHash,
        selectedQuoteId: selected?.quoteId ?? null,
        partial: result.partial,
      });
      return created;
    }

    // Validation : par une autre personne que l'auteur du dossier.
    const dossier = await tx.quoteComparison.findFirst({
      where: { id: command.comparisonId, organizationId, requestId },
      select: {
        id: true,
        createdById: true,
        validatedAt: true,
        selectedQuoteId: true,
      },
    });
    if (!dossier) throw new AccessError(403, "Dossier inaccessible");
    if (dossier.validatedAt) conflict();
    if (dossier.createdById === ctx.member.id)
      invalid(
        "Le dossier doit être validé par une autre personne que son auteur.",
      );
    if (!dossier.selectedQuoteId)
      invalid(
        "Aucune offre retenue : complétez les devis puis figez un nouveau dossier.",
      );
    await tx.quoteComparison.update({
      where: { id: dossier.id },
      data: {
        validatedById: ctx.member.id,
        validatedAt: new Date(),
        validationNote: command.note,
      },
    });
    await audit("quotes.validate", dossier.id, {
      requestId,
      note: command.note,
    });
    return { id: dossier.id };
  });
}

/** Extraction CSV : préremplissage d'un brouillon, rien n'est enregistré. */
export async function extractQuoteFile(
  organizationId: string,
  requestId: string,
  buffer: Buffer,
  fileName: string,
) {
  const userId = await actor();
  return getDb().$transaction(async (db) => {
    await access(db, userId, organizationId, requestId, "quotes:write");
    const { needs } = await currentNeeds(db, organizationId, requestId);
    return extractQuoteCsv(buffer, fileName, needs);
  });
}

const signatures: {
  kind: "PDF" | "XLSX" | "XLS" | "CSV";
  ext: RegExp;
  type: string;
  test: (b: Buffer) => boolean;
}[] = [
  {
    kind: "PDF",
    ext: /\.pdf$/i,
    type: "application/pdf",
    test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-",
  },
  {
    kind: "XLSX",
    ext: /\.xlsx$/i,
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    test: (b) => b.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04])),
  },
  {
    kind: "XLS",
    ext: /\.xls$/i,
    type: "application/vnd.ms-excel",
    test: (b) =>
      b
        .subarray(0, 8)
        .equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])),
  },
  {
    kind: "CSV",
    ext: /\.csv$/i,
    type: "text/csv",
    test: (b) => !b.includes(0) && !b.subarray(0, 2).equals(Buffer.from("PK")),
  },
];
export function detectDocument(buffer: Buffer, fileName: string) {
  if (!buffer.length || buffer.length > MAX_DOCUMENT_BYTES)
    invalid("Pièce vide ou supérieure à 10 Mo.");
  const match = signatures.find((s) => s.ext.test(fileName));
  if (!match) invalid("Formats acceptés : PDF, XLSX, XLS, CSV.");
  if (!match!.test(buffer))
    invalid("Le contenu ne correspond pas à l'extension du fichier.");
  return match!;
}

export async function uploadQuoteDocument(
  organizationId: string,
  requestId: string,
  buffer: Buffer,
  fileName: string,
) {
  const userId = await actor();
  const kind = detectDocument(buffer, fileName);
  if (!storageConfigured())
    invalid("Stockage privé non configuré : dépôt indisponible.");
  const sha256 = createHash("sha256").update(buffer).digest("hex");
  const storageKey = `quotes/${organizationId}/${requestId}/${sha256}`;
  // Contrôle d'accès avant tout envoi vers le stockage.
  await getDb().$transaction((db) =>
    access(db, userId, organizationId, requestId, "quotes:write"),
  );
  await putPrivateObject(storageKey, buffer, kind.type);
  return transaction(async (tx) => {
    const ctx = await access(
      tx,
      userId,
      organizationId,
      requestId,
      "quotes:write",
    );
    const existing = await tx.quoteDocument.findUnique({
      where: { requestId_sha256: { requestId, sha256 } },
      select: { id: true },
    });
    if (existing) return { id: existing.id, reused: true };
    const doc = await tx.quoteDocument.create({
      data: {
        organizationId,
        requestId,
        uploadedById: ctx.member.id,
        fileName: fileName.replace(/[^\p{L}\p{N} ._()-]/gu, "_").slice(0, 200),
        contentType: kind.type,
        size: buffer.length,
        sha256,
        storageKey,
        kind: kind.kind,
      },
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        actorId: userId,
        action: "quotes.document.upload",
        entityId: doc.id,
        metadata: { requestId, sha256, kind: kind.kind, size: buffer.length },
      },
    });
    return { id: doc.id, reused: false };
  });
}

export async function readQuoteDocument(
  organizationId: string,
  requestId: string,
  documentId: string,
) {
  const userId = await actor();
  z.uuid().parse(documentId);
  const doc = await getDb().$transaction(async (db) => {
    await access(db, userId, organizationId, requestId, "quotes:read");
    return db.quoteDocument.findFirst({
      where: { id: documentId, organizationId, requestId },
    });
  });
  if (!doc) throw new AccessError(403, "Pièce inaccessible");
  const body = await readPrivateObject(doc.storageKey);
  if (!body) invalid("Pièce absente du stockage.");
  return { body: body!, fileName: doc.fileName, contentType: doc.contentType };
}

const dossierSnapshot = z.object({
  request: z.object({ title: z.string(), revision: z.number() }),
  needs: z.array(
    z.object({
      clientId: z.string(),
      label: z.string(),
      quantity: z.number(),
      unit: z.string(),
      packSize: z.number(),
    }),
  ),
  result: z.any(),
  selection: z.object({ quoteId: z.string().nullable(), reason: z.string() }),
});
export async function getDossier(
  organizationId: string,
  requestId: string,
  comparisonId: string,
  permission: OrganizationPermission = "quotes:read",
) {
  const userId = await actor();
  z.uuid().parse(comparisonId);
  return getDb().$transaction(async (db) => {
    await access(db, userId, organizationId, requestId, permission);
    const d = await db.quoteComparison.findFirst({
      where: { id: comparisonId, organizationId, requestId },
      include: {
        createdBy: {
          select: { user: { select: { name: true, email: true } } },
        },
        validatedBy: {
          select: { user: { select: { name: true, email: true } } },
        },
      },
    });
    if (!d) throw new AccessError(403, "Dossier inaccessible");
    if (permission === "quotes:export")
      await db.auditLog.create({
        data: {
          actorId: userId,
          action: "quotes.export",
          entityId: d.id,
          metadata: { requestId, format: "csv" },
        },
      });
    const person = (
      m: { user: { name: string | null; email: string | null } } | null,
    ) => (m ? m.user.name || m.user.email || "membre" : null);
    return {
      id: d.id,
      number: d.number,
      createdAt: d.createdAt.toISOString(),
      rulesVersion: d.rulesVersion,
      contentHash: d.contentHash,
      createdBy: person(d.createdBy),
      validatedAt: d.validatedAt?.toISOString() ?? null,
      validatedBy: person(d.validatedBy),
      validationNote: d.validationNote,
      snapshot: dossierSnapshot.parse(d.snapshot) as Omit<
        z.infer<typeof dossierSnapshot>,
        "result"
      > & { result: ComparisonResult },
    };
  });
}

/** Export CSV contrôlé côté serveur à chaque appel, formules neutralisées. */
export async function exportDossierCsv(
  organizationId: string,
  requestId: string,
  comparisonId: string,
) {
  const d = await getDossier(
    organizationId,
    requestId,
    comparisonId,
    "quotes:export",
  );
  const { needs, result, selection, request } = d.snapshot;
  const label = new Map(needs.map((n) => [n.clientId, n.label]));
  const rows = [
    csvRow([
      "Dossier",
      `#${d.number}`,
      request.title,
      `version ${request.revision}`,
    ]),
    csvRow([
      "Figé le",
      d.createdAt,
      "Règles",
      d.rulesVersion,
      "Empreinte",
      d.contentHash,
    ]),
    csvRow([
      "Validé le",
      d.validatedAt ?? "non validé",
      d.validatedBy ?? "",
      d.validationNote ?? "",
    ]),
    csvRow(["Retenu", selection.quoteId ?? "aucun", selection.reason]),
    "",
    csvRow([
      "Rang",
      "Fournisseur déclaré",
      "Référence",
      "Devise",
      "HT",
      "Taxes",
      "Livraison HT",
      "Taxe livraison",
      "Total TTC livré",
      "Comparable",
      "Raisons",
    ]),
    ...result.quotes.map((q) =>
      csvRow([
        q.rank ?? "",
        q.supplierName,
        q.reference,
        q.currency,
        q.net ?? "inconnu",
        q.tax ?? "inconnu",
        q.deliveryNet ?? "inconnu",
        q.deliveryTax ?? "inconnu",
        q.total ?? "inconnu",
        q.comparable ? "oui" : "non",
        q.reasons.map((r) => r.message).join(" | "),
      ]),
    ),
    "",
    csvRow([
      "Besoin",
      "Fournisseur déclaré",
      "Couverture",
      "Unités chiffrées",
      "Unités demandées",
      "HT",
      "Taxes",
      "Part livraison TTC",
      "Total TTC",
    ]),
    ...result.quotes.flatMap((q) =>
      q.coverage.map((c) =>
        csvRow([
          label.get(c.needClientId) ?? c.needClientId,
          q.supplierName,
          c.status,
          c.quotedUnits,
          c.neededUnits,
          c.net ?? "",
          c.tax ?? "",
          c.deliveryShare ?? "",
          c.total ?? "",
        ]),
      ),
    ),
  ];
  return {
    fileName: `dossier-${d.number}.csv`,
    body: "﻿" + rows.join("\r\n") + "\r\n",
  };
}
