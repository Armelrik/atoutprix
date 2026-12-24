import type { CellValue } from "read-excel-file";
import {
  DELIVERY_SHEET,
  PRODUCT_SHEET,
  supplierOfferRows,
  type SheetCell,
} from "@/features/commerce/supplier-workbook";
type Cell = CellValue | Date | null;
export function toCsv(rows: Cell[][]) {
  if (
    rows.length < 2 ||
    rows.length > 10001 ||
    rows.some((row) => row.length !== rows[0].length) ||
    !rows[0].length ||
    rows[0].length > 100
  )
    throw Error(
      "Prévoyez une ligne d’en-têtes, 1 à 10 000 lignes de données et au maximum 100 colonnes.",
    );
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const value =
            cell instanceof Date
              ? cell.toISOString().slice(0, 10)
              : typeof cell === "boolean"
                ? cell
                  ? "oui"
                  : "non"
                : String(cell ?? "");
          return '"' + value.replaceAll('"', '""') + '"';
        })
        .join(";"),
    )
    .join("\n");
}
export async function importFile(file: File) {
  if (!/\.xlsx$/i.test(file.name)) return file;
  if (file.size > 5 * 1024 * 1024) throw Error("Le classeur dépasse 5 Mo.");
  const { default: read } = await import("read-excel-file");
  const rows = await read(file, { sheet: 1 }).catch(() => {
    throw Error(
      "Classeur illisible. Vérifiez le format XLSX et la première feuille.",
    );
  });
  return new File([toCsv(rows)], file.name.replace(/\.xlsx$/i, ".csv"), {
    type: "text/csv",
  });
}

/** Offres : accepte aussi le classeur rempli par un fournisseur (deux onglets). */
export async function importOffers(file: File) {
  if (!/\.xlsx$/i.test(file.name) || file.size > 5 * 1024 * 1024)
    return importFile(file);
  const { default: read, readSheetNames } = await import("read-excel-file");
  const sheets = await readSheetNames(file).catch(() => [] as string[]);
  if (!sheets.includes(PRODUCT_SHEET) || !sheets.includes(DELIVERY_SHEET))
    return importFile(file);
  const [products, delivery] = await Promise.all(
    [PRODUCT_SHEET, DELIVERY_SHEET].map((sheet) => read(file, { sheet })),
  );
  const rows = supplierOfferRows(
    products as SheetCell[][],
    delivery as SheetCell[][],
  );
  return new File([toCsv(rows)], file.name.replace(/\.xlsx$/i, ".csv"), {
    type: "text/csv",
  });
}
