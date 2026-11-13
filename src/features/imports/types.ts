import type {
  CatalogData,
  CatalogMapping,
  RowResolution,
} from "./catalog-schema";
export interface ImportPreview {
  id: string;
  fileName: string;
  status: "PREVIEW" | "READY" | "REJECTED" | "APPLIED";
  revision: number;
  catalogMapping: CatalogMapping | null;
  analysis: {
    rowCount: number;
    duplicateCount: number;
    encoding: string;
    headers: string[];
    warnings: string[];
  };
  mapping: { column: string; target: string | null }[];
  result: { created: number; matched: number; skipped: number } | null;
  page: number;
  pageSize: number;
  totalRows: number;
  resolvedRows: number;
  rows: {
    id: string;
    rowNumber: number;
    normalized: Record<string, string>;
    status: string;
    issues: string[];
    resolution: RowResolution | null;
    catalog: { data: CatalogData | null; issues: string[] } | null;
  }[];
}
export interface CatalogCandidate {
  id: string;
  label: string;
  unit: string;
  packSize: number;
  product: { name: string; brand: { name: string } | null };
  identifiers: { kind: string; scope: string; value: string }[];
}
