import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { readdir, readFile } from "node:fs/promises";
import { PrismaClient } from "@/generated/prisma/client";

const state = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("@/lib/db", () => ({
  getDb: () => state.db,
  databaseConfigured: () => true,
}));
vi.mock("@/lib/permissions", () => ({
  AccessError: class extends Error {},
  currentUserId: async () => null,
  requireProfessionalBuyer: async () => {},
}));
import { getComparison } from "@/server/services/comparison";
import { getSelectedOffer } from "@/server/services/orders";

const id = (n: number) =>
  `90000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const pg = new PGlite();
let server: PGLiteSocketServer;
const sql = (name: string) =>
  readFile(`scripts/sample-offers/${name}.sql`, "utf8");
const compare = (quantity = 1) =>
  getComparison({
    country: "ML",
    variantId: id(3),
    cityId: id(4),
    zoneId: id(5),
    quantity,
    buyerType: "PUBLIC",
  });

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://test");
  vi.stubEnv("ORDERS_ENABLED", "true");
  for (const m of (await readdir("prisma/migrations")).sort())
    if (/^\d/.test(m))
      await pg.exec(
        await readFile(`prisma/migrations/${m}/migration.sql`, "utf8"),
      );
  await pg.exec(`
    INSERT INTO countries (code,name) VALUES ('ML','Mali') ON CONFLICT DO NOTHING;
    INSERT INTO categories (id,name,slug) VALUES ('${id(1)}','Test','test');
    INSERT INTO products (id,name,slug,"categoryId",active) VALUES ('${id(2)}','Ordinateur portable','pc','${id(1)}',true);
    INSERT INTO product_variants (id,"productId",sku,label,unit,active) VALUES ('${id(3)}','${id(2)}','SKU','Unité','Unité',true);
    INSERT INTO cities (id,"countryCode",code,name,active) VALUES ('${id(4)}','ML','BKO-T','Bamako',true);
    INSERT INTO delivery_zones (id,"cityId",code,name,active) VALUES ('${id(5)}','${id(4)}','VILLE','Toute la ville',true);
    INSERT INTO organizations (id,"legalName") VALUES ('${id(6)}','Fournisseur réel');
    INSERT INTO supplier_profiles ("organizationId",status) VALUES ('${id(6)}','APPROVED');
  `);
  server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1" });
  await server.start();
  state.db = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`,
      max: 1,
    }),
  });
}, 60000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await (state.db as PrismaClient)?.$disconnect();
  await server?.stop();
  await pg.close();
});

it("étiquette les exemples, refuse leur réservation et s'efface devant une offre réelle", async () => {
  await pg.exec(await sql("add"));
  await pg.exec((await sql("remove")) + (await sql("add")));
  const offers = await compare();
  expect(offers.length).toBeGreaterThanOrEqual(3);
  expect(offers.every((o) => o.sample)).toBe(true);
  expect(JSON.stringify(offers)).not.toContain("DÉMO");
  expect(offers.some((o) => o.accessories.includes("Sacoche"))).toBe(true);
  expect(
    await getSelectedOffer({
      offre: offers[0].token,
      variante: id(3),
      ville: id(4),
      zone: id(5),
      quantite: 1,
    }),
  ).toBeNull();

  await pg.exec(`
    INSERT INTO supplier_offers (id,"publicToken","organizationId","variantId","supplierSku",active) VALUES ('${id(7)}','${id(8)}','${id(6)}','${id(3)}','R',true);
    INSERT INTO supplier_inventory ("offerId","onHand",reserved,"updatedAt") VALUES ('${id(7)}',2,0,now());
    INSERT INTO supplier_offer_prices (id,"offerId","cityId","unitNet","taxRate","validFrom") VALUES ('${id(9)}','${id(7)}','${id(4)}',900000,0.18,now()-interval '1 day');
    INSERT INTO supplier_delivery_rules (id,"offerId","zoneId",active,"fixedNet","perUnitNet","taxRate","minDays","maxDays") VALUES ('${id(10)}','${id(7)}','${id(5)}',true,0,0,0,1,2);
  `);
  const real = await compare();
  expect(real).toHaveLength(1);
  expect(real[0]).toMatchObject({
    token: id(8),
    sample: false,
    label: "Offre A",
  });
  // Jamais de repli sur un exemple quand l'offre réelle manque de stock.
  expect(await compare(3)).toEqual([]);

  await pg.exec(await sql("remove"));
  const left = await pg.query<{ n: number }>(
    `SELECT (SELECT count(*) FROM organizations)::int n`,
  );
  expect(left.rows[0].n).toBe(1);
  expect(await compare()).toHaveLength(1);
});
