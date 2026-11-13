# Commandes — proposition à approuver

État du 13 novembre 2026. **Aucune modification de production effectuée.** La proposition est dans `prisma/proposals/orders/`, hors du dossier de migrations exécutables.

## Périmètre exact proposé

| Table | Rôle |
|---|---|
| `purchase_orders` | Acheteur utilisateur/organisation, ville et zone, total XOF, échéance, statut, clé d’idempotence et tag de seed |
| `supplier_orders` | Répartition d’une commande par fournisseur, total correspondant |
| `purchase_order_lines` | Référence d’offre et snapshot immuable du produit, unité, conditionnement, quantité, prix HT, taxes et livraison |
| `stock_reservations` | Réservation liée à une ligne et son offre, quantité, échéance et libération |

Cette tranche porte sur **brouillon → réservation → annulation/expiration**. Elle ne valide aucun paiement, ne déclenche aucune commande fournisseur et ne confirme aucune livraison. Statuts proposés : DRAFT, RESERVED, CANCELLED, EXPIRED. Les étapes après paiement seront définies dans une tranche distincte.

Les clés étrangères empêchent une zone rattachée à une autre ville, une offre rattachée au mauvais fournisseur ou une réservation sur une autre offre que celle de sa ligne. Les index couvrent acheteurs, fournisseur, destination, échéances, tag et relations principales. Une clé d’idempotence est unique par utilisateur.

## Montants et stock

Les montants XOF utilisent Decimal et l’arrondi à l’unité, comme le comparateur. Les contraintes vérifient les quantités, taux entre 0 et 1, montants non négatifs, calculs de ligne, somme des lignes par fournisseur et total de commande. Les contrôles de totaux sont différés jusqu’à la fin de transaction pour permettre une création atomique.

Les réservations incrémentent le stock réservé par UPDATE conditionnel uniquement si le disponible suffit. Une annulation libère les réservations dans la même transaction ; réitérer l’annulation ne libère pas une seconde fois. L’expiration exige une échéance atteinte ; son déclenchement automatique par un worker reste à implémenter. Prix, lignes et répartition fournisseur sont immuables après insertion. Aucune suppression physique de commande ou réservation n’est prévue.

La livraison reste calculée par offre, conformément au comparateur actuel. Aucun regroupement commercial des frais de plusieurs produits d’un même fournisseur n’est supposé.

## Seed et test réalisés

L’adaptateur `scripts/seed/orders.ts` convertit les trois brouillons déterministes du seed Faker/XLS en commandes DRAFT taguées `ATP-SEED-ML-V1`. Il ne réserve aucun stock et ne contacte aucun fournisseur. Il n’est pas branché à la commande de seed de production.

`node --import tsx scripts/check-order-seed.ts` utilise une base PostgreSQL embarquée neuve :

```text
productionModified: false
first:  { created: 3, reused: 0 }
second: { created: 0, reused: 3 }
reservations: 0
```

Totaux simulés : 498 078, 1 026 836 et 1 161 474 XOF. Le rapport privé est `data/reports/seed/orders-proposal-validation.json`.

`npm run test -- tests/integration/orders-proposal.test.ts` : quatre tests passent. Ils couvrent réservation et refus d’une seconde demande excédentaire, rollback sur total incorrect, immutabilité et réservation manquante, annulation idempotente, transition interdite, clé dupliquée et zone d’une autre ville. Ce test séquentiel ne constitue pas une recette de concurrence multiconnexion sur Neon : celle-ci reste requise avant un checkout réel.

`node --import tsx scripts/check-order-schema.ts` assemble le fragment Prisma avec les relations inverses dans un dossier temporaire, valide le résultat et supprime le fichier temporaire. `prisma/schema.prisma` et le schéma de production restent inchangés par cette tranche.

## Limites avant mise en service

Le service de checkout, les API privées et leurs autorisations, la revalidation de l’offre/du prix accepté et de l’appartenance acheteur, l’adresse et les coordonnées de livraison, les audits métier des transitions, le worker d’expiration, les paiements et le cycle d’exécution fournisseur ne sont pas implémentés par cette proposition. Les triggers protègent l’intégrité ; ils ne remplacent pas ces contrôles applicatifs.

Les tables peuvent servir au seed et à la prochaine tranche de développement, mais ne constituent pas un parcours de commande commercial exploitable. Les tables de production existantes et les données réelles ne doivent pas être modifiées pour faire passer le seed.

## Accord attendu avant production

Autoriser uniquement l’ajout des **quatre tables de commandes**, de leurs clés/index et des fonctions/triggers décrits dans `prisma/proposals/orders/migration.sql`, puis le chargement des **trois commandes DRAFT de démonstration**. Aucune réservation de stock ni donnée client réelle ne sera créée par ce chargement.

L’ancienne migration locale `202611120001_demo_data` reste un changement distinct et non autorisé : ne pas exécuter aveuglément `db:deploy`, qui inclurait aussi cette migration. Le plan de déploiement doit isoler la proposition approuvée avant exécution.
