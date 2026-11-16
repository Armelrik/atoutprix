# Phase 2 — listes de besoins et caractéristiques

Réalisation autorisée après la mise en production de la phase 1. Périmètre : brouillons multi-produits, édition en deux étapes, import CSV avec aperçu, versions persistantes et correspondances justifiées. Aucun achat ni paiement.

## Modèle proposé avant implémentation

Ajouts : PurchaseRequest (organisation, auteur, révision, clé de création), PurchaseRequestVersion (titre et version immuable), PurchaseRequestItem (catégorie/référence facultatives, type de produit choisi, quantité/unité/conditionnement, budget/délai/notes), ProductAttributeDefinition (formulaire typé par famille), PurchaseItemRequirement (obligation/préférence et opérateur), VerifiedProductAttribute (valeur et provenance explicitement vérifiées), PurchaseMatchRun et ProductMatch (résultats datés rattachés à une version).

Les types de besoin sont indépendants des catégories historiques parfois trop larges : ordinateur, clavier, souris, imprimante, fournitures, autre. L'utilisateur choisit explicitement le type adapté. Les catégories existantes restent sélectionnables et limitent la recherche. Aucun produit n'est reclassé automatiquement.

Migration additive ; conservation des attributs historiques texte et des tables existantes. Aucun ancien attribut n'est promu en valeur vérifiée. Les nouvelles définitions constituent un vocabulaire de formulaire, pas des données commerciales. Les clés composites protègent les liens organisation/version/ligne. Les versions et résultats sont conservés, aucune suppression lors d'une nouvelle sauvegarde.

## Permissions

Ajouter requests:read/read-all/write/write-all au référentiel. Administrateur, responsable achats et OB : lecture/écriture de l'organisation ; demandeur : ses propres listes ; DAF et auditeur : lecture seule de l'organisation. Les exceptions DENY gardent priorité. Les fournisseurs et rôles plateforme n'obtiennent aucun accès aux besoins privés automatiquement.

## Règles de recherche

Rechercher des candidats par le moteur catalogue existant, catégorie et référence choisie. Pas de prix, stock ou disponibilité inventés. Les exigences numériques utilisent des unités explicites ; pas de conversion implicite. Une valeur absente/non vérifiée ne vaut jamais conformité. Les préférences non satisfaites sont visibles. Un équivalent reste à confirmer ; les conditions libres, budget et délai doivent être vérifiés dans les devis avant une commande.

Chaque recherche conserve sa version et ses motifs. Les résultats d'une version antérieure ne sont pas présentés comme ceux de la version courante. Aucun résultat ne valide automatiquement un produit ou une commande.

## Séquence de recette

Tester types et unités, sauvegarde/reprise, concurrence, idempotence, import malformé ou excessif, isolation des organisations et lecture seule, attributs inconnus, incompatibilités obligatoires, préférences et introuvables. Exécuter lint/types/tests/build puis recette HTTP authentifiée sur branche isolée. Activation distante distincte après vérification de la migration.

## Réalisation et recette du 14 novembre 2026

Phase 2 implémentée : espace `/entreprise/[organizationId]/besoins`, formulaire en deux étapes, références du catalogue et besoins libres, caractéristiques typées, import CSV UTF-8 avec aperçu explicite, brouillons versionnés et correspondances motivées. Les droits sont vérifiés côté serveur à chaque accès. Les mutations protègent l'origine, la taille du corps et la révision attendue. La création est idempotente.

La migration `202611140002_purchase_requests` ajoute huit tables, les définitions de formulaire et les permissions dédiées. Les snapshots et résultats sont immuables ; les triggers interdisent également l'ajout tardif de lignes dans une version déjà validée. Les contraintes organisationnelles et de version sont vérifiées en base. Aucune donnée historique n'est convertie en caractéristique vérifiée.

Vérifications réussies : lint, validation Prisma, typecheck, build de production, 179 tests Vitest (23 fichiers) et 13 scénarios Playwright. La migration complète a été testée sous PGlite puis appliquée sur une branche Neon jetable issue de la production.

Le script `scripts/check-purchase-requests.ts` a vérifié sur cette branche : session réelle, création multi-produits, formulaires distincts, sauvegarde/reprise, correspondance exacte avec preuve synthétique explicite, cas introuvable, aperçu CSV, refus inter-organisations et lecture seule, idempotence, sauvegardes concurrentes (200/409), conservation de l'historique et absence de résultats périmés sur la nouvelle version. Les captures bureau/mobile ont été inspectées ; aucun débordement horizontal à 390 px. Aucun e-mail envoyé et aucune commande créée pour les organisations de recette. La branche jetable et son fichier de connexion local ont été supprimés après la recette.

## Limites et activation

La fonctionnalité exige simultanément `PROCUREMENT_ENABLED=true` et `PURCHASE_REQUESTS_ENABLED=true`. Le second drapeau reste désactivé par défaut. La migration et l'activation de cette phase n'ont pas été appliquées à la production.

Limites explicites : 100 lignes par liste, CSV de 256 Kio maximum, 20 candidats par ligne et 50 versions dans le sélecteur. La recherche est un rapprochement catalogue déterministe, sans génération IA. Le budget, le délai et les contraintes libres restent à vérifier dans un devis. Les attributs historiques ne donnent aucune garantie ; les preuves de caractéristiques doivent être renseignées par un futur workflow catalogue contrôlé. Aucun écran d'administration de ces preuves n'est ajouté ici.

La phase 3 (devis et pièces privées, comparaison) reste à valider séparément conformément au prompt initial. Aucun achat, paiement ni approbation automatique n'est déclenché par une liste ou une correspondance.
