# Audit et roadmap du reste à faire — 16 novembre 2026 (mis à jour le soir)

Point de reprise unique. Remplace la numérotation de `archive/roadmap.md` (ancienne) en s'appuyant sur le plan Procurement (`procurement/implementation-plan.md`) et les arbitrages ouverts de `decisions.md`.

## 1. État vérifié

### Contrôles exécutés le 16 novembre (arbre de travail local, phase 2 non commitée)

| Contrôle | Résultat |
| --- | --- |
| `npm run lint` | OK |
| `npm run typecheck` | OK |
| `npm run format:check` | OK |
| `npm test` | 179 tests / 23 fichiers OK |
| `npm audit --omit=dev` | 0 vulnérabilité connue |
| Build et Playwright | non relancés pendant cet audit (13 scénarios OK selon `procurement/phase-2.md`) |

### Ce qui fonctionne

| Domaine | État | En production ? |
| --- | --- | --- |
| Socle (Next 16, Prisma 7, Neon, Auth.js e-mail Brevo, RBAC, S3 privé, CI GitHub, Vercel) | Livré | Oui |
| Catalogue : import CSV, mapping, CREATE/MATCH/SKIP, publication atomique, `/catalogue`, `/admin/catalogue` | Livré | Oui (43 produits, lot informatique Bamako) |
| Comparateur (TTC Decimal, paliers, zones, public/pro, anonymisation) | Livré | Oui, mais **aucune offre réelle active**. Jeu de démo `ATP-SEED-ML-V2` chargé (5 fournisseurs, 12 produits, 48 offres inactives), visible dans `/demo` après fusion de la PR #2 |
| Administration offres/prix/stock (`/admin/offres`) | Livré, côté plateforme uniquement | Oui |
| Prix de référence INSTAT 2021 (15 villes, non validés) | Chargés, tag `ATP-REF-INSTAT-2021-V1` (`reference-prices.md`) | Oui (18 nov.), visibles seulement dans l'espace devis, donc pas avant `QUOTES_ENABLED` |
| Villes : 15 villes XLS du Mali | Livré | Oui : zone « Toute la ville » active pour chacune (16 nov.), **sans règle de livraison fournisseur** |
| Commandes : 4 tables, triggers, réservations | Schéma uniquement | Migration appliquée, **aucun service, API ni écran** |
| Procurement phase 1 (entreprises, membres, invitations, départements, politiques, approbations) | Livré | Oui (`PROCUREMENT_ENABLED=true`), zéro entreprise cliente |
| Procurement phase 2 (listes de besoins, caractéristiques, CSV, matching) | Livré (PR #1), recetté sur branche jetable | **Oui** depuis le 16 nov. : migration `202611140002` appliquée, `PURCHASE_REQUESTS_ENABLED=true` |
| Procurement phase 3 (devis externes, dossiers de comparaison, repères INSTAT) | Livré (PR #3, #4), recetté sur branche jetable | **Oui** depuis le 5 déc. : migration `202611170001_quotes` appliquée, `QUOTES_ENABLED=true`, production redéployée |

### Constats de l'audit

1. **Phase 2 non commitée** : 9 fichiers modifiés et 10 nouveaux (migration, services, routes, tests). Risque de perte et CI non exécutée dessus.
2. **Branche Neon de sauvegarde** `atoutprix-before-procurement-20261114` expire le **22 novembre**. Décider de la prolonger ou d'accepter son expiration avant d'appliquer la migration phase 2.
3. **Pas de limitation de débit sur les API `/api/organizations/**`** (7 routes) alors que les routes publiques, auth et import en ont une (`src/lib/rate-limit.ts`). Les mutations sont protégées par origine, taille et révision, mais l'import CSV et le matching sont coûteux.
4. ~~En-têtes de sécurité incomplets~~ : CSP bloquante avec rapports de violation depuis le 16 nov. (HSTS fourni par Vercel).
5. ~~Pas d'observabilité~~ : journal structuré des erreurs et des violations CSP, sonde de disponibilité GitHub Actions (16 nov.). Pas encore de suivi d'erreurs agrégé (Sentry) ni de rétention longue des logs (offre Vercel Hobby).
6. **SEO de base absent** : pas de `robots`, `sitemap`, ni d'images Open Graph ; 13 pages seulement définissent des métadonnées.
7. **Dette documentaire** : `roadmap.md`, `orders-proposal.md` et `commercial-handoff.md` étaient obsolètes ; déplacés dans `archive/` le 16 novembre. `prisma/proposals/orders` est encore lu par `tests/integration/orders-proposal.test.ts` et `scripts/check-order-seed.ts` : le conserver tant qu'ils ne sont pas migrés vers le schéma principal.
8. **Listes plafonnées à 100 éléments** sans pagination (membres, demandes, politiques).
9. **Invitations sans e-mail** : l'invité doit savoir qu'il doit se connecter ; aucune boîte d'envoi transactionnelle.
10. **Tests de services sur doublures Prisma** : la concurrence réelle n'est prouvée que par les scripts de recette manuels (`check-procurement.ts`, `check-purchase-requests.ts`), pas en CI.
11. **Domaine et expéditeur** : site sur `*.vercel.app`, expéditeur Brevo sans domaine authentifié (SPF/DKIM/DMARC).

## 2. Décisions métier bloquantes (côté client)

Rien de transactionnel ne peut ouvrir sans elles. À obtenir en priorité, en parallèle du travail technique.

| # | Décision | Bloque |
| --- | --- | --- |
| D1 | Villes **réellement desservies**, zones, frais et délais de livraison ; qui livre | Comparateur utile, commandes |
| D2 | Premiers **fournisseurs pilotes** et leurs tarifs/stocks actuels (questionnaire : `supplier-pilot.md`) | Toute offre réelle |
| D3 | Rôle juridique : vendeur ou intermédiaire ; qui facture produit, livraison, commission | Commandes, paiement |
| D4 | Fiscalité (TVA, arrondi XOF) validée par un comptable | Affichage TTC définitif |
| D5 | Modèle économique : commission, abonnement, frais d'inscription | Monétisation |
| D6 | Prestataire de paiement (Orange Money, Wave, carte, virement) | Paiement |
| D7 | Politique de stock : stock vérifié seul, ou aussi « sur commande » | Commandes, portail fournisseur |
| D8 | Moment où l'identité fournisseur est révélée à l'acheteur | Commandes, devis |
| D9 | Seuils d'approbation réels des entreprises pilotes | Recette Procurement client |
| D10 | Durées de conservation (CSV, données personnelles, audits, pièces) | Mise en production complète |
| D11 | Méthode d'affichage des « économies » | Indicateurs marketing |

## 3. Roadmap

Estimations indicatives pour un développeur, hors attente des décisions client.

### Jalon 0 — Sécuriser l'existant (immédiat, 1–2 jours)

- [x] Phase 2 commitée et fusionnée (PR #1) — 16 nov.
- [x] Nouvelle sauvegarde Neon `atoutprix-before-purchase-requests-20261116` (expire le 30 nov.) ; l'ancienne `atoutprix-before-procurement-20261114` peut expirer le 21 nov. — 16 nov.
- [x] `202611140002_purchase_requests` : recette `check-purchase-requests.ts` OK sur `atoutprix-needs-check-20261116`, appliquée en production, drapeau activé et production redéployée — 16 nov.
- [ ] Fusionner la PR #2 (zones par défaut, présélection de zone, démo V2, CSP bloquante, sonde) puis vérifier `/demo` en production et le premier passage de la sonde dans l'onglet Actions.
- [x] Branches Neon jetables `atoutprix-needs-check-20261116` et `atoutprix-commerce-check-20261112` supprimées — 16 nov.
- [x] Limite par utilisateur sur les 7 routes `/api/organizations/**` (`limitSignedInUser` dans `src/lib/http.ts`, réponse 429 + `Retry-After`) — 16 nov.
- [x] CSP **bloquante** dans `next.config.ts` (politique sans nonce recommandée par Next pour garder les pages statiques ; aucune ressource externe) ; violations journalisées par `/api/csp-report` (`atoutprix.csp_violation`, sans paramètres d'URL) ; test Playwright sans violation — 16 nov.
- [x] Journal structuré des erreurs serveur (`src/instrumentation.ts`, logs Vercel, sans données sensibles) — 16 nov.
- [x] Alerte de disponibilité : `.github/workflows/uptime.yml` sonde l'accueil et `/api/public/locations` toutes les 15 min, ouvre un ticket `incident` (e-mail GitHub) et le ferme au retour — 16 nov. Active une fois fusionnée sur `main` ; URL réglable par la variable de dépôt `PRODUCTION_URL`.
- Optionnel, reporté au jalon 7 : suivi d'erreurs agrégé (Sentry ou équivalent), qui demande un compte et un DSN côté client.
- [x] Docs obsolètes déplacées dans `docs/archive/` ; README pointe vers ce fichier — 16 nov.

### Jalon 1 — Pilote commercial vendable (2–3 semaines, dépend de D1, D2, D7)

Objectif : une démonstration avec de **vrais prix** à Bamako.

- [ ] Zones de livraison et règles fournisseur réelles pour Bamako (D1).
- [x] Onboarding fournisseur côté plateforme : création et approbation/suspension motivée dans `/admin/offres` (existant) ; l'import refuse les fournisseurs suspendus et n'active pas les non approuvés.
- [x] **Import CSV des offres/prix/stocks** : `/admin/offres/import`, modèle CSV, aperçu ligne à ligne, rapprochement SKU ↔ variante, publication tout ou rien, historique et audit (`docs/offer-import.md`) ; recette Neon OK — 16 nov.
- [ ] Publier les 2–3 fournisseurs pilotes ; désactiver/archiver le seed `ATP-SEED-ML-V1`.
- [x] Vérification des entreprises acheteuses : `/admin/acheteurs`, décision motivée, contrôle de version, audit (`organizations.buyer-verify`) — 16 nov.
- [ ] Domaine propre + expéditeur authentifié (SPF/DKIM/DMARC), `NEXTAUTH_URL` mis à jour. **5 déc.** : `www.atoutprix.site` est rattaché à Vercel, mais `atoutprix.site` et `www` ont encore deux enregistrements A (LWS `213.255.195.59` et Vercel `216.198.79.1`) : une partie des visiteurs reçoit la page 404 de LWS. Supprimer l'enregistrement LWS chez le registraire.
- [x] `robots.ts`, `sitemap.ts` (produits publiés, régénéré toutes les heures), Open Graph, fiche produit publique `/catalogue/[slug]` avec données structurées — 16 nov. Présélection du produit dans le comparateur depuis la fiche (`/comparaison?variante=…`) — 14 déc.
- [ ] Recette authentifiée complète sur Vercel (admin, téléchargement S3) — jamais faite à distance selon `deployment.md`.

### Jalon 2 — Procurement phase 3 : devis et comparaison privés

Spécification : `procurement/functional-specifications.md` §5. Réalisation : `procurement/phase-3.md` (17 nov., données fictives, recette Neon OK). **Activé en production le 5 décembre** : sauvegarde Neon `atoutprix-before-quotes-20261205` (expire le 19 déc.), recette `check-quotes.ts` OK sur `atoutprix-quotes-check-20261205`, migration appliquée, `QUOTES_ENABLED=true` et redéploiement.

- [x] Modèle : pièces privées, devis et lignes, association aux lignes de besoin, dossiers de comparaison versionnés et immuables.
- [x] Saisie manuelle de devis ; dépôt PDF/XLS/XLSX/CSV dans le stockage privé avec propriétaire organisationnel. **Reste** : antivirus/quarantaine réelle (contrôle de signature seulement).
- [x] Extraction déterministe CSV avec brouillon à corriger. **Reste** : XLSX (dépendance à choisir).
- [x] Comparaison à périmètre identique : HT/TVA/TTC, livraison allouée, garantie, délai, conformité ; « coût inconnu ≠ 0 », non-comparabilité signalée.
- [x] Dossier figé + export CSV (formules neutralisées, audité) et vue imprimable (PDF navigateur).
- [x] Demande d'approbation adossée à un dossier validé (montant imposé).
- [x] Tests d'isolation inter-organisations (PGlite + recette HTTP).
- [x] Repères INSTAT 2021 dans l'espace devis (indicatifs, hors classement et dossiers) ; 55 394 prix chargés en production sous le tag `ATP-REF-INSTAT-2021-V1`, archivables par `npm run reference:archive` (`reference-prices.md`) — 18 nov.
- [x] Activé en production — 5 déc. **Reste** : première recette authentifiée avec une entreprise pilote.

### Jalon 3 — Commandes (3–4 semaines, dépend de D3, D7, D8)

Le schéma existe ; tout le reste est à faire.

- [ ] Service commandes : panier → brouillon → réservation → confirmation/annulation/expiration, sur les tables existantes.
- [ ] Job d'expiration des réservations (cron Vercel) idempotent.
- [ ] Concurrence sans survente testée sur Neon (pas seulement PGlite).
- [ ] Sous-commandes fournisseur et suivi (confirmation, expédition, livraison).
- [ ] Adresses de livraison, écrans acheteur (historique, détail, annulation).
- [ ] Commande issue d'un dossier Procurement approuvé (bloquée sans approbation).
- [ ] Boîte d'envoi transactionnelle (outbox) + e-mails : invitation, commande, approbation requise.

### Jalon 4 — Portail fournisseur (phase 4, 3–4 semaines)

- [ ] Espace `/fournisseur` : membres, catalogue, offres, paliers, zones, disponibilité (IN_STOCK, ON_DEMAND…).
- [ ] Import CSV/XLSX autonome par le fournisseur, différentiel, sans suppression implicite.
- [ ] Réception et traitement des sous-commandes attribuées.
- [ ] Réponses aux consultations (prépare le jalon 5).
- [ ] Tests de refus d'accès fournisseur croisé.

### Jalon 5 — Paiement et monétisation (3–5 semaines, dépend de D3–D6)

- [ ] Interface `PaymentProvider` + implémentation simulée (bloquée en production).
- [ ] Intégration du prestataire choisi en sandbox ; webhooks signés et idempotents.
- [ ] Commissions/abonnements selon D5, factures, reversements fournisseurs, rapprochement.
- [ ] Remboursements et litiges.

### Jalon 6 — Procurement phase 5 : modèles, consultations, budgets (3–4 semaines)

- [ ] Modèles de listes versionnés et duplicables.
- [ ] Consultations fournisseurs (invitation, réponses privées versionnées).
- [ ] Extension du moteur d'approbation existant (pas de second moteur) : multi-niveaux complets, nouvelle version après modification.
- [ ] Budgets par département/période, engagements vs dépenses.
- [ ] Notifications via l'outbox du jalon 3. Pagination de toutes les listes plafonnées à 100.

### Jalon 7 — Mise en production complète (2 semaines, en continu dès le jalon 3)

- [ ] E2E authentifiés multi-comptes en CI (base Neon de branche par PR ou PGlite).
- [ ] Suivi d'erreurs agrégé (Sentry ou équivalent) et rétention des logs.
- [ ] Audit d'accessibilité (clavier, contrastes, lecteurs d'écran) et performance (Core Web Vitals).
- [ ] Sauvegarde/restauration documentée et testée ; runbook d'incident.
- [ ] Politique de confidentialité, CGU/CGV, mentions légales (dépend de D3, D10).
- [ ] Purge/rétention des données selon D10.

### Après le MVP (phases 6–8)

- Assistance IA : extraction de devis, parsing de besoins — après accord coûts/confidentialité.
- Programmation (rappels, préparation de commandes récurrentes) ; exécution automatique verrouillée.
- ERP, location, enchères inversées, extension Sénégal/Côte d'Ivoire/Burkina/Bénin (sélecteur déjà présent, aucune donnée).

## 4. Ordre recommandé

1. **Jalon 0 terminé** côté technique : il reste à fusionner la PR #2 et à surveiller les logs `atoutprix.csp_violation` les premiers jours. Faire une première recette réelle des listes de besoins avec une entreprise pilote (D9).
2. **Jalon 1 dès réception de D1/D2** : c'est lui qui rend le produit démontrable au client ; sans offres réelles, tout le reste est invisible.
3. Puis **jalon 2 ou 3** selon la cible du pilote : entreprises (devis/approbations) → jalon 2 ; particuliers et achat direct → jalon 3.
4. Jalons 4, 5, 6 ensuite ; jalon 7 en continu.

Total indicatif jusqu'au MVP transactionnel (jalons 0–5, 7) : **environ 4 à 5 mois** pour un développeur, hors délais de décision client.
