import type {
  ComparisonResult,
  NeedInput,
  QuoteInput,
} from "@/features/quotes/compare";
import type {
  ReferenceBenchmark,
  ReferencePrice,
} from "@/features/quotes/reference";
export type Workspace = {
  request: {
    id: string;
    title: string;
    revision: number;
    versionRevision: number;
  };
  needs: NeedInput[];
  quotes: (QuoteInput & {
    revision: number;
    conditions: string;
    source: "MANUAL" | "CSV";
    document: { id: string; fileName: string; kind: string } | null;
  })[];
  documents: {
    id: string;
    fileName: string;
    kind: string;
    size: number;
    createdAt: string;
  }[];
  comparison: ComparisonResult;
  references: ReferencePrice[];
  benchmarks: ReferenceBenchmark[];
  dossiers: {
    id: string;
    number: number;
    createdAt: string;
    validatedAt: string | null;
    selectedTotal: string | null;
    currency: string;
    requestRevision: number;
    ownCapture: boolean;
  }[];
  can: { write: boolean; validate: boolean; export: boolean };
};
export const money = (v: string | null, currency = "XOF") =>
  v === null
    ? "inconnu"
    : `${Number(v).toLocaleString("fr-FR")} ${currency === "XOF" ? "FCFA" : currency}`;
export const coverageLabel: Record<string, string> = {
  COMPLETE: "Complet",
  PARTIAL: "Partiel",
  EXCESS: "Quantité supérieure",
  MISSING: "Non chiffré",
  UNIT: "Unité différente",
};
export const positionLabel: Record<ReferenceBenchmark["position"], string> = {
  BELOW: "sous le minimum",
  WITHIN: "dans la fourchette",
  ABOVE: "au-dessus du maximum",
};
