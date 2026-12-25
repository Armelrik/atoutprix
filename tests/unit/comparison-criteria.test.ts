import { describe, expect, it } from "vitest";
import {
  comparisonHref,
  criteriaQuery,
  parseCriteria,
} from "@/features/comparison/criteria";

const id = "00000000-0000-4000-8000-000000000001";
const parse = (query: string) => parseCriteria(new URLSearchParams(query));

describe("critères de comparaison dans l’adresse", () => {
  it("relit exactement ce qu’il écrit", () => {
    const criteria = {
      q: "ordinateur HP & écran",
      variante: id,
      ville: id,
      zone: id,
      quantite: 12,
      entreprise: id,
    };
    expect(parse(criteriaQuery(criteria))).toEqual(criteria);
  });
  it("ignore les valeurs invalides sans perdre les autres", () => {
    expect(
      parse(`variante=pirate&ville=${id}&quantite=-3&q=%20&inconnu=1`),
    ).toEqual({ ville: id });
    expect(parse(`q=${"x".repeat(121)}&quantite=abc`)).toEqual({});
    expect(parse("quantite=")).toEqual({});
  });
  it("omet les critères absents", () => {
    expect(comparisonHref()).toBe("/comparaison");
    expect(comparisonHref({ produit: "pc-é", quantite: undefined })).toBe(
      "/comparaison?produit=pc-%C3%A9",
    );
  });
});
