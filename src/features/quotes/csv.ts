import {
  CsvAnalysisError,
  csvHeaderKey,
  csvNormalize,
  readCsvTable,
} from "@/features/imports/analyze";

/**
 * Extraction déterministe des lignes d'un devis CSV. Rien n'est enregistré :
 * le résultat préremplit un brouillon que l'acheteur vérifie et associe.
 */
export const MAX_QUOTE_LINES = 200;
const columns = {
  label: ["designation", "libelle", "article", "produit", "description"],
  quantity: ["quantite", "qte", "qty"],
  unit: ["unite", "u"],
  packSize: ["conditionnement", "colisage", "pack"],
  unitNet: ["prix unitaire ht", "pu ht", "prix ht", "prix unitaire"],
  taxRate: ["tva", "taux tva", "taxe"],
} as const;
type Column = keyof typeof columns;

export interface ExtractedLine {
  rowNumber: number;
  label: string;
  quantity: number;
  unit: string;
  packSize: number;
  unitNet: string | null;
  taxRate: string | null;
  needClientId: string | null;
}

const amount = (raw: string) => {
  const v = raw.replace(/[\s  ]/g, "").replace(",", ".");
  return /^\d{1,12}(\.\d{1,6})?$/.test(v) ? v : null;
};
const rate = (raw: string) => {
  const v = raw.replace(/[\s  %]/g, "").replace(",", ".");
  if (!/^\d{1,3}(\.\d{1,6})?$/.test(v)) return null;
  const n = Number(v) > 1 ? Number(v) / 100 : Number(v);
  return n <= 1 ? String(Number(n.toFixed(6))) : null;
};
const fold = (s: string) =>
  csvHeaderKey(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

export function extractQuoteCsv(
  buffer: Buffer,
  fileName: string,
  needs: { clientId: string; label: string }[] = [],
) {
  const { headers, records } = readCsvTable(buffer, fileName, MAX_QUOTE_LINES);
  const keys = headers.map((h) => fold(h));
  const index = (c: Column) =>
    keys.findIndex((k) => (columns[c] as readonly string[]).includes(k));
  const at = Object.fromEntries(
    (Object.keys(columns) as Column[]).map((c) => [c, index(c)]),
  ) as Record<Column, number>;
  if (at.label < 0 || at.quantity < 0)
    throw new CsvAnalysisError(
      "Colonnes « désignation » et « quantité » requises pour extraire les lignes.",
    );
  const byLabel = new Map(needs.map((n) => [fold(n.label), n.clientId]));
  const lines: ExtractedLine[] = [];
  const issues: { rowNumber: number; message: string }[] = [];
  records.slice(1).forEach((cells, i) => {
    const rowNumber = i + 2;
    const cell = (c: Column) =>
      at[c] < 0 ? "" : csvNormalize(cells[at[c]] ?? "");
    const label = cell("label").slice(0, 200);
    const quantity = Number(cell("quantity").replace(/\s/g, ""));
    const pack = cell("packSize") ? Number(cell("packSize")) : 1;
    const unitNet = cell("unitNet") ? amount(cell("unitNet")) : null;
    const taxRate = cell("taxRate") ? rate(cell("taxRate")) : null;
    const problems: string[] = [];
    if (!label) problems.push("désignation vide");
    if (!Number.isInteger(quantity) || quantity < 1)
      problems.push("quantité invalide");
    if (!Number.isInteger(pack) || pack < 1)
      problems.push("conditionnement invalide");
    if (cell("unitNet") && unitNet === null) problems.push("prix invalide");
    if (cell("taxRate") && taxRate === null) problems.push("TVA invalide");
    if (problems.length) {
      issues.push({ rowNumber, message: problems.join(", ") });
      return;
    }
    lines.push({
      rowNumber,
      label,
      quantity,
      unit: cell("unit") || "unité",
      packSize: pack,
      unitNet,
      taxRate,
      // Suggestion seulement : désignation identique à un besoin.
      needClientId: byLabel.get(fold(label)) ?? null,
    });
  });
  return { lines, issues };
}

/** Cellule CSV sûre : neutralise les formules (=, +, -, @, tabulation, CR). */
export function csvCell(value: unknown) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
export const csvRow = (values: unknown[]) => values.map(csvCell).join(";");
