# Seed AtoutPrix — bilan du 13 novembre 2026

## Analyse du schéma réel

La production possède les migrations foundations et catalog_import. Elle contient les identités, organisations et rôles, fournisseurs, acheteurs, pays/villes/zones, catalogue, variantes, offres, tarifs, stocks, livraison, historique et audit. Elle ne contient aucune table de commandes. Les champs `isDemo` du schéma local appartiennent à un travail en cours non déployé ; aucune migration de schéma n’a été exécutée pour ce seed.

Le seed utilise le pilote PostgreSQL `pg` déjà présent, avec requêtes paramétrées et insertions par lots de 200 maximum. Ce choix permet de cibler uniquement les colonnes présentes en production sans utiliser les valeurs par défaut `isDemo` du client Prisma local en avance sur cette base. Aucun ALTER, CREATE TABLE, migrate ou db push n’est exécuté par le seed.

## Génération

- Entrée TypeScript : `scripts/seed-atoutprix.ts`.
- Générateur : `scripts/seed/plan.ts`, Faker 10.6.0 verrouillé, graine `20261113`, date fixe `2026-11-13T12:00:00.000Z`.
- Persistance et archivage : `scripts/seed/store.ts`.
- Tag stable : **ATP-SEED-ML-V1**. Identifiants UUID déterministes, préfixes de références, noms DÉMO et manifeste immuable dans `audit_logs`.
- Source : CSV extrait du XLS de Bamako, onglet ordinateurs, lignes 12, 24 et 38. Le script vérifie le SHA-256 du XLS original dans `data/incoming` contre la provenance du CSV avant génération. Conserver les sources et l’extraction pour reproduire le seed.
- Produits et unités issus du XLS. Sociétés, acheteurs, tarifs et stocks générés localement. Prénoms/noms choisis dans un petit vocabulaire malien avec Faker ; villes Bamako et Sikasso ; monnaie XOF. Adresses d’e-mail sur `example.invalid`, jamais de vrai destinataire.
- Les statistiques historiques TTC 2021 sont conservées dans les snapshots privés. Les tarifs commerciaux simulés sont générés indépendamment. Le taux de 18 % sert uniquement à la simulation et ne constitue pas une validation fiscale.

Les fournisseurs restent PENDING ; utilisateurs non vérifiés, membres inactifs, acheteurs professionnels non vérifiés. Produits, variantes, villes/zones, offres et livraisons sont inactifs. Aucun privilège de connexion n’est attribué aux comptes fictifs. L’échantillon est stocké en production pour préparation et archivage, mais n’est pas une démonstration publique active.

## Échantillon chargé en production

| Entité | Nombre |
|---|---:|
| Pays référencé (Mali, partagé si déjà présent) | 1 |
| Villes / zones fictives | 2 / 2 |
| Catégorie informatique | 1 |
| Fournisseurs / acheteurs organisations | 2 / 2 |
| Utilisateurs acheteurs / adhésions | 2 / 2 |
| Produits XLS / variantes | 3 / 3 |
| Offres / stocks | 6 / 6 |
| Tarifs (public, quantité et professionnel, deux villes) | 36 |
| Règles de livraison | 12 |
| Snapshots de prix | 6 |
| Commandes simulées dans le fichier local uniquement | 3 |
| Commandes enregistrées en base | **0** |

90 lignes de référence vérifiées (dont le pays, éventuellement préexistant), plus un manifeste d’audit. Chaque commande locale référence un acheteur, une offre, une variante et une destination du jeu ; le montant TTC est calculé depuis les prix et frais générés. Aucun stock n’est réservé et aucune commande n’est persistée faute de modèle correspondant. Ajouter des commandes en base nécessite une proposition de modèle puis l’accord utilisateur avant migration.

## Commandes

Prévisualisation sans connexion à la base :

```sh
npm run seed:preview
```

Chargement transactionnel en production explicitement demandé :

```sh
npm run seed:apply -- --production --actor ADRESSE_ADMIN_VERIFIEE
```

Archivage logique du seul tag, à déclencher quand souhaité :

```sh
npm run seed:archive -- --production --actor ADRESSE_ADMIN_VERIFIEE
```

L’acteur doit être vérifié et posséder `catalog:publish`. Le verrou transactionnel évite les chargements concurrents du même tag. Une réexécution vérifie le hash du plan, toutes les lignes et leurs valeurs : elle n’écrase pas les modifications administratives et refuse un jeu altéré ou archivé. Les conflits annulent la transaction.

L’archivage désactive les lignes appartenant au manifeste, suspend les fournisseurs fictifs et marque produits/organisations supprimés logiquement. Il préserve les historiques et l’audit, ne supprime pas le pays partagé ni les données hors tag. Il a été testé en mémoire, pas exécuté sur la production. Les utilisateurs fictifs non vérifiés restent conservés pour l’intégrité des relations.

## Validation

Test PostgreSQL embarqué (PGlite), avec exactement les deux migrations présentes en production : génération identique à deux reprises ; insertion et contrôle des FK ; seconde exécution sans duplication ; produits/offres non publics ; nombre de colonnes inchangé ; archivage idempotent ; refus de réensemencer le tag archivé. Contrôle TypeScript et lint ciblé réussis.

Chargement réel réussi : `production: true`, `reused: false`, `checked: 90`, `schemaChanges: 0`. Une seconde exécution vérifie la réutilisation du même manifeste.

Plan et brouillons de commandes : `data/reports/seed/ATP-SEED-ML-V1.json`. Dernier bilan : `data/reports/seed/ATP-SEED-ML-V1-validation.json`. Hash déterministe du plan : `927a981ccd4b300c82336202aaa2363f06b2f19017268ed47ded1e9c06ee4613`.

## Jeu de comparaison ATP-SEED-ML-V2 — 16 novembre 2026

Demandé par l’utilisateur pour tester les comparaisons fournisseurs. Générateur : `scripts/seed/comparison-plan.ts` (graine `20261116`, sans source XLS). Même stockage, vérification et archivage que V1 ; les identifiants V1 sont inchangés (hash `927a98…` vérifié).

| Entité | Nombre |
|---|---:|
| Villes / zones de démo (Bamako Centre et Périphérie, Sikasso, Ségou) | 3 / 4 |
| Catégories (informatique, fournitures de bureau) | 2 |
| Fournisseurs | 5 |
| Produits / variantes | 12 / 12 |
| Offres / stocks | 48 / 48 |
| Tarifs | 411 |
| Règles de livraison | 162 |

Cas couverts : 4 fournisseurs sur 5 par produit ; profils « prix bas, délai long », « express, plus cher », « forte dégressivité » (palier 50), « stock limité » (3 à 8 unités) et « Bamako Centre uniquement » ; paliers publics 1/10, tarif professionnel ; frais majorés en périphérie et hors Bamako ; un tarif expiré très bas que le moteur doit ignorer. Taxe simulée de 18 %, non validée.

> Depuis décembre 2026, le mode `demo=true` et `/demo/instat` sont retirés : ce jeu reste en base, inactif, et n’est plus affiché nulle part. Il peut être archivé avec `npm run seed:archive -- --set=comparison`. Le texte ci-dessous décrit l’état antérieur.

Toutes les lignes sont inactives et marquées DÉMO : elles n’apparaissent que dans le mode démo (`/demo`, `demo=true`), dont les filtres acceptent désormais le préfixe `ATP-SEED-ML-` (V1 et V2). Le comparateur réel, le catalogue public et le décompte d’offres actives ne sont pas affectés (contrôle après chargement : 0 offre active). Le mode démo n’affiche pas les tarifs professionnels sans adhésion réelle à une entreprise DÉMO vérifiée.

```sh
npm run seed:comparison:preview
npm run seed:comparison:apply -- --production --actor ADRESSE_ADMIN_VERIFIEE
npm run seed:archive -- --set=comparison --production --actor ADRESSE_ADMIN_VERIFIEE
```

Chargement en production réussi : `reused: false`, `checked: 761`, `schemaChanges: 0`, hash `15bba12d…`. Visible dans `/demo` après déploiement des filtres élargis.
