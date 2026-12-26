import { describe, expect, it } from "vitest";
import {
  displayName,
  applyFacets,
  facetChoices,
  facetsOf,
  familyOf,
} from "@/features/catalog/guide";
const facets = (name: string, description?: string) =>
  facetsOf({ name, description });

describe("famille d’un produit", () => {
  it.each([
    ["Ordinateur portable HP 15 pouces", "ordinateur"],
    ["PORTABLE SAMSUNG R510", "ordinateur"],
    ["Souris sans fil pour ordinateur", "clavier-souris"],
    ["Cartouche toner pour imprimante HP", "consommable"],
    ["Écran 24 pouces", "ecran"],
    ["Téléphone portable Nokia", "telephone"],
    ["Disque dur portable 1 To", "stockage"],
    ["Ramette papier A4", "bureau"],
    ["Marmite 10 L", "autre"],
  ])("%s", (name, family) => expect(familyOf(name)).toBe(family));
});

describe("caractéristiques lues dans la fiche", () => {
  it("lit les informations écrites", () => {
    expect(
      facets(
        "Ordinateur portable HP Core i5, RAM 8 Go, SSD 512 Go, 15,6 pouces",
        "Livré avec sacoche et souris.",
      ),
    ).toEqual({
      format: ["Portable"],
      marque: ["HP"],
      processeur: ["Core i5"],
      ram: ["8 Go"],
      stockage: ["512 Go"],
      ecran: ["15,6 pouces"],
      accessoires: ["Sacoche", "Souris"],
    });
    expect(
      facets("Ordinateur Dell Pentium 4GB de RAM disque dur 1 To"),
    ).toMatchObject({ ram: ["4 Go"], stockage: ["1 To"] });
    expect(facets("Serveur ordinateur, disque dur 1000 Go").stockage).toEqual([
      "1 To",
    ]);
    expect(facets("Clé USB Kingston 64 Go").stockage).toEqual(["64 Go"]);
  });
  it("ne tranche pas une fiche contradictoire et ne devine rien", () => {
    // Cas réels du bulletin : deux processeurs, deux marques.
    expect(facets("Ordinateur HP Pentium E2200, Core i5")).toEqual({
      marque: ["HP"],
    });
    expect(facets("Portable Samsung Sony R510").marque).toBeUndefined();
    expect(facets("Ordinateur HP 8 Go").ram).toBeUndefined();
    expect(
      facets("Ordinateur HP", "Vendu avec clavier, sans souris").accessoires,
    ).toEqual(["Clavier"]);
    expect(facets("Ordinateur HP", "Port souris PS/2").accessoires).toBe(
      undefined,
    );
  });
  it("préfère les valeurs vérifiées au texte", () => {
    expect(
      facetsOf({
        name: "Ordinateur RAM 4 Go",
        verified: [{ key: "ram", value: "8", unit: "Go" }],
      }).ram,
    ).toEqual(["8 Go"]);
  });
});

// Désignations réelles du catalogue publié.
it.each([
  [
    'HP Elite x 21013G3 Écran tactile 13.0" LCD Intel Core i7-8550U (4 coeurs x 4.00 GHz) 16 Go LPDDR3 - 2133 MHz 512 Go (SSD M.2 PCI-e 3.0...',
    {
      marque: ["HP"],
      processeur: ["Core i7"],
      ram: ["16 Go"],
      stockage: ["512 Go"],
      ecran: ["13 pouces"],
    },
  ],
  [
    "Ordinateur Bureau HP: Modèle du Systeme HP 3500 MT, Pentium(R) CPU G630, Memoire 2048MB, Disque dur 500 GB",
    {
      format: ["Bureau"],
      marque: ["HP"],
      processeur: ["Pentium"],
      ram: ["2 Go"],
      stockage: ["500 Go"],
    },
  ],
  [
    "PC Bureau Gamer HP OMEN Core i9-9900K Nvidia GeForce RTX 2080 Ti (11 Go)32 Go DDR4 - 2666 MHz2 To (7200 tr/min) + 256 Go (SSD M.2)",
    {
      format: ["Bureau"],
      marque: ["HP"],
      processeur: ["Core i9"],
      ram: ["32 Go"],
    },
  ],
  [
    "Micro-ordinateur PortableTOSHIBA: Satellite L350 core I3, Pentium(R) Dual CPU T3400, Memoire 2GB RAM",
    { format: ["Portable"], marque: ["Toshiba"], ram: ["2 Go"] },
  ],
])("lit la désignation réelle %#", (name, expected) => {
  expect(familyOf(name)).toBe("ordinateur");
  expect(facets(name)).toEqual(expected);
});

it("ne propose que des choix utiles, triés et recomptés", () => {
  const items = [
    "Ordinateur HP RAM 16 Go",
    "Ordinateur HP RAM 4 Go",
    "Ordinateur Dell RAM 4 Go",
    "Ordinateur Dell",
  ].map((name) => ({ name, facets: facets(name) }));
  expect(facetChoices("ordinateur", items, {})).toEqual([
    {
      key: "marque",
      options: [
        { value: "Dell", count: 2 },
        { value: "HP", count: 2 },
      ],
    },
    {
      key: "ram",
      options: [
        { value: "4 Go", count: 2 },
        { value: "16 Go", count: 1 },
      ],
    },
  ]);
  expect(
    facetChoices("ordinateur", items, { marque: "Dell" }).find(
      (c) => c.key === "ram",
    )?.options,
  ).toEqual([{ value: "4 Go", count: 1 }]);
  expect(applyFacets(items, { marque: "HP", ram: "4 Go" })).toHaveLength(1);
});

it.each([
  [
    'HP Elite x 21013G3-2TT39EA Écran tactile 13.0" LCD - IPS Résolution Full HD 1920 x 1280 pixels',
    "HP Elite x 21013G3-2TT39EA",
  ],
  [
    "Ordinateur Bureau HP: Modèle du Systeme HP 3500 MT , BIOS Date: 09/09/2011, Processeur Intel(R) Pentium(R)",
    "Ordinateur Bureau HP 3500 MT",
  ],
  [
    "Micro-ordinateur PortableTOSHIBA: Modèle du Systeme Satellite L350 core I3, BIOS InsydeH2O Version 1.80",
    "Micro-ordinateur Portable TOSHIBA Satellite L350",
  ],
  ["Papier A4 80 g, ramette", "Papier A4 80 g, ramette"],
])("raccourcit le titre %#", (name, expected) => {
  expect(displayName(name)).toBe(expected);
});
