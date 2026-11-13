# Analyse et pipeline CSV

## Inventaire actualisé

Un fichier reçu : `data/incoming/Bulletin Résult Bko21.xls`. Il s'agit d'un véritable classeur Excel binaire XLS/BIFF8, pas d'un CSV renommé. Lecture locale avec xlrd 2.0.2, sans modification de la source. Analyse détaillée : `xls-analysis.md` ; résultats structurés : `xls-analysis.json` ; outil reproductible : `scripts/import-csv/analyze_xls.py`.

15 onglets, dont un intercalaire ; 7 999 lignes candidates selon les règles décrites dans le rapport. Aucun import métier effectué. Le mapping ci-dessous reste générique ; le mapping réellement observé, y compris l'exception automobile, est dans le rapport XLS et prévaut pour ce fichier.

Le pipeline cible prévoit XLS en plus de CSV ; actuellement, le XLS dispose uniquement d’un analyseur local distinct : parseur de classeur → sélection onglet → reconstruction des en-têtes et du contexte → staging commun. Ne pas convertir naïvement en CSV en perdant onglet, codes textuels, cellules fusionnées ou notes. Les macros et formules ne sont jamais exécutées ; les valeurs mises en cache éventuelles doivent être signalées. Les limites de ressources s'appliquent avant et pendant le parsing.

Les fichiers sources sont exclus de Git par `.gitignore`. L'analyse du dépôt initial vide reste un constat historique, remplacé ici par cet inventaire actualisé.

## Rapport requis pour chaque fichier réel

Relever nom, taille, empreinte SHA-256, encodage et niveau de confiance, présence de BOM, séparateur, règles de guillemets, fins de ligne, en-têtes exacts et nombre de lignes. Tester les encodages candidats sans remplacement silencieux de caractères. Confirmer manuellement les détections ambiguës. Lire le CSV avec un parseur qui respecte les champs multilignes et les séparateurs cités.

Pour chaque colonne : exemples expurgés, type observé, taux de valeurs absentes, cardinalité, formats incompatibles et candidats de clés. Identifier relations entre fichiers, identifiants constructeur, conditionnements, prix HT/TTC, taxes, devises, fournisseurs, villes et disponibilité. Produire les comptes de doublons exacts et les rapprochements incertains, sans les fusionner. Distinguer champ obligatoire observé et champ obligatoire selon les règles métier.

## Mapping versionné

| Élément métier recherché | Destination candidate | Points à confirmer |
|---|---|---|
| Désignation et caractéristiques | products, product_variants | aucune colonne présumée ; unité et conditionnement |
| Référence ou code-barres | product_identifiers | portée, marque, validité du code |
| Fournisseur | organizations, supplier_profiles | identité légale et clé de rapprochement |
| Ville | cities, supplier_delivery_zones | pays, homonymes et zone desservie |
| Prix | supplier_offer_prices | HT/TTC, devise, taxe, palier et dates |
| Stock | supplier_inventory | quantité, unité, lieu et date de mise à jour |

Cette table exprime des besoins métier, pas des en-têtes détectés. La configuration finale conservera en-têtes source, transformations, champs requis, valeurs par défaut explicitement approuvées et version. Aucune taxe, devise, ville ou disponibilité ne sera déduite sans preuve ou arbitrage.

## Normalisation et qualité

Conserver les valeurs source dans un staging privé avec politique de rétention. Normaliser Unicode, espaces et casse pour les clés de recherche sans altérer la désignation affichée. Parser les nombres en décimal selon la locale confirmée : virgule, point et espaces de milliers peuvent être ambigus. Rejeter les prix négatifs, quantités invalides et références incohérentes. Une cellule vide n'est ni zéro ni une rupture de stock explicite.

Identifier un produit par identifiant fort vérifié puis marque/référence/caractéristiques/unité compatibles. Une correspondance textuelle propose seulement un rapprochement « À vérifier ». Ne jamais fusionner automatiquement une capacité, un format ou un conditionnement différent. L'exemple HP du cahier des charges illustre une règle ; ce n'est pas une donnée réelle à importer.

Distinguer doublon de ligne, nouvelle offre du même produit, nouveau tarif par ville et nouvelle version de prix. La correspondance fournisseur exige un identifiant métier fiable ou une validation humaine. Le fournisseur importé reste en attente d'approbation ; un import ne l'active pas.

## Pipeline proposé

1. Réception privée et limites de taille, nombre de lignes et durée ; contrôle d'accès et empreinte.
2. Analyse en lecture seule et rapport qualité avec numéros de lignes.
3. Validation administrative du mapping versionné et des règles de normalisation.
4. Staging dans import_batches/import_rows : valeurs source, valeurs normalisées, erreurs et propositions de correspondance.
5. Aperçu sans écriture métier : créations, mises à jour, doublons, rejets et cas à vérifier.
6. Validation explicite du lot et des rapprochements incertains.
7. Application par petits lots transactionnels : catalogue, offres, prix, stock et historique.
8. Rapport final, audit et reprise des seules lignes en erreur après correction.

États de lot : reçu, analysé, mapping requis, en validation, prêt, en cours, terminé, partiel, échoué. États de ligne : valide, à vérifier, rejetée, doublon, appliquée. Une ligne à vérifier ne peut pas être publiée automatiquement.

Idempotence : empreinte fichier + version mapping + périmètre source pour le lot ; clé source stable et empreinte normalisée par ligne pour les écritures. Une relance strictement identique ne modifie pas les données. Une nouvelle version doit produire une différence explicite avant mise à jour. Utiliser unicités PostgreSQL, verrouillage du lot et transactions pour éviter les doublons concurrents. La provenance relie chaque mutation à sa ligne d'import. Le fournisseur ne peut importer que dans sa propre organisation.

Le rapport comptabilise lignes lues, importées, rejetées, doublons, à vérifier, produits créés/mis à jour, offres créées/mises à jour et erreurs de mapping. L'interface administrateur future propose upload, aperçu, mapping, validation, progression et export d'erreurs expurgé. Aucun import métier n'est autorisé pendant la phase 0.

## Parcours CSV maintenant disponible

Déposer les CSV dans `data/imports/`, puis exécuter `npm run imports:analyze`. Les rapports privés dans `data/reports/` contiennent l'inventaire, les colonnes observées et les suggestions de tables/champs. Aucun CSV présent lors de la première exécution. UTF-8 et UTF-16 avec BOM pris en charge ; repli Windows-1252 signalé comme candidat à confirmer. Séparateurs testés : point-virgule, virgule, tabulation, barre verticale ; formats ambigus rejetés.

L’interface `/admin/imports` est protégée par session et permission plateforme. L’analyse, les suggestions et les doublons sont suivis d’un mapping catalogue éditable, de décisions explicites par ligne et d’une revue auditée. Les numéros désignent les enregistrements logiques (en-tête = 1), même pour les cellules multilignes. Les empreintes tiennent compte des en-têtes et valeurs normalisés.

`READY` ne publie rien. La publication catalogue est une action distincte exigeant `catalog:publish`, une confirmation du contenu public et une révision à jour. Elle est atomique pour au maximum 250 lignes retenues, avec revalidation, provenance et résultat idempotent. Les offres, stocks, prix et observations historiques restent hors de cette publication. Le détail des règles exécutables et des limites est dans [catalog-import.md](catalog-import.md) ; les étapes plus larges décrites au-dessus restent la cible future.
