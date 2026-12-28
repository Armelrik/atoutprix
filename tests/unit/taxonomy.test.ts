import { describe, expect, it } from "vitest";
import {
  buildTree,
  classify,
  pathTo,
  withDescendants,
} from "@/features/catalog/taxonomy";

it.each([
  ["Ordinateur portable HP: CORE I5 500Go/4go", "ordinateurs-portables"],
  ["Micro-ordinateur PortableTOSHIBA: Satellite", "ordinateurs-portables"],
  ["PC Bureau Gamer MSI INFINITE", "ordinateurs-bureau"],
  ["Ordinateur Prodesk HP: Pavion tout en Un", "ordinateurs-bureau"],
  ["Ordinateur Serveur Dell: PowerEdge R710", "serveurs"],
  // Ni portable ni fixe dans le texte : on ne devine pas.
  ["Microsoft Surface Écran tactile Intel Core i7-1065G7", "ordinateur"],
  ["Écran Dell P2425H, 23,8 pouces", "ecrans"],
  ["Vidéoprojecteur Epson CO-W01", "videoprojecteurs"],
  ["Imprimante laser monochrome HP", "imprimantes"],
  ["Imprimante multifonction jet d’encre Epson", "multifonctions"],
  ["Toner HP 150A noir", "toners"],
  ["Bouteille d’encre Epson 103", "encres"],
  ["Clé USB Kingston 64 Go", "cles-usb"],
  ["Disque SSD externe Samsung T7", "disques"],
  ["Switch TP-Link TL-SG108", "switchs"],
  ["Smartphone Tecno Spark 30C", "telephone"],
  ["Ramette de papier A4", "papier"],
  ["Ciment 50 kg", null],
])("range « %s »", (name, slug) => {
  expect(classify(name)).toBe(slug);
});

describe("arbre", () => {
  const row = (id: string, parentId: string | null = null) => ({
    id,
    slug: id,
    name: id,
    parentId,
  });
  const rows = [
    row("info"),
    row("pc", "info"),
    row("portable", "pc"),
    row("vide", "info"),
    row("btp"),
  ];
  it("additionne les produits des sous-catégories et masque les vides", () => {
    const tree = buildTree(
      rows,
      new Map([
        ["portable", 2],
        ["pc", 1],
      ]),
    );
    expect(tree).toEqual([
      {
        slug: "info",
        name: "info",
        count: 3,
        children: [
          {
            slug: "pc",
            name: "pc",
            count: 3,
            children: [
              { slug: "portable", name: "portable", count: 2, children: [] },
            ],
          },
        ],
      },
    ]);
  });
  it("descend, remonte et survit à une boucle", () => {
    expect(withDescendants(rows, "info")).toEqual([
      "info",
      "pc",
      "vide",
      "portable",
    ]);
    expect(pathTo(rows, "portable").map((r) => r.id)).toEqual([
      "info",
      "pc",
      "portable",
    ]);
    const loop = [row("a", "b"), row("b", "a")];
    expect(withDescendants(loop, "a")).toEqual(["a", "b"]);
    expect(pathTo(loop, "a")).toHaveLength(2);
  });
});
