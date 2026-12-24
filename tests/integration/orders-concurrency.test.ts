// Concurrence réelle : PGlite n'a qu'une connexion. À lancer sur une base
// Postgres VIDE et jetable, jamais la production :
//   ORDERS_CHECK_DATABASE_URL=… npx vitest run tests/integration/orders-concurrency.test.ts
import { beforeAll, describe, expect, it, vi } from "vitest";
import { readdir, readFile } from "node:fs/promises";
import { Client } from "pg";
const url = process.env.ORDERS_CHECK_DATABASE_URL;
const session = vi.hoisted(() => ({ user: "" }));
vi.mock("next/server", () => ({ after: () => {} }));
vi.mock("@/lib/permissions", () => ({
  AccessError: class extends Error {},
  currentUserId: async () => session.user,
  requirePlatformPermission: async () => session.user,
  requireProfessionalBuyer: async () => {},
}));
const id = (n: number) =>
  `70000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

describe.skipIf(!url)("commandes simultanées sur Postgres", () => {
  let service: typeof import("@/server/services/orders");
  let db: Client;
  const input = (cle: string, quantite: number, total: string) => ({
    offre: id(31),
    variante: id(13),
    ville: id(20),
    zone: id(21),
    quantite,
    total,
    cle,
    nom: "Client Test",
    telephone: "70000000",
    adresse: "Hamdallaye",
    note: "",
  });
  const stock = async () =>
    (await db.query('SELECT "onHand",reserved FROM supplier_inventory'))
      .rows[0];
  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", url!);
    vi.stubEnv("ORDERS_ENABLED", "true");
    db = new Client(url);
    await db.connect();
    const existing = await db.query(
      "SELECT 1 FROM information_schema.tables WHERE table_schema='public'",
    );
    if (existing.rowCount) throw new Error("Base vide exigée");
    for (const name of (await readdir("prisma/migrations")).sort())
      if (/^\d/.test(name))
        await db.query(
          await readFile(`prisma/migrations/${name}/migration.sql`, "utf8"),
        );
    await db.query(`
      INSERT INTO users (id,email) VALUES ('${id(1)}','a@example.test'),('${id(2)}','b@example.test'),('${id(3)}','c@example.test');
      INSERT INTO countries (code,name) VALUES ('ML','Mali') ON CONFLICT DO NOTHING;
      INSERT INTO organizations (id,"legalName") VALUES ('${id(10)}','Fournisseur Test');
      INSERT INTO supplier_profiles ("organizationId",status) VALUES ('${id(10)}','APPROVED');
      INSERT INTO categories (id,name,slug) VALUES ('${id(11)}','Test','test');
      INSERT INTO products (id,name,slug,"categoryId",active) VALUES ('${id(12)}','Produit','produit','${id(11)}',true);
      INSERT INTO product_variants (id,"productId",sku,label,unit,active) VALUES ('${id(13)}','${id(12)}','T-1','Base','Unité',true);
      INSERT INTO cities (id,"countryCode",code,name,active) VALUES ('${id(20)}','ML','BKO-T','Bamako',true);
      INSERT INTO delivery_zones (id,"cityId",code,name,active) VALUES ('${id(21)}','${id(20)}','ALL','Toute la ville',true);
      INSERT INTO supplier_offers (id,"publicToken","organizationId","variantId","supplierSku",active) VALUES ('${id(30)}','${id(31)}','${id(10)}','${id(13)}','FT-1',true);
      INSERT INTO supplier_offer_prices (id,"offerId","cityId","unitNet","taxRate","validFrom") VALUES ('${id(32)}','${id(30)}','${id(20)}',1000,0.18,now()-interval '1 day');
      INSERT INTO supplier_inventory ("offerId","onHand",reserved,"updatedAt") VALUES ('${id(30)}',5,0,now());
      INSERT INTO supplier_delivery_rules (id,"offerId","zoneId",active,"fixedNet","perUnitNet","taxRate","minDays","maxDays") VALUES ('${id(33)}','${id(30)}','${id(21)}',true,0,0,0,1,3);
    `);
    service = await import("@/server/services/orders");
    return () => db.end();
  }, 60000);

  it("renvoie la même commande pour un envoi répété", async () => {
    session.user = id(1);
    const key = crypto.randomUUID();
    const results = await Promise.all(
      [1, 2, 3, 4].map(() => service.createOrder(input(key, 3, "3540"))),
    );
    expect(new Set(results.map((r) => r.id)).size).toBe(1);
    expect(await stock()).toEqual({ onHand: 5, reserved: 3 });
    // Deux annulations simultanées : une seule compte.
    const outcome = await Promise.allSettled([
      service.cancelMyOrder(results[0].id),
      service.cancelMyOrder(results[0].id),
    ]);
    expect(outcome.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    expect(await stock()).toEqual({ onHand: 5, reserved: 0 });
  }, 30000);

  it("ne vend jamais plus que le stock entre plusieurs clients", async () => {
    const jobs = [1, 2, 3].map((n) => {
      session.user = id(n);
      // currentUserId est lu avant le premier point d'attente de createOrder.
      return service.createOrder(input(crypto.randomUUID(), 2, "2360"));
    });
    const outcome = await Promise.allSettled(jobs);
    expect(outcome.filter((o) => o.status === "fulfilled")).toHaveLength(2);
    for (const o of outcome)
      if (o.status === "rejected")
        expect(o.reason).toBeInstanceOf(service.OrderError);
    expect(await stock()).toEqual({ onHand: 5, reserved: 4 });
  }, 30000);

  it("limite les commandes en attente même envoyées ensemble", async () => {
    await db.query('UPDATE supplier_inventory SET "onHand"=100');
    session.user = id(3);
    const before = await db.query(
      `SELECT 1 FROM purchase_orders WHERE status='RESERVED' AND "userId"=$1`,
      [id(3)],
    );
    const outcome = await Promise.allSettled(
      Array.from({ length: 7 }, () =>
        service.createOrder(input(crypto.randomUUID(), 1, "1180")),
      ),
    );
    expect(outcome.filter((o) => o.status === "fulfilled")).toHaveLength(
      5 - before.rowCount!,
    );
  }, 30000);
});
