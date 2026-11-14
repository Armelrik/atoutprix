# Atoutprix — vision Procurement

Audit local du 14 novembre 2026. **Phase 0 uniquement ; proposition à valider.**

## Objectif

Faire évoluer le projet existant vers deux expériences intégrées : Marketplace pour découvrir et comparer des offres, Procurement pour préparer, comparer et faire approuver les achats d'une entreprise. Pilote : Mali, Bamako, XOF. Les autres pays visibles ne prouvent pas une couverture commerciale.

La première valeur livrable est un dossier d'achat traçable : besoins structurés, exigences, offres comparables, justificatifs et décision humaine. La commande réelle dépend ensuite des contrôles commerciaux, du stock et des autorisations. Aucune promesse de fournisseurs, de prix actuels ou d'économies n'est acquise.

## Acquis

Conserver Next.js App Router, React, TypeScript strict, Prisma/PostgreSQL Neon, authentification NextAuth par lien e-mail Brevo, stockage privé et services serveur. Réutiliser les organisations, rôles cumulables, catalogue, offres, comparaison, imports et historique existants. Les prix 2021 restent des observations historiques ; les données DÉMO restent identifiées et exclues des parcours réels.

## Périmètre proposé

1. Compléter les comptes entreprise et leurs autorisations, puis le socle d'approbation.
2. Construire les besoins multi-produits et leurs caractéristiques par catégorie.
3. Comparer les offres Atoutprix et les devis externes privés.
4. Ouvrir le portail fournisseur et les imports commerciaux.
5. Ajouter les modèles réutilisables et les circuits d'approbation complets.
6. Ajouter une assistance IA qui prépare des brouillons corrigibles.
7. Introduire les rappels et préparations programmées ; exécution réelle verrouillée.
8. Spécifier séparément ERP, location et monétisation.

Chaque phase nécessite une validation avant la suivante. La phase 1 locale a ensuite été autorisée par la demande de poursuivre ; voir [la réalisation de phase 1](phase-1.md). L'activation de production reste distincte.

## Mesure du pilote proposée

Mesurer le taux de besoins renseignés, la part des lignes avec offres réellement comparables, les informations manquantes, le délai de préparation/validation et les corrections humaines. Définir les objectifs avec le client après sélection des organisations pilotes. Ne pas transformer les démonstrations en indicateurs commerciaux.

## Lecture du dossier

- [Spécifications et audit](functional-specifications.md)
- [Architecture et impacts](architecture.md)
- [Modèle métier et ERD](erd.md)
- [Plan de réalisation et migration](implementation-plan.md)
- [Décisions à valider](decisions.md)
