# Architecture et impacts sur l'existant

Proposition de phase 0, sans modification applicative ni migration.

## Structure

Conserver le monolithe modulaire Next.js. Les pages et composants appellent des services serveur ; les routes font validation Zod, origine, authentification et limites de débit. Chaque service métier contrôle aussi son contexte autorisé, pour rester sûr lorsqu'il est appelé par un job ou une action serveur.

Modules proposés : `organizations`, `purchase-requests`, `attributes`, `quotes`, `approvals`, `supplier-portal`, `templates`, `ai`, `schedules`. Garder les calculs purs dans `src/features/`, les transactions et accès Prisma dans `src/server/services/`, les adaptateurs privés dans `src/lib/`. Réutiliser les services catalogue/comparaison/stockage ; ne pas appeler directement une route publique depuis un service privé pour récupérer des données sensibles.

Nouvelles surfaces proposées : `/entreprise/[organizationId]/besoins`, `/devis`, `/approbations`, `/modeles`, `/programmations` et `/fournisseur/[organizationId]`. APIs privées sous `/api/organizations/[organizationId]/...`, avec sélection explicite des champs et `private, no-store`. Conserver les routes publiques existantes.

## Autorisation et isolation

Construire un contexte serveur à partir de la session, membre actif, organisation non supprimée, rôles/permissions et portées. Les exceptions individuelles proposées sont ALLOW/DENY ; DENY prime, aucune exception n'élève au rôle plateforme ni ne contourne seuil ou approbation. Ne jamais accepter les permissions du client. Les droits professionnels existants restent une condition distincte.

Chaque agrégat privé porte `organizationId`. Requêtes filtrées par propriétaire ; relations privées vérifiées par clés composites `(organizationId, id)` là où possible. Index `(organizationId, status, createdAt)` et relations référencées indexées. Les notifications, caches, exports, pièces et jobs suivent la même portée. Identifiants opaques ne remplacent pas les permissions.

Pour les consultations, l'organisation acheteuse reste propriétaire ; un destinataire fournisseur obtient un accès explicite à sa seule invitation et réponse. Ne jamais lui exposer les offres concurrentes ou devis externes. L'accès plateforme aux dossiers privés exige une permission dédiée et un motif audité.

RLS en défense supplémentaire : option à étudier sur branche isolée, pas un prérequis supposé actif. Aucun accès direct navigateur à PostgreSQL.

## Modèle cible et réutilisation

| Existant | Évolution additive proposée | Risque/compatibilité |
| --- | --- | --- |
| Organizations/members/roles/permissions | Départements, invitations, permissions individuelles, portées pays | Conserver clés et affectations ; ne pas dupliquer `organization_roles` |
| ProductAttribute/Value | Définition typée liée à l'attribut, association catégorie, valeur typée et statut de vérification | Conserver les textes ; conversion ambiguë en attente, jamais garantie technique |
| SupplierOffer/Price/Inventory | Mode de disponibilité, fraîcheur, conditions, remises partenaires explicites | Ne pas convertir automatiquement un stock zéro en disponibilité sur commande |
| ImportBatch/Row | Nouveau lot commercial par organisation relié à la provenance | Préserver staging historique et unicité globale existante ; unicité par organisation pour nouveaux imports privés |
| AuditLog | Portée organisationnelle optionnelle, événements système dédiés | Garder l'acteur humain requis des anciens logs, pas de faux utilisateur robot |
| PurchaseOrder et lignes | Liens optionnels vers dossier/version/approbation/exécution | Trigger actuel interdit les changements hors statut : ne pas prévoir un backfill UPDATE naïf |
| PriceHistory | Réutiliser snapshots, version et acteur | Aucun remplacement rétroactif de prix de commande |
| SourceDocument/ReferencePriceObservation | Aucun changement nécessaire en MVP | Prix 2021 isolés des prix commerciaux |

Les tables commandes ont des triggers SQL non entièrement représentés par Prisma. Relire le SQL généré et conserver ces invariants lors de chaque migration. Leur cycle actuel ne comporte pas CONFIRMED/PAID : ajouter un cycle réel nécessitera une tranche séparée avec tests de transitions.

## Cohérence métier

Montants Decimal, devise explicite, arrondi XOF actuel par sous-total/taxe conservé. Pas de calcul financier en float. Quantités entières de conditionnements pour le premier pilote ; fractions et conversions d'unités nécessitent un arbitrage. Livraison actuellement calculée par offre : aucun regroupement fournisseur supposé.

Révisions optimistes sur brouillons, transactions pour soumission/décision/engagement/réservation, contraintes uniques pour idempotence et événements append-only. Un dossier approuvé identifie exactement sa version et son montant. Les commandes utilisent un snapshot immuable, jamais une relation vers le prix courant comme seule preuve.

Le calcul multi-lignes réutilise les règles du moteur actuel mais conserve un instantané privé enrichi (garantie, conformité, conditions, raisons de non-comparabilité). Le DTO public ne doit pas être enrichi avec l'identité fournisseur.

## Documents et traitements différés

Réutiliser le client S3 privé. Ajouter métadonnées de propriétaire, type, taille, empreinte, statut de contrôle et rétention. Clés opaques préfixées par organisation ; déduplication limitée à l'organisation pour éviter les fuites d'existence. Télécharger seulement après contrôle serveur ; noms assainis, téléchargement en pièce jointe, pas de rendu actif non fiable.

Une table outbox conserve les tâches dans la transaction métier. Worker idempotent avec lease, tentatives bornées, journal d'échec et reprise. Hébergement/ordonnanceur à choisir, sans nouveau service provisionné ici. Aucun envoi SMTP, job distant, extraction IA ou achat dans une transaction SQL longue.

Les versions de politique, définitions d'attributs, modèles, exigences et comparaisons sont conservées pour expliquer les décisions passées. Suppression logique métier ; politique de conservation et effacement des documents à valider avec le client.
