import { parse } from "csv-parse/sync";
import { randomUUID } from "node:crypto";
import {
  productTypeLabels,
  productTypes,
  type ProductType,
} from "./definitions";
import {
  requestItemSchema,
  MAX_REQUEST_ITEMS,
  type RequestItemInput,
} from "./schema";
import { ImportValidationError } from "@/features/imports/errors";
export const MAX_NEEDS_CSV_BYTES = 256 * 1024;
export type CsvNeedsPreview = {
  rows: { row: number; item: RequestItemInput | null; errors: string[] }[];
  validCount: number;
  invalidCount: number;
};
const key = (s: string) =>
  s
    .trim()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
export function previewNeedsCsv(bytes: Uint8Array): CsvNeedsPreview {
  if (!bytes.length || bytes.length > MAX_NEEDS_CSV_BYTES)
    throw new ImportValidationError(
      "Le CSV doit contenir entre 1 octet et 256 Kio",
    );
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new ImportValidationError("Enregistrez le CSV en UTF-8");
  }
  const headers = [
    "designation",
    "quantite",
    "unite",
    "conditionnement",
    "type",
  ];
  let records: string[][];
  try {
    const first = text.split(/\r?\n/, 1)[0];
    records = parse(text, {
      bom: true,
      delimiter: first.includes(";") ? ";" : ",",
      skip_empty_lines: true,
      max_record_size: 8192,
      trim: true,
    });
  } catch {
    throw new ImportValidationError(
      "CSV malformé : vérifiez les colonnes, guillemets et la taille des cellules",
    );
  }
  const names = records.shift()?.map(key) ?? [];
  if (
    names.length !== headers.length ||
    new Set(names).size !== headers.length ||
    headers.some((h) => !names.includes(h))
  )
    throw new ImportValidationError(
      "Colonnes requises : designation, quantite, unite, conditionnement, type",
    );
  if (!records.length || records.length > MAX_REQUEST_ITEMS)
    throw new ImportValidationError(
      "Le CSV doit contenir entre 1 et 100 lignes de besoins",
    );
  const rows = records.map((cells, i) => {
    const source = Object.fromEntries(names.map((name, n) => [name, cells[n]]));
    const type = productTypes.find(
      (t) =>
        key(t) === key(source.type) ||
        key(productTypeLabels[t]) === key(source.type),
    ) as ProductType | undefined;
    const quantity = /^\d+$/.test(source.quantite)
      ? Number(source.quantite)
      : NaN;
    const packSize = /^\d+$/.test(source.conditionnement)
      ? Number(source.conditionnement)
      : NaN;
    const parsed = requestItemSchema.safeParse({
      clientId: randomUUID(),
      label: source.designation,
      productType: type,
      categoryId: null,
      variantId: null,
      quantity,
      unit: source.unite,
      packSize,
      budget: null,
      neededBy: null,
      notes: "",
      requirements: [],
    });
    return {
      row: i + 2,
      item: parsed.success ? parsed.data : null,
      errors: parsed.success
        ? []
        : parsed.error.issues.map(
            (issue) => `${issue.path.join(".")} : ${issue.message}`,
          ),
    };
  });
  return {
    rows,
    validCount: rows.filter((r) => r.item).length,
    invalidCount: rows.filter((r) => !r.item).length,
  };
}
