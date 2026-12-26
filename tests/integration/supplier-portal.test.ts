import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { PrismaPg } from "@prisma/adapter-pg";
import { readdir, readFile } from "node:fs/promises";
import { PrismaClient } from "@/generated/prisma/client";

// Vrais services et vrais contrôles d'accès ; seule la session est simulée.
const state = vi.hoisted(() => ({
  user: "" as string | null,
  db: undefined as unknown,
}));
vi.mock("next-auth", () => ({
  // Comme la vraie session, celle-ci lit la base : l'appeler dans une
  // transaction prendrait une seconde connexion et bloquerait ce test.
  getServerSession: async () => {
    if (!state.user) return null;
    await (state.db as PrismaClient).user.findUnique({
      where: { id: state.user },
    });
    return { user: { id: state.user } };
  },
}));
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));
vi.mock("@/lib/db", () => ({
  getDb: () => state.db,
  databaseConfigured: () => true,
}));
vi.mock("@/lib/storage", () => ({ storageConfigured: () => false }));
import * as portal from "@/server/services/supplier-portal";
import { moveOrder } from "@/server/services/orders";
import { POST } from "@/app/api/supplier/[organizationId]/offer-imports/route";

const id = (n: number) =>
  `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [admin, alice, bob, carl, dora, client] = [1, 2, 3, 4, 5, 6].map(id);
const [A, B] = [id(10), id(11)];
const offer = { A: id(30), B: id(31) };
const order = { A: id(50), B: id(51) };
const sub = { A: id(60), B: id(61) };
const pg = new PGlite();
let server: PGLiteSocketServer;
const as = (user: string | null) => {
  state.user = user;
};
const denied = (work: Promise<unknown>) =>
  expect(work).rejects.toMatchObject({ status: 403 });

beforeAll(async () => {
  for (const [k, v] of Object.entries({
    DATABASE_URL: "postgresql://test",
    NEXTAUTH_SECRET: "test",
    EMAIL_SERVER: "smtp://127.0.0.1:1",
    EMAIL_FROM: "test@example.test",
    NEXTAUTH_URL: "https://atp.test",
    SUPPLIER_PORTAL_ENABLED: "true",
    ORDERS_ENABLED: "true",
  }))
    vi.stubEnv(k, v);
  for (const m of (await readdir("prisma/migrations")).sort())
    if (/^\d/.test(m))
      await pg.exec(
        await readFile(`prisma/migrations/${m}/migration.sql`, "utf8"),
      );
  const users = { admin, alice, bob, carl, dora, client };
  for (const [name, uid] of Object.entries(users))
    await pg.query(
      'INSERT INTO users (id,email,"emailVerified") VALUES ($1,$2,now())',
      [uid, `${name}@example.test`],
    );
  await pg.exec(`
    INSERT INTO roles (id,key,platform) VALUES ('${id(7)}','test:platform',true);
    INSERT INTO permissions (id,key) VALUES ('${id(8)}','offers:manage') ON CONFLICT (key) DO NOTHING;
    INSERT INTO role_permissions ("roleId","permissionId") SELECT '${id(7)}',id FROM permissions WHERE key='offers:manage';
    INSERT INTO platform_user_roles ("userId","roleId") VALUES ('${admin}','${id(7)}');
    INSERT INTO countries (code,name) VALUES ('ML','Mali') ON CONFLICT DO NOTHING;
    INSERT INTO cities (id,"countryCode",code,name,active) VALUES ('${id(20)}','ML','BKO-T','Bamako',true);
    INSERT INTO delivery_zones (id,"cityId",code,name,active) VALUES ('${id(21)}','${id(20)}','VILLE','Toute la ville',true);
    INSERT INTO categories (id,name,slug) VALUES ('${id(12)}','Test','test');
    INSERT INTO products (id,name,slug,"categoryId",active) VALUES ('${id(13)}','Produit','produit','${id(12)}',true);
    INSERT INTO product_variants (id,"productId",sku,label,unit,active) VALUES ('${id(14)}','${id(13)}','SKU-1','Base','Unité',true);
  `);
  for (const [i, org] of [A, B].entries()) {
    await pg.exec(`
      INSERT INTO organizations (id,"legalName") VALUES ('${org}','Fournisseur ${i}');
      INSERT INTO supplier_profiles ("organizationId",status) VALUES ('${org}','APPROVED');
      INSERT INTO supplier_offers (id,"organizationId","variantId","supplierSku",active,"publicToken") VALUES ('${id(30 + i)}','${org}','${id(14)}','REF-${i}',true,gen_random_uuid());
      INSERT INTO supplier_inventory ("offerId","onHand",reserved,"updatedAt") VALUES ('${id(30 + i)}',10,0,now());
      INSERT INTO supplier_offer_prices (id,"offerId","cityId","unitNet","taxRate","validFrom") VALUES ('${id(40 + i)}','${id(30 + i)}','${id(20)}',1000,0.18,now()-interval '1 day');
      BEGIN;
      INSERT INTO purchase_orders (id,"userId","cityId","zoneId","idempotencyKey",total,"expiresAt") VALUES ('${id(50 + i)}','${client}','${id(20)}','${id(21)}','k${i}',2360,now()+interval '1 hour');
      INSERT INTO supplier_orders (id,"orderId","organizationId",total) VALUES ('${id(60 + i)}','${id(50 + i)}','${org}',2360);
      INSERT INTO purchase_order_lines (id,"supplierOrderId","offerId","productName","variantLabel",unit,"packSize",quantity,"unitNet","taxRate","deliveryFixedNet","deliveryPerUnitNet","deliveryTaxRate","merchandiseNet","merchandiseTax","deliveryNet","deliveryTax",total) VALUES ('${id(70 + i)}','${id(60 + i)}','${id(30 + i)}','Produit','Base','Unité',1,2,1000,0.18,0,0,0,2000,360,0,0,2360);
      INSERT INTO stock_reservations (id,"lineId","offerId",quantity,"expiresAt") SELECT '${id(80 + i)}','${id(70 + i)}','${id(30 + i)}',2,"expiresAt" FROM purchase_orders WHERE id='${id(50 + i)}';
      INSERT INTO purchase_order_contacts ("orderId",name,phone,address) VALUES ('${id(50 + i)}','Client secret ${i}','70000000','Hamdallaye');
      UPDATE purchase_orders SET status='RESERVED' WHERE id='${id(50 + i)}';
      COMMIT;
    `);
  }
  server = new PGLiteSocketServer({ db: pg, port: 0, host: "127.0.0.1" });
  await server.start();
  const connection = `postgresql://postgres:postgres@${server.getServerConn()}/postgres?sslmode=disable`;
  // Une seule connexion : PGlite ne sait pas les isoler.
  state.db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: connection, max: 1 }),
  });
}, 60000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await (state.db as PrismaClient)?.$disconnect();
  await server?.stop();
  await pg.close();
});

const join = async (inviter: () => Promise<unknown>, user: string) => {
  await inviter();
  as(user);
  const { invitations } = await portal.listMySuppliers();
  expect(invitations).toHaveLength(1);
  return portal.acceptSupplierInvitation(invitations[0].id);
};

it("ouvre l'accès par invitation nominative seulement", async () => {
  as(alice);
  await denied(portal.inviteSupplierAdmin(A, "alice@example.test"));
  await denied(portal.listSupplierOffers(A, 1, ""));
  as(admin);
  await portal.inviteSupplierAdmin(A, "Alice@Example.test ");
  await expect(
    portal.inviteSupplierAdmin(A, "alice@example.test"),
  ).rejects.toThrow("déjà en cours");
  as(alice);
  const [mine] = (await portal.listMySuppliers()).invitations;
  as(bob);
  expect((await portal.listMySuppliers()).invitations).toEqual([]);
  await expect(portal.acceptSupplierInvitation(mine.id)).rejects.toThrow(
    "expirée",
  );
  as(alice);
  expect(await portal.acceptSupplierInvitation(mine.id)).toBe(A);
  await expect(portal.acceptSupplierInvitation(mine.id)).rejects.toThrow();
  as(admin);
  expect(
    await join(() => portal.inviteSupplierAdmin(B, "bob@example.test"), bob),
  ).toBe(B);
});

const edit = async (org: string, change = {}) => {
  const { offers } = await portal.listSupplierOffers(org, 1, "");
  return {
    id: offers[0].id,
    expectedVersion: offers[0].version,
    active: true,
    onHand: 8,
    prices: offers[0].prices.map((p) => ({
      id: p.id,
      unitNet: "1 200,50",
      validUntil: null,
    })),
    ...change,
  };
};
it("isole complètement deux fournisseurs", async () => {
  as(bob);
  const own = await edit(B);
  for (const work of [
    () => portal.listSupplierOffers(A, 1, ""),
    () => portal.catalogReferences(A),
    () => portal.listSupplierOrders(A),
    () => portal.supplierTeam(A),
    () => portal.updateSupplierOffer(A, own),
    // Sa propre organisation, mais l'offre ou la commande de l'autre.
    () => portal.updateSupplierOffer(B, { ...own, id: offer.A }),
    () => portal.markOrderReady(A, sub.A),
    () => portal.markOrderReady(B, sub.A),
    () =>
      portal.inviteTeamMember(A, {
        email: "x@example.test",
        role: "supplier:admin",
      }),
  ])
    await denied(work());
  await expect(
    portal.updateSupplierOffer(B, {
      ...own,
      prices: [{ id: id(40), unitNet: "1", validUntil: null }],
    }),
  ).rejects.toThrow("Tarifs incomplets");
  const { members } = await (as(alice), portal.supplierTeam(A));
  as(bob);
  await expect(portal.removeTeamMember(B, members[0].id)).rejects.toThrow(
    "introuvable",
  );
  as(null);
  await expect(portal.listSupplierOffers(B, 1, "")).rejects.toMatchObject({
    status: 401,
  });
});

it("modifie une offre sans passer sous le stock réservé", async () => {
  as(alice);
  const input = await edit(A);
  await expect(
    portal.updateSupplierOffer(A, { ...input, onHand: 1 }),
  ).rejects.toThrow("2 unité(s) sont réservées");
  await expect(
    portal.updateSupplierOffer(A, { ...input, accessories: ["70 00 00 00"] }),
  ).rejects.toThrow("Accessoire inconnu");
  await portal.updateSupplierOffer(A, {
    ...input,
    accessories: ["Souris", "Sacoche"],
  });
  const { offers } = await portal.listSupplierOffers(A, 1, "");
  expect(offers[0].accessories).toEqual(["Sacoche", "Souris"]);
  expect(offers[0]).toMatchObject({ onHand: 8, reserved: 2 });
  expect(offers[0].prices[0].unitNet).toBe("1200.5");
  // Page restée ouverte : l'ancienne version n'écrase rien.
  await expect(portal.updateSupplierOffer(A, input)).rejects.toThrow(
    "a changé",
  );
});

it("montre le client seulement pendant la livraison", async () => {
  as(alice);
  expect((await portal.listSupplierOrders(A)).orders).toEqual([]);
  await expect(portal.markOrderReady(A, sub.A)).rejects.toThrow("préparer");
  as(admin);
  await moveOrder(order.A, "CONFIRMED", "");
  as(alice);
  const [seen] = (await portal.listSupplierOrders(A)).orders;
  expect(seen.contact?.name).toBe("Client secret 0");
  await portal.markOrderReady(A, sub.A);
  await portal.markOrderReady(A, sub.A);
  const events = await pg.query(
    `SELECT 1 FROM purchase_order_events WHERE status='READY'`,
  );
  expect(events.rows).toHaveLength(1);
  as(admin);
  await moveOrder(order.A, "DELIVERED", "");
  as(alice);
  const [done] = (await portal.listSupplierOrders(A)).orders;
  expect(done).toMatchObject({ status: "DELIVERED", contact: null });
  expect(JSON.stringify(done)).not.toContain("secret");
});

it("limite chaque rôle et retire l'accès immédiatement", async () => {
  as(alice);
  await join(
    () =>
      portal.inviteTeamMember(A, {
        email: "carl@example.test",
        role: "supplier:logistics",
      }),
    carl,
  );
  await denied(portal.listSupplierOffers(A, 1, ""));
  await denied(portal.supplierTeam(A));
  expect((await portal.listSupplierOrders(A)).orders).toHaveLength(1);
  as(alice);
  const { members } = await portal.supplierTeam(A);
  await expect(
    portal.removeTeamMember(A, members.find((m) => m.self)!.id),
  ).rejects.toThrow("propre accès");
  await portal.removeTeamMember(A, members.find((m) => !m.self)!.id);
  as(carl);
  await denied(portal.listSupplierOrders(A));
});

const upload = async (org: string, csv: string, mode: string, sha256 = "") => {
  const body = new FormData();
  body.set("file", new File([csv], "o.csv"));
  body.set("mode", mode);
  body.set("sha256", sha256);
  body.set("organizationId", A);
  const response = await POST(
    new Request("https://atp.test/x", {
      method: "POST",
      headers: { origin: "https://atp.test" },
      body,
    }),
    { params: Promise.resolve({ organizationId: org }) },
  );
  return { status: response.status, data: await response.json() };
};
const csv =
  "sku_fournisseur;sku_variante;ville;stock;prix_public_ht;livraison_fixe_ht;delai_min;delai_max\nNEUF-1;SKU-1;Bamako;5;900;0;1;2\n";
it("importe uniquement dans sa propre organisation", async () => {
  as(bob);
  expect((await upload(A, csv, "preview")).status).toBe(403);
  const preview = await upload(B, csv, "preview");
  expect(preview.data.issues).toEqual([]);
  expect(
    (await upload(B, csv, "apply", preview.data.sha256)).data.summary,
  ).toMatchObject({ created: 1 });
  // Le champ organizationId envoyé (A) est ignoré.
  const owner = await pg.query<{ organizationId: string }>(
    `SELECT "organizationId" FROM supplier_offers WHERE "supplierSku"='NEUF-1'`,
  );
  expect(owner.rows).toEqual([{ organizationId: B }]);
});

it("bloque un fournisseur suspendu et ses invitations", async () => {
  as(bob);
  const input = await edit(B);
  await portal.inviteTeamMember(B, {
    email: "dora@example.test",
    role: "supplier:catalog",
  });
  await pg.query(
    `UPDATE supplier_profiles SET status='SUSPENDED' WHERE "organizationId"=$1`,
    [B],
  );
  await denied(portal.updateSupplierOffer(B, input));
  expect((await upload(B, csv, "preview")).status).toBe(403);
  as(dora);
  const { invitations } = await portal.listMySuppliers();
  await denied(portal.acceptSupplierInvitation(invitations[0].id));
});

it("reste fermé sans activation", async () => {
  vi.stubEnv("SUPPLIER_PORTAL_ENABLED", "false");
  as(alice);
  await denied(portal.listMySuppliers());
  await denied(portal.listSupplierOffers(A, 1, ""));
  vi.stubEnv("SUPPLIER_PORTAL_ENABLED", "true");
});
