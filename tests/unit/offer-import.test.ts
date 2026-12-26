import { describe, expect, it } from "vitest";
import {
  OFFER_CSV_TEMPLATE,
  parseOfferCsv,
  planOfferImport,
  type OfferImportContext,
} from "@/features/commerce/offer-import";
import { CsvAnalysisError } from "@/features/imports/analyze";

const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const header =
  "sku_fournisseur;sku_variante;ville;zone;stock;prix_public_ht;prix_pro_ht;quantite_palier;prix_palier_ht;tva;livraison_fixe_ht;livraison_unite_ht;delai_min;delai_max;valide_jusqu_au;actif";
const csv = (...lines: string[]) =>
  Buffer.from([header, ...lines].join("\n") + "\n");
const context = (
  over: Partial<OfferImportContext> = {},
): OfferImportContext => ({
  supplier: {
    id: id(1),
    legalName: "Fournisseur réel",
    countryCode: "ML",
    status: "APPROVED",
  },
  variants: [
    {
      id: id(10),
      sku: "VAR-PC",
      active: true,
      productName: "Ordinateur",
      productActive: true,
    },
    {
      id: id(11),
      sku: "VAR-PAPIER",
      active: true,
      productName: "Papier",
      productActive: true,
    },
  ],
  cities: [
    {
      id: id(20),
      code: "BKO",
      name: "Bamako",
      zones: [
        { id: id(30), code: "VILLE", name: "Toute la ville" },
        { id: id(31), code: "ACI", name: "ACI 2000" },
      ],
    },
    {
      id: id(21),
      code: "SKS",
      name: "Sikasso",
      zones: [{ id: id(32), code: "VILLE", name: "Toute la ville" }],
    },
  ],
  offers: [],
  ...over,
});
const plan = (buffer: Buffer, ctx = context()) =>
  planOfferImport(parseOfferCsv(buffer, "offres.csv"), ctx);

describe("lecture du CSV d'offres", () => {
  it("accepte le modèle fourni et normalise montants, TVA et dates", () => {
    const parsed = parseOfferCsv(Buffer.from(OFFER_CSV_TEMPLATE), "modele.csv");
    expect(parsed.issues).toEqual([]);
    const p = parseOfferCsv(
      csv("R1;VAR-PC;bamako;;1 200;420 000,50;;;;18 %;2 500;;1;3;31/12/2027;"),
      "o.csv",
    );
    expect(p.issues).toEqual([]);
    expect(p.rows[0]).toMatchObject({
      zone: "VILLE",
      onHand: 1200,
      publicNet: "420000.50",
      taxRate: "0.18",
      fixedNet: "2500",
      perUnitNet: "0",
      validUntil: "2027-12-31T23:59:59.000Z",
      active: true,
    });
  });

  it("refuse un fichier sans colonne obligatoire", () => {
    expect(() =>
      parseOfferCsv(Buffer.from("sku_fournisseur;ville\nA;Bamako\n"), "o.csv"),
    ).toThrow(CsvAnalysisError);
  });

  it("signale chaque cellule invalide avec sa ligne", () => {
    const p = parseOfferCsv(
      csv(
        "R1;VAR-PC;Bamako;;-3;abc;;5;;dix;x;;4;2;2027-02-30;peut-être",
        ";VAR-PC;Bamako;;1;100;;;;;0;;1;1;;",
      ),
      "o.csv",
    );
    expect(p.rows).toEqual([]);
    const messages = p.issues
      .map((i) => `${i.rowNumber}:${i.message}`)
      .join("\n");
    for (const expected of [
      "2:Stock invalide",
      "2:Prix public HT invalide",
      "2:TVA invalide",
      "2:Livraison fixe HT invalide",
      "2:Fin de validité invalide",
      "2:Actif invalide",
      "3:Référence fournisseur manquant",
    ])
      expect(messages).toContain(expected);
  });
});

describe("plan d'import", () => {
  it("regroupe les zones d'une référence et prépare les paliers", () => {
    const result = plan(
      csv(
        "R1;VAR-PC;Bamako;VILLE;10;420000;395000;10;405000;0.18;2500;0;1;3;;oui",
        "R1;VAR-PC;BKO;aci;10;420000;395000;10;405000;0.18;1500;0;1;2;;oui",
        "R2;VAR-PAPIER;Sikasso;;50;4200;;;;0.18;3000;50;2;4;;non",
      ),
    );
    expect(result.issues).toEqual([]);
    expect(result.summary).toMatchObject({
      offers: 2,
      created: 2,
      activated: 1,
      blocked: false,
    });
    const [r1, r2] = result.offers;
    expect(r1.zones.map((z) => z.zoneId)).toEqual([id(30), id(31)]);
    expect(r1.cities).toHaveLength(1);
    expect(
      r1.cities[0].prices.map((p) => [p.audience, p.minQuantity, p.unitNet]),
    ).toEqual([
      ["PUBLIC", 1, "420000"],
      ["PUBLIC", 10, "405000"],
      ["PROFESSIONAL", 1, "395000"],
    ]);
    expect(r2.active).toBe(false);
  });

  it("bloque les incohérences au lieu de deviner", () => {
    const result = plan(
      csv(
        "R1;VAR-PC;Bamako;VILLE;10;420000;;;;;2500;;1;3;;",
        "R1;VAR-PAPIER;Bamako;ACI;11;410000;;;;;2500;;1;3;;",
        "R1;VAR-PC;Bamako;VILLE;10;420000;;;;;2500;;1;3;;",
        "R3;INCONNU;Bamako;;1;100;;;;;0;;1;1;;",
        "R4;VAR-PC;Tombouctou;;1;100;;;;;0;;1;1;;",
        "R5;VAR-PC;Sikasso;NORD;1;100;;;;;0;;1;1;;",
      ),
    );
    expect(result.summary.blocked).toBe(true);
    expect(result.offers).toEqual([]);
    const text = result.issues.map((i) => i.message).join("\n");
    for (const expected of [
      "pointe vers deux variantes",
      "Stock différent",
      "Tarifs différents",
      "en double",
      "SKU de variante inconnu",
      "Ville inconnue",
      "Zone « NORD » absente",
    ])
      expect(text).toContain(expected);
  });

  it("n'active pas un fournisseur non approuvé et refuse un fournisseur suspendu", () => {
    const line = "R1;VAR-PC;Bamako;;10;420000;;;;;2500;;1;3;;oui";
    const pending = plan(
      csv(line),
      context({ supplier: { ...context().supplier, status: "PENDING" } }),
    );
    expect(pending.summary.blocked).toBe(false);
    expect(pending.offers[0].active).toBe(false);
    expect(pending.warnings.join()).toContain("fournisseur non approuvé");
    const suspended = plan(
      csv(line),
      context({ supplier: { ...context().supplier, status: "SUSPENDED" } }),
    );
    expect(suspended.summary.blocked).toBe(true);
  });

  it("protège les offres existantes : variante, réservations, suppression, DÉMO", () => {
    const existing = {
      id: id(40),
      supplierSku: "R1",
      variantId: id(10),
      active: true,
      deleted: false,
      reserved: 5,
      onHand: 20,
      accessories: ["Sacoche"],
      publicNet: { [id(20)]: "400000" },
    };
    const update = plan(
      csv("R1;VAR-PC;Bamako;;20;420000;;;;;2500;;1;3;;"),
      context({ offers: [existing] }),
    );
    expect(update.summary).toMatchObject({
      created: 0,
      updated: 1,
      blocked: false,
    });
    expect(
      update.offers[0].changes.map((c) => c.replace(/\s/g, " ")),
    ).toContain("Bamako : 400 000 → 420 000 HT");
    // Colonne vide : la liste actuelle est conservée.
    expect(update.offers[0].accessories).toBeNull();
    const accessories = (...cells: string[]) =>
      plan(
        Buffer.from(
          [
            `${header};Accessoires inclus`,
            ...cells.map(
              (cell, i) =>
                `R1;VAR-PC;Bamako;${["VILLE", "ACI"][i]};20;400000;;;;;2500;;1;3;;;${cell}`,
            ),
          ].join("\n"),
        ),
        context({ offers: [existing] }),
      );
    const added = accessories("souris et SACOCHES, câble");
    expect(added.issues).toEqual([]);
    expect(added.offers[0]).toMatchObject({
      accessories: ["Sacoche", "Souris", "Câbles"],
      changes: ["Accessoires : Sacoche, Souris, Câbles"],
    });
    expect(accessories("aucun").offers[0].accessories).toEqual([]);
    for (const [cells, message] of [
      [["Sacoche, tél 70 00 00 00"], "Accessoires non reconnus"],
      [["sans souris"], "Accessoires non reconnus"],
      [["Sacoche", "Souris"], "Accessoires différents"],
    ] as const)
      expect(
        accessories(...cells)
          .issues.map((i) => i.message)
          .join(),
      ).toContain(message);
    for (const [line, offer, message] of [
      ["R1;VAR-PAPIER;Bamako;;20;1;;;;;0;;1;1;;", existing, "autre variante"],
      ["R1;VAR-PC;Bamako;;2;1;;;;;0;;1;1;;", existing, "réservée"],
      [
        "R1;VAR-PC;Bamako;;20;1;;;;;0;;1;1;;",
        { ...existing, deleted: true },
        "supprimée",
      ],
    ] as const)
      expect(
        plan(csv(line), context({ offers: [offer] }))
          .issues.map((i) => i.message)
          .join(),
      ).toContain(message);
    const demo = plan(
      csv("R9;VAR-PC;Bamako;;1;1;;;;;0;;1;1;;"),
      context({ supplier: { ...context().supplier, legalName: "DÉMO X" } }),
    );
    expect(demo.issues.map((i) => i.message).join()).toContain("DÉMO");
  });
});
