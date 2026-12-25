export const profiles = ["Entreprise", "Particulier", "Fournisseur"] as const;
export type Profile = (typeof profiles)[number];
import catalogue from "./catalogue.json";
export const zones = [
  "Bamako · Hamdallaye",
  "Bamako · Badalabougou",
  "Bamako · Sotuba",
  "Sikasso",
  "Ségou",
  "Kayes",
  "Mopti",
  "Koulikoro",
  "Koutiala",
  "Bougouni",
  "San",
  "Kati",
];
export const money = (n: number) => n.toLocaleString("fr-FR") + " F CFA";
export const categories = Object.keys(catalogue);
export const products = Object.entries(catalogue).flatMap(
  ([category, rows], group) =>
    rows.map(([name, base]) => ({
      name: String(name),
      base: Number(base),
      group,
      category,
    })),
);
const brands = [
  "Bati",
  "Marché",
  "Agro",
  "Numérique",
  "Papeterie",
  "Solaire",
  "Outillage",
  "Mobilier",
  "Entretien",
  "Cuisine",
];
export const suppliers = brands.flatMap((brand, i) =>
  i === 0
    ? [
        "Bati Express",
        "Mali Construction",
        "Sahel Matériaux",
        "Bati Centre",
        "Bati Services",
      ]
    : ["Express", "du Fleuve", "Sahel", "Centre", "Services"].map(
        (s) => brand + " " + s,
      ),
);
export function compare(
  id: number,
  qty: number,
  zone: number,
  pro: boolean,
  supplement = 0,
  wanted: { label: string; price: number }[] = [],
) {
  const { base, group } = products[id];
  const discount = pro ? (qty >= 100 ? 5 : qty >= 10 ? 2 : 0) : 0;
  const scale = id === 0 ? 1 : Math.min(1.5, Math.max(0.06, base / 35000));
  const distance = [
    0, 3500, 8000, 11000, 7200, 18000, 16500, 4000, 12500, 8000, 13500, 2000,
  ][zone];
  return [0, 1, 2, 3]
    .map((i) => {
      const bare = Math.round(
        (((((base + supplement) * [5500, 5350, 5700, 5450][i]) / 5500) *
          (100 - discount)) /
          95) *
          (1 + (((id * (i + 3)) % 13) - (id ? 6 : 0)) / 100),
      );
      // Chaque fournisseur offre certains accessoires et facture les autres.
      const accessories = wanted.map((a, rank) => ({
        ...a,
        offered: (id + i + rank) % 3 === 0,
      }));
      const unit = accessories.reduce(
        (sum, a) => sum + (a.offered ? 0 : a.price),
        bare,
      );
      const delivery = Math.round(
        scale *
          ([25000, 15000, 0, 18000][i] * (qty >= 50 ? 1 : 0.1) +
            distance * (1 + i * 0.35)),
      );
      return {
        name: suppliers[group * 5 + ((id + i) % 5)],
        unit,
        delivery,
        total: unit * qty + delivery,
        discount,
        accessories,
      };
    })
    .sort((a, b) => a.total - b.total);
}
export function historyFor(id: number) {
  const { base } = products[id];
  return [
    "Jan",
    "Fév",
    "Mar",
    "Avr",
    "Mai",
    "Juin",
    "Juil",
    "Août",
    "Sep",
    "Oct",
    "Nov",
    "Déc",
  ].map((month, i) => ({
    month,
    value: Math.round(
      base *
        (1 +
          ((0.05 * Math.sin(i + id) + 0.025 * Math.cos(i * 2 + id)) *
            (11 - i)) /
            11),
    ),
  }));
}
export const examples = [
  { title: "Chantier · Kanu BTP", id: 0, qty: 100, zone: 0 },
  { title: "Cantine scolaire", id: 50, qty: 20, zone: 3 },
  { title: "Coopérative agricole", id: 134, qty: 2, zone: 4 },
  { title: "Équipement informatique", id: 150, qty: 8, zone: 5 },
  { title: "Rentrée scolaire", id: 205, qty: 200, zone: 6 },
  { title: "Installation solaire", id: 280, qty: 12, zone: 7 },
];
