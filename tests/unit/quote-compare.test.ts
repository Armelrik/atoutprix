import { describe, expect, it } from "vitest";
import {
  compareQuotes,
  type NeedInput,
  type QuoteInput,
} from "@/features/quotes/compare";

const asOf = new Date("2026-11-17T10:00:00.000Z");
const needs: NeedInput[] = [
  {
    clientId: "pc",
    label: "Ordinateur portable",
    quantity: 5,
    unit: "unité",
    packSize: 1,
  },
  {
    clientId: "papier",
    label: "Ramette A4",
    quantity: 10,
    unit: "ramette",
    packSize: 1,
  },
];
const line = (
  id: string,
  needClientId: string | null,
  quantity: number,
  unitNet: string | null,
  over: Partial<QuoteInput["items"][number]> = {},
) => ({
  id,
  label: id,
  quantity,
  unit: needClientId === "papier" ? "ramettes" : "unité",
  packSize: 1,
  unitNet,
  taxRate: "0.18",
  needClientId,
  ...over,
});
const quote = (id: string, over: Partial<QuoteInput> = {}): QuoteInput => ({
  id,
  supplierName: `Fournisseur ${id}`,
  reference: `DV-${id}`,
  issuedAt: "2026-11-10",
  validUntil: "2026-12-10",
  currency: "XOF",
  deliveryNet: "10000",
  deliveryTaxRate: "0.18",
  warrantyMonths: 12,
  leadDays: 5,
  items: [
    line(`${id}-pc`, "pc", 5, "400000"),
    line(`${id}-pap`, "papier", 10, "4200"),
  ],
  ...over,
});

describe("comparaison de devis", () => {
  it("classe les devis complets au TTC livré, ex aequo au même rang", () => {
    const result = compareQuotes(
      needs,
      [
        quote("A"),
        quote("B", {
          items: [
            line("B-pc", "pc", 5, "390000"),
            line("B-pap", "papier", 10, "4200"),
          ],
        }),
        quote("C"),
      ],
      asOf,
    );
    // A : 2 000 000 + 42 000 HT, TVA 360 000 + 7 560, livraison 10 000 + 1 800.
    const a = result.quotes.find((q) => q.quoteId === "A")!;
    expect([a.net, a.tax, a.deliveryNet, a.deliveryTax, a.total]).toEqual([
      "2042000",
      "367560",
      "10000",
      "1800",
      "2421360",
    ]);
    expect(result.quotes.map((q) => [q.quoteId, q.rank, q.tied])).toEqual([
      ["B", 1, false],
      ["A", 2, true],
      ["C", 2, true],
    ]);
    expect(result.bestQuoteIds).toEqual(["B"]);
    expect(result.partial).toBe(false);
  });

  it("répartit la livraison une seule fois et additionne plusieurs lignes d'un besoin", () => {
    const [q] = compareQuotes(
      needs,
      [
        quote("A", {
          deliveryNet: "10001",
          items: [
            line("pc-1", "pc", 3, "400000"),
            line("pc-2", "pc", 2, "410000"),
            line("pap", "papier", 10, "4200"),
            line("extra", null, 1, "99999"),
          ],
        }),
      ],
      asOf,
    ).quotes;
    expect(q.comparable).toBe(true);
    expect(q.coverage[0]).toMatchObject({
      status: "COMPLETE",
      quotedUnits: 5,
      net: "2020000",
    });
    expect(q.excludedLines.map((l) => l.id)).toEqual(["extra"]);
    const shares = q.coverage.reduce((s, c) => s + Number(c.deliveryShare), 0);
    expect(shares).toBe(Number(q.deliveryNet) + Number(q.deliveryTax));
    const totals = q.coverage.reduce((s, c) => s + Number(c.total), 0);
    expect(totals).toBe(Number(q.total));
  });

  it("n'assimile jamais un coût inconnu à zéro", () => {
    const result = compareQuotes(
      needs,
      [
        quote("prix", {
          items: [line("p", "pc", 5, null), line("q", "papier", 10, "4200")],
        }),
        quote("taxe", {
          items: [
            line("p", "pc", 5, "1", { taxRate: null }),
            line("q", "papier", 10, "1"),
          ],
        }),
        quote("livraison", { deliveryNet: null }),
        quote("livraison-taxe", { deliveryTaxRate: null }),
        quote("gratuite", { deliveryNet: "0", deliveryTaxRate: null }),
      ],
      asOf,
    );
    const by = Object.fromEntries(result.quotes.map((q) => [q.quoteId, q]));
    expect(by.prix.total).toBeNull();
    expect(by.prix.net).toBeNull();
    expect(by.taxe.total).toBeNull();
    expect(by.taxe.net).toBe("15");
    expect(by.livraison.reasons.map((r) => r.code)).toContain(
      "UNKNOWN_DELIVERY",
    );
    expect(by["livraison-taxe"].comparable).toBe(false);
    expect(by.gratuite.comparable).toBe(true);
    expect(result.bestQuoteIds).toEqual(["gratuite"]);
  });

  it("sort du classement les devis périmés, en devise étrangère ou à périmètre différent", () => {
    const result = compareQuotes(
      needs,
      [
        quote("perime", { validUntil: "2026-11-01" }),
        quote("eur", { currency: "EUR" }),
        quote("partiel", {
          items: [line("p", "pc", 3, "1"), line("q", "papier", 10, "1")],
        }),
        quote("exces", {
          items: [line("p", "pc", 6, "1"), line("q", "papier", 10, "1")],
        }),
        quote("unite", {
          items: [
            line("p", "pc", 5, "1"),
            line("q", "papier", 10, "1", { unit: "boîte" }),
          ],
        }),
        quote("manquant", { items: [line("p", "pc", 5, "1")] }),
      ],
      asOf,
    );
    const codes = Object.fromEntries(
      result.quotes.map((q) => [q.quoteId, q.reasons.map((r) => r.code)]),
    );
    expect(codes).toEqual({
      perime: ["EXPIRED"],
      eur: ["CURRENCY"],
      partiel: ["PARTIAL"],
      exces: ["EXCESS"],
      unite: ["UNIT"],
      manquant: ["MISSING_NEED"],
    });
    expect(result.quotes.every((q) => q.rank === null)).toBe(true);
    expect(result.partial).toBe(true);
    expect(result.uncoveredNeeds).toEqual(["pc", "papier"]);
  });

  it("signale une couverture partielle globale même avec un devis classé", () => {
    const result = compareQuotes(
      [
        ...needs,
        {
          clientId: "souris",
          label: "Souris",
          quantity: 5,
          unit: "unité",
          packSize: 1,
        },
      ],
      [quote("A")],
      asOf,
    );
    expect(result.quotes[0].comparable).toBe(false);
    expect(result.partial).toBe(true);
  });
});
