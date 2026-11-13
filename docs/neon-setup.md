# Raccordement Neon — 11 novembre 2026

Projet demandé : `gentle-thunder-92778662`, organisation `org-sparkling-frost-31383302`, branche `production`. L’accès est vérifié ; région AWS Francfort (`eu-central-1`). Les deux migrations versionnées ont été appliquées après une recette réussie sur une branche temporaire. Le bucket privé `assets` est provisionné et les neuf variables Neon sont présentes dans `.env.local` (exclu de Git).

## Configuration locale préparée

- `neon.ts` déclare le bucket privé `assets`. Auth.js reste le fournisseur d’authentification applicatif ; aucune migration vers Neon Auth n’est demandée.
- Prisma et `@prisma/adapter-pg` sont conservés. `DATABASE_URL` sert à l’application ; `DIRECT_URL`, puis `DATABASE_URL_UNPOOLED`, servent aux migrations. Les scripts chargent `.env.local` avant `.env`, sans remplacer l’environnement du processus.
- Le client S3 serveur utilise explicitement `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `AWS_ACCESS_KEY_ID` et `AWS_SECRET_ACCESS_KEY`, avec `forcePathStyle: true`. Il ne retombe pas sur les autres identifiants AWS de la machine.
- Lorsqu’un endpoint stockage est configuré, chaque CSV validé est archivé avant le staging sous `imports/sources/<sha256>.csv`. Une erreur d’archivage empêche la création du lot. Les écritures SQL et S3 ne constituent pas une transaction distribuée : un échec SQL peut laisser une source sans lot, réutilisée lors d’une nouvelle tentative identique.
- `GET /api/admin/imports/:id/source` exige `imports:review`, résout la clé côté serveur et impose un téléchargement sans cache. Aucun endpoint public ne sert les sources. Les anciens lots sans source archivée renvoient 404.
- `npm run neon:check` vérifie une écriture/lecture transactionnelle temporaire PostgreSQL, l’accès Prisma aux tables, un upload/download S3 identique, le refus de lecture anonyme et le nettoyage de sa propre sonde. Aucune donnée métier synthétique n’est créée.

## Incidents observés

1. `npm i -g neon@latest` : échec `EACCES` sur `/usr/local/lib/node_modules/neon`. Repli `npx --yes neon@latest` utilisé.
2. `neon init` : `.neon`, `neon.ts`, dépendances et plugin Codex créés ; installation complémentaire des skills Gemini/Windsurf refusée, car Node 22.17.0 est inférieur au minimum 22.20.0 du CLI de skills. Les skills du plugin Codex sont bien présents et ont été consultés.
3. `neon deploy` : connexion navigateur lancée, puis `Authentication timed out after 60 seconds`. Aucun déploiement confirmé, aucun fichier de secrets récupéré et aucune migration distante appliquée.

## Déploiement et recette réels

Après connexion navigateur, `neon config plan` a annoncé seulement `+ bucket assets`. `neon deploy` a créé le bucket et récupéré les variables. L’inspection préalable de production a trouvé zéro table applicative : aucune donnée existante n’a été remplacée.

Une branche `atoutprix-migration-check-20261111` issue de production a reçu les deux migrations. `scripts/check-neon.ts` a réussi sur cette branche, puis `scripts/check-neon-import.ts` a démarré l’application compilée et réalisé le parcours HTTP authentifié complet contre Neon : session Auth.js en base, upload CSV, archivage S3, téléchargement identique, mapping, décision, revue, publication et nouvelle tentative idempotente. La donnée fournisseur injectée dans le CSV de test n’apparaît pas dans la réponse catalogue publique. L’accès anonyme à la source est refusé. Le compte et les données de recette appartenaient uniquement à la branche jetable ; aucun e-mail n’a été envoyé.

Les migrations ont ensuite été appliquées à `production` avec `npm run db:deploy`, puis la sonde PostgreSQL/S3 y a réussi. La table temporaire et l’objet technique ont été supprimés. Aucun produit, fournisseur ou compte administrateur de démonstration n’a été créé en production.

Commandes de contrôle réutilisables :

```sh
npm run neon:check
npm run build
npm run start -- --hostname 127.0.0.1
```

La recette HTTP exige une branche dont le nom commence par `atoutprix-migration-check-`, ses variables exportées dans un fichier privé et une compilation existante : `node --env-file=.env.neon-check --import tsx scripts/check-neon-import.ts`. Elle crée des fixtures ; supprimer ensuite sa branche. Elle refuse la branche `production`.

Le SMTP Auth.js n’est pas provisionné par cette opération. `neon deploy` provisionne les services backend ; il ne publie pas le site Next.js sur un hébergeur frontend.

## Références consultées

Skills installés `neon`, `neon-postgres`, `neon-object-storage`, plugin `neon-postgres` 3.0.6. Documentation officielle : [configuration Object Storage](https://neon.com/docs/storage/get-started), [compatibilité S3](https://neon.com/docs/storage/s3-compatibility). La région Francfort du projet prend en charge Object Storage.

## Preuves locales obtenues

```text
npm run build
✓ Compiled successfully in 7.3s
✓ Generating static pages using 7 workers (10/10)

npm test
Test Files  11 passed (11)
Tests       83 passed (83)

npm run test:e2e
7 passed (24.9s)
```

Lint, TypeScript et formatage validés. Playwright démarre l’application locale et vérifie notamment le refus d’accès anonyme au téléchargement des sources. Ils sont désormais complétés par les tests distants ci-dessous.

## Preuves distantes obtenues

```text
neon deploy
Applied changes
  + bucket assets
Pulled 9 Neon variables into .env.local

npm run db:deploy
All migrations have been successfully applied.

npm run neon:check
PASS PostgreSQL : écriture/lecture transactionnelles ; table temporaire supprimée.
PASS Prisma : tables catalogue et imports accessibles.
PASS Object Storage : upload/download identiques ; lecture anonyme refusée.
PASS Object Storage : sonde supprimée.

Recette HTTP sur branche temporaire
PASS HTTP : session Auth.js réelle, CSV archivé dans Neon et téléchargé à l’identique ; accès anonyme refusé.
PASS HTTP : mapping → décision → revue → publication Prisma ; nouvelle tentative idempotente ; donnée fournisseur absente de l’API publique.
```

Les incidents d’installation globale et d’installation complémentaire des skills restent documentés comme historiques. Le délai d’authentification a été résolu. Le pilote `pg` signale un futur changement de sémantique de `sslmode=require` ; avec la version verrouillée, ce mode valide actuellement le certificat comme `verify-full`. Aucun contournement TLS n’a été ajouté.

La branche temporaire `br-lucky-frog-bak63qdz` a été supprimée via l’API Neon (HTTP 200), avec ses fixtures. Le fichier local `.env.neon-check` a également été supprimé. La liaison `.neon` et `.env.local` ciblent toujours `production`.

Nouvelle compilation après configuration réelle : `Environments: .env.local`, `Compiled successfully in 4.6s`, 83 tests réussis. Aucun secret n’apparaît dans ce rapport.

Contrôle de la compilation démarrée avec la branche `production` :

```text
npm run start -- --hostname 127.0.0.1
✓ Ready in 387ms
PASS HTTP /: 200
PASS HTTP /api/public/catalog: 200, configured=true
PASS HTTP /api/public/locations: 200, configured=true
PASS HTTP administration: 401 sans session
```

Le site reste hébergé localement ; le backend Neon est distant. Restent hors de cette recette : livraison des liens e-mail SMTP, hébergement public du site et données commerciales réelles.
