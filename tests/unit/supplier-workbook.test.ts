import { readFile } from "node:fs/promises";
import { beforeAll, expect, test, vi } from "vitest";
import { importOffers } from "@/app/admin/convert";
import { parseOfferCsv } from "@/features/commerce/offer-import";
import {
  DELIVERY_SHEET,
  PRODUCT_SHEET,
  supplierOfferRows,
  type SheetCell,
} from "@/features/commerce/supplier-workbook";
import { toCsv } from "@/app/admin/convert";
import read from "read-excel-file/node";

// Le lecteur du navigateur demande DOMParser : même bibliothèque, version Node.
vi.mock("read-excel-file", async () => {
  const node = await import("read-excel-file/node");
  const bytes = async (file: File) => Buffer.from(await file.arrayBuffer());
  return {
    default: async (file: File, options: { sheet: string }) =>
      node.default(await bytes(file), options),
    readSheetNames: async (file: File) =>
      node.readSheetNames(await bytes(file)),
  };
});

const path = "public/modeles/atoutprix-modele-fournisseur.xlsx";
let products: SheetCell[][];
let delivery: SheetCell[][];
beforeAll(async () => {
  const buffer = await readFile(path);
  products = (await read(buffer, { sheet: PRODUCT_SHEET })) as SheetCell[][];
  delivery = (await read(buffer, { sheet: DELIVERY_SHEET })) as SheetCell[][];
});
const product = (over: Record<number, SheetCell> = {}) =>
  Object.assign(
    [
      "PC-01",
      "Portable",
      "HP",
      "250 G9",
      "",
      "Neuf",
      12,
      5,
      300000,
      0.18,
      354000,
      290000,
      5,
      285000,
      new Date("2027-03-31"),
      "Sacoche, Souris",
      "VAR-PC",
    ] as SheetCell[],
    over,
  );
// Remplit le vrai modèle, sous l'exemple.
const fill = (rows: SheetCell[][], ...added: SheetCell[][]) => [
  ...rows.slice(0, 4),
  ...added,
];

test("le modèle vierge ignore les exemples et n'invente aucune offre", () => {
  expect(() => supplierOfferRows(products, delivery)).toThrow(
    "Aucun produit rempli. Aucune ville livrée.",
  );
});

test("le modèle rempli passe la lecture réelle de l'import", () => {
  const rows = supplierOfferRows(
    fill(
      products,
      product(),
      product({
        0: "PC-02",
        9: 0,
        11: null,
        12: null,
        13: null,
        14: null,
        15: null,
      }),
    ),
    fill(
      delivery,
      ["Bamako", "oui", 2500, null, 1, 3],
      ["Kayes", "non", null, null, null, null],
      ["Ségou", "oui", 0, 500, 2, 5],
      ["Gao", null, null, null, null, null],
    ),
  );
  const parsed = parseOfferCsv(Buffer.from(toCsv(rows)), "offres.csv");
  expect(parsed.issues).toEqual([]);
  expect(parsed.rows.map((r) => [r.supplierSku, r.city])).toEqual([
    ["PC-01", "Bamako"],
    ["PC-01", "Ségou"],
    ["PC-02", "Bamako"],
    ["PC-02", "Ségou"],
  ]);
  expect(parsed.rows[0]).toMatchObject({
    variantSku: "VAR-PC",
    onHand: 5,
    publicNet: "300000",
    proNet: "290000",
    tierQuantity: 5,
    tierNet: "285000",
    taxRate: "0.18",
    fixedNet: "2500",
    minDays: 1,
    maxDays: 3,
    accessories: ["Sacoche", "Souris"],
    validUntil: "2027-03-31T23:59:59.000Z",
  });
  // 0 % est respecté, jamais remplacé par le taux par défaut.
  expect(parsed.rows[2]).toMatchObject({
    taxRate: "0",
    validUntil: null,
    accessories: null,
  });
});

test("un modèle déjà envoyé, sans colonne accessoires, reste accepté", () => {
  const old = fill(products, product()).map((row) =>
    row.filter((_, i) => i !== 15),
  );
  const rows = supplierOfferRows(
    old,
    fill(delivery, ["Bamako", "oui", 2500, null, 1, 3]),
  );
  const parsed = parseOfferCsv(Buffer.from(toCsv(rows)), "offres.csv");
  expect(parsed.issues).toEqual([]);
  expect(parsed.rows[0]).toMatchObject({
    variantSku: "VAR-PC",
    accessories: null,
  });
});

test("signale les manques avec la ligne Excel", () => {
  expect(() =>
    supplierOfferRows(
      fill(products, product({ 9: null, 16: null })),
      fill(delivery, ["Bamako", null, 2500, null, 1, 3]),
    ),
  ).toThrow(
    /Livraison, ligne 5 : indiquez oui ou non pour Bamako.*Produits, ligne 5 : TVA, référence Atoutprix/,
  );
  expect(() => supplierOfferRows([["Autre"]], delivery)).toThrow(
    "Repartez du modèle",
  );
});

test("un CSV reste transmis tel quel", async () => {
  const file = new File(["a;b"], "offres.csv");
  expect(await importOffers(file)).toBe(file);
});

test("l'écran d'import reconnaît le modèle Excel", async () => {
  const file = new File([await readFile(path)], "fournisseur.xlsx");
  await expect(importOffers(file)).rejects.toThrow("Aucun produit rempli");
});
