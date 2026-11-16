# Phase 3 — devis et comparaison privés

Réalisée le 17 novembre 2026 sur la branche `jalon-1-pilote` (jalon 2 de `docs/reste-a-faire.md`), avec des données fictives. Spécification : `functional-specifications.md` §5.

## Modèle (migration `202611170001_quotes`)

- `quote_documents` : pièce privée (PDF, XLSX, XLS, CSV ; 10 Mo), organisation, liste, empreinte SHA-256, clé de stockage `quotes/{organisation}/{liste}/{sha256}`.
- `external_quotes` / `external_quote_items` : fournisseur déclaré, numéro, dates, devise, livraison et taxe (nulles = inconnues), garantie, délai, conditions ; lignes avec quantité, unité, conditionnement, prix et taxe (nuls = inconnus) et `needClientId`, identifiant stable de la ligne de besoin d'une version à l'autre. Une ligne de devis couvre au plus un besoin ; plusieurs lignes peuvent couvrir le même besoin sans double comptage.
- `quote_comparisons` : dossier numéroté par liste, version de besoins comparée, instantané JSON complet (besoins, devis, résultat, sélection), empreinte, offre et total retenus. Un trigger interdit toute modification ou suppression ; seule une validation unique est permise.
- `approval_requests.comparisonId` : demande d'approbation adossée à un dossier.
- Permissions `quotes:read`, `quotes:write`, `quotes:validate`, `quotes:export` (voir `src/features/organizations/roles.ts` ; le demandeur interne n'a pas accès aux devis).

Toutes les relations privées sont composites (organisation + identifiant). Aucun devis ne devient une offre publique.

## Règles de comparaison (`src/features/quotes/compare.ts`, `quotes-compare-v1`)

Totaux TTC livrés en XOF, arrondi au franc par ligne puis par taxe. Un coût inconnu rend le total inconnu, jamais nul. Sortent du classement, avec leurs raisons affichées : devise étrangère (aucune conversion), devis périmé à la date de calcul, prix, taxe ou livraison inconnus, besoin non chiffré, quantité partielle ou supérieure, unité différente. La livraison compte une fois par devis, puis est répartie au prorata pour l'affichage par besoin (somme exacte). Les lignes non associées sont exclues et listées. Ex aequo : même rang, signalé ; aucune offre n'est alors retenue automatiquement. La comparaison est marquée partielle si un besoin n'a aucune offre comparable.

## Parcours

`/entreprise/[organizationId]/devis` : choix de la liste, saisie manuelle ou préremplissage depuis un CSV (désignation, quantité, unité, conditionnement, PU HT, TVA ; suggestion du besoin par désignation identique, à vérifier), dépôt de la pièce, comparaison en direct, dossiers figés, validation par une autre personne que l'auteur (motif obligatoire), export CSV (droit dédié, formules neutralisées, audité à chaque appel) et vue imprimable pour le PDF. Exemple de fichier : `docs/examples/devis-fictif.csv`.

Une demande d'approbation peut citer un dossier validé : son montant doit alors être exactement le total TTC livré de l'offre retenue.

## Limites connues

- Extraction automatique : CSV seulement. XLS/XLSX et PDF sont conservés comme pièces ; leurs lignes se saisissent à la main (pas de dépendance tableur ni d'OCR à ce stade).
- Pas d'antivirus : la pièce est contrôlée par signature et extension, servie uniquement en pièce jointe avec `nosniff` et une CSP `sandbox`.
- PDF par impression navigateur, pas de génération serveur.
- Pas de conversion de devise ni d'unité.

## Recette

`scripts/check-quotes.ts` sur une branche Neon `atoutprix-quotes-check-*` (après `npm run build`), stockage désactivé : confidentialité inter-organisations et par rôle, extraction sans écriture, ex aequo, devis périmé, ligne hors périmètre, révision concurrente, dossiers immuables, dossier identique refusé, validation par un tiers, export audité et neutralisé, approbation au montant du dossier. Passée le 17 novembre 2026 (un défaut corrigé : l'empreinte incluait l'horodatage du calcul).

## Activation en production (non faite)

1. Sauvegarde Neon, branche jetable, `npx prisma migrate deploy` puis `check-quotes.ts`.
2. Migration en production.
3. `QUOTES_ENABLED=true` sur Vercel (exige `PURCHASE_REQUESTS_ENABLED=true`) et redéploiement.
