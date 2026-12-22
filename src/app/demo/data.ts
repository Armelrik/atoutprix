export const profiles = ["Entreprise", "Particulier", "Fournisseur"] as const;
export type Profile = (typeof profiles)[number];
export const zones = ["Hamdallaye", "Badalabougou", "Sotuba"];
export const money = (n: number) => n.toLocaleString("fr-FR") + " F CFA";
const ranges = [
  ["Ciment · sac de 50 kg", 5500],
  ["Papier A4 · 500 feuilles", 3200],
  ["Riz · sac de 25 kg", 14800],
  ["Huile · 5 L", 5700],
  ["Lait en poudre · 1 kg", 4700],
  ["Sucre · 5 kg", 3600],
  ["Thé · boîte de 100 g", 750],
  ["Eau · pack de 6", 1900],
  ["Savon · lot de 6", 1500],
  ["Lessive · 2 kg", 3200],
  ["Peinture · 10 L", 18500],
  ["Carrelage · m²", 5600],
  ["Tôle · 2 m", 4800],
  ["Fer à béton · 12 m", 6200],
  ["Ampoule LED · 12 W", 1200],
  ["Câble · 10 m", 6500],
  ["Prise murale", 1100],
  ["Tournevis", 950],
  ["Marteau", 2800],
  ["Perceuse", 28500],
  ["Chaise de bureau", 37000],
  ["Bureau · 120 cm", 85000],
  ["Classeur A4", 1200],
  ["Stylos · lot de 10", 900],
  ["Cahier · 100 pages", 500],
  ["Imprimante laser", 129000],
  ["Ordinateur portable", 340000],
  ["Écran · 24 pouces", 98000],
  ["Clavier", 6800],
  ["Souris sans fil", 4800],
] as const;
export const products = ranges.flatMap(([label, price], i) =>
  ["Standard", "Éco", "Plus", "Pro", "Premium"].map((quality, j) => ({
    name: label + " · " + quality,
    base: Math.round(price * [1, 0.9, 1.1, 1.2, 1.4][j]),
    group: i % 5,
  })),
);
const suppliers = [
  "Bati Express",
  "Mali Construction",
  "Sahel Matériaux",
  "Bureau Plus",
  "Papeterie du Centre",
  "Office 223",
  "Panier Vert",
  "Marché Sud",
  "Saveurs du Mali",
  "Comptoir Central",
  "Distribution Bamako",
  "Dépôt Nord",
  "Équipement Plus",
  "Maison du Fleuve",
  "Sahara Services",
];
export function compare(id: number, qty: number, zone: number, pro: boolean) {
  const { base, group } = products[id];
  const discount = pro ? (qty >= 100 ? 5 : qty >= 10 ? 2 : 0) : 0;
  return [0, 1, 2]
    .map((i) => {
      const unit = Math.round(
        (((base * [5500, 5350, 5700][i]) / 5500) * (100 - discount)) / 95,
      );
      const delivery =
        Math.round([25000, 15000, 0][i] * (qty >= 50 ? 1 : 0.1)) +
        [0, 3500, 8000][zone] * (i + 1);
      return {
        name: suppliers[group * 3 + i],
        unit,
        delivery,
        total: unit * qty + delivery,
        discount,
      };
    })
    .sort((a, b) => a.total - b.total);
}
