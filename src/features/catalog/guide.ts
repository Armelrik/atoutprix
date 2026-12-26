import { accessoryTable } from "@/features/commerce/accessories";
// Recherche en étapes : famille de produit, puis caractéristiques. Le catalogue
// n'a pas de caractéristiques structurées : elles sont lues dans le texte public
// des fiches. Une information absente ou contradictoire reste « non précisée ».

export const facetLabels = {
  format: "Format",
  marque: "Marque",
  processeur: "Processeur",
  ram: "Mémoire RAM",
  stockage: "Stockage",
  ecran: "Taille d’écran",
  technologie: "Technologie",
  couleur: "Impression",
  papier: "Format de papier",
  accessoires: "Accessoires fournis",
} as const;
export type FacetKey = keyof typeof facetLabels;
/** Une valeur par caractéristique ; plusieurs seulement pour les accessoires. */
export type Facets = Partial<Record<FacetKey, string[]>>;

const families = [
  {
    key: "ordinateur",
    label: "Ordinateurs",
    match:
      /ordinateurs?|\bpc\b|laptop|notebook|macbook|\bimac\b|unites? centrales?|stations? de travail|\bportables?/,
    terms: [
      "ordinateur",
      "pc",
      "laptop",
      "notebook",
      "macbook",
      "imac",
      "unité centrale",
      "unite centrale",
      "station de travail",
      "stations de travail",
      "portable",
      "core i",
      "pentium",
      "ryzen",
    ],
    facets: [
      "format",
      "marque",
      "ram",
      "stockage",
      "processeur",
      "ecran",
      "accessoires",
    ],
  },
  {
    key: "tablette",
    label: "Tablettes",
    match: /tablettes?|\bipad\b|liseuses?/,
    terms: ["tablette", "ipad", "liseuse"],
    facets: ["marque", "ecran", "ram", "stockage", "accessoires"],
  },
  {
    key: "telephone",
    label: "Téléphones",
    match: /telephones?|smartphones?|iphones?/,
    terms: ["téléphone", "telephone", "smartphone", "iphone"],
    facets: ["marque", "ram", "stockage", "accessoires"],
  },
  {
    key: "ecran",
    label: "Écrans et projecteurs",
    match: /ecrans?|moniteurs?|videoprojecteurs?/,
    terms: [
      "écran",
      "ecran",
      "moniteur",
      "vidéoprojecteur",
      "videoprojecteur",
      "vidéo projecteur",
    ],
    facets: ["marque", "ecran"],
  },
  {
    key: "imprimante",
    label: "Imprimantes et scanners",
    match: /imprimantes?|multifonctions?|photocopieu(?:r|se)s?|scanners?/,
    terms: ["imprimante", "multifonction", "photocopieu", "scanner"],
    facets: ["marque", "technologie", "couleur", "papier", "accessoires"],
  },
  {
    key: "consommable",
    label: "Encres et toners",
    match: /toners?|cartouches?|\bencres?\b/,
    terms: ["toner", "cartouche", "encre"],
    facets: ["marque"],
  },
  {
    key: "stockage",
    label: "Disques et clés USB",
    match: /disques?|\bssd\b|cles? usb|cartes? (?:memoire|microsd|sd)/,
    terms: [
      "disque",
      "ssd",
      "clé usb",
      "cle usb",
      "clés usb",
      "carte mémoire",
      "carte memoire",
      "carte microsd",
      "carte sd",
    ],
    facets: ["marque", "stockage"],
  },
  {
    key: "clavier-souris",
    label: "Claviers et souris",
    match: /claviers?|souris/,
    terms: ["clavier", "souris"],
    facets: ["marque"],
  },
  {
    key: "reseau",
    label: "Réseau",
    match: /routeurs?|modems?|switchs?|points? d.acces|repeteurs?/,
    terms: [
      "routeur",
      "modem",
      "switch",
      "point d",
      "points d",
      "répéteur",
      "repeteur",
    ],
    facets: ["marque"],
  },
  {
    key: "bureau",
    label: "Fournitures de bureau",
    match:
      /papiers?|ramettes?|stylos?|classeurs?|agrafeuses?|cahiers?|enveloppes?/,
    terms: [
      "papier",
      "ramette",
      "stylo",
      "classeur",
      "agrafeuse",
      "cahier",
      "enveloppe",
    ],
    facets: ["marque", "papier"],
  },
  {
    key: "autre",
    label: "Autres produits",
    match: null,
    terms: null,
    facets: ["marque"],
  },
] as const;
export type FamilyKey = (typeof families)[number]["key"];
export const familyKeys = families.map((f) => f.key) as [
  FamilyKey,
  ...FamilyKey[],
];
export const getFamily = (key: FamilyKey): (typeof families)[number] =>
  families.find((f) => f.key === key)!;

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .toLowerCase();

/** Le premier mot reconnu l'emporte : « Souris pour ordinateur » est une souris. */
export function familyOf(name: string): FamilyKey {
  const text = fold(name);
  let found: { key: FamilyKey; at: number } = { key: "autre", at: Infinity };
  for (const { key, match } of families) {
    const at = match ? text.search(match) : -1;
    if (at >= 0 && at < found.at) found = { key, at };
  }
  // « HP Elite x2, écran tactile 13", Core i7 » : un écran seul n'a pas de processeur.
  return found.key === "ecran" && processors(text).length
    ? "ordinateur"
    : found.key;
}

const brands: [label: string, match: RegExp][] = [
  ...[
    "HP",
    "Dell",
    "Lenovo",
    "Acer",
    "Asus",
    "Samsung",
    "Sony",
    "Fujitsu",
    "MSI",
    "Microsoft",
    "Logitech",
    "Canon",
    "Epson",
    "Brother",
    "Lexmark",
    "Xerox",
    "Ricoh",
    "Tecno",
    "Infinix",
    "Itel",
    "Huawei",
    "Xiaomi",
    "Nokia",
    "TP-Link",
    "D-Link",
    "Cisco",
    "Kingston",
    "SanDisk",
    "Seagate",
  ].map((label): [string, RegExp] => [
    label,
    new RegExp(`\\b${label.toLowerCase()}\\b`),
  ]),
  // Collées au mot précédent dans certaines désignations (« PortableTOSHIBA »).
  ["Toshiba", /toshiba/],
  ["Gigabyte", /gigabyte/],
  ["Gateway", /\bgateway\b/],
  ["Apple", /\bapple\b|macbook|\bimac\b|\bipad\b|\biphone/],
  ["HP", /hewlett.packard/],
];

const all = (text: string, pattern: RegExp) => [
  ...text.matchAll(new RegExp(pattern, "g")),
];
/** Deux valeurs différentes dans une même fiche : on ne tranche pas. */
const single = (values: string[]) => {
  const distinct = [...new Set(values)];
  return distinct.length === 1 ? distinct : undefined;
};
const labelled = (text: string, table: [string, RegExp][]) =>
  table.filter(([, match]) => match.test(text)).map(([label]) => label);

const size = String.raw`(\d{1,4})\s*(go|gb|to|tb|mo|mb)\b`;
const ramWord = String.raw`(?:ram|(?:lp)?ddr\d?|memoire(?: vive)?(?: ram)?)`;
const diskWord = String.raw`(?:ssd|hdd|dis(?:que|k)(?: dure?)?|stockage|emmc)`;
const between = String.raw`\s*(?:interne\s*)?(?:de |:)?\s*`;
const capacities = (
  text: string,
  word: string,
  accepts: (mega: number) => boolean,
) =>
  [
    ...all(text, new RegExp(`\\b${word}${between}${size}`)),
    ...all(text, new RegExp(`${size}\\s*\\(?(?:de )?${word}\\b`)),
  ].flatMap(([, amount, rawUnit]) => {
    const unit = rawUnit.replace("b", "o");
    const mega =
      Number(amount) * (unit === "to" ? 1e6 : unit === "go" ? 1e3 : 1);
    if (!accepts(mega)) return [];
    // 2048 Mo et 2 Go, 1000 Go et 1 To sont les mêmes capacités.
    if (unit === "go" && [1000, 1024].includes(Number(amount))) return ["1 To"];
    return unit === "mo" && Number(amount) % 1024 === 0
      ? [`${Number(amount) / 1024} Go`]
      : [`${amount} ${unit[0].toUpperCase()}${unit[1]}`];
  });

function processors(text: string) {
  return [
    ...all(text, /\b(?:core\s*)?i([3579])\b/).map((m) => `Core i${m[1]}`),
    ...all(text, /\bcore ultra\s*([579])\b/).map((m) => `Core Ultra ${m[1]}`),
    ...all(
      text,
      /\b(?:apple|puce|macbook (?:air|pro)(?: \d{2})?) m([1-9])\b/,
    ).map((m) => `Apple M${m[1]}`),
    ...all(text, /\bryzen\s*([3579])\b/).map((m) => `Ryzen ${m[1]}`),
    ...all(text, /\bcore\s*2\s*duo\b|\bcore2duo\b/).map(() => "Core 2 Duo"),
    ...all(text, /\b(pentium|celeron|xeon|atom)\b/).map(
      (m) => m[1][0].toUpperCase() + m[1].slice(1),
    ),
  ];
}
function included(text: string) {
  const zones = [
    ...all(
      text,
      /(?:\bavec\b|\+|\binclus\w*|\bfourni(?:e|s|es)?\b|\blivre(?:e|s|es)? avec\b|\baccessoires?\b)[^.\n;]{0,80}/,
    ),
    ...all(text, /[\w-]+ (?:inclus|fourni|offert)\w*/),
  ].map((m) => m[0].replace(/\bsans [\w-]+/g, ""));
  return labelled(zones.join("\n"), accessoryTable);
}

const verifiedKeys: Record<string, FacetKey> = {
  brand: "marque",
  processor: "processeur",
  ram: "ram",
  storage: "stockage",
  technology: "technologie",
  color: "couleur",
  paper_size: "papier",
};
export type PublicSheet = {
  name: string;
  description?: string | null;
  brand?: { name: string } | null;
  /** Valeurs contrôlées : elles priment sur le texte. */
  verified?: { key: string; value: string; unit: string | null }[];
};

export function facetsOf(sheet: PublicSheet): Facets {
  const text = fold(`${sheet.name}\n${sheet.description ?? ""}`);
  const read: Partial<Record<FacetKey, () => string[] | undefined>> = {
    format: () =>
      single(
        labelled(text, [
          ["Portable", /\bportables?|laptop|notebook|macbook/],
          [
            "Bureau",
            /(?:ordinateurs?|\bpc) (?:fixes?|(?:de )?bureau)\b|unites? centrales?|\bimac\b|\bdesktop\b|stations? de travail/,
          ],
        ]),
      ),
    marque: () =>
      sheet.brand ? [sheet.brand.name] : single(labelled(text, brands)),
    processeur: () => single(processors(text)),
    ram: () => single(capacities(text, ramWord, (m) => m <= 128e3)),
    stockage: () =>
      // Disque et SSD ensemble : une seule capacité serait trompeuse.
      (/tr\/min|\bhdd\b|dis(?:que|k) dur/.test(text) && /\bssd\b/.test(text)
        ? undefined
        : single(capacities(text, diskWord, (m) => m >= 16e3))) ??
      // « Clé USB 64 Go » : la seule capacité écrite est celle du support.
      (familyOf(sheet.name) === "stockage"
        ? single(
            all(text, new RegExp(size)).map(
              ([, n, u]) =>
                `${n} ${u[0].toUpperCase()}${u[1].replace("b", "o")}`,
            ),
          )
        : undefined),
    ecran: () =>
      single(
        all(text, /\b(\d{1,2}(?:[.,]\d{1,2})?)\s*(?:pouces?\b|''|"|”)/).map(
          (m) => `${m[1].replace(/[.,]0+$/, "").replace(".", ",")} pouces`,
        ),
      ),
    technologie: () =>
      single(
        labelled(text, [
          ["Laser", /\blaser(?:jet)?\b/],
          ["Jet d’encre", /jet d.encre|\bdeskjet\b/],
          ["Thermique", /thermique/],
        ]),
      ),
    couleur: () =>
      single(
        labelled(text, [
          ["Couleur", /\bcouleurs?\b/],
          ["Monochrome", /monochrome|noir et blanc/],
        ]),
      ),
    papier: () => single(all(text, /\ba([345])\b/).map((m) => `A${m[1]}`)),
    accessoires: () => included(text),
  };
  const verified = new Map(
    (sheet.verified ?? []).map((v) => [
      verifiedKeys[v.key],
      v.unit ? `${v.value} ${v.unit}` : v.value,
    ]),
  );
  const facets: Facets = {};
  for (const key of getFamily(familyOf(sheet.name)).facets) {
    const checked = verified.get(key);
    const values = checked ? [checked] : read[key]?.();
    if (values?.length) facets[key] = values;
  }
  return facets;
}

const magnitude = (label: string) => {
  const n = parseFloat(label.replace(",", "."));
  return Number.isNaN(n)
    ? null
    : n * (/ To$/.test(label) ? 1e6 : / Go$/.test(label) ? 1e3 : 1);
};
export type FacetChoice = {
  key: FacetKey;
  options: { value: string; count: number }[];
};
export type FacetFilter = Partial<Record<FacetKey, string>>;
const matches = (facets: Facets, filter: FacetFilter, except?: FacetKey) =>
  Object.entries(filter).every(
    ([key, value]) =>
      key === except || facets[key as FacetKey]?.includes(value),
  );
export const applyFacets = <T extends { facets: Facets }>(
  items: T[],
  filter: FacetFilter,
) => items.filter((item) => matches(item.facets, filter));

/** Choix utiles seulement : une caractéristique qui ne départage rien est omise. */
export function facetChoices(
  family: FamilyKey,
  items: { facets: Facets }[],
  filter: FacetFilter,
): FacetChoice[] {
  return getFamily(family).facets.flatMap((key) => {
    const pool = items.filter((i) => matches(i.facets, filter, key));
    const counts = new Map<string, number>();
    for (const value of pool.flatMap((i) => i.facets[key] ?? []))
      counts.set(value, (counts.get(value) ?? 0) + 1);
    const useful =
      filter[key] !== undefined ||
      [...counts.values()].some((count) => count < pool.length);
    if (!useful) return [];
    const options = [...counts]
      .map(([value, count]) => ({ value, count }))
      .sort(
        (a, b) =>
          (magnitude(a.value) ?? 0) - (magnitude(b.value) ?? 0) ||
          a.value.localeCompare(b.value, "fr"),
      );
    return [{ key, options }];
  });
}

const specStart =
  /[\s,(]+(?:[ée]crans?|bios|processeurs?|intel|amd|core|cor i\d|pentium|celeron|windows|r[ée]solution|web ?cam|m[ée]moire|ram|\d+ ?(?:go|gb|to)\b|\d+(?:[.,]\d+)? ?(?:"|pouces)).*$/is;
/** Titre court : les désignations importées enchaînent toute la fiche technique. */
export function displayName(name: string) {
  const clean = name
    .replace(/^\d+\.\s+/, "")
    .replace(/mod[èe]le du syst[èe]me/i, "")
    .replace(/(portable)(?=[A-Z])/i, "$1 ")
    .replace(/\s*:\s*/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b(\w+) \1\b/i, "$1")
    .trim();
  if (clean.length <= 60) return clean;
  const short = clean.replace(specStart, "").replace(/[\s,;:(–-]+$/, "");
  // Trop court pour identifier quoi que ce soit : on garde le début.
  const title = short.length >= 8 ? short : clean;
  return title.length <= 80
    ? title
    : title.slice(0, 80).replace(/\s+\S*$/, "") + "…";
}
/** Caractéristiques à afficher, dans l'ordre de la famille. */
export const describeFacets = (facets: Facets) =>
  (Object.keys(facets) as FacetKey[]).map((key) => ({
    key,
    label: facetLabels[key],
    value: facets[key]!.join(", "),
  }));
