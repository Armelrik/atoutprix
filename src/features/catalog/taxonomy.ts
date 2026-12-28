import { familyOf, foldText, type FamilyKey } from "./guide";

// Rayons du catalogue, sur trois niveaux au plus. La base fait foi : cette liste
// sert à créer les catégories et à ranger un produit d'après sa désignation.
type Definition = {
  slug: string;
  name: string;
  /** Départage les catégories d'un même parent ; le premier mot l'emporte. */
  match?: RegExp;
  children?: Definition[];
};
/** Le slug d'une famille reconnue par `familyOf` est celui de sa catégorie. */
export const taxonomy: Definition[] = [
  {
    slug: "informatique",
    name: "Informatique",
    children: [
      {
        slug: "ordinateur",
        name: "Ordinateurs",
        children: [
          {
            slug: "ordinateurs-portables",
            name: "Ordinateurs portables",
            match: /\bportables?|laptop|notebook|macbook/,
          },
          {
            slug: "ordinateurs-bureau",
            name: "Ordinateurs de bureau",
            match:
              /(?:ordinateurs?|\bpc) (?:fixes?|(?:de )?bureau)\b|unites? centrales?|\bimac\b|\bdesktop\b|stations? de travail|\bprodesk\b|tout.en.un/,
          },
          {
            slug: "serveurs",
            name: "Serveurs",
            match: /ordinateurs? serveurs?|\bserveurs? (?:dell|hp|lenovo)\b/,
          },
        ],
      },
      { slug: "tablette", name: "Tablettes" },
      {
        slug: "ecran",
        name: "Écrans et projecteurs",
        children: [
          {
            slug: "ecrans",
            name: "Écrans d’ordinateur",
            match: /ecrans?|moniteurs?/,
          },
          {
            slug: "videoprojecteurs",
            name: "Vidéoprojecteurs",
            match: /video ?projecteurs?/,
          },
        ],
      },
      {
        slug: "imprimante",
        name: "Imprimantes et scanners",
        children: [
          // « Imprimante multifonction » : le second mot est le plus précis.
          {
            slug: "multifonctions",
            name: "Multifonctions et photocopieurs",
            match: /(?:imprimantes? )?multifonctions?|photocopieu(?:r|se)s?/,
          },
          {
            slug: "imprimantes",
            name: "Imprimantes",
            match: /imprimantes?/,
          },
          { slug: "scanners", name: "Scanners", match: /scanners?/ },
        ],
      },
      {
        slug: "consommable",
        name: "Encres et toners",
        children: [
          { slug: "toners", name: "Toners", match: /toners?/ },
          {
            slug: "encres",
            name: "Cartouches et bouteilles d’encre",
            match: /cartouches?|\bencres?\b/,
          },
        ],
      },
      {
        slug: "stockage",
        name: "Disques et clés USB",
        children: [
          {
            slug: "disques",
            name: "Disques durs et SSD",
            match: /disques?|\bssd\b/,
          },
          {
            slug: "cles-usb",
            name: "Clés USB et cartes mémoire",
            match: /cles? usb|cartes? (?:memoire|microsd|sd)/,
          },
        ],
      },
      { slug: "clavier-souris", name: "Claviers et souris" },
      {
        slug: "reseau",
        name: "Réseau",
        children: [
          {
            slug: "routeurs",
            name: "Routeurs et modems",
            match: /routeurs?|modems?/,
          },
          {
            slug: "switchs",
            name: "Switchs et points d’accès",
            match: /switchs?|points? d.acces|repeteurs?/,
          },
        ],
      },
    ],
  },
  {
    slug: "telephonie",
    name: "Téléphonie",
    children: [{ slug: "telephone", name: "Téléphones" }],
  },
  {
    slug: "bureau",
    name: "Fournitures de bureau",
    children: [
      { slug: "papier", name: "Papier", match: /papiers?|ramettes?/ },
      {
        slug: "ecriture",
        name: "Stylos et cahiers",
        match: /stylos?|cahiers?/,
      },
      {
        slug: "classement",
        name: "Classement et courrier",
        match: /classeurs?|agrafeuses?|enveloppes?/,
      },
    ],
  },
];

const find = (nodes: Definition[], slug: FamilyKey): Definition | undefined => {
  for (const node of nodes) {
    const found =
      node.slug === slug ? node : node.children && find(node.children, slug);
    if (found) return found;
  }
};
/** Catégorie la plus précise reconnue dans la désignation, ou rien. */
export function classify(name: string): string | null {
  const node = find(taxonomy, familyOf(name));
  if (!node) return null;
  const text = foldText(name);
  let best = { slug: node.slug, at: Infinity };
  for (const { slug, match } of node.children ?? []) {
    const at = match ? text.search(match) : -1;
    if (at >= 0 && at < best.at) best = { slug, at };
  }
  return best.slug;
}

export type CategoryRow = {
  id: string;
  name: string;
  slug: string;
  parentId: string | null;
};
/** La catégorie et toutes celles qu'elle contient. */
export function withDescendants(rows: CategoryRow[], id: string): string[] {
  const ids = new Set([id]);
  for (const known of ids)
    for (const row of rows) if (row.parentId === known) ids.add(row.id);
  return [...ids];
}
/** Du rayon à la catégorie. Un parent en boucle ne bloque pas la page. */
export function pathTo(rows: CategoryRow[], id: string): CategoryRow[] {
  const path: CategoryRow[] = [];
  let row = rows.find((r) => r.id === id);
  while (row && !path.includes(row)) {
    path.unshift(row);
    const { parentId } = row;
    row = parentId ? rows.find((r) => r.id === parentId) : undefined;
  }
  return path;
}

export type CategoryNode = {
  slug: string;
  name: string;
  /** Produits publiés ici et dans les catégories contenues. */
  count: number;
  children: CategoryNode[];
};
const order = new Map(
  (function flat(nodes: Definition[]): string[] {
    return nodes.flatMap((n) => [n.slug, ...flat(n.children ?? [])]);
  })(taxonomy).map((slug, i) => [slug, i]),
);
const rank = (slug: string) => order.get(slug) ?? Infinity;
/** Arbre des catégories qui ont des produits ; les vides sont masquées. */
export function buildTree(
  rows: CategoryRow[],
  counts: Map<string, number>,
  parentId: string | null = null,
): CategoryNode[] {
  return rows
    .filter((row) => row.parentId === parentId)
    .map((row) => {
      const children = buildTree(rows, counts, row.id);
      return {
        slug: row.slug,
        name: row.name,
        count: children.reduce(
          (sum, child) => sum + child.count,
          counts.get(row.id) ?? 0,
        ),
        children,
      };
    })
    .filter((node) => node.count > 0)
    .sort((a, b) => {
      const known = rank(a.slug) - rank(b.slug);
      return known || a.name.localeCompare(b.name, "fr");
    });
}
