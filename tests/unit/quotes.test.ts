import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ user: vi.fn(), db: vi.fn() }));
vi.mock("@/lib/permissions", async (original) => ({
  ...(await original<typeof import("@/lib/permissions")>()),
  currentUserId: mocks.user,
}));
vi.mock("@/lib/db", () => ({ getDb: mocks.db }));
import { csvCell, csvRow, extractQuoteCsv } from "@/features/quotes/csv";
import { quoteCommand } from "@/features/quotes/schema";
import {
  detectDocument,
  getQuoteWorkspace,
  mutateQuotes,
} from "@/server/services/procurement/quotes";
const org = "00000000-0000-4000-8000-000000000001";
const req = "00000000-0000-4000-8000-000000000002";
beforeEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe("extraction CSV de devis", () => {
  it("lit les lignes, normalise prix et TVA et suggère le besoin homonyme", () => {
    const csv = Buffer.from(
      "Désignation;Quantité;Unité;Conditionnement;PU HT;TVA\n" +
        "Ordinateur portable;5;unité;1;400 000;18 %\n" +
        "Ramette A4;2;carton;5;21000,5;\n" +
        ";3;unité;1;10;0,18\n",
    );
    const { lines, issues } = extractQuoteCsv(csv, "devis.csv", [
      {
        clientId: "00000000-0000-4000-8000-0000000000aa",
        label: "ordinateur  PORTABLE",
      },
    ]);
    expect(lines).toEqual([
      expect.objectContaining({
        label: "Ordinateur portable",
        quantity: 5,
        unitNet: "400000",
        taxRate: "0.18",
        needClientId: "00000000-0000-4000-8000-0000000000aa",
      }),
      expect.objectContaining({
        label: "Ramette A4",
        packSize: 5,
        unitNet: "21000.5",
        taxRate: null,
        needClientId: null,
      }),
    ]);
    expect(issues).toEqual([{ rowNumber: 4, message: "désignation vide" }]);
  });
  it("exige désignation et quantité", () => {
    expect(() =>
      extractQuoteCsv(Buffer.from("Prix;TVA\n1;2\n"), "d.csv"),
    ).toThrow("désignation");
  });
});

describe("export CSV", () => {
  it("neutralise les formules et échappe les séparateurs", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell("+33")).toBe("'+33");
    expect(csvCell("@SUM")).toBe("'@SUM");
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell(null)).toBe("");
    expect(csvRow(["A", 1, "-2"])).toBe("A;1;'-2");
  });
});

describe("pièces de devis", () => {
  it("vérifie la signature réelle du fichier", () => {
    expect(detectDocument(Buffer.from("%PDF-1.7 ..."), "devis.pdf").kind).toBe(
      "PDF",
    );
    expect(detectDocument(Buffer.from("a;b\n1;2"), "devis.csv").kind).toBe(
      "CSV",
    );
    expect(() => detectDocument(Buffer.from("MZ\x90"), "devis.pdf")).toThrow(
      "ne correspond pas",
    );
    expect(() => detectDocument(Buffer.from("x"), "devis.exe")).toThrow(
      "Formats acceptés",
    );
    expect(() => detectDocument(Buffer.alloc(0), "devis.pdf")).toThrow("10 Mo");
  });
});

describe("contrôles d'accès des devis", () => {
  it("exige une session puis l'activation, avant toute requête métier", async () => {
    mocks.user.mockResolvedValue(null);
    await expect(getQuoteWorkspace(org, req)).rejects.toThrow(
      "Connexion requise",
    );
    mocks.user.mockResolvedValue("u1");
    mocks.db.mockReturnValue({
      $transaction: (fn: (tx: unknown) => unknown) => fn({}),
    });
    await expect(getQuoteWorkspace(org, req)).rejects.toThrow(
      "pas encore activés",
    );
    await expect(
      mutateQuotes(org, req, { kind: "capture", expectedRequestRevision: 0 }),
    ).rejects.toThrow("pas encore activés");
  });
  it("valide strictement les commandes", () => {
    const quote = {
      supplierName: "X",
      reference: "",
      issuedAt: "2026-11-10",
      validUntil: "2026-11-01",
      currency: "XOF",
      deliveryNet: null,
      deliveryTaxRate: null,
      warrantyMonths: null,
      leadDays: null,
      conditions: "",
      documentId: null,
      source: "MANUAL",
      items: [
        {
          label: "PC",
          quantity: 1,
          unit: "u",
          packSize: 1,
          unitNet: "1",
          taxRate: "18",
          needClientId: null,
        },
      ],
    };
    const result = quoteCommand.safeParse({ kind: "save", quote });
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain("validité");
    expect(
      quoteCommand.safeParse({
        kind: "validate",
        comparisonId: req,
        note: "ok",
      }).success,
    ).toBe(false);
    expect(
      quoteCommand.safeParse({
        kind: "capture",
        expectedRequestRevision: 0,
        extra: 1,
      }).success,
    ).toBe(false);
  });
});
