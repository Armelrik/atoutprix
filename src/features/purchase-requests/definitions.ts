export const productTypes = [
  "COMPUTER",
  "KEYBOARD",
  "MOUSE",
  "PRINTER",
  "OFFICE_SUPPLY",
  "OTHER",
] as const;
export type ProductType = (typeof productTypes)[number];
export const productTypeLabels: Record<ProductType, string> = {
  COMPUTER: "Ordinateur",
  KEYBOARD: "Clavier",
  MOUSE: "Souris",
  PRINTER: "Imprimante",
  OFFICE_SUPPLY: "Fournitures de bureau",
  OTHER: "Autre besoin",
};
export type AttributeDefinition = {
  id: string;
  productType: string;
  key: string;
  label: string;
  valueType: string;
  unit: string | null;
  options: string[];
  position: number;
};
type Template = Omit<AttributeDefinition, "id" | "productType" | "position">;
const text = (key: string, label: string): Template => ({
  key,
  label,
  valueType: "TEXT",
  unit: null,
  options: [],
});
const number = (key: string, label: string, unit: string): Template => ({
  key,
  label,
  valueType: "NUMBER",
  unit,
  options: [],
});
const choice = (key: string, label: string, options: string[]): Template => ({
  key,
  label,
  valueType: "CHOICE",
  unit: null,
  options,
});
const common = [
  text("brand", "Marque"),
  number("warranty", "Garantie", "mois"),
  text("compatibility", "Compatibilité"),
];
const groups: Record<ProductType, Template[]> = {
  COMPUTER: [
    ...common,
    number("ram", "Mémoire RAM", "Go"),
    number("storage", "Stockage", "Go"),
    text("processor", "Processeur"),
    choice("usage", "Usage professionnel", [
      "Bureautique",
      "Développement",
      "Graphisme",
    ]),
    text("connectivity", "Connectivité"),
  ],
  KEYBOARD: [
    ...common,
    choice("layout", "Disposition", ["AZERTY", "QWERTY"]),
    text("connectivity", "Connectivité"),
  ],
  MOUSE: [
    ...common,
    text("connectivity", "Connectivité"),
    number("buttons", "Nombre de boutons", "boutons"),
  ],
  PRINTER: [
    ...common,
    choice("technology", "Technologie", ["Laser", "Jet d’encre", "Thermique"]),
    choice("color", "Impression", ["Couleur", "Monochrome"]),
    text("paper_size", "Format de papier"),
    text("connectivity", "Connectivité"),
  ],
  OFFICE_SUPPLY: [
    text("brand", "Marque"),
    text("material", "Matière"),
    text("dimensions", "Dimensions"),
    number("pieces", "Contenu d’une boîte", "pièces"),
    text("compatibility", "Compatibilité"),
  ],
  OTHER: common,
};
let index = 0;
export const definitionTemplates: AttributeDefinition[] = productTypes.flatMap(
  (productType) =>
    groups[productType].map((field, position) => ({
      ...field,
      productType,
      position,
      id: `a7200000-0000-4000-8000-${String(++index).padStart(12, "0")}`,
    })),
);
export const matchStatusLabels: Record<string, string> = {
  EXACT: "Référence conforme aux exigences renseignées",
  EQUIVALENT_PROPOSE: "Équivalent proposé — à confirmer",
  INCOMPATIBLE: "Exigence obligatoire non satisfaite",
  INFORMATION_MANQUANTE: "Informations à vérifier",
  NOT_FOUND: "Aucun candidat trouvé",
};
