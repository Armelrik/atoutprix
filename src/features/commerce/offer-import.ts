import { createHash } from "node:crypto";
import {
  CsvAnalysisError,
  csvHeaderKey,
  csvNormalize,
  readCsvTable,
} from "@/features/imports/analyze";
import { accessoryNames, parseAccessories } from "./accessories";
import { MAX_OFFER_ROWS, OFFER_COLUMNS } from "./offer-import-format";
export * from "./offer-import-format";

/**
 * Import CSV des offres d'un fournisseur : une ligne = une offre (référence
 * fournisseur) desservant une zone d'une ville. Lecture et planification
 * pures ; le service charge les données de référence et écrit le plan.
 *
 * Règles :
 * - rien n'est supprimé implicitement : une offre absente du fichier reste
 *   inchangée ; pour une offre présente, seuls les tarifs des villes et les
 *   règles des zones citées sont remplacés ;
 * - le moindre blocage empêche toute publication (tout ou rien) ;
 * - une offre n'est activée que si le fournisseur est approuvé.
 */
type ColumnKey = (typeof OFFER_COLUMNS)[number]["key"];

const aliases: Record<string, ColumnKey> = {};
for (const c of OFFER_COLUMNS) {
  aliases[c.key] = c.key;
  aliases[c.key.replace(/_/g, " ")] = c.key;
}
Object.assign(aliases, {
  "reference fournisseur": "sku_fournisseur",
  "ref fournisseur": "sku_fournisseur",
  sku: "sku_variante",
  "sku variante": "sku_variante",
  "prix ht": "prix_public_ht",
  "prix public": "prix_public_ht",
  "prix pro": "prix_pro_ht",
  palier: "quantite_palier",
  "taux tva": "tva",
  "frais livraison": "livraison_fixe_ht",
  "accessoires inclus": "accessoires",
  "valide jusqu'au": "valide_jusqu_au",
  "valide jusqu au": "valide_jusqu_au",
} satisfies Record<string, ColumnKey>);

export interface OfferCsvRow {
  rowNumber: number;
  supplierSku: string;
  variantSku: string;
  city: string;
  zone: string;
  onHand: number;
  publicNet: string;
  proNet: string | null;
  tierQuantity: number | null;
  tierNet: string | null;
  taxRate: string;
  fixedNet: string;
  perUnitNet: string;
  minDays: number;
  maxDays: number;
  validUntil: string | null;
  active: boolean;
  /** null : non renseigné, l'offre garde sa liste actuelle. */
  accessories: string[] | null;
}
export interface RowIssue {
  rowNumber: number;
  message: string;
}
export interface ParsedOfferCsv {
  sha256: string;
  encoding: string;
  rows: OfferCsvRow[];
  issues: RowIssue[];
  warnings: string[];
}

const money = (raw: string) => {
  const v = raw.replace(/[\s  ]/g, "").replace(",", ".");
  return /^\d{1,12}(\.\d{1,6})?$/.test(v) ? v.replace(/^0+(?=\d)/, "") : null;
};
const integer = (raw: string, max = 1_000_000_000) => {
  const v = raw.replace(/[\s  ]/g, "");
  if (!/^\d{1,10}$/.test(v)) return null;
  const n = Number(v);
  return n <= max ? n : null;
};
const tax = (raw: string) => {
  const v = raw
    .replace(/[\s  %]/g, "")
    .replace(",", ".")
    .trim();
  if (!/^\d{1,3}(\.\d{1,6})?$/.test(v)) return null;
  // « 18 » ou « 18 % » sont lus comme des pourcentages.
  const n = Number(v) > 1 ? Number(v) / 100 : Number(v);
  return n >= 0 && n <= 1 ? String(Number(n.toFixed(6))) : null;
};
const date = (raw: string) => {
  const m =
    /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw) ??
    /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (!m) return null;
  const [y, mo, d] =
    m[1].length === 4 ? [m[1], m[2], m[3]] : [m[3], m[2], m[1]];
  const iso = `${y}-${mo}-${d}T23:59:59.000Z`;
  const parsed = new Date(iso);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === `${y}-${mo}-${d}`
    ? iso
    : null;
};
const yes = new Set(["oui", "o", "yes", "y", "1", "true", "vrai", "x"]);
const no = new Set(["non", "n", "no", "0", "false", "faux"]);

export function parseOfferCsv(
  buffer: Buffer,
  fileName: string,
): ParsedOfferCsv {
  const { decoded, headers, records } = readCsvTable(
    buffer,
    fileName,
    MAX_OFFER_ROWS,
  );
  const columns = headers.map((h) => aliases[csvHeaderKey(h)] ?? null);
  const missing = OFFER_COLUMNS.filter(
    (c) => c.required && !columns.includes(c.key),
  ).map((c) => c.key);
  if (missing.length)
    throw new CsvAnalysisError(
      `Colonnes obligatoires absentes : ${missing.join(", ")}. Utilisez le modèle fourni.`,
    );
  const warnings: string[] = [];
  const unknown = headers.filter((_, i) => !columns[i]);
  if (unknown.length)
    warnings.push(`Colonnes ignorées : ${unknown.join(", ")}.`);
  if (decoded.review)
    warnings.push(
      "Encodage Windows-1252 supposé : vérifiez les accents des références.",
    );
  const issues: RowIssue[] = [];
  const rows: OfferCsvRow[] = [];
  records.slice(1).forEach((cells, index) => {
    const rowNumber = index + 2;
    const cell = (key: ColumnKey) => {
      const i = columns.indexOf(key);
      return i < 0 ? "" : csvNormalize(cells[i] ?? "");
    };
    const problems: string[] = [];
    const need = (key: ColumnKey, label: string) => {
      const v = cell(key);
      if (!v) problems.push(`${label} manquant.`);
      return v;
    };
    const supplierSku = need("sku_fournisseur", "Référence fournisseur");
    const variantSku = need("sku_variante", "SKU de variante");
    const city = need("ville", "Ville");
    if (supplierSku.length > 160 || variantSku.length > 160)
      problems.push("Référence trop longue (160 caractères au plus).");
    const parse = <T>(
      key: ColumnKey,
      label: string,
      fn: (raw: string) => T | null,
      optional = false,
    ): T | null => {
      const raw = cell(key);
      if (!raw) {
        if (!optional) problems.push(`${label} manquant.`);
        return null;
      }
      const v = fn(raw);
      if (v === null)
        problems.push(`${label} invalide : « ${raw.slice(0, 40)} ».`);
      return v;
    };
    const onHand = parse("stock", "Stock", (r) => integer(r));
    const publicNet = parse("prix_public_ht", "Prix public HT", money);
    const proNet = parse("prix_pro_ht", "Prix pro HT", money, true);
    const tierQuantity = parse(
      "quantite_palier",
      "Seuil de palier",
      (r) => integer(r, 1_000_000),
      true,
    );
    const tierNet = parse("prix_palier_ht", "Prix au palier", money, true);
    const taxRate = cell("tva") ? parse("tva", "TVA", tax) : "0.18";
    const fixedNet = parse("livraison_fixe_ht", "Livraison fixe HT", money);
    const perUnitNet = cell("livraison_unite_ht")
      ? parse("livraison_unite_ht", "Livraison par unité", money)
      : "0";
    const minDays = parse("delai_min", "Délai minimum", (r) => integer(r, 365));
    const maxDays = parse("delai_max", "Délai maximum", (r) => integer(r, 365));
    const validUntil = parse("valide_jusqu_au", "Fin de validité", date, true);
    const accessoriesRaw = cell("accessoires");
    const accessories = accessoriesRaw
      ? parseAccessories(accessoriesRaw)
      : null;
    if (accessoriesRaw && !accessories)
      problems.push(
        `Accessoires non reconnus : « ${accessoriesRaw.slice(0, 60)} ». Valeurs acceptées : ${accessoryNames.join(", ")}, ou « aucun ».`,
      );
    const activeRaw = cell("actif").toLocaleLowerCase("fr");
    if (activeRaw && !yes.has(activeRaw) && !no.has(activeRaw))
      problems.push(
        `Actif invalide : « ${activeRaw.slice(0, 20)} » (oui/non).`,
      );
    if ((tierQuantity === null) !== (tierNet === null) && !problems.length)
      problems.push("Seuil et prix de palier vont ensemble.");
    if (tierQuantity !== null && tierQuantity < 2)
      problems.push("Le seuil de palier doit être d'au moins 2.");
    if (minDays !== null && maxDays !== null && maxDays < minDays)
      problems.push("Délai maximum inférieur au délai minimum.");
    if (publicNet !== null && Number(publicNet) === 0)
      problems.push("Prix public nul : une offre gratuite n'est pas acceptée.");
    if (problems.length) {
      problems.forEach((message) => issues.push({ rowNumber, message }));
      return;
    }
    rows.push({
      rowNumber,
      supplierSku,
      variantSku,
      city,
      zone: cell("zone") || "VILLE",
      onHand: onHand!,
      publicNet: publicNet!,
      proNet,
      tierQuantity,
      tierNet,
      taxRate: taxRate!,
      fixedNet: fixedNet!,
      perUnitNet: perUnitNet!,
      minDays: minDays!,
      maxDays: maxDays!,
      validUntil,
      active: !no.has(activeRaw),
      accessories,
    });
  });
  return {
    sha256: createHash("sha256").update(buffer).digest("hex"),
    encoding: decoded.encoding,
    rows,
    issues,
    warnings,
  };
}

/** Données de référence chargées par le service, dans la même transaction. */
export interface OfferImportContext {
  supplier: {
    id: string;
    legalName: string;
    countryCode: string;
    status: "PENDING" | "APPROVED" | "SUSPENDED" | "REJECTED";
  };
  variants: {
    id: string;
    sku: string;
    active: boolean;
    productName: string;
    productActive: boolean;
  }[];
  cities: {
    id: string;
    code: string;
    name: string;
    zones: { id: string; code: string; name: string }[];
  }[];
  offers: {
    id: string;
    supplierSku: string;
    variantId: string;
    active: boolean;
    deleted: boolean;
    reserved: number;
    onHand: number;
    accessories: string[];
    publicNet: Record<string, string>; // ville → prix public HT unitaire actuel
  }[];
}
export interface PlannedPrice {
  audience: "PUBLIC" | "PROFESSIONAL";
  minQuantity: number;
  unitNet: string;
  taxRate: string;
  validUntil: string | null;
}
export interface PlannedOffer {
  supplierSku: string;
  existingId: string | null;
  variantId: string;
  variantLabel: string;
  active: boolean;
  onHand: number;
  /** null : liste actuelle conservée. */
  accessories: string[] | null;
  cities: { cityId: string; cityName: string; prices: PlannedPrice[] }[];
  zones: {
    zoneId: string;
    zoneLabel: string;
    fixedNet: string;
    perUnitNet: string;
    taxRate: string;
    minDays: number;
    maxDays: number;
  }[];
  changes: string[];
  rows: number[];
}
export interface OfferImportPlan {
  offers: PlannedOffer[];
  issues: RowIssue[];
  warnings: string[];
  summary: {
    rows: number;
    offers: number;
    created: number;
    updated: number;
    activated: number;
    blocked: boolean;
  };
}

const fold = (s: string) =>
  csvHeaderKey(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const isDemo = (s: string) => s.includes("DÉMO");

export function planOfferImport(
  parsed: Pick<ParsedOfferCsv, "rows" | "issues" | "warnings">,
  context: OfferImportContext,
): OfferImportPlan {
  const issues = [...parsed.issues];
  const warnings = [...parsed.warnings];
  const add = (rowNumber: number, message: string) =>
    issues.push({ rowNumber, message });
  const supplierDemo = isDemo(context.supplier.legalName);
  const approved = context.supplier.status === "APPROVED";
  if (
    context.supplier.status === "SUSPENDED" ||
    context.supplier.status === "REJECTED"
  )
    issues.push({
      rowNumber: 0,
      message: "Fournisseur suspendu ou refusé : import impossible.",
    });
  const variants = new Map(context.variants.map((v) => [v.sku, v]));
  const cityIndex = new Map<string, OfferImportContext["cities"][number]>();
  for (const c of context.cities) {
    cityIndex.set(fold(c.code), c);
    cityIndex.set(fold(c.name), c);
  }
  const existing = new Map(context.offers.map((o) => [o.supplierSku, o]));
  const groups = new Map<string, OfferCsvRow[]>();
  for (const row of parsed.rows)
    (
      groups.get(row.supplierSku) ??
      groups.set(row.supplierSku, []).get(row.supplierSku)!
    ).push(row);

  const offers: PlannedOffer[] = [];
  for (const [supplierSku, rows] of groups) {
    const first = rows[0];
    const before = issues.length;
    const variant = variants.get(first.variantSku);
    if (!variant)
      add(
        first.rowNumber,
        `SKU de variante inconnu : « ${first.variantSku} ».`,
      );
    for (const r of rows.slice(1)) {
      if (r.variantSku !== first.variantSku)
        add(
          r.rowNumber,
          `La référence ${supplierSku} pointe vers deux variantes.`,
        );
      if (r.onHand !== first.onHand)
        add(
          r.rowNumber,
          `Stock différent pour la même référence ${supplierSku}.`,
        );
      if (r.accessories?.join() !== first.accessories?.join())
        add(
          r.rowNumber,
          `Accessoires différents pour la même référence ${supplierSku}.`,
        );
      if (r.active !== first.active)
        add(
          r.rowNumber,
          `Statut actif différent pour la même référence ${supplierSku}.`,
        );
    }
    const old = existing.get(supplierSku);
    if (old?.deleted)
      add(
        first.rowNumber,
        `L'offre ${supplierSku} a été supprimée : recréez-la depuis l'administration.`,
      );
    if (old && variant && old.variantId !== variant.id)
      add(
        first.rowNumber,
        `La référence ${supplierSku} est déjà liée à une autre variante.`,
      );
    if (old && first.onHand < old.reserved)
      add(
        first.rowNumber,
        `Stock inférieur aux ${old.reserved} unité(s) réservée(s).`,
      );
    if (variant && isDemo(variant.productName) !== supplierDemo)
      add(
        first.rowNumber,
        "Les données DÉMO et réelles ne peuvent pas être mélangées.",
      );

    const cities = new Map<
      string,
      PlannedOffer["cities"][number] & { row: OfferCsvRow }
    >();
    const zones = new Map<string, PlannedOffer["zones"][number]>();
    for (const r of rows) {
      const city = cityIndex.get(fold(r.city));
      if (!city) {
        add(r.rowNumber, `Ville inconnue ou inactive : « ${r.city} ».`);
        continue;
      }
      if (isDemo(city.name) !== supplierDemo)
        add(
          r.rowNumber,
          "Les données DÉMO et réelles ne peuvent pas être mélangées.",
        );
      const zone = city.zones.find((z) => fold(z.code) === fold(r.zone));
      if (!zone) {
        add(
          r.rowNumber,
          `Zone « ${r.zone} » absente ou inactive à ${city.name}.`,
        );
        continue;
      }
      if (zones.has(zone.id)) {
        add(
          r.rowNumber,
          `Zone ${city.name} / ${zone.name} en double pour ${supplierSku}.`,
        );
        continue;
      }
      zones.set(zone.id, {
        zoneId: zone.id,
        zoneLabel: `${city.name} — ${zone.name}`,
        fixedNet: r.fixedNet,
        perUnitNet: r.perUnitNet,
        taxRate: r.taxRate,
        minDays: r.minDays,
        maxDays: r.maxDays,
      });
      const prices: PlannedPrice[] = [
        {
          audience: "PUBLIC",
          minQuantity: 1,
          unitNet: r.publicNet,
          taxRate: r.taxRate,
          validUntil: r.validUntil,
        },
      ];
      if (r.tierQuantity && r.tierNet)
        prices.push({
          audience: "PUBLIC",
          minQuantity: r.tierQuantity,
          unitNet: r.tierNet,
          taxRate: r.taxRate,
          validUntil: r.validUntil,
        });
      if (r.proNet)
        prices.push({
          audience: "PROFESSIONAL",
          minQuantity: 1,
          unitNet: r.proNet,
          taxRate: r.taxRate,
          validUntil: r.validUntil,
        });
      if (r.tierNet && Number(r.tierNet) > Number(r.publicNet))
        warnings.push(
          `Ligne ${r.rowNumber} : prix au palier supérieur au prix public.`,
        );
      const seen = cities.get(city.id);
      if (!seen)
        cities.set(city.id, {
          cityId: city.id,
          cityName: city.name,
          prices,
          row: r,
        });
      else if (JSON.stringify(seen.prices) !== JSON.stringify(prices))
        add(
          r.rowNumber,
          `Tarifs différents pour ${supplierSku} à ${city.name} entre deux zones (ligne ${seen.row.rowNumber}).`,
        );
    }
    if (issues.length > before || !variant) continue;
    const active = first.active && approved;
    const changes: string[] = [];
    if (!old) changes.push("Nouvelle offre");
    else {
      if (old.onHand !== first.onHand)
        changes.push(`Stock ${old.onHand} → ${first.onHand}`);
      for (const c of cities.values()) {
        const was = old.publicNet[c.cityId];
        const now = c.prices[0].unitNet;
        if (was === undefined) changes.push(`Nouvelle ville : ${c.cityName}`);
        else if (Number(was) !== Number(now))
          changes.push(
            `${c.cityName} : ${Number(was).toLocaleString("fr-FR")} → ${Number(now).toLocaleString("fr-FR")} HT`,
          );
      }
      if (
        first.accessories &&
        first.accessories.join() !== old.accessories.join()
      )
        changes.push(
          `Accessoires : ${first.accessories.join(", ") || "aucun"}`,
        );
      if (old.active !== active)
        changes.push(active ? "Activation" : "Désactivation");
    }
    if (first.active && !approved)
      warnings.push(
        `${supplierSku} importée inactive : fournisseur non approuvé.`,
      );
    if (active && (!variant.active || !variant.productActive))
      warnings.push(
        `${supplierSku} : produit ou variante non publié, l'offre restera invisible.`,
      );
    offers.push({
      supplierSku,
      existingId: old?.id ?? null,
      variantId: variant.id,
      variantLabel: variant.productName,
      active,
      onHand: first.onHand,
      accessories: first.accessories,
      cities: [...cities.values()].map((c) => ({
        cityId: c.cityId,
        cityName: c.cityName,
        prices: c.prices,
      })),
      zones: [...zones.values()],
      changes,
      rows: rows.map((r) => r.rowNumber),
    });
  }
  if (!parsed.rows.length && !parsed.issues.length)
    issues.push({ rowNumber: 0, message: "Aucune ligne à importer." });
  issues.sort((a, b) => a.rowNumber - b.rowNumber);
  return {
    offers,
    issues,
    warnings,
    summary: {
      rows:
        parsed.rows.length +
        new Set(parsed.issues.map((i) => i.rowNumber)).size,
      offers: offers.length,
      created: offers.filter((o) => !o.existingId).length,
      updated: offers.filter((o) => o.existingId).length,
      activated: offers.filter((o) => o.active).length,
      blocked: issues.length > 0,
    },
  };
}
