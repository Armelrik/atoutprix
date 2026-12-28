import { randomUUID } from "node:crypto";
import {
  classify,
  taxonomy,
  type CategoryRow,
} from "../../src/features/catalog/taxonomy";
import type { Sql } from "../reference-prices/store";

/**
 * Crée les catégories manquantes et range les produits restés dans une catégorie
 * qui se divise. Rejouable : un produit déjà rangé au plus précis ne bouge pas,
 * et une catégorie renommée ou déplacée à la main est respectée.
 */
export async function applyTaxonomy(db: Sql) {
  const list = async () =>
    (await db.query(`SELECT id,name,slug,"parentId" FROM categories`))
      .rows as CategoryRow[];
  const created: string[] = [];
  const create = async (nodes: typeof taxonomy, parentId: string | null) => {
    for (const { slug, name, children } of nodes) {
      const rows = await list();
      let row = rows.find((r) => r.slug === slug);
      // Les imports nomment leurs catégories avec un suffixe technique.
      const imported = rows.find(
        (r) =>
          r.parentId === null && r.name.toLowerCase() === name.toLowerCase(),
      );
      if (!row && imported) {
        await db.query(
          `UPDATE categories SET slug=$1,"parentId"=$2 WHERE id=$3`,
          [slug, parentId, imported.id],
        );
        row = imported;
      }
      if (!row) {
        row = { id: randomUUID(), slug, name, parentId };
        await db.query(
          `INSERT INTO categories (id,name,slug,"parentId") VALUES ($1,$2,$3,$4)`,
          [row.id, name, slug, parentId],
        );
        created.push(name);
      }
      if (children) await create(children, row.id);
    }
  };
  await create(taxonomy, null);

  const rows = await list();
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const products = (
    await db.query(
      `SELECT id,name,"categoryId" FROM products p WHERE EXISTS (SELECT 1 FROM categories c WHERE c."parentId"=p."categoryId") ORDER BY name`,
    )
  ).rows as { id: string; name: string; categoryId: string }[];
  const moved: { name: string; category: string }[] = [];
  const unclassified: string[] = [];
  for (const product of products) {
    const slug = classify(product.name);
    const target = slug ? bySlug.get(slug) : undefined;
    if (!target) unclassified.push(product.name);
    else if (target.id !== product.categoryId) {
      await db.query(`UPDATE products SET "categoryId"=$1 WHERE id=$2`, [
        target.id,
        product.id,
      ]);
      moved.push({ name: product.name, category: target.name });
    }
  }
  return { created, moved, unclassified };
}
