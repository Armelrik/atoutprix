import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: mocks.getDb }));
import {
  applyCatalogImport,
  approveCatalogImport,
  saveCatalogMapping,
  resolveCatalogRow,
} from "@/server/services/catalog-imports";
const mapping = {
  columns: { name: "Produit", unit: "Unité" },
  categoryDefault: "Fixture catégorie",
  packSizeDefault: 1,
};
const batch = {
  id: "batch",
  revision: 3,
  status: "READY",
  catalogMapping: mapping,
  analysis: { headers: ["Produit", "Unité"] },
};
const row = {
  id: "row",
  rowNumber: 2,
  raw: { Produit: "Fixture produit", Unité: "paquet" },
  fingerprint: "fingerprint",
  resolution: {
    action: "CREATE",
    distinctProductConfirmed: true,
    note: "Produit distinct vérifié",
  },
};
function fixture() {
  const tx = {
    importBatch: {
      findUnique: vi.fn().mockResolvedValue(batch),
      findUniqueOrThrow: vi.fn().mockResolvedValue(batch),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn(),
    },
    importRow: {
      findMany: vi.fn().mockResolvedValue([row]),
      findFirst: vi.fn().mockResolvedValue(null),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    productVariant: {
      findFirst: vi
        .fn()
        .mockResolvedValue({ id: "target", unit: "paquet", packSize: 1 }),
    },
    product: {
      create: vi.fn().mockResolvedValue({ variants: [{ id: "created" }] }),
    },
    productIdentifier: {
      findUnique: vi.fn().mockResolvedValue(null),
      create: vi.fn(),
    },
    category: {
      findMany: vi.fn().mockResolvedValue([{ id: "category" }]),
      upsert: vi.fn(),
      count: vi.fn().mockResolvedValue(0),
      findUnique: vi.fn(),
    },
    brand: { findMany: vi.fn(), upsert: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  const transaction = vi.fn(
    async (work: (arg: typeof tx) => Promise<unknown>) => work(tx),
  );
  mocks.getDb.mockReturnValue({ $transaction: transaction });
  return { tx, transaction };
}
beforeEach(() => vi.clearAllMocks());
describe("publication catalogue — orchestration transactionnelle", () => {
  it("crée seulement le catalogue, relie la provenance et audite dans une transaction sérialisable", async () => {
    const { tx, transaction } = fixture();
    const result = await applyCatalogImport("batch", 2, "actor");
    expect(result.result).toEqual({ created: 1, matched: 0, skipped: 0 });
    expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
      timeout: 60000,
    });
    expect(tx.importBatch.updateMany).toHaveBeenCalledWith({
      where: { id: "batch", revision: 2, status: { in: ["READY"] } },
      data: { revision: { increment: 1 } },
    });
    expect(tx.product.create.mock.calls[0][0].data).toMatchObject({
      name: "Fixture produit",
      categoryId: "category",
      active: true,
      variants: { create: { unit: "paquet", packSize: 1 } },
    });
    expect(tx.importRow.update).toHaveBeenCalledWith({
      where: { id: "row" },
      data: {
        productVariantId: "created",
        appliedAt: expect.any(Date),
        status: "APPLIED",
      },
    });
    expect(tx.auditLog.create.mock.calls[0][0].data.metadata).toMatchObject({
      pricesImported: false,
      suppliersCreated: false,
    });
  });
  it("une nouvelle tentative après publication retourne le résultat sans écriture", async () => {
    const { tx } = fixture();
    tx.importBatch.findUnique.mockResolvedValue({
      ...batch,
      status: "APPLIED",
      result: { created: 1, matched: 0, skipped: 0 },
    } as typeof batch);
    expect((await applyCatalogImport("batch", 0, "actor")).reused).toBe(true);
    expect(tx.importBatch.updateMany).not.toHaveBeenCalled();
    expect(tx.product.create).not.toHaveBeenCalled();
  });
  it("refuse une révision périmée avant toute création", async () => {
    const { tx } = fixture();
    tx.importBatch.updateMany.mockResolvedValue({ count: 0 });
    await expect(applyCatalogImport("batch", 1, "actor")).rejects.toThrow(
      "modifié",
    );
    expect(tx.product.create).not.toHaveBeenCalled();
  });
  it("refuse une ligne non examinée même dans un lot READY", async () => {
    const { tx } = fixture();
    tx.importRow.findMany.mockResolvedValue([
      { ...row, resolution: null },
    ] as unknown as (typeof row)[]);
    await expect(applyCatalogImport("batch", 2, "actor")).rejects.toThrow(
      "examinée",
    );
    expect(tx.product.create).not.toHaveBeenCalled();
  });
  it("refuse une double création dans le lot avant toute écriture catalogue", async () => {
    const { tx } = fixture();
    tx.importRow.findMany.mockResolvedValue([
      row,
      { ...row, id: "row2", rowNumber: 3 },
    ]);
    await expect(applyCatalogImport("batch", 2, "actor")).rejects.toThrow(
      "identiques",
    );
    expect(tx.product.create).not.toHaveBeenCalled();
  });
  it("refuse une ligne déjà publiée et exige un rapprochement", async () => {
    const { tx } = fixture();
    tx.importRow.findFirst.mockResolvedValue({ id: "prior" });
    await expect(applyCatalogImport("batch", 2, "actor")).rejects.toThrow(
      "déjà publiée",
    );
    expect(tx.product.create).not.toHaveBeenCalled();
  });
  it("revalide l’unité de la cible juste avant publication", async () => {
    const { tx } = fixture();
    tx.importRow.findMany.mockResolvedValue([
      {
        ...row,
        resolution: {
          action: "MATCH",
          variantId: "00000000-0000-4000-8000-000000000001",
          note: "Correspondance contrôlée",
        },
      },
    ] as unknown as (typeof row)[]);
    tx.productVariant.findFirst.mockResolvedValue({
      id: "target",
      unit: "kg",
      packSize: 1,
    });
    await expect(applyCatalogImport("batch", 2, "actor")).rejects.toThrow(
      "incompatible",
    );
    expect(tx.product.create).not.toHaveBeenCalled();
  });
  it("refuse une validation de lot sans décisions complètes", async () => {
    const { tx } = fixture();
    tx.importRow.findMany.mockResolvedValue([
      { ...row, resolution: null },
    ] as unknown as (typeof row)[]);
    await expect(
      approveCatalogImport("batch", 2, true, "Examiné", "actor"),
    ).rejects.toThrow("examinée");
    expect(tx.importBatch.update).not.toHaveBeenCalled();
  });
  it("modifier le mapping invalide les décisions et la revue précédente", async () => {
    const { tx } = fixture();
    await saveCatalogMapping("batch", 2, mapping, "actor");
    expect(tx.importBatch.update.mock.calls[0][0].data).toMatchObject({
      status: "PREVIEW",
      reviewedAt: null,
      reviewedById: null,
    });
    expect(tx.importRow.updateMany).toHaveBeenCalled();
    expect(
      tx.auditLog.create.mock.calls[0][0].data.metadata.decisionsReset,
    ).toBe(true);
  });
  it("une ligne d’un autre lot ne peut être modifiée", async () => {
    const { tx } = fixture();
    await expect(
      resolveCatalogRow(
        "batch",
        "other",
        2,
        { action: "SKIP", note: "Hors périmètre" },
        "actor",
      ),
    ).rejects.toThrow("introuvable");
    expect(tx.importRow.update).not.toHaveBeenCalled();
    expect(tx.importRow.findFirst).toHaveBeenCalledWith({
      where: { id: "other", batchId: "batch" },
    });
  });
});
