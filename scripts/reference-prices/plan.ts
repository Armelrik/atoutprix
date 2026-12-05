import { createHash } from "node:crypto";
import { parse } from "csv-parse/sync";
import Decimal from "decimal.js";

/**
 * Prix de référence INSTAT 2021 (bulletins « Prix de vente au détail », TTC).
 *
 * Données historiques et non validées : chargées sous un tag unique pour
 * pouvoir être archivées en bloc. Jamais utilisées comme prix actuel, ni
 * dans le comparateur public, ni pour fabriquer une offre fournisseur.
 */
export const REFERENCE_TAG = "ATP-REF-INSTAT-2021-V1";
export const REFERENCE_YEAR = 2021;
export const REFERENCE_CURRENCY = "XOF";

// Même correspondance explicite que scripts/import-xls-cities.ts.
export const CITY_CODES: Record<string, string> = {
  Bko: "BAMAKO",
  Bougouni: "BOUGOUNI",
  Dioila: "DIOILA",
  Gao: "GAO",
  Kayes: "KAYES",
  Kidal: "KIDAL",
  Koulikoro: "KOULIKORO",
  Koutiala: "KOUTIALA",
  Menaka: "MENAKA",
  Mopti: "MOPTI",
  Nioro: "NIORO",
  Segou: "SEGOU",
  Sikasso: "SIKASSO",
  Taoudeni: "TAOUDENI",
  Tombouctou: "TOMBOUCTOU",
};

export interface SourceRow {
  designation: string;
  unite: string;
  categorie_source: string;
  contexte_source: string;
  code_groupe_source: string;
  code_article_source: string;
  minimum_historique: string;
  moyenne_historique: string;
  maximum_historique: string;
  entete_prix_source: string;
  fichier_source: string;
  sha256_source: string;
  onglet_source: string;
  ligne_source: string;
  alertes: string;
}

export interface ReferenceDocument {
  id: string;
  name: string;
  sha256: string;
  year: number;
  cityCode: string;
}
export interface ReferenceEntry {
  id: string;
  documentId: string;
  sha256: string;
  sheet: string;
  rowNumber: number;
  groupCodeRaw: string | null;
  itemCodeRaw: string | null;
  designationRaw: string;
  unitRaw: string | null;
  context: {
    tag: string;
    category: string;
    context: string;
    alerts: string[];
  };
}
export interface ReferenceObservation {
  id: string;
  entryId: string;
  cityCode: string;
  minimum: string;
  mean: string;
  maximum: string;
}
export interface ReferencePlan {
  tag: string;
  year: number;
  currency: string;
  documents: ReferenceDocument[];
  entries: ReferenceEntry[];
  observations: ReferenceObservation[];
  skipped: { row: string; reason: string }[];
  alerts: Record<string, number>;
}

export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/** UUID déterministe (format v4 valide) : un rechargement réutilise les mêmes lignes. */
export function stableId(...parts: string[]) {
  const h = hash([REFERENCE_TAG, ...parts].join("\u001f"));
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${(
    (parseInt(h[16], 16) & 3) |
    8
  ).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function cityCodeOf(fileName: string) {
  const match = fileName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .match(/^Bulletin Result (\w+?)21(?:-1)?\.xls$/);
  const code = match && CITY_CODES[match[1]];
  if (!code) throw new Error(`Ville source inconnue : ${fileName}`);
  return code;
}

export function parseLot(text: string): SourceRow[] {
  return parse(text, {
    bom: true,
    columns: true,
    skip_empty_lines: true,
    max_record_size: 100_000,
  }) as SourceRow[];
}

const amount = (raw: string) => {
  const v = raw.trim();
  if (!/^\d+(\.\d+)?$/.test(v)) return null;
  return new Decimal(v);
};
const text = (raw: string | undefined) => {
  const v = (raw ?? "").replace(/\s+/g, " ").trim();
  return v || null;
};

/**
 * Construit le plan à partir des lots extraits. `sourceHashes` contient
 * l'empreinte des XLS originaux : un lot dont la provenance ne correspond
 * pas est refusé.
 */
export function buildReferencePlan(
  rows: SourceRow[],
  sourceHashes: Map<string, string>,
): ReferencePlan {
  const documents = new Map<string, ReferenceDocument>();
  const entries: ReferenceEntry[] = [];
  const observations: ReferenceObservation[] = [];
  const skipped: ReferencePlan["skipped"] = [];
  const alerts: Record<string, number> = {};
  const seen = new Set<string>();

  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const sorted = [...rows].sort(
    (a, b) =>
      cmp(a.sha256_source, b.sha256_source) ||
      cmp(a.onglet_source, b.onglet_source) ||
      Number(a.ligne_source) - Number(b.ligne_source),
  );
  for (const row of sorted) {
    const where = `${row.fichier_source}/${row.onglet_source}/${row.ligne_source}`;
    if (sourceHashes.get(row.fichier_source) !== row.sha256_source)
      throw new Error(`Provenance non vérifiée : ${where}`);
    if (!new RegExp(`\\b${REFERENCE_YEAR}\\b`).test(row.entete_prix_source))
      throw new Error(
        `Année ${REFERENCE_YEAR} absente de l'en-tête : ${where}`,
      );
    const rowNumber = Number(row.ligne_source);
    if (!Number.isInteger(rowNumber) || rowNumber < 1)
      throw new Error(`Ligne source invalide : ${where}`);
    const key = `${row.sha256_source}|${row.onglet_source}|${rowNumber}`;
    if (seen.has(key)) throw new Error(`Ligne source en double : ${where}`);
    seen.add(key);
    const designation = text(row.designation);
    if (!designation) {
      skipped.push({ row: where, reason: "désignation vide" });
      continue;
    }

    let document = documents.get(row.sha256_source);
    if (!document) {
      document = {
        id: stableId("document", row.sha256_source),
        name: row.fichier_source,
        sha256: row.sha256_source,
        year: REFERENCE_YEAR,
        cityCode: cityCodeOf(row.fichier_source),
      };
      documents.set(row.sha256_source, document);
    }
    const rowAlerts = row.alertes.split("|").filter(Boolean);
    for (const a of rowAlerts) alerts[a] = (alerts[a] ?? 0) + 1;
    const entry: ReferenceEntry = {
      id: stableId("entry", key),
      documentId: document.id,
      sha256: row.sha256_source,
      sheet: row.onglet_source,
      rowNumber,
      groupCodeRaw: text(row.code_groupe_source),
      itemCodeRaw: text(row.code_article_source),
      designationRaw: designation,
      unitRaw: text(row.unite),
      context: {
        tag: REFERENCE_TAG,
        category: text(row.categorie_source) ?? "",
        context: text(row.contexte_source) ?? "",
        alerts: rowAlerts,
      },
    };
    entries.push(entry);

    const [min, mean, max] = [
      row.minimum_historique,
      row.moyenne_historique,
      row.maximum_historique,
    ].map(amount);
    if (!min || !mean || !max) {
      skipped.push({ row: where, reason: "prix absent ou non numérique" });
      continue;
    }
    observations.push({
      id: stableId("observation", key),
      entryId: entry.id,
      cityCode: document.cityCode,
      minimum: min.toFixed(),
      mean: mean.toFixed(),
      maximum: max.toFixed(),
    });
  }
  return {
    tag: REFERENCE_TAG,
    year: REFERENCE_YEAR,
    currency: REFERENCE_CURRENCY,
    documents: [...documents.values()],
    entries,
    observations,
    skipped,
    alerts,
  };
}

/** Empreinte du plan, stable entre deux exécutions sur les mêmes sources. */
export function planHash(plan: ReferencePlan) {
  return hash(
    JSON.stringify({
      tag: plan.tag,
      documents: plan.documents,
      entries: plan.entries,
      observations: plan.observations,
    }),
  );
}
