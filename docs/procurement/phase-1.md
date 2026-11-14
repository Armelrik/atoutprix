# Phase 1 — comptes entreprise et approbations

Réalisation locale du 14 novembre 2026, après la demande de poursuivre la prochaine étape. Aucune migration, attribution de rôle ou donnée commerciale écrite sur Neon pendant cette réalisation. Aucun e-mail envoyé. Aucun déploiement effectué.

## Livré

- `/entreprise` : sélection parmi les organisations du compte, invitations à accepter, équipe, départements, politiques, demandes et historique.
- `/admin/entreprises` : création d'une entreprise acheteuse au Mali et désignation d'un administrateur déjà vérifié. L'accès aux prix professionnels n'est pas validé automatiquement.
- Six rôles entreprise cumulables, quatre rôles fournisseur et cinq rôles plateforme définis. Les permissions fournisseur et support/finance préparent leurs modules futurs ; elles n'activent pas ces portails.
- Permissions serveur par organisation ; exceptions ALLOW/DENY, refus prioritaire ; contrôle des membres actifs et organisations non supprimées. Les anciens rôles plateforme ne deviennent pas des rôles entreprise.
- Invitations privées liées à l'adresse vérifiée, valables sept jours, révocables ; l'acceptation recontrôle les droits de l'émetteur. Invitation visible dans l'application, sans envoi automatique d'e-mail.
- Gestion des rôles, département et plafond financier, avec révision et audit. Aucune modification de ses propres habilitations ; conservation d'un administrateur capable de gérer les membres/politiques. Les membres portant des rôles historiques ou fournisseur ne sont pas réécrits par ce parcours.
- Politiques par seuil XOF et département, sans recouvrement au même périmètre. La politique départementale prime sur la générale. Une politique est immuable sauf archivage ; les dossiers existants conservent sa version.
- Demandes chiffrées et motivées, clé d'idempotence, niveaux ordonnés, rejet ou demande de modification, motif obligatoire. Rôle d'étape, plafond et département sont revérifiés au moment de décider. Pas d'auto-approbation et approbateur distinct à chaque niveau.
- Décisions et audits immuables, transactions sérialisables, révisions concurrentes rejetées. Les clés composites empêchent les relations inter-organisations ; les contraintes différées imposent la cohérence état/historique.
- Portée pays explicite pour le responsable pays, contrôlée lors de la création d'entreprise. Les autres fonctionnalités plateforme existantes gardent leurs permissions explicites ; aucun droit commercial ancien n'est ajouté au responsable pays.

## Migration proposée

`prisma/migrations/202611140001_procurement_identity/migration.sql` ajoute huit tables : départements, permissions individuelles, invitations, politiques, étapes, demandes, décisions et portées pays.

Tables exactes : `departments`, `member_permissions`, `organization_invitations`, `approval_policies`, `approval_steps`, `approval_requests`, `approval_decisions`, `platform_country_grants`.

Trois colonnes sont ajoutées aux membres : département nullable, plafond nullable et révision par défaut zéro. Les rôles/permissions sont ajoutés au référentiel, sans attribuer de rôle à un utilisateur existant. Une collision avec un rôle Procurement préexistant bloque le lot pour examen. La migration est transactionnelle. Les tables catalogue, prix historiques, offres, commandes et sessions ne sont ni supprimées ni transformées. Les triggers des commandes restent intacts.

## Activation sur environnement isolé

1. Comparer l'historique distant aux migrations locales et vérifier la cible. Ne pas appliquer aveuglément les migrations du dépôt.
2. Appliquer la migration examinée sur une branche/base isolée, puis vérifier le retour arrière applicatif. Les tests locaux utilisent PGlite, pas la production.
3. Garder `PROCUREMENT_ENABLED=false` jusqu'à application de la migration. Activer `PROCUREMENT_ENABLED=true` uniquement sur l'environnement testé, puis redémarrer l'application. `.env.local` n'a pas été modifié par cette tranche.
4. Attribuer explicitement à un opérateur vérifié le droit de créer les entreprises. Le script propose un aperçu par défaut :

```sh
node --import tsx scripts/grant-procurement.ts operateur@example.test --country=ML
```

L'option `--apply`, à ajouter seulement après vérification de la cible et de l'autorisation, attribue le rôle pays et journalise l'opération. Sans `--country`, l'attribution cible l'opérateur commercial global. Ce script n'a pas été exécuté pendant la réalisation.

5. L'opérateur crée l'entreprise via `/admin/entreprises`. Son administrateur invite un acheteur et des approbateurs, définit leurs départements/plafonds puis crée une politique. Chaque invité se connecte avec son adresse vérifiée et accepte dans `/entreprise`.
6. Recetter une demande avec le manager puis le DAF, un refus, une révocation et une tentative d'accès depuis une autre entreprise.

## Contrats et limites

API : `GET/POST /api/organizations`, `POST /api/organizations/invitations`, `GET/POST /api/organizations/[organizationId]`. Les commandes sont validées par Zod, limitées à 32 Kio et protégées par contrôle d'origine sur les mutations. Les retours privés ne sont pas mis en cache. Les permissions sont revérifiées dans les services, y compris dans les transactions.

Ce socle approuve une demande autonome (objet, motif, montant TTC livraison incluse). Il ne crée aucune commande et ne réserve aucun stock. Le lien versionné aux besoins et offres sera ajouté dans les phases 2/3/5. Une demande rejetée ou à modifier reste immuable ; une nouvelle demande est nécessaire dans cette tranche. Aucune API d'exécution de commande n'est exposée.

Les listes sont bornées aux 100 premiers éléments et l'interface le signale ; pagination à étendre pour les organisations plus volumineuses. L'interface crée un ou deux niveaux ; le service en accepte jusqu'à cinq. Les notifications sortantes, délégations, gestion autonome des membres fournisseur, budgets et workflows complets relèvent des phases suivantes.

Les exceptions individuelles de prix professionnel ne sont pas éditables ici : le parcours historique garde sa vérification d'entreprise et ses permissions existantes. Les rôles nouvellement attribués portant `comparison:professional` restent soumis à cette vérification.

Les tests unitaires de services utilisent des doublures Prisma ; les tests SQL utilisent PostgreSQL embarqué. Une recette authentifiée avec plusieurs comptes et une vérification de concurrence multiconnexion sur Neon isolé restent nécessaires avant activation en production. Aucun résultat local ne prouve une intégration fournisseur ou une transaction commerciale réelle.

## Validation locale

- 138 tests unitaires et d'intégration réussis (20 fichiers), dont 26 nouveaux tests ciblés.
- 12 tests Playwright réussis, dont les protections des nouveaux espaces/API sans session.
- Lint, format, validation Prisma, build et typecheck réussis.
- Les vérifications finales des contraintes SQL et des services ont été relancées après renforcement de l'audit et du contrôle de lecture avant décision.
- La recette authentifiée multi-comptes sur Neon isolé reste à effectuer avant activation réelle.

## Mise en production autorisée — 14 novembre 2026

L'utilisateur a demandé de continuer et de pousser en production. La migration a été appliquée sur la branche isolée `atoutprix-procurement-check-20261114`, puis sur `production`. Le script `scripts/check-procurement.ts` a validé des sessions NextAuth réelles, invitations, équipes, politiques, approbation à deux niveaux, isolation inter-organisations, plafonds, refus d'auto-approbation et révocation. Deux requêtes concurrentes sur Neon ont produit un succès et un conflit, sans double décision. Une soumission répétée conserve le même identifiant. Aucune commande créée par cette recette.

Une branche sans compute `atoutprix-before-procurement-20261114` (`br-cold-lake-bav4vsyr`) conserve l'état antérieur ; expiration prévue le 22 novembre à 00:00, heure de Paris. Revenir au déploiement Vercel précédent permet un rollback applicatif sans supprimer les nouvelles tables. Une restauration de données resterait une opération distincte à examiner.

La variable Vercel de production `PROCUREMENT_ENABLED=true` active le module. Aucun fournisseur, prix, stock, entreprise cliente ou achat fictif n'a été ajouté à la production par ce déploiement. Les fixtures de recette appartiennent exclusivement à la branche jetable.

Contrôle post-migration : 43 produits, 6 offres et 3 commandes conservés ; zéro demande Procurement en production. L’unique administrateur de catalogue vérifié reçoit le rôle `platform:country-manager` limité à `ML`, avec audit, pour créer les entreprises depuis `/admin/entreprises`. Aucun autre utilisateur existant n’est promu.
