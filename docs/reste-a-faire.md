# Audit et roadmap du reste à faire — 16 novembre 2026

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
| Comparateur (TTC Decimal, paliers, zones, public/pro, anonymisation) | Livré | Oui, mais **aucune offre réelle active** (6 offres démo inactives) |
| Administration offres/prix/stock (`/admin/offres`) | Livré, côté plateforme uniquement | Oui |
| Villes : 15 villes XLS du Mali | Livré | Oui, **aucune zone de livraison** |
| Commandes : 4 tables, triggers, réservations | Schéma uniquement | Migration appliquée, **aucun service, API ni écran** |
| Procurement phase 1 (entreprises, membres, invitations, départements, politiques, approbations) | Livré | Oui (`PROCUREMENT_ENABLED=true`), zéro entreprise cliente |
| Procurement phase 2 (listes de besoins, caractéristiques, CSV, matching) | Livré localement, recetté sur branche jetable | **Non** : non commité, migration `202611140002` non appliquée, drapeau désactivé |

### Constats de l'audit

1. **Phase 2 non commitée** : 9 fichiers modifiés et 10 nouveaux (migration, services, routes, tests). Risque de perte et CI non exécutée dessus.
2. **Branche Neon de sauvegarde** `atoutprix-before-procurement-20261114` expire le **22 novembre**. Décider de la prolonger ou d'accepter son expiration avant d'appliquer la migration phase 2.
3. **Pas de limitation de débit sur les API `/api/organizations/**`** (7 routes) alors que les routes publiques, auth et import en ont une (`src/lib/rate-limit.ts`). Les mutations sont protégées par origine, taille et révision, mais l'import CSV et le matching sont coûteux.
4. **En-têtes de sécurité incomplets** : pas de `Content-Security-Policy` dans `next.config.ts` (HSTS est fourni par Vercel).
5. **Pas d'observabilité** : aucune instrumentation, suivi d'erreurs ou alerte. Les incidents en production ne seront vus que par les utilisateurs.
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

- [ ] Relire puis commiter la phase 2 ; laisser la CI passer (build + Playwright inclus).
- [ ] Décider du sort de la branche Neon de sauvegarde avant le 22 novembre.
- [ ] Appliquer `202611140002_purchase_requests` : branche jetable → recette `check-purchase-requests.ts` → production, avec nouvelle branche de sauvegarde. Activer `PURCHASE_REQUESTS_ENABLED` sur Vercel seulement ensuite.
- [x] Limite par utilisateur sur les 7 routes `/api/organizations/**` (`limitSignedInUser` dans `src/lib/http.ts`, réponse 429 + `Retry-After`) — 16 nov.
- [x] CSP en `Report-Only` dans `next.config.ts` ; test Playwright sans violation — 16 nov. **Reste** : passer en mode bloquant après quelques jours sans violation en production.
- [x] Journal structuré des erreurs serveur (`src/instrumentation.ts`, logs Vercel, sans données sensibles) — 16 nov. **Reste** : service de suivi d'erreurs (Sentry ou équivalent, compte à créer) et alerte de disponibilité.
- [x] Docs obsolètes déplacées dans `docs/archive/` ; README pointe vers ce fichier — 16 nov.

### Jalon 1 — Pilote commercial vendable (2–3 semaines, dépend de D1, D2, D7)

Objectif : une démonstration avec de **vrais prix** à Bamako.

- [ ] Zones de livraison et règles fournisseur réelles pour Bamako (D1).
- [ ] Onboarding fournisseur côté plateforme : création, vérification, profil (l'admin `/admin/offres` existe ; ajouter le parcours de validation).
- [ ] **Import CSV des offres/prix/stocks** (aujourd'hui seul le catalogue s'importe) : mapping, aperçu, rapprochement SKU ↔ variante, historique, publication par lot. Réutiliser le pipeline `catalog-imports.ts`.
- [ ] Publier les 2–3 fournisseurs pilotes ; désactiver/archiver le seed `ATP-SEED-ML-V1`.
- [ ] Vérification des entreprises acheteuses pour l'accès aux prix professionnels (aujourd'hui manuel, aucun écran).
- [ ] Domaine propre + expéditeur authentifié (SPF/DKIM/DMARC), `NEXTAUTH_URL` mis à jour.
- [ ] `robots.ts`, `sitemap.ts`, métadonnées Open Graph, page produit publique indexable.
- [ ] Recette authentifiée complète sur Vercel (admin, téléchargement S3) — jamais faite à distance selon `deployment.md`.

### Jalon 2 — Procurement phase 3 : devis et comparaison privés (3–4 semaines)

Spécification : `procurement/functional-specifications.md` §5.

- [ ] Modèle : documents privés, devis et lignes, association aux lignes de besoin, dossiers de comparaison versionnés (paquet de migration P3).
- [ ] Saisie manuelle de devis ; dépôt PDF/XLS/XLSX/CSV dans S3 avec propriétaire organisationnel et quarantaine.
- [ ] Extraction déterministe CSV/XLSX (sans IA) avec brouillon à corriger.
- [ ] Comparaison à périmètre identique : HT/TVA/TTC, livraison allouée, garantie, délai, conformité ; « coût inconnu ≠ 0 », non-comparabilité signalée.
- [ ] Dossier figé + export CSV (échappement des formules) et PDF.
- [ ] Relier la demande d'approbation (phase 1) à un dossier versionné au lieu d'un montant libre.
- [ ] Tests d'isolation documentaire inter-organisations.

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
- [ ] Audit d'accessibilité (clavier, contrastes, lecteurs d'écran) et performance (Core Web Vitals).
- [ ] Sauvegarde/restauration documentée et testée ; runbook d'incident.
- [ ] Politique de confidentialité, CGU/CGV, mentions légales (dépend de D3, D10).
- [ ] Purge/rétention des données selon D10.

### Après le MVP (phases 6–8)

- Assistance IA : extraction de devis, parsing de besoins — après accord coûts/confidentialité.
- Programmation (rappels, préparation de commandes récurrentes) ; exécution automatique verrouillée.
- ERP, location, enchères inversées, extension Sénégal/Côte d'Ivoire/Burkina/Bénin (sélecteur déjà présent, aucune donnée).

## 4. Ordre recommandé

1. **Jalon 0 cette semaine** (perte de travail et branche de sauvegarde datée).
2. **Jalon 1 dès réception de D1/D2** : c'est lui qui rend le produit démontrable au client ; sans offres réelles, tout le reste est invisible.
3. Puis **jalon 2 ou 3** selon la cible du pilote : entreprises (devis/approbations) → jalon 2 ; particuliers et achat direct → jalon 3.
4. Jalons 4, 5, 6 ensuite ; jalon 7 en continu.

Total indicatif jusqu'au MVP transactionnel (jalons 0–5, 7) : **environ 4 à 5 mois** pour un développeur, hors délais de décision client.
