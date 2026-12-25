import { products } from "./data";
// Configurations fictives : le prix de base correspond aux premiers choix.
type Choice = { label: string; price: number };
export type Characteristic = { label: string; choices: Choice[] };
type Options = { characteristics: Characteristic[]; accessories: Choice[] };

const ram = [
  { label: "8 Go", price: 0 },
  { label: "16 Go", price: 35000 },
  { label: "32 Go", price: 95000 },
];
const disk = [
  { label: "SSD 256 Go", price: 0 },
  { label: "SSD 512 Go", price: 25000 },
  { label: "SSD 1 To", price: 60000 },
];
const cpu = [
  { label: "Core i5", price: 0 },
  { label: "Core i7", price: 90000 },
];
const bag = { label: "Sacoche", price: 10500 };
const mouse = { label: "Souris sans fil", price: 4800 };
const keyboard = { label: "Clavier AZERTY", price: 6800 };
const cover = { label: "Étui de protection", price: 6000 };
const charger = { label: "Chargeur rapide", price: 7500 };
const desktop: Options = {
  characteristics: [
    { label: "Processeur", choices: cpu },
    { label: "Mémoire RAM", choices: ram },
    { label: "Stockage", choices: disk },
  ],
  accessories: [keyboard, mouse, { label: "Câble HDMI", price: 3800 }],
};
const mobile = (sizes: Choice[]): Options => ({
  characteristics: [{ label: "Stockage", choices: sizes }],
  accessories: [cover, charger],
});
const byName: Record<string, Options> = {
  "Ordinateur portable 15 pouces": {
    ...desktop,
    accessories: [bag, mouse, { label: "Station d’accueil", price: 53000 }],
  },
  "Unité centrale": desktop,
  "Mini PC": desktop,
  "Station de travail": desktop,
  "Tablette 10 pouces": mobile([
    { label: "64 Go", price: 0 },
    { label: "128 Go", price: 20000 },
  ]),
  "Imprimante laser": {
    characteristics: [
      {
        label: "Impression",
        choices: [
          { label: "Monochrome", price: 0 },
          { label: "Couleur", price: 85000 },
        ],
      },
      {
        label: "Connexion",
        choices: [
          { label: "USB", price: 0 },
          { label: "Wi-Fi", price: 18000 },
        ],
      },
    ],
    accessories: [
      { label: "Toner supplémentaire", price: 35000 },
      { label: "Ramette A4", price: 3200 },
    ],
  },
  "Chaise de bureau": {
    characteristics: [
      {
        label: "Revêtement",
        choices: [
          { label: "Tissu", price: 0 },
          { label: "Similicuir", price: 9000 },
        ],
      },
    ],
    accessories: [{ label: "Accoudoirs", price: 5000 }],
  },
};
const none: Options = { characteristics: [], accessories: [] };
export const optionsFor = (id: number) => byName[products[id].name] ?? none;

/** Choix du visiteur : un rang par caractéristique, et les accessoires voulus. */
export type Configuration = { picks: number[]; accessories: string[] };
export const emptyConfiguration: Configuration = { picks: [], accessories: [] };

export function configure(id: number, { picks, accessories }: Configuration) {
  const options = optionsFor(id);
  const chosen = options.characteristics.map(
    ({ choices }, i) => choices[picks[i] ?? 0],
  );
  const wanted = options.accessories.filter((a) =>
    accessories.includes(a.label),
  );
  return {
    supplement: chosen.reduce((sum, c) => sum + c.price, 0),
    wanted,
    summary: [...chosen, ...wanted].map((c) => c.label).join(", "),
  };
}
