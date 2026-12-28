import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";
import { z } from "zod";
import { displayName, facetsOf, familyOf } from "@/features/catalog/guide";

it("ajoute des produits récents que la recherche en étapes sait lire", async () => {
  const pg = new PGlite();
  for (const m of (await readdir("prisma/migrations")).sort())
    if (/^\d/.test(m))
      await pg.exec(
        await readFile(`prisma/migrations/${m}/migration.sql`, "utf8"),
      );
  await pg.exec(
    `INSERT INTO categories (id,name,slug) VALUES ('90000000-0000-4000-8000-000000000001','Informatique','informatique')`,
  );
  const add = await readFile("scripts/recent-products/add.sql", "utf8");
  await pg.exec(add);
  await pg.exec(add);
  const { rows } = await pg.query<{
    sku: string;
    name: string;
    description: string;
    brand: string;
  }>(
    `SELECT v.sku,p.name,p.description,b.name brand FROM product_variants v JOIN products p ON p.id=v."productId" JOIN brands b ON b.id=p."brandId" WHERE v.active AND p.active`,
  );
  // Les offres d'exemple suivent le prix indicatif et le type du produit.
  await pg.exec(
    `INSERT INTO countries (code,name) VALUES ('ML','Mali') ON CONFLICT DO NOTHING;
     INSERT INTO cities (id,"countryCode",code,name,active) VALUES ('90000000-0000-4000-8000-000000000004','ML','BKO-T','Bamako',true)`,
  );
  await pg.exec(await readFile("scripts/sample-offers/add.sql", "utf8"));
  const offers = await pg.query<{ sku: string; ttc: number; extras: number }>(
    `SELECT v.sku,(x."unitNet"*1.18)::float ttc,cardinality(o.accessories) extras FROM supplier_offers o JOIN product_variants v ON v.id=o."variantId" JOIN supplier_offer_prices x ON x."offerId"=o.id AND x."minQuantity"=1`,
  );
  const ids = await pg.query<{ id: string }>(
    `SELECT id FROM products UNION SELECT id FROM product_variants UNION SELECT id FROM brands UNION SELECT id FROM organizations UNION SELECT id FROM supplier_offers`,
  );
  // Le site refuse les identifiants qui ne suivent pas la norme UUID.
  expect(ids.rows.filter((r) => !z.uuid().safeParse(r.id).success)).toEqual([]);
  await pg.close();
  const of = (sku: string) => offers.rows.filter((o) => o.sku === sku);
  expect(new Set(offers.rows.map((o) => o.sku)).size).toBe(26);
  expect(of("REC-EPSON-103-NOIR").every((o) => o.ttc < 10000)).toBe(true);
  expect(of("REC-HP-M111W").every((o) => o.extras === 0)).toBe(true);
  expect(of("REC-HP-250-G10").some((o) => o.extras > 0)).toBe(true);
  expect(rows).toHaveLength(26);
  const read = (sku: string) => {
    const r = rows.find((x) => x.sku === sku)!;
    return {
      family: familyOf(r.name),
      ...facetsOf({ ...r, brand: { name: r.brand } }),
    };
  };
  expect(rows.every((r) => familyOf(r.name) !== "autre")).toBe(true);
  expect(rows.every((r) => displayName(r.name).length <= 80)).toBe(true);
  expect(read("REC-LENOVO-E14-G6")).toEqual({
    family: "ordinateur",
    format: ["Portable"],
    marque: ["Lenovo"],
    ram: ["16 Go"],
    stockage: ["512 Go"],
    processeur: ["Core Ultra 5"],
    ecran: ["14 pouces"],
  });
  expect(read("REC-APPLE-MBA13-M4").processeur).toEqual(["Apple M4"]);
  expect(read("REC-HP-290-G9")).toMatchObject({
    format: ["Bureau"],
    processeur: ["Core i5"],
  });
  expect(read("REC-SAMSUNG-A16")).toEqual({
    family: "telephone",
    marque: ["Samsung"],
    ram: ["4 Go"],
    stockage: ["128 Go"],
  });
  expect(read("REC-EPSON-L3250")).toEqual({
    family: "imprimante",
    marque: ["Epson"],
    technologie: ["Jet d’encre"],
    couleur: ["Couleur"],
    papier: ["A4"],
  });
  expect(read("REC-SAMSUNG-T7-1T").stockage).toEqual(["1 To"]);
  expect(read("REC-KINGSTON-DTX-64").stockage).toEqual(["64 Go"]);
  expect(read("REC-HP-W1500A").family).toBe("consommable");
}, 60000);
