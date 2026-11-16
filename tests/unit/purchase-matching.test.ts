import { describe, expect, it } from "vitest";
import { definitionTemplates as defs } from "@/features/purchase-requests/definitions";
import {
  draftSchema,
  requirementProblem,
  type RequestItemInput,
} from "@/features/purchase-requests/schema";
import {
  matchCandidate,
  noCandidate,
  type MatchCandidate,
} from "@/features/purchase-requests/matching";
import { previewNeedsCsv } from "@/features/purchase-requests/csv";
const ram = defs.find((d) => d.productType === "COMPUTER" && d.key === "ram")!;
const item: RequestItemInput = {
  clientId: "30000000-0000-4000-8000-000000000001",
  label: "FIXTURE ordinateur",
  productType: "COMPUTER",
  categoryId: null,
  variantId: "30000000-0000-4000-8000-000000000002",
  quantity: 10,
  unit: "Unité",
  packSize: 1,
  budget: null,
  neededBy: null,
  notes: "",
  requirements: [
    {
      definitionId: ram.id,
      operator: "MIN",
      importance: "REQUIRED",
      value: "16",
    },
  ],
};
const candidate: MatchCandidate = {
  id: item.variantId!,
  name: "FIXTURE ordinateur",
  categoryId: "fixture-category",
  unit: "Unité",
  packSize: 1,
  evidence: [
    {
      definitionId: ram.id,
      value: "16",
      source: "Fiche technique FIXTURE",
      verifiedAt: "2026-11-13T00:00:00Z",
    },
  ],
};
const now = new Date("2026-11-14T00:00:00Z");
const match = (i = item, c = candidate) => matchCandidate(i, c, defs, now);
describe("Correspondance de besoins : preuves et incertitudes", () => {
  it("accepte la RAM minimale exacte et garde la provenance", () => {
    expect(match()).toMatchObject({
      status: "EXACT",
      evidence: candidate.evidence,
    });
  });
  it("refuse une exigence obligatoire non satisfaite", () => {
    expect(
      match(item, {
        ...candidate,
        evidence: [{ ...candidate.evidence[0], value: "8" }],
      }).status,
    ).toBe("INCOMPATIBLE");
  });
  it("une préférence non satisfaite propose un équivalent sans garantir la correspondance", () => {
    expect(
      match({
        ...item,
        requirements: [
          { ...item.requirements[0], importance: "PREFERRED", value: "32" },
        ],
      }).status,
    ).toBe("EQUIVALENT_PROPOSE");
  });
  it("un résultat textuel sans référence choisie reste un candidat à confirmer", () => {
    expect(match({ ...item, variantId: null }).status).toBe(
      "EQUIVALENT_PROPOSE",
    );
  });
  it.each(
    [
      [],
      [{ ...candidate.evidence[0], source: "" }],
      [{ ...candidate.evidence[0], verifiedAt: "2027-01-01T00:00:00Z" }],
      [{ ...candidate.evidence[0], verifiedAt: "invalid" }],
      [{ ...candidate.evidence[0], value: "16 Go peut-être" }],
    ].map((evidence) => ({ evidence })),
  )(
    "n'invente pas une preuve technique à partir d'une valeur invalide ou absente",
    ({ evidence }) => {
      expect(match(item, { ...candidate, evidence }).status).toBe(
        "INFORMATION_MANQUANTE",
      );
    },
  );
  it("ne convertit pas automatiquement les conditionnements", () => {
    expect(match(item, { ...candidate, packSize: 10 }).status).toBe(
      "INCOMPATIBLE",
    );
    expect(match(item, { ...candidate, unit: "Boîte" }).status).toBe(
      "INCOMPATIBLE",
    );
  });
  it("refuse une catégorie différente", () => {
    expect(match({ ...item, categoryId: "another-category" }).status).toBe(
      "INCOMPATIBLE",
    );
  });
  it.each([
    { budget: "100000" },
    { neededBy: "2026-12-01" },
    { notes: "Compatible avec le logiciel interne" },
  ])(
    "signale les conditions qu'un catalogue ne suffit pas à garantir",
    (condition) => {
      expect(match({ ...item, ...condition }).status).toBe(
        "INFORMATION_MANQUANTE",
      );
    },
  );
  it("les formulaires distinguent ordinateur et fournitures", () => {
    expect(
      defs
        .filter((d) => d.productType === "OFFICE_SUPPLY")
        .some((d) => d.key === "ram"),
    ).toBe(false);
    expect(
      requirementProblem(item.requirements[0], ram, "OFFICE_SUPPLY"),
    ).toContain("incompatible");
  });
  it("interdit les valeurs négatives et les faux opérateurs texte", () => {
    expect(
      requirementProblem(
        { ...item.requirements[0], value: "-1" },
        ram,
        "COMPUTER",
      ),
    ).toBeTruthy();
    const brand = defs.find(
      (d) => d.productType === "COMPUTER" && d.key === "brand",
    )!;
    expect(
      requirementProblem(
        { ...item.requirements[0], value: "FIXTURE", definitionId: brand.id },
        brand,
        "COMPUTER",
      ),
    ).toBeTruthy();
  });
  it("conserve le besoin introuvable", () => {
    expect(noCandidate()).toMatchObject({
      status: "NOT_FOUND",
      variantId: null,
    });
  });
  it("sans exigence technique, l'explication ne promet pas de spécifications vérifiées", () => {
    expect(match({ ...item, requirements: [] }).reasons.join(" ")).toContain(
      "Aucune caractéristique technique",
    );
  });
  it("refuse une quantité nulle, des lignes dupliquées et plus de 100 articles", () => {
    expect(
      draftSchema.safeParse({
        title: "FIXTURE",
        items: [{ ...item, quantity: 0 }],
      }).success,
    ).toBe(false);
    expect(
      draftSchema.safeParse({ title: "FIXTURE", items: [item, item] }).success,
    ).toBe(false);
    expect(
      draftSchema.safeParse({
        title: "FIXTURE",
        items: Array.from({ length: 101 }, () => item),
      }).success,
    ).toBe(false);
  });
});
const csv = (s: string) => previewNeedsCsv(Buffer.from(s));
describe("Aperçu CSV de besoins", () => {
  it("importe les quantités et les types avec un en-tête accentué et BOM", () => {
    const preview = csv(
      "\uFEFFdésignation;quantité;unité;conditionnement;type\nFIXTURE ordinateur;10;Unité;1;Ordinateur\nFIXTURE trombones;20;Boîte;1;Fournitures de bureau",
    );
    expect(preview.validCount).toBe(2);
    expect(preview.rows[0].item).toMatchObject({
      quantity: 10,
      productType: "COMPUTER",
      requirements: [],
    });
    expect(preview.rows[1].item?.productType).toBe("OFFICE_SUPPLY");
  });
  it("respecte les cellules entre guillemets et le séparateur virgule", () => {
    const result = csv(
      'designation,quantite,unite,conditionnement,type\n"FIXTURE, portable",2,Unité,1,COMPUTER',
    );
    expect(result.rows[0].item?.label).toBe("FIXTURE, portable");
  });
  it("signale les erreurs de ligne sans les ajouter silencieusement", () => {
    const preview = csv(
      "designation;quantite;unite;conditionnement;type\nFIXTURE valide;2;Unité;1;OTHER\nFIXTURE invalide;0;Unité;1;inconnu",
    );
    expect(preview.validCount).toBe(1);
    expect(preview.invalidCount).toBe(1);
    expect(preview.rows[1].item).toBeNull();
  });
  it.each([
    "designation;quantite;unite;type\nFixture;1;Unité;OTHER",
    "designation;quantite;unite;type;type\nFixture;1;Unité;OTHER;OTHER",
    "designation;quantite;unite;conditionnement;type\nFixture;1;Unité;1",
    'designation;quantite;unite;conditionnement;type\n"incomplet',
  ])("refuse les colonnes incorrectes ou les CSV malformés", (input) => {
    expect(() => csv(input)).toThrow();
  });
  it("borne taille et nombre de lignes et refuse l'encodage invalide", () => {
    expect(() => previewNeedsCsv(new Uint8Array(262145))).toThrow();
    expect(() => previewNeedsCsv(new Uint8Array([0xff]))).toThrow("UTF-8");
    expect(() =>
      csv(
        "designation;quantite;unite;conditionnement;type\n" +
          Array.from({ length: 101 }, () => "Fixture;1;Unité;1;OTHER").join(
            "\n",
          ),
      ),
    ).toThrow("100 lignes");
  });
});
