import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 10_000;
export const MAPPING_VERSION = "csv-preview-v1";
const normalize = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/g, " ");
const headerKey = (s: string) =>
  normalize(s)
    .toLocaleLowerCase("fr")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
export type MappingTarget =
  | "products.name"
  | "product_identifiers.value"
  | "product_variants.unit"
  | "organizations.legalName"
  | "cities.name"
  | "supplier_offer_prices.unitNet"
  | "import_rows.normalized"
  | "supplier_offer_prices.currency"
  | "supplier_offer_prices.taxRate"
  | "supplier_inventory.onHand"
  | "supplier_offer_prices.minQuantity";
const aliases: [MappingTarget, string[]][] = [
  ["products.name", ["designation", "produit", "nom produit", "libelle"]],
  ["product_identifiers.value", ["reference", "sku", "ean", "gtin"]],
  ["product_variants.unit", ["unite", "conditionnement"]],
  ["organizations.legalName", ["fournisseur", "nom fournisseur"]],
  ["cities.name", ["ville", "localite"]],
  ["supplier_offer_prices.unitNet", ["prix ht", "prix unitaire ht"]],
  ["import_rows.normalized", ["prix ttc", "prix unitaire ttc"]],
  ["supplier_offer_prices.currency", ["devise", "currency"]],
  ["supplier_offer_prices.taxRate", ["taux taxe", "tva"]],
  ["supplier_inventory.onHand", ["stock", "quantite disponible"]],
  [
    "supplier_offer_prices.minQuantity",
    ["quantite minimum", "quantite minimale"],
  ],
];
export interface ImportPreviewRow {
  rowNumber: number;
  raw: Record<string, string>;
  normalized: Record<string, string>;
  fingerprint: string;
  status: "VALID" | "DUPLICATE" | "REVIEW" | "REJECTED";
  issues: string[];
}
export interface CsvAnalysis {
  fileName: string;
  sha256: string;
  encoding: string;
  encodingNeedsReview: boolean;
  delimiter: string;
  headers: string[];
  mapping: {
    column: string;
    target: MappingTarget | null;
    needsApproval: true;
  }[];
  columns: {
    name: string;
    missing: number;
    distinct: number;
    observedType: string;
  }[];
  rowCount: number;
  duplicateCount: number;
  similarProducts: { rows: number[] }[];
  warnings: string[];
  rows: ImportPreviewRow[];
}
export class CsvAnalysisError extends Error {}
function decode(buffer: Buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe)
    return {
      text: new TextDecoder("utf-16le", { fatal: true }).decode(buffer),
      encoding: "UTF-16LE avec BOM",
      review: false,
    };
  if (buffer[0] === 0xfe && buffer[1] === 0xff)
    return {
      text: new TextDecoder("utf-16be", { fatal: true }).decode(buffer),
      encoding: "UTF-16BE avec BOM",
      review: false,
    };
  try {
    return {
      text: new TextDecoder("utf-8", { fatal: true }).decode(buffer),
      encoding: "UTF-8",
      review: false,
    };
  } catch {
    return {
      text: new TextDecoder("windows-1252", { fatal: true }).decode(buffer),
      encoding: "Windows-1252 candidat",
      review: true,
    };
  }
}
/**
 * Lecture sûre d'un CSV (taille, signature, encodage, séparateur, en-têtes),
 * partagée par la prévisualisation catalogue et l'import des offres.
 */
export function readCsvTable(
  buffer: Buffer,
  fileName: string,
  maxRows = MAX_ROWS,
) {
  if (!buffer.length || buffer.length > MAX_FILE_BYTES)
    throw new CsvAnalysisError(
      "Le fichier doit contenir entre 1 octet et 5 Mo.",
    );
  if (
    !/\.csv$/i.test(fileName) ||
    buffer
      .subarray(0, 8)
      .equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) ||
    buffer.subarray(0, 2).toString() === "PK"
  )
    throw new CsvAnalysisError(
      "Un véritable fichier CSV est attendu. Les classeurs XLS nécessitent leur analyse dédiée.",
    );
  let decoded: ReturnType<typeof decode>;
  try {
    decoded = decode(buffer);
  } catch {
    throw new CsvAnalysisError(
      "Encodage illisible : conversion explicite nécessaire.",
    );
  }
  if (decoded.text.includes("\u0000"))
    throw new CsvAnalysisError(
      "Le fichier contient des octets nuls ou un encodage non pris en charge.",
    );
  const candidates: { delimiter: string; rows: string[][]; width: number }[] =
    [];
  for (const delimiter of [";", ",", "\t", "|"]) {
    try {
      const records = parse(decoded.text, {
        delimiter,
        bom: true,
        skip_empty_lines: true,
        max_record_size: 100_000,
        to: maxRows + 2,
      }) as string[][];
      if (
        records.length > 1 &&
        records[0].length > 1 &&
        records[0].length <= 100
      )
        candidates.push({ delimiter, rows: records, width: records[0].length });
    } catch {
      /* Un séparateur non compatible est écarté, sans modifier les cellules. */
    }
  }
  if (candidates.length !== 1)
    throw new CsvAnalysisError(
      "Séparateur ambigu, en-tête seul ou structure irrégulière. Confirmez le format avant import.",
    );
  const { delimiter, rows: records } = candidates[0];
  if (records.length - 1 > maxRows)
    throw new CsvAnalysisError(
      `Limite de ${maxRows.toLocaleString("fr-FR")} lignes dépassée. Scindez le fichier.`,
    );
  const headers = records[0].map(normalize);
  if (
    headers.some((h) => !h) ||
    new Set(headers.map(headerKey)).size !== headers.length
  )
    throw new CsvAnalysisError(
      "Les en-têtes doivent être non vides et uniques après normalisation.",
    );
  if (
    headers.some((h) => ["__proto__", "constructor", "prototype"].includes(h))
  )
    throw new CsvAnalysisError("En-tête réservé non autorisé.");
  return { decoded, delimiter, headers, records };
}
export { headerKey as csvHeaderKey, normalize as csvNormalize };
export function analyzeCsv(buffer: Buffer, fileName: string): CsvAnalysis {
  const { decoded, delimiter, headers, records } = readCsvTable(
    buffer,
    fileName,
  );
  const mapping = headers.map((column) => ({
    column,
    target:
      aliases.find(([, names]) => names.includes(headerKey(column)))?.[0] ??
      null,
    needsApproval: true as const,
  }));
  const warnings = [
    "Mapping proposé uniquement : validation administrative obligatoire.",
    "Aucune donnée fournisseur ni offre n’est créée par cette prévisualisation.",
    "Les prix TTC restent en staging ; leur conversion en HT exige un taux fiscal validé.",
    "Devise métier : XOF ; une devise absente dans la source nécessite une confirmation explicite.",
  ];
  if (decoded.review)
    warnings.push(
      "Encodage Windows-1252 proposé : confirmer les accents avant validation.",
    );
  const seen = new Set<string>();
  const nameColumn = mapping.find((m) => m.target === "products.name")?.column;
  const productNames = new Map<string, number[]>();
  const rows: ImportPreviewRow[] = records.slice(1).map((cells, index) => {
    const raw = Object.fromEntries(headers.map((h, i) => [h, cells[i]]));
    const normalized = Object.fromEntries(
      headers.map((h) => [h, normalize(raw[h])]),
    );
    const fingerprint = createHash("sha256")
      .update(JSON.stringify(headers.map((h) => [h, normalized[h]])))
      .digest("hex");
    const issues: string[] = [];
    const duplicate = seen.has(fingerprint);
    seen.add(fingerprint);
    if (duplicate)
      issues.push("Doublon exact après normalisation dans ce fichier.");
    if (!nameColumn || !normalized[nameColumn])
      issues.push("Désignation produit absente ou colonne non reconnue.");
    if (nameColumn && normalized[nameColumn]) {
      const key = headerKey(normalized[nameColumn]);
      productNames.set(key, [...(productNames.get(key) ?? []), index + 2]);
    }
    // Les nombres ambigus et la fiscalité ne sont jamais interprétés implicitement.
    for (const m of mapping) {
      const value = normalized[m.column];
      if (
        m.target?.includes("unitNet") ||
        m.target === "import_rows.normalized" ||
        m.target?.includes("taxRate") ||
        m.target?.includes("onHand") ||
        m.target?.includes("minQuantity")
      ) {
        if (value && !/^\d+(?:[.,]\d+)?$/.test(value))
          issues.push(`Format numérique à vérifier : ${m.column}.`);
      }
    }
    return {
      rowNumber: index + 2,
      raw,
      normalized,
      fingerprint,
      status: duplicate ? "DUPLICATE" : "REVIEW",
      issues,
    };
  });
  return {
    fileName: fileName.replace(/[\\/]/g, "_").slice(0, 200),
    sha256: createHash("sha256").update(buffer).digest("hex"),
    encoding: decoded.encoding,
    encodingNeedsReview: decoded.review,
    delimiter,
    headers,
    mapping,
    columns: headers.map((name) => {
      const values = rows.map((r) => r.normalized[name]).filter(Boolean);
      return {
        name,
        missing: rows.length - values.length,
        distinct: new Set(values).size,
        observedType:
          values.length && values.every((v) => /^\d+(?:[.,]\d+)?$/.test(v))
            ? "nombre candidat (locale à confirmer)"
            : "texte",
      };
    }),
    rowCount: rows.length,
    duplicateCount: rows.filter((r) => r.status === "DUPLICATE").length,
    similarProducts: [...productNames.values()]
      .filter((v) => v.length > 1)
      .map((rows) => ({ rows })),
    warnings,
    rows,
  };
}
