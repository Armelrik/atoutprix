import { describe, expect, it } from "vitest";
import {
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
