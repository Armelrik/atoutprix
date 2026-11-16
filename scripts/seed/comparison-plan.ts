import { Faker, fr } from "@faker-js/faker";
import { uid as baseUid, type Plan, type Row } from "./plan";

/**
 * Jeu de démonstration « comparaison » : fournisseurs aux profils contrastés,
 * paliers, zones non desservies, stock limité et tarif expiré. Toutes les lignes
 * sont inactives et marquées DÉMO ; elles ne sont lisibles que via le mode démo
 * (`/demo`, paramètre `demo=true`) et jamais dans le comparateur réel.
 */
export const COMPARISON_TAG = "ATP-SEED-ML-V2";
export const COMPARISON_SEED = 20261116;
const REF = "2026-11-16T00:00:00.000Z";
const UNTIL = "2027-11-16T00:00:00.000Z";
const TAG = COMPARISON_TAG;
const uid = (key: string) => baseUid(key, TAG);

const cities = [
  { key: "bamako", name: "Bamako", factor: 1, zones: ["Centre", "Périphérie"] },
  { key: "sikasso", name: "Sikasso", factor: 1.03, zones: ["Centre"] },
  { key: "segou", name: "Ségou", factor: 1.04, zones: ["Centre"] },
];

// Profils volontairement distincts pour vérifier le classement TTC livré.
const suppliers = [
  {
    profile: "Prix bas, délai long",
    factor: 0.92,
    bulk: 0.93,
    stock: [40, 120],
    fixed: 1500,
    days: [5, 8],
  },
  {
    profile: "Livraison express, plus cher",
    factor: 1.08,
    bulk: 0.95,
    stock: [30, 90],
    fixed: 5000,
    days: [1, 1],
  },
  {
    profile: "Forte dégressivité sur volume",
    factor: 1,
    bulk: 0.82,
    stock: [150, 400],
    fixed: 2500,
    days: [2, 4],
  },
  {
    profile: "Stock limité",
    factor: 0.97,
    bulk: 0.93,
    stock: [3, 8],
    fixed: 2000,
    days: [2, 3],
  },
  {
    profile: "Bamako Centre uniquement",
    factor: 0.95,
    bulk: 0.92,
    stock: [20, 60],
    fixed: 1000,
    days: [1, 2],
    onlyBamakoCentre: true,
  },
] as const;

const categories = [
  { key: "informatique", name: "Informatique" },
  { key: "fournitures", name: "Fournitures de bureau" },
];

const products = [
  [
    "informatique",
    "Ordinateur portable 15 pouces Core i5, 8 Go, SSD 512 Go",
    "unité",
    420000,
  ],
  [
    "informatique",
    "Ordinateur de bureau Core i3, 8 Go, SSD 256 Go",
    "unité",
    350000,
  ],
  ["informatique", "Écran 24 pouces Full HD", "unité", 95000],
  ["informatique", "Imprimante laser monochrome A4", "unité", 140000],
  ["informatique", "Cartouche toner noir compatible", "unité", 35000],
  ["informatique", "Clavier USB AZERTY", "unité", 7500],
  ["informatique", "Souris optique USB", "unité", 4500],
  ["informatique", "Clé USB 64 Go", "unité", 6000],
  ["fournitures", "Ramette papier A4 80 g, 500 feuilles", "ramette", 4200],
  ["fournitures", "Boîte de 50 stylos bille bleus", "boîte", 6500],
  ["fournitures", "Classeur à levier A4", "unité", 1800],
  ["fournitures", "Agrafeuse de bureau", "unité", 5500],
] as const;

const round = (n: number) => Math.max(50, Math.round(n / 50) * 50);

export function generateComparisonPlan(): Plan {
  const faker = new Faker({ locale: fr });
  faker.seed(COMPARISON_SEED);
  faker.setDefaultRefDate(REF);
  const tables: Record<string, Row[]> = {};
  const add = (table: string, row: Row) => (tables[table] ??= []).push(row);

  add("countries", { code: "ML", name: "Mali" });
  const zoneIds: Record<string, string[]> = {};
  for (const city of cities) {
    add("cities", {
      id: uid("city-" + city.key),
      countryCode: "ML",
      code: `${TAG}-CITY-${city.key.toUpperCase()}`,
      name: `${city.name} — DÉMO ${TAG}`,
      active: false,
    });
    zoneIds[city.key] = city.zones.map((zone, i) => {
      const id = uid(`zone-${city.key}-${i}`);
      add("delivery_zones", {
        id,
        cityId: uid("city-" + city.key),
        code: `${TAG}-ZONE-${city.key.toUpperCase()}-${i}`,
        name: `${zone} (démo)`,
        active: false,
      });
      return id;
    });
  }
  for (const category of categories)
    add("categories", {
      id: uid("category-" + category.key),
      name: `${category.name} — DÉMO ${TAG}`,
      slug: `${TAG.toLowerCase()}-${category.key}`,
    });
  for (const [i, supplier] of suppliers.entries()) {
    add("organizations", {
      id: uid("supplier-" + i),
      legalName: `DÉMO ${TAG} — ${faker.company.name()} (${supplier.profile})`,
      registrationNumber: `${TAG}-SUP-${i}`,
      countryCode: "ML",
      createdAt: REF,
    });
    add("supplier_profiles", {
      organizationId: uid("supplier-" + i),
      status: "PENDING",
    });
  }

  for (const [p, [category, name, unit, base]] of products.entries()) {
    add("products", {
      id: uid("product-" + p),
      name: `DÉMO ${TAG} — ${name}`,
      slug: `${TAG.toLowerCase()}-product-${p}`,
      categoryId: uid("category-" + category),
      active: false,
      createdAt: REF,
      description: `${name}.\nDonnées de démonstration générées pour tester la comparaison : pas une offre réelle.`,
    });
    add("product_variants", {
      id: uid("variant-" + p),
      productId: uid("product-" + p),
      sku: `${TAG}-VAR-${p}`,
      label: `${name} — DÉMO`,
      unit,
      packSize: 1,
      active: false,
    });
    // Quatre fournisseurs sur cinq par produit, en rotation.
    for (const [s, supplier] of suppliers.entries()) {
      if (s === p % suppliers.length) continue;
      const offerId = uid(`offer-${p}-${s}`);
      const jitter = faker.number.float({ min: 0.97, max: 1.03 });
      const unitNet = round(base * supplier.factor * jitter);
      add("supplier_offers", {
        id: offerId,
        publicToken: uid(`token-${p}-${s}`),
        organizationId: uid("supplier-" + s),
        variantId: uid("variant-" + p),
        supplierSku: `${TAG}-SKU-${p}-${s}`,
        active: false,
      });
      add("supplier_inventory", {
        offerId,
        onHand: faker.number.int({
          min: supplier.stock[0],
          max: supplier.stock[1],
        }),
        reserved: 0,
        updatedAt: REF,
      });
      const served = "onlyBamakoCentre" in supplier ? [cities[0]] : cities;
      for (const city of served) {
        const net = unitNet * city.factor;
        const tiers: [string, number, number][] = [
          ["PUBLIC", 1, net],
          ["PUBLIC", 10, net * supplier.bulk],
          ["PROFESSIONAL", 1, net * 0.88],
        ];
        if (s === 2) tiers.push(["PUBLIC", 50, net * 0.75]);
        for (const [t, [audience, minQuantity, value]] of tiers.entries())
          add("supplier_offer_prices", {
            id: uid(`price-${p}-${s}-${city.key}-${t}`),
            offerId,
            cityId: uid("city-" + city.key),
            audience,
            minQuantity,
            unitNet: round(value),
            taxRate: "0.18",
            currency: "XOF",
            validFrom: REF,
            validUntil: UNTIL,
          });
        // Tarif expiré très bas : doit être ignoré par le moteur.
        if (s === 1 && city.key === "bamako")
          add("supplier_offer_prices", {
            id: uid(`price-${p}-${s}-${city.key}-expired`),
            offerId,
            cityId: uid("city-" + city.key),
            audience: "PUBLIC",
            minQuantity: 1,
            unitNet: round(net * 0.5),
            taxRate: "0.18",
            currency: "XOF",
            validFrom: "2026-10-01T00:00:00.000Z",
            validUntil: "2026-11-01T00:00:00.000Z",
          });
        const zones =
          "onlyBamakoCentre" in supplier
            ? zoneIds[city.key].slice(0, 1)
            : zoneIds[city.key];
        for (const [z, zoneId] of zones.entries()) {
          const far = city.key !== "bamako";
          add("supplier_delivery_rules", {
            id: uid(`delivery-${p}-${s}-${city.key}-${z}`),
            offerId,
            zoneId,
            active: false,
            currency: "XOF",
            fixedNet: supplier.fixed + (z > 0 ? 1500 : 0) + (far ? 3000 : 0),
            perUnitNet: unit === "unité" && base > 50000 ? 1000 : 50,
            taxRate: "0.18",
            minDays: supplier.days[0] + z + (far ? 2 : 0),
            maxDays: supplier.days[1] + z + (far ? 2 : 0),
          });
        }
      }
      add("price_history", {
        id: uid(`history-${p}-${s}`),
        offerId,
        changedAt: REF,
        snapshot: JSON.stringify({
          tag: TAG,
          synthetic: true,
          profile: supplier.profile,
          tax: "18% simulée, non validée fiscalement",
          prices: "Générés pour la démonstration ; pas des prix réels",
        }),
      });
    }
  }
  return {
    tag: TAG,
    seed: COMPARISON_SEED,
    tables,
    orderDrafts: [],
    sources: [],
  };
}
