import { Faker, fr } from "@faker-js/faker";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { parse } from "csv-parse/sync";
export const TAG = "ATP-SEED-ML-V1";
export const SEED = 20261113;
export const REF = "2026-11-13T12:00:00.000Z";
export type Row = Record<string, string | number | boolean | null>;
export interface Plan {
  tag: string;
  seed: number;
  tables: Record<string, Row[]>;
  orderDrafts: unknown[];
  sources: { file: string; sha256: string; sheet: string; row: string }[];
}
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const uid = (key: string, tag = TAG) => {
  const h = hash(tag + ":" + key);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
export async function readSources(root = process.cwd()) {
  const file = path.join(
    root,
    "data/imports/xls/45be17f62b5e-efcdb5efdb90-001.csv",
  );
  const all = parse(await readFile(file), {
    columns: true,
    skip_empty_lines: true,
  }) as Record<string, string>[];
  const rows = ["12", "24", "38"].map((n) =>
    all.find((r) => r.ligne_source === n),
  );
  if (rows.some((r) => !r))
    throw new Error("Extraction XLS manquante : régénérer les CSV incoming.");
  const incoming = await readdir(path.join(root, "data/incoming"));
  const selected = rows as Record<string, string>[];
  for (const r of selected) {
    if (!incoming.includes(r.fichier_source))
      throw new Error("Fichier source introuvable");
    const actual = createHash("sha256")
      .update(
        await readFile(path.join(root, "data/incoming", r.fichier_source)),
      )
      .digest("hex");
    if (actual !== r.sha256_source)
      throw new Error("Empreinte du XLS différente de l’extraction");
    if (
      !r.designation ||
      !r.unite ||
      !Number.isFinite(Number(r.moyenne_historique))
    )
      throw new Error("Source invalide");
  }
  return selected;
}
export function generatePlan(source: Record<string, string>[]): Plan {
  const faker = new Faker({ locale: fr });
  faker.seed(SEED);
  faker.setDefaultRefDate(REF);
  const tables: Record<string, Row[]> = {};
  const add = (table: string, row: Row) => (tables[table] ??= []).push(row);
  const sources = source.map((r) => ({
    file: r.fichier_source,
    sha256: r.sha256_source,
    sheet: r.onglet_source,
    row: r.ligne_source,
  }));
  add("countries", { code: "ML", name: "Mali" });
  for (const [i, name] of ["Bamako", "Sikasso"].entries()) {
    add("cities", {
      id: uid("city-" + i),
      countryCode: "ML",
      code: `${TAG}-CITY-${i}`,
      name: `${name} — DÉMO ${TAG}`,
      active: false,
    });
    add("delivery_zones", {
      id: uid("zone-" + i),
      cityId: uid("city-" + i),
      code: `${TAG}-ZONE-${i}`,
      name: `Zone fictive de présentation ${i + 1}`,
      active: false,
    });
  }
  add("categories", {
    id: uid("category"),
    name: `Informatique — DÉMO ${TAG}`,
    slug: TAG.toLowerCase() + "-informatique",
  });
  for (let i = 0; i < 2; i++) {
    add("organizations", {
      id: uid("supplier-" + i),
      legalName: `DÉMO ${TAG} — ${faker.company.name()}`,
      registrationNumber: `${TAG}-SUP-${i}`,
      countryCode: "ML",
      createdAt: REF,
    });
    add("supplier_profiles", {
      organizationId: uid("supplier-" + i),
      status: "PENDING",
    });
    const name =
      faker.helpers.arrayElement(["Aminata", "Moussa", "Fatoumata", "Amadou"]) +
      " " +
      faker.helpers.arrayElement(["Traoré", "Coulibaly", "Diallo", "Keïta"]);
    add("users", {
      id: uid("user-" + i),
      name: `DÉMO ${TAG} — ${name}`,
      email: `${TAG.toLowerCase()}-${i}@example.invalid`,
      emailVerified: null,
      createdAt: REF,
    });
    add("organizations", {
      id: uid("buyer-" + i),
      legalName: `DÉMO ${TAG} — Acheteur ${name}`,
      registrationNumber: `${TAG}-BUY-${i}`,
      countryCode: "ML",
      createdAt: REF,
    });
    add("buyer_profiles", {
      organizationId: uid("buyer-" + i),
      professionalVerifiedAt: null,
    });
    add("organization_members", {
      id: uid("member-" + i),
      organizationId: uid("buyer-" + i),
      userId: uid("user-" + i),
      active: false,
    });
  }
  for (const [i, r] of source.entries()) {
    add("products", {
      id: uid("product-" + i),
      name: `DÉMO ${TAG} — ${r.designation.trim()}`.slice(0, 240),
      slug: `${TAG.toLowerCase()}-product-${i}`,
      categoryId: uid("category"),
      active: false,
      createdAt: REF,
      description:
        r.designation +
        "\nRéférence XLS historique 2021. Données de démonstration, pas une offre actuelle. Provenance : " +
        JSON.stringify(sources[i]),
    });
    add("product_variants", {
      id: uid("variant-" + i),
      productId: uid("product-" + i),
      sku: `${TAG}-VAR-${i}`,
      label: `Référence XLS ${r.ligne_source} — DÉMO`,
      unit: r.unite,
      packSize: 1,
      active: false,
    });
    for (let j = 0; j < 2; j++) {
      const id = uid(`offer-${i}-${j}`),
        net = faker.number.int({ min: 180000, max: 550000, multipleOf: 1000 });
      add("supplier_offers", {
        id,
        publicToken: uid(`token-${i}-${j}`),
        organizationId: uid("supplier-" + j),
        variantId: uid("variant-" + i),
        supplierSku: `${TAG}-SKU-${i}-${j}`,
        active: false,
      });
      add("supplier_inventory", {
        offerId: id,
        onHand: faker.number.int({ min: 20, max: 80 }),
        reserved: 0,
        updatedAt: REF,
      });
      for (let city = 0; city < 2; city++) {
        for (const [tier, p] of [
          { audience: "PUBLIC", minQuantity: 1, unitNet: net },
          {
            audience: "PUBLIC",
            minQuantity: 10,
            unitNet: Math.round(net * 0.9),
          },
          {
            audience: "PROFESSIONAL",
            minQuantity: 1,
            unitNet: Math.round(net * 0.85),
          },
        ].entries())
          add("supplier_offer_prices", {
            id: uid(`price-${i}-${j}-${city}-${tier}`),
            offerId: id,
            cityId: uid("city-" + city),
            audience: p.audience,
            minQuantity: p.minQuantity,
            unitNet: p.unitNet,
            taxRate: "0.18",
            currency: "XOF",
            validFrom: REF,
            validUntil: "2027-11-13T12:00:00.000Z",
          });
        add("supplier_delivery_rules", {
          id: uid(`delivery-${i}-${j}-${city}`),
          offerId: id,
          zoneId: uid("zone-" + city),
          active: false,
          currency: "XOF",
          fixedNet: faker.number.int({ min: 1000, max: 5000, multipleOf: 500 }),
          perUnitNet: 100,
          taxRate: "0.18",
          minDays: 1 + city,
          maxDays: 3 + city,
        });
      }
      add("price_history", {
        id: uid(`history-${i}-${j}`),
        offerId: id,
        changedAt: REF,
        snapshot: JSON.stringify({
          tag: TAG,
          synthetic: true,
          source: sources[i],
          historicalTtc2021: {
            min: r.minimum_historique,
            mean: r.moyenne_historique,
            max: r.maximum_historique,
          },
          tax: "18% simulée, non validée fiscalement",
          prices: "Générés par Faker ; ne sont pas les prix historiques",
        }),
      });
    }
  }
  const orderDrafts = source.map((_, i) => {
    const quantity = faker.number.int({ min: 1, max: 4 }),
      offerId = uid(`offer-${i}-0`);
    const price = tables.supplier_offer_prices.find(
      (p) =>
        p.offerId === offerId &&
        p.cityId === uid("city-0") &&
        p.audience === "PUBLIC" &&
        p.minQuantity === 1,
    )!;
    const delivery = tables.supplier_delivery_rules.find(
      (p) => p.offerId === offerId && p.zoneId === uid("zone-0"),
    )!;
    const net = Number(price.unitNet) * quantity,
      deliveryNet = Number(delivery.fixedNet) + 100 * quantity,
      tax = Math.round(net * 0.18) + Math.round(deliveryNet * 0.18);
    return {
      id: uid("order-" + i),
      tag: TAG,
      persisted: false,
      status: "DRAFT_FIXTURE_ONLY",
      buyerOrganizationId: uid("buyer-" + (i % 2)),
      offerId,
      variantId: uid("variant-" + i),
      cityId: uid("city-0"),
      zoneId: uid("zone-0"),
      currency: "XOF",
      quantity,
      merchandiseNet: net,
      deliveryNet,
      tax,
      total: net + deliveryNet + tax,
      createdAt: REF,
    };
  });
  return { tag: TAG, seed: SEED, tables, orderDrafts, sources };
}
