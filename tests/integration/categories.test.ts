import { expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";
import { applyTaxonomy } from "../../scripts/categories/store";

it("crée les rayons, range les produits et se rejoue sans rien changer", async () => {
  const pg = new PGlite();
  for (const m of (await readdir("prisma/migrations")).sort())
    if (/^\d/.test(m))
      await pg.exec(
        await readFile(`prisma/migrations/${m}/migration.sql`, "utf8"),
      );
  const id = (n: number) => `90000000-0000-4000-8000-00000000000${n}`;
  await pg.exec(`
    INSERT INTO categories (id,name,slug) VALUES ('${id(1)}','Informatique','informatique-97d0f8b65803'),('${id(2)}','BTP','btp');
    INSERT INTO products (id,name,slug,"categoryId") VALUES
      ('${id(3)}','Ordinateur portable HP','a','${id(1)}'),
      ('${id(4)}','Smartphone Samsung','b','${id(1)}'),
      ('${id(5)}','Onduleur 650 VA','c','${id(1)}'),
      ('${id(6)}','Papier kraft de chantier','d','${id(2)}')`);
  const first = await applyTaxonomy(pg as never);
  expect(first.moved).toHaveLength(2);
  expect(first.unclassified).toEqual(["Onduleur 650 VA"]);
  const read = async () =>
    (
      await pg.query<{ slug: string; category: string }>(
        `SELECT p.slug,c.slug category FROM products p JOIN categories c ON c.id=p."categoryId" ORDER BY 1`,
      )
    ).rows.map((r) => r.category);
  // Un rayon sans sous-catégorie (BTP) n'est pas touché.
  expect(await read()).toEqual([
    "ordinateurs-portables",
    "telephone",
    "informatique",
    "btp",
  ]);
  // Un classement fait à la main est conservé.
  await pg.exec(
    `UPDATE products SET "categoryId"=(SELECT id FROM categories WHERE slug='serveurs') WHERE slug='a'`,
  );
  expect(await applyTaxonomy(pg as never)).toEqual({
    created: [],
    moved: [],
    unclassified: ["Onduleur 650 VA"],
  });
  expect((await read())[0]).toBe("serveurs");
  await pg.close();
}, 60_000);
