import { accessoryNames } from "./accessories";

// Format du CSV d'offres, sans dépendance serveur (utilisable côté client).
export const MAX_OFFER_ROWS = 2000;
export const OFFER_IMPORT_VERSION = "offers-csv-v1";

export const OFFER_COLUMNS = [
  { key: "sku_fournisseur", required: true, label: "Référence fournisseur" },
  { key: "sku_variante", required: true, label: "SKU de la variante" },
  { key: "ville", required: true, label: "Ville (code ou nom)" },
  { key: "zone", required: false, label: "Code zone (défaut : VILLE)" },
  { key: "stock", required: true, label: "Stock vérifié" },
  { key: "prix_public_ht", required: true, label: "Prix unitaire HT public" },
  { key: "prix_pro_ht", required: false, label: "Prix unitaire HT pro" },
  { key: "quantite_palier", required: false, label: "Seuil de palier" },
  { key: "prix_palier_ht", required: false, label: "Prix HT au palier" },
  { key: "tva", required: false, label: "TVA (défaut 0,18)" },
  { key: "livraison_fixe_ht", required: true, label: "Livraison fixe HT" },
  { key: "livraison_unite_ht", required: false, label: "Livraison HT/unité" },
  { key: "delai_min", required: true, label: "Délai min. (jours)" },
  { key: "delai_max", required: true, label: "Délai max. (jours)" },
  { key: "valide_jusqu_au", required: false, label: "Fin de validité" },
  { key: "actif", required: false, label: "Actif (oui/non)" },
  {
    key: "accessoires",
    required: false,
    label: `Accessoires inclus dans le prix : ${accessoryNames.join(", ")}, ou « aucun » ; vide : inchangé`,
  },
] as const;
/** Modèle CSV téléchargeable depuis l'administration. */
export const OFFER_CSV_TEMPLATE =
  OFFER_COLUMNS.map((c) => c.key).join(";") +
  "\n" +
  [
    "REF-001",
    "SKU-VARIANTE",
    "Bamako",
    "VILLE",
    "25",
    "420000",
    "395000",
    "10",
    "405000",
    "0,18",
    "2500",
    "0",
    "1",
    "3",
    "",
    "oui",
    "Sacoche, Souris",
  ].join(";") +
  "\n";
