import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import {
  COMPARISON_TAG,
  generateComparisonPlan,
} from "../../scripts/seed/comparison-plan";
import { generatePlan, uid } from "../../scripts/seed/plan";
import { applyPlan, archivePlan, type Sql } from "../../scripts/seed/store";
import {
  compareOffers,
  type ComparisonCandidate,
} from "@/features/comparison/engine";
import type { ComparisonQuery } from "@/features/comparison/schema";

const plan = generateComparisonPlan();
const id = (key: string) => uid(key, COMPARISON_TAG);
const now = new Date("2026-12-01T00:00:00.000Z");

function candidates(variantId: string): ComparisonCandidate[] {
  const t = plan.tables;
  return t.supplier_offers
    .filter((o) => o.variantId === variantId)
    .map((o) => ({
      publicToken: String(o.publicToken),
      variantId,
      active: true,
      supplierApproved: true,
      accessories: [],
      sample: false,
      stockAvailable: Number(
        t.supplier_inventory.find((i) => i.offerId === o.id)!.onHand,
      ),
      prices: t.supplier_offer_prices
        .filter((p) => p.offerId === o.id)
        .map((p) => ({
          cityId: String(p.cityId),
          audience: p.audience as "PUBLIC" | "PROFESSIONAL",
          currency: String(p.currency),
          minQuantity: Number(p.minQuantity),
          maxQuantity: null,
          unitNet: String(p.unitNet),
          taxRate: String(p.taxRate),
          validFrom: new Date(String(p.validFrom)),
          validUntil: new Date(String(p.validUntil)),
        })),
      delivery: t.supplier_delivery_rules
        .filter((d) => d.offerId === o.id)
        .map((d) => ({
          zoneId: String(d.zoneId),
          cityId: String(
            t.delivery_zones.find((z) => z.id === d.zoneId)!.cityId,
          ),
          active: true,
          currency: String(d.currency),
          fixedNet: String(d.fixedNet),
          perUnitNet: String(d.perUnitNet),
          taxRate: String(d.taxRate),
          minDays: Number(d.minDays),
          maxDays: Number(d.maxDays),
        })),
    }));
}
const query = (over: Partial<ComparisonQuery>): ComparisonQuery => ({
  country: "ML",
  variantId: id("variant-1"),
  cityId: id("city-bamako"),
  zoneId: id("zone-bamako-0"),
  quantity: 1,
  buyerType: "PUBLIC",
  ...over,
});

describe("jeu de démonstration de comparaison", () => {
  it("est déterministe, inactif et n'altère pas le jeu V1", () => {
    expect(generateComparisonPlan()).toEqual(plan);
    for (const table of [
      "cities",
      "delivery_zones",
      "products",
      "product_variants",
      "supplier_offers",
      "supplier_delivery_rules",
    ])
      expect(plan.tables[table].every((r) => r.active === false)).toBe(true);
    expect(
      plan.tables.products.every((p) => String(p.name).startsWith("DÉMO")),
    ).toBe(true);
    // Les identifiants V1 restent ceux déjà chargés en production.
    expect(uid("manifest")).not.toBe(id("manifest"));
  });

  it("couvre des cas de classement distincts", () => {
    const variantId = id("variant-1");
    // Produit 1 : le fournisseur 1 est absent ; les fournisseurs 0, 2, 3, 4 servent Bamako Centre.
    const centre = compareOffers(candidates(variantId), query({}), now);
    expect(centre).toHaveLength(4);
    const totals = centre.map((o) => Number(o.total));
    expect(totals).toEqual([...totals].sort((a, b) => a - b));
    expect(centre.filter((o) => o.lowestPrice)).toHaveLength(1);
    // Périphérie : le fournisseur « Bamako Centre uniquement » disparaît.
    const peripherie = compareOffers(
      candidates(variantId),
      query({ zoneId: id("zone-bamako-1") }),
      now,
    );
    expect(peripherie.length).toBe(centre.length - 1);
    // Ordinateur à 20 unités : le fournisseur au stock limité est exclu.
    const bulk = compareOffers(
      candidates(variantId),
      query({ quantity: 20 }),
      now,
    );
    expect(bulk.length).toBe(centre.length - 1);
  });

  it("ignore le tarif expiré du fournisseur express", () => {
    const variantId = id("variant-0");
    const offer = candidates(variantId).find(
      (c) => c.publicToken === id("token-0-1"),
    )!;
    const current = offer.prices.find(
      (p) =>
        p.cityId === id("city-bamako") &&
        p.minQuantity === 1 &&
        p.audience === "PUBLIC" &&
        p.validUntil! > now,
    )!;
    const [result] = compareOffers([offer], query({ variantId }), now);
    expect(result.unitNet).toBe(current.unitNet);
  });

  it("se charge sur le schéma de production, idempotent et archivable", async () => {
    const db = new PGlite();
    const sql: Sql = { query: (q, params) => db.query(q, params) };
    try {
      for (const migration of [
        "202611100001_foundations",
        "202611100002_catalog_import",
        "202611130001_orders",
        "202611140001_procurement_identity",
      ])
        await db.exec(
          await readFile(
            `prisma/migrations/${migration}/migration.sql`,
            "utf8",
          ),
        );
      const actorId = "00000000-0000-4000-8000-000000000999";
      await db.query("INSERT INTO users (id,email) VALUES ($1,$2)", [
        actorId,
        "operator@example.invalid",
      ]);
      // Le jeu V1 déjà présent ne doit pas entrer en conflit.
      const v1 = generatePlan(
        ["12", "24", "38"].map((row) => ({
          fichier_source: "fixture.xls",
          sha256_source: "0".repeat(64),
          onglet_source: "Informatique",
          ligne_source: row,
          designation: `Matériel ${row}`,
          unite: "unité",
          minimum_historique: "1",
          moyenne_historique: "2",
          maximum_historique: "3",
        })),
      );
      await db.exec("BEGIN");
      await applyPlan(sql, v1, actorId);
      const first = await applyPlan(sql, plan, actorId);
      await db.exec("COMMIT");
      expect(first.reused).toBe(false);
      expect((await applyPlan(sql, plan, actorId)).reused).toBe(true);
      const active = await db.query<{ n: number }>(
        "SELECT count(*)::int n FROM supplier_offers WHERE active=true",
      );
      expect(active.rows).toEqual([{ n: 0 }]);
      await db.exec("BEGIN");
      await archivePlan(sql, plan, actorId);
      await db.exec("COMMIT");
      const v1Products = await db.query<{ n: number }>(
        `SELECT count(*)::int n FROM products WHERE slug LIKE 'atp-seed-ml-v1%' AND "deletedAt" IS NULL`,
      );
      expect(v1Products.rows).toEqual([{ n: 3 }]);
    } finally {
      await db.close();
    }
  }, 60000);
});
