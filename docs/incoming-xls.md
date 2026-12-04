# Préparation des XLS incoming

Extraction locale reproductible, sans publication ni écriture Neon. Les prix restent historiques.

| Classeur | Lignes candidates exportées | Lots CSV | Onglets identiques ignorés |
|---|---:|---:|---:|
| Bulletin Résult Bko21-1.xls | 7999 | 41 | 0 |
| Bulletin Résult Bko21.xls | 0 | 0 | 14 |
| Bulletin Résult Bougouni21.xls | 1220 | 13 | 0 |
| Bulletin Résult Dioila21.xls | 1515 | 13 | 0 |
| Bulletin Résult Gao21.xls | 4277 | 25 | 0 |
| Bulletin Résult Kayes21.xls | 6775 | 35 | 0 |
| Bulletin Résult Kidal21.xls | 5745 | 30 | 0 |
| Bulletin Résult Koulikoro21.xls | 4605 | 25 | 0 |
| Bulletin Résult Koutiala21.xls | 2133 | 15 | 0 |
| Bulletin Résult Menaka21.xls | 1412 | 10 | 0 |
| Bulletin Résult Mopti21.xls | 5137 | 29 | 0 |
| Bulletin Résult Nioro21.xls | 1339 | 12 | 0 |
| Bulletin Résult Segou21.xls | 3031 | 20 | 0 |
| Bulletin Résult Sikasso21.xls | 4266 | 24 | 0 |
| Bulletin Résult Taoudeni21.xls | 2368 | 17 | 0 |
| Bulletin Résult Tombouctou21.xls | 3572 | 21 | 0 |

Total : 55394 lignes candidates, 330 lots, 6802 groupes désignation/unité répétés à examiner.

## Correspondance Prisma

| Colonne CSV | Destination après validation |
|---|---|
| designation | Product.name / ProductVariant.label |
| unite | ProductVariant.unit ; packSize à confirmer explicitement |
| categorie_source | Category.name à choisir ou nettoyer dans le mapping |
| code_groupe_source, code_article_source, contexte_source | SourceCatalogEntry ; actuellement conservés dans ImportRow.raw |
| minimum_historique, moyenne_historique, maximum_historique | ReferencePriceObservation, chargées non validées sous le tag `ATP-REF-INSTAT-2021-V1` (`reference-prices.md`) ; aucun SupplierOfferPrice |
| fichier_source, sha256_source, onglet_source, ligne_source, entete_prix_source, alertes | Provenance privée conservée dans ImportRow.raw |

## Utilisation

Les lots de `data/imports/xls/` contiennent au maximum 250 lignes. Choisir un lot dans `/admin/imports`, mapper designation et unite, saisir une catégorie validée et confirmer le conditionnement. Les titres de groupes source ne sont pas automatiquement des catégories publiques. Ne pas mapper les codes du bulletin comme SKU constructeur. Examiner CREATE/MATCH/SKIP avant publication.

Les répétitions entre villes restent séparées : une désignation identique ne prouve pas une variante identique. Seuls les onglets strictement identiques sont exclus des exports, avec renvoi vers leur origine dans inventory.json. Les notes et les lignes non candidates restent dans les XLS originaux et les rapports. Aucun fournisseur, stock, taxe détaillée ou tarif livré actuel n’est déduit.

Reproduction : `/private/tmp/atp-xls-env/bin/python scripts/import-csv/prepare_incoming.py`, puis `npm run imports:analyze`. Dépendance : xlrd==2.0.2.
