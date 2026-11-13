import { describe, it, expect } from "vitest";
import { analyzeCsv } from "@/features/imports/analyze";
const csv = (s: string) => analyzeCsv(Buffer.from(s), "catalogue.csv");
describe("analyse CSV sans écriture", () => {
  it("détecte séparateur, colonnes et mapping sans prétendre les approuver", () => {
    const a = csv("Désignation;Prix HT;Ville\nPapier A4;1500;Bamako\n");
    expect(a.delimiter).toBe(";");
    expect(a.mapping[0]).toMatchObject({
      target: "products.name",
      needsApproval: true,
    });
    expect(a.rowCount).toBe(1);
    expect(a.rows[0].status).toBe("REVIEW");
  });
  it("respecte les champs multilignes et les séparateurs cités", () => {
    const a = csv('Désignation;Stock\n"Papier; A4\nblanc";10\n');
    expect(a.rowCount).toBe(1);
    expect(a.rows[0].normalized["Désignation"]).toBe("Papier; A4 blanc");
  });
  it("détecte doublons normalisés et produits similaires sans fusion", () => {
    const a = csv("Produit,Stock\nPapier,2\nPapier ,2\nPapier,3\n");
    expect(a.duplicateCount).toBe(1);
    expect(a.similarProducts[0].rows).toEqual([2, 3, 4]);
  });
  it("signale valeurs manquantes et nombres ambigus", () => {
    const a = csv('Produit;Prix HT;Stock\n;"1 500,20";2\n');
    expect(a.columns[0].missing).toBe(1);
    expect(a.rows[0].issues.length).toBeGreaterThan(1);
  });
  it("conserve les codes textuels et les colonnes inconnues", () => {
    const a = csv("Référence;Inconnu\n1.10;test\n");
    expect(a.rows[0].raw["Référence"]).toBe("1.10");
    expect(a.mapping[1].target).toBeNull();
  });
  it("détecte UTF16 avec BOM", () => {
    const a = analyzeCsv(
      Buffer.concat([
        Buffer.from([255, 254]),
        Buffer.from("Produit;Stock\nPapier;2", "utf16le"),
      ]),
      "test.csv",
    );
    expect(a.encoding).toContain("UTF-16LE");
  });
  it("exige confirmation d’un encodage de repli", () => {
    const a = analyzeCsv(
      Buffer.from("Désignation;Stock\nPapier;2", "latin1"),
      "test.csv",
    );
    expect(a.encodingNeedsReview).toBe(true);
  });
  it.each([
    "Produit; produit\na;b",
    "Produit;\na;b",
    "__proto__;Stock\na;2",
    "Produit;Stock\na;2;3",
  ])("refuse un en-tête ou une structure invalide", (input) =>
    expect(() => csv(input)).toThrow(),
  );
  it("refuse un binaire renommé CSV et un fichier vide", () => {
    expect(() =>
      analyzeCsv(
        Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]),
        "test.csv",
      ),
    ).toThrow();
    expect(() => csv("")).toThrow();
  });
  it("ne présume pas une colonne prix ambiguë HT/TTC", () =>
    expect(csv("Produit;Prix\nPapier;10").mapping[1].target).toBeNull());
  it("produit une empreinte idempotente", () => {
    const input = "Produit;Stock\nPapier;2";
    expect(csv(input).sha256).toBe(csv(input).sha256);
  });
});
