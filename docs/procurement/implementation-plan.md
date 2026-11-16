# Plan de réalisation et migrations non destructives

Phase 0 : documentation seulement. Aucun fichier Prisma/SQL, fonctionnalité ou donnée distante modifié. Aucun script de seed, publication, migration ou vérification SMTP exécuté.

## Ordre proposé

| Phase | Tranche concrète | Sortie exigée avant validation suivante |
| --- | --- | --- |
| 1 | Gestion organisations/membres, départements, permissions et portées ; politiques et premières décisions auditables | Tests inter-organisations et plafonds, écrans membres/politiques, absence d'escalade |
| 2 | Brouillon multi-lignes, attributs catégoriels, exigences, matching justifié | Création/reprise/import structuré et cas introuvable |
| 3 | Pièces/devis privés, saisie et extraction contrôlée, comparaison/export | Dossier explicable, contrôle des coûts inconnus, confidentialité |
| 4 | Portail fournisseur, disponibilité et imports commerciaux | Autonomie limitée à son organisation, historique et prix figés |
| 5 | Modèles, consultations, circuits complets, budgets et notifications | Réutilisation, validation multi-niveaux, rejet bloquant et audit |
| 6 | Extraction avancée et assistant IA configurable | Brouillons sourcés, correction et confirmation humaine, limites de coût |
| 7 | Programmation rappel/préparation ; conception exécution autorisée | Reprise sans doublons et révocation ; réel toujours désactivé sans recette dédiée |
| 8 | Conception séparée ERP/location/monétisation | Contrats, versions et prestataires validés avant implémentation |

Le prompt place les premières approbations en phase 1 et le workflow complet en phase 5 : poser un moteur unique en phase 1, le relier aux besoins en phase 2 puis l'étendre en phase 5. Aucune commande réelle n'est nécessaire pour démontrer les permissions et décisions de phase 1.

## Paquets de migrations proposés (non générés)

1. **P1 Identité** : départements, invitations, permissions membre, périmètres plateforme ; clés/index organisationnels. **P1 Approbations** : politiques versionnées, étapes, instances et événements. Ajouter seulement les permissions approuvées, sans attribution globale automatique.
2. **P2 Besoins** : demandes, versions, lignes, définitions d'attributs par catégorie, exigences et matches. Conserver toutes les anciennes valeurs attributaires.
3. **P3 Devis** : documents privés, devis/lignes, associations aux besoins, comparaisons/snapshots et validations. Aucun lien public automatique.
4. **P4 Fournisseurs** : disponibilité et conditions, imports commerciaux/lignes, remises partenaires et historique ; garder les imports historiques intacts.
5. **P5 Circuits** : modèles/versions/lignes, consultations/invitations/réponses, budgets/engagements et outbox ; étendre le moteur P1 sans créer un second moteur.
6. **P6 IA** : traitements d'extraction, suggestions et validations humaines, référence de configuration modèle sans secret.
7. **P7 Programmation** : planifications, autorisations bornées, exécutions et journaux ; liens optionnels aux commandes après revue des triggers.
8. **P8** : pas de tables spéculatives dans le MVP ; migrations séparées après spécification contractuelle.

## Procédure de migration après autorisation

1. Vérifier en lecture seule l'environnement cible et `_prisma_migrations`, comparer aux trois migrations locales (`202611100001_foundations`, `202611100002_catalog_import`, `202611130001_orders`). Ne pas rejouer le fragment `prisma/proposals/orders` si déjà appliqué. Les propositions demo-data restent hors chaîne exécutable.
2. Travailler sur une base/branche isolée du projet existant. Aucun changement de `.env.local` ou de branche distante pendant cette phase 0. Préparer un point de restauration adapté à l'environnement avant tout déploiement ultérieur.
3. Générer une migration additive sur l'environnement isolé, relire SQL et triggers, vérifier absence de DROP/TRUNCATE/renommage destructif ou ajout NOT NULL incompatible. Ne pas réécrire une migration déjà appliquée.
4. Ajouter d'abord tables/champs optionnels et index. Pour données existantes, backfill par lots avec compteurs, contrôle de cohérence et reprise ; pas d'inférence de droits ou d'attributs vérifiés. Poser les contraintes fortes après validation des données. Évaluer les verrous sur volumes représentatifs.
5. Pour les commandes protégées, privilégier des tables de liaison nouvelles ; tout changement de trigger ou backfill demande une proposition SQL dédiée. Conserver les snapshots et tests d'intégrité.
6. Exécuter sur base vide puis copie de schéma/données de test : anciennes requêtes, nouveaux parcours, contraintes, idempotence, concurrence multiconnexion, isolement, lint, types, tests, build et E2E.
7. Présenter diff SQL, comptes avant/après, résultats et rollback applicatif. Déployer uniquement le lot validé, fonctionnalités désactivées jusqu'à recette. Ne pas lancer `db:deploy` aveuglément avec migrations non examinées.
8. Retour arrière : désactiver fonctionnalité et revenir au code compatible ; conserver nouvelles tables et données pour diagnostic. Pas de down migration supprimant les données. Restauration distante uniquement selon incident et accord approprié.

## Recette transversale attendue

Tests de services et API : utilisateur absent, membre inactif, rôle insuffisant, organisation supprimée, IDs étrangers, export/pièce privée, concurrence de révision. Tests SQL : clés composites, décisions uniques, rollback, budgets, réservations. E2E authentifiés sur environnement isolé : entreprise A/B, fournisseur A/B, demandeur/OB/manager/auditeur. Un test avec doublure Prisma n'est pas une preuve de concurrence réelle sur Neon.

## Vérifications de cet audit

Résultats consignés en fin d'audit ci-dessous. Les suites utilisent des fixtures et PGlite ; elles ne modifient pas Neon. Playwright désactive base et authentification dans son serveur isolé. Le build génère le client Prisma et les artefacts locaux, sans appliquer de migration.

Audit initial : 112 tests Vitest (18 fichiers), lint, build et 11 tests Playwright réussis. Un premier typecheck lancé pendant le build a rencontré des fichiers `.next/types` régénérés ; le recontrôle séquentiel a réussi. Le premier lancement Playwright a été bloqué par le sandbox (écoute locale), puis réussi avec l'autorisation d'exécution locale. Aucune migration distante exécutée.

## Passage à la phase 1

L'utilisateur a demandé « on continue la prochaine etape » après l'annonce de la phase 0 : réalisation locale de la phase 1 autorisée. L'application en production reste distincte.

Réalisation et activation de la phase 1 : [phase-1.md](phase-1.md).

## Passage à la phase 2

Après la mise en production de la phase 1, l'utilisateur a demandé « on continue avec la suite ». La phase 2 est implémentée et vérifiée localement ainsi que sur une branche Neon isolée. Résultats et limites : [phase-2.md](phase-2.md). La phase 3 reste distincte, en attente de validation.
