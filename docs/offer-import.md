# Import CSV des offres fournisseur

Écran : `/admin/offres/import` (permission `offers:manage`). API : `POST /api/admin/offer-imports` (multipart `file`, `organizationId`, `mode=preview|apply`, `sha256`).

## Format

Une ligne par référence fournisseur et par zone desservie. Séparateur `;` ou `,`, UTF-8 (Windows-1252 accepté avec avertissement), 2 000 lignes au plus. Le modèle est téléchargeable depuis l'écran.

| Colonne | Obligatoire | Remarque |
| --- | --- | --- |
| `sku_fournisseur` | oui | Référence interne du fournisseur, clé de l'offre |
| `sku_variante` | oui | `ProductVariant.sku` du catalogue publié |
| `ville` | oui | Code ou nom de ville active du pays du fournisseur |
| `zone` | non | Code de zone active, `VILLE` par défaut |
| `stock` | oui | Stock vérifié ; identique sur toutes les lignes d'une référence |
| `prix_public_ht` | oui | Prix unitaire HT en XOF (`420 000` ou `420000,50`) |
| `prix_pro_ht` | non | Tarif professionnel (visible des acheteurs vérifiés) |
| `quantite_palier`, `prix_palier_ht` | ensemble | Palier public dégressif (seuil ≥ 2) |
| `tva` | non | `0,18` ou `18` ou `18 %` ; 0,18 par défaut |
| `livraison_fixe_ht`, `livraison_unite_ht` | fixe oui | Frais de livraison HT de la zone |
| `delai_min`, `delai_max` | oui | Jours |
| `valide_jusqu_au` | non | `AAAA-MM-JJ` ou `JJ/MM/AAAA`, fin de journée UTC |
| `actif` | non | `oui`/`non`, `oui` par défaut |

Les tarifs d'une même référence doivent être identiques entre les zones d'une même ville.

## Règles de publication

- L'aperçu n'écrit rien. La publication ré-analyse le fichier dans une transaction sérialisable, verrouillée par fournisseur, et exige l'empreinte SHA-256 de l'aperçu.
- Tout ou rien : un seul problème bloque l'ensemble.
- Aucune suppression implicite : une offre absente du fichier est inchangée. Pour une offre présente, seuls les tarifs des villes citées et les règles des zones citées sont remplacés.
- Une offre n'est active que si le fournisseur est approuvé (sinon importée inactive avec avertissement) ; un fournisseur suspendu ou refusé ne peut rien importer.
- Refus : variante inconnue ou différente de celle déjà liée, stock inférieur aux réservations, offre supprimée, mélange DÉMO/réel, ville ou zone inactive, doublon de zone.
- Traçabilité : CSV source archivé dans le stockage privé (si configuré), `price_history` par offre (avant/après), une entrée d'audit `commerce.offer-import` par lot.

## Recette

`scripts/check-offer-import.ts` sur une branche Neon jetable nommée `atoutprix-offers-check-*` (après `npm run build`) : droits, aperçu sans écriture, empreinte, publication, comparateur public anonymisé, mise à jour partielle, publications simultanées, import bloqué. Passée le 16 novembre 2026.
