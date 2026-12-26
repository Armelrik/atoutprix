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
| `accessoires` | non | Inclus dans le prix, séparés par des virgules : Sacoche, Souris, Clavier, Chargeur, Câbles, Casque, Stylet, Adaptateur, Station d’accueil. `aucun` vide la liste ; cellule vide ou colonne absente : liste inchangée |

Les tarifs d'une même référence doivent être identiques entre les zones d'une même ville.

## Modèle Excel pour les fournisseurs

`public/modeles/atoutprix-modele-fournisseur.xlsx` se remplit sans connaître le catalogue : onglets Entreprise, Produits et Livraison. Message d'accompagnement : `message-fournisseurs.md`.

1. À réception, garder le fichier hors du dépôt (`data/incoming/` est ignoré par Git) : il contient des coordonnées et des tarifs privés.
2. Pour chaque produit, remplir la colonne « Référence Atoutprix » avec le SKU de la variante publiée. Si le produit manque au catalogue, le créer d'abord par l'import catalogue.
3. Déposer le classeur dans `/admin/offres/import`. Chaque produit est croisé avec chaque ville livrée (`src/features/commerce/supplier-workbook.ts`), puis l'aperçu habituel s'affiche. Une valeur obligatoire absente bloque, avec le numéro de ligne Excel ; aucun taux de TVA n'est supposé.

La marque, le modèle, l'état et la garantie servent au rattachement ; ils ne sont pas importés. Un reconditionné ou une occasion ne doit pas être rattaché à la fiche d'un produit neuf.

Les modèles envoyés avant l'ajout de la colonne « Accessoires inclus dans le prix » restent acceptés.

## Mise en production des accessoires

Appliquer `202612260001_offer_accessories` (`npm run db:deploy`) **avant** de déployer le code qui la lit, sinon la comparaison et les écrans d'offres échouent. Elle ajoute deux colonnes, sans modifier de donnée. `db:deploy` applique aussi toute migration antérieure en attente, dont `202612240001_order_fulfilment` (`orders.md`).

## Règles de publication

- L'aperçu n'écrit rien. La publication ré-analyse le fichier dans une transaction sérialisable, verrouillée par fournisseur, et exige l'empreinte SHA-256 de l'aperçu.
- Tout ou rien : un seul problème bloque l'ensemble.
- Aucune suppression implicite : une offre absente du fichier est inchangée. Pour une offre présente, seuls les tarifs des villes citées et les règles des zones citées sont remplacés.
- Une offre n'est active que si le fournisseur est approuvé (sinon importée inactive avec avertissement) ; un fournisseur suspendu ou refusé ne peut rien importer.
- Refus : variante inconnue ou différente de celle déjà liée, stock inférieur aux réservations, offre supprimée, mélange DÉMO/réel, ville ou zone inactive, doublon de zone.
- Traçabilité : CSV source archivé dans le stockage privé (si configuré), `price_history` par offre (avant/après), une entrée d'audit `commerce.offer-import` par lot.

## Recette

`scripts/check-offer-import.ts` sur une branche Neon jetable nommée `atoutprix-offers-check-*` (après `npm run build`) : droits, aperçu sans écriture, empreinte, publication, comparateur public anonymisé, mise à jour partielle, publications simultanées, import bloqué. Passée le 16 novembre 2026.
