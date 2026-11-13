# Analyse du classeur reçu

Analyse locale du 10 novembre 2026. Aucun import en base.

Fichier : `Bulletin Résult Bko21.xls` — 1,271,296 octets. SHA-256 : `45be17f62b5ee281a21451638882757a2f18d192ea29bb128a0e8ace08efb765`.

## Format et portée

XLS binaire OLE/BIFF8 (version BIFF 80), codepage du classeur 1200. Le codepage 1252 indiqué par les métadonnées du conteneur ne décrit pas à lui seul les cellules Unicode. Aucun séparateur CSV applicable. Les titres annoncent « Prix de vente au détail », Bamako, 2021, TTC. Une note automobile signale certains prix 2020. La devise XOF vient de la confirmation utilisateur ; aucun taux de taxe ni frais de livraison ne peut être déduit du TTC. Les métadonnées indiquent INSTAT comme auteur, sans prouver à elles seules provenance officielle ou droit de réutilisation.

## Inventaire et qualité

| Onglet | Lignes physiques | Lignes candidates | Alertes prix | Groupes de codes répétés | Groupes désignation/unité répétés |
|---|---:|---:|---:|---:|---:|
| Intercalaire | 34 | 0 | 0 | 0 | 0 |
| 1Fournit. Bko | 905 | 893 | 38 | 0 | 0 |
| 2MatConst. Bko | 809 | 787 | 0 | 3 | 1 |
| 3Aliment. Bko | 335 | 325 | 0 | 0 | 0 |
| 4Artd'Hab. Bko | 273 | 263 | 0 | 0 | 43 |
| 5.1Bko | 411 | 396 | 0 | 0 | 65 |
| 5.2Bko | 622 | 611 | 0 | 0 | 187 |
| 5.3Bko | 1072 | 1059 | 0 | 0 | 206 |
| 5.4Bko | 48 | 36 | 0 | 0 | 3 |
| 5.5 AUTO | 144 | 127 | 0 | 0 | 17 |
| 6Serv.d'Ent. Bko | 149 | 139 | 0 | 0 | 0 |
| 7.1 Prod. Pharma.Mali | 2684 | 2674 | 1 | 0 | 40 |
| 8.1EquipemBureau. Bko | 652 | 637 | 0 | 0 | 2 |
| 8.2  équip Salon  Bko | 22 | 12 | 0 | 0 | 3 |
| 8.3  ordinat Bko | 50 | 40 | 0 | 0 | 0 |

7 999 lignes candidates, pas 7 999 produits canoniques validés. Classification standard : à partir de la ligne 8, désignation C non vide et unité D ou montant E:G présent. L'onglet AUTO utilise A:B et C:E. Les catégories, titres, notes et lignes vides sont comptés séparément dans le JSON. Les dimensions physiques incluent des colonnes formatées sans données métier (jusqu'à 256 pour AUTO).

39 alertes d'ordre des prix : 38 en fournitures et une en pharmacie. Exemple fournitures ligne 131 : minimum 750, moyenne 875, maximum 750 ; pharmacie ligne 21 : minimum 1 595, moyenne 1 600, maximum 1 595. Ne pas corriger automatiquement. Aucun champ requis manquant parmi les sept colonnes des lignes candidates standard ; AUTO ne fournit ni code, ni groupe numérique, ni unité explicite. Cela ne signifie pas que toutes les données commerciales obligatoires sont présentes.

Les groupes de désignations répétées sont des candidats à revue, pas des doublons certains : le contexte de catégorie, le véhicule compatible, l'origine/adaptable et le conditionnement peuvent changer le produit. Les codes répétés dans la construction montrent qu'ils ne sont pas des clés uniques fiables. Les codes du groupe 8 se répètent aussi entre onglets. Aucun doublon exact des sept cellules standard observé ; les répétitions AUTO doivent être examinées avec leur contexte de marque. Les unités varient (Unité, Sac, T, Paquet, Service, Jour) ; aucune conversion implicite. Des espaces de remplissage, accents, fautes et descriptions multilignes demandent normalisation. Les codes `1.10` doivent rester textuels ; ne pas les convertir en nombres.

## Mapping observé et proposé

| Source standard | Destination de staging | Usage après validation |
|---|---|---|
| A : Codes, groupe | source_catalog_entries.group_code_raw | classification source |
| B : Codes, rubrique/article | source_catalog_entries.item_code_raw | référence interne au bulletin, pas GTIN/SKU |
| C : DESIGNATIONS ou PRODUITS | source_catalog_entries.designation_raw | produit/variante candidat |
| D : Unité | source_catalog_entries.unit_raw | unité et conditionnement à valider |
| E : Minimum | reference_price_observations.minimum | référence historique TTC |
| F : Moyen | reference_price_observations.mean | référence historique TTC |
| G : Maximum | reference_price_observations.maximum | référence historique TTC |
| Titres, rubriques et onglet | source_catalog_entries.context | groupe/sous-groupe/catégorie |
| En-tête Bamako, 2021 | ville et période de l'observation | Bamako, année 2021 sans date journalière inventée |

Exception `5.5 AUTO` : A Désignation, B Caracteristiques, C Min, D Moyenne, E Max (en-tête ligne 7). Des lignes de marque servent de contexte ; conserver cette hiérarchie. Aucune unité explicite ; ne pas remplir silencieusement. La note `NB: * prix 2020` exige une revue des lignes marquées avant attribution de l'année.

La présence de trois statistiques ne signifie jamais trois fournisseurs. Fournisseur, identité légale, contacts, stock, livraison, validité commerciale actuelle, taxe détaillée et paiement sont absents. Aucun fournisseur ni offre ne sera fabriqué à partir de ces colonnes.

## Normalisation et portée MVP proposées

Conserver document/onglet/ligne et données originales, reconstruire le contexte des rubriques, puis proposer les correspondances catalogue. Les unités différentes et caractéristiques contradictoires empêchent une fusion automatique. Dans l'onglet ordinateurs, certaines descriptions comportent plusieurs indications de processeur incompatibles : revue humaine, sans choisir arbitrairement une configuration.

Commencer par fournitures, équipements de bureau et ordinateurs : 1 570 lignes candidates avant filtrage et déduplication. Le bulletin couvre aussi alimentation, construction, véhicules, services, habillement et pharmacie ; leur présence n'étend pas automatiquement le MVP. Les observations 2021 ne constituent pas une référence de prix actuelle ou une preuve d'économie réalisée.

## Reproduction et limites

Installer `xlrd==2.0.2` dans un environnement Python isolé, puis :

```sh
python scripts/import-csv/analyze_xls.py "data/incoming/Bulletin Résult Bko21.xls" /tmp/atoutprix-analysis.json
```

Le JSON conserve comptes, lignes d'anomalies, répétitions et notes détectées. L'analyseur classe les lignes et détecte des répétitions dans chaque onglet ; il n'effectue pas de rapprochement sémantique entre onglets. Les formules ne sont pas évaluées par xlrd et leur inventaire n'a pas été vérifié. La revue métier, la provenance de publication et les correspondances finales restent à valider. Aucun binaire source modifié, aucun enregistrement Neon créé.
