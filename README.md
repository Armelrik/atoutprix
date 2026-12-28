# Atoutprix

Socle de marketplace pour particuliers et entreprises au Mali, en XOF. Next.js App Router, React, TypeScript strict, Tailwind et composants shadcn/ui, PostgreSQL Neon/Prisma et Auth.js. Identité visuelle teal.

**État et reste à faire :** voir [docs/reste-a-faire.md](docs/reste-a-faire.md) (audit et roadmap à jour).

## Démarrage local

Node.js ≥ 22.12 et npm requis.

```sh
npm ci
npm run db:generate
cp .env.example .env
npm run dev
```

Ouvrir http://localhost:3000. Sans configuration Neon, l’accueil fonctionne et affiche un catalogue vide explicite. Aucun produit, fournisseur ou tarif fictif n’est injecté.

Pour activer les données, renseigner `DATABASE_URL` avec la connexion poolée Neon et `DIRECT_URL` avec sa connexion directe, toutes deux privées et avec TLS. Le CLI Prisma utilise `DIRECT_URL`, l’application `DATABASE_URL`. Les variables ne doivent jamais être préfixées par `NEXT_PUBLIC_`.

Les deux migrations ont été testées sur PostgreSQL embarqué et sur une branche Neon jetable, puis appliquées à la branche `production` du projet demandé. Sur une branche Neon de développement vide et vérifiée :

```sh
npm run db:validate
npm run db:migrate
```

Ne pas exécuter cette commande contre une production. Aucun script ne provisionne de service externe.

## Connexion et permissions

Auth.js utilise des sessions en base et des liens e-mail à usage unique, valables 15 minutes. Définir `NEXTAUTH_URL` (origine exacte), `NEXTAUTH_SECRET`, `EMAIL_SERVER` (URL SMTP) et `EMAIL_FROM`. Générer un secret local avec `openssl rand -base64 32`. Aucun compte ou accès administrateur par défaut. L’envoi SMTP réel reste à valider avec le prestataire configuré.

Après une première connexion vérifiée, un opérateur autorisé possédant les accès serveur peut attribuer uniquement la permission de revue des imports à un compte existant :

```sh
npm run access:grant-import-reviewer -- adresse-du-compte-verifie
```

Cette commande modifie la base ciblée et écrit un audit ; elle n’a pas été exécutée pendant la création du projet. Elle ne crée pas d’utilisateur.

L’accès aux tarifs professionnels exige une adhésion active à une organisation non supprimée, un profil acheteur professionnel vérifié et la permission d’organisation `comparison:professional`. Les opérations d’inscription et de vérification d’entreprise restent à développer ; aucune auto-attribution n’est permise par l’API.

## Analyse et prévisualisation des imports

Déposer les vrais fichiers `.csv` dans `data/imports/`, puis :

```sh
npm run imports:analyze
```

L’analyse récursive lit les colonnes avant mapping et génère `data/reports/inventory.json`, `mapping.md` et un rapport JSON par empreinte. Les sources et rapports détaillés sont exclus de Git. Aucun CSV n’était présent dans ce dossier lors de la vérification initiale ; le rapport indique donc zéro fichier. La commande est manuelle, pas un observateur de dossier automatique.

L’espace `/admin/imports` permet de prévisualiser le CSV, choisir les correspondances de colonnes et examiner toutes les lignes par pages de 20. Chaque ligne reçoit une décision justifiée : créer un produit distinct, rattacher à une variante compatible ou écarter. Modifier le mapping annule les décisions et la revue précédentes. Les lots récents peuvent être repris.

La validation passe le lot à `READY` sans publication. Une seconde action, protégée par `catalog:publish`, publie atomiquement le catalogue après confirmation du caractère public des libellés. Limites : 5 Mo, 10 000 lignes analysées, 250 lignes retenues par publication. Les références source restent privées ; aucun fournisseur, prix, stock ou offre n’est importé. Les lots publiés sont immuables et une nouvelle tentative retourne leur résultat sans duplication. Voir [le parcours détaillé](docs/catalog-import.md).

Pour attribuer également la permission de publication à un compte déjà vérifié, l’opérateur serveur utilise :

```sh
npm run access:grant-import-reviewer -- adresse-du-compte-verifie --publish
```

Cette attribution est auditée ; elle n’a pas été exécutée pendant le développement.

Le fichier historique XLS reste dans `data/incoming/`. Son rapport est dans [docs/xls-analysis.md](docs/xls-analysis.md). L’analyseur dédié `scripts/import-csv/analyze_xls.py` nécessite `xlrd==2.0.2`. Le parcours CSV refuse les XLS renommés.

## Comparaison

`/comparaison` est l’unique parcours de comparaison des offres : produit, quantité et livraison, offres. L’accueil, le catalogue, les fiches produit, la réservation et les listes de besoins des entreprises y mènent avec leurs critères déjà remplis. Construire ces liens avec `comparisonHref` (`src/features/comparison/criteria.ts`), jamais à la main.

La recherche avance par étapes, chacune ne chargeant que ses données : type de produit, caractéristiques, puis quantité, accessoires et livraison. Les types et caractéristiques (`src/features/catalog/guide.ts`) sont lus dans le titre et la description publics. Une information absente ou contradictoire reste non précisée ; une caractéristique vérifiée prime sur le texte. Chaque offre indique les accessoires inclus dans son prix, choisis dans une liste fermée (`src/features/commerce/accessories.ts`) pour rester comparables et ne rien révéler du fournisseur ; les résultats se filtrent sur cette liste. Le catalogue se filtre par type de produit et affiche un titre court (`displayName`), la désignation complète restant sur la fiche.

L’adresse porte les critères : `q`, `categorie` (`famille` dans les anciens liens), `produit` (slug), `variante`, `ville`, `zone`, `quantite`, `entreprise`. Un lien complet rejoue la comparaison aux prix du moment ; une valeur invalide est ignorée. `entreprise` ne donne aucun droit : le serveur vérifie l’adhésion.

En attendant de vrais fournisseurs, `scripts/sample-offers/add.sql` ajoute des offres fictives aux produits publiés et `remove.sql` les retire. Leur fournisseur commence par « DÉMO » : le comparateur les annonce comme des exemples, la réservation les refuse et elles disparaissent d’un produit dès qu’une offre réelle y est livrée dans la zone choisie.

La comparaison des devis privés d’une entreprise reste dans son espace : elle porte sur des documents reçus, pas sur les offres du catalogue. `/demo` est une visite fictive, sans lien avec les offres.

Le moteur compare une variante, une ville, une zone, un type d’acheteur et une quantité. Le moteur exclut les fournisseurs non approuvés, offres inactives, prix hors validité, devises étrangères, stocks insuffisants et zones non desservies. Les quantités réservées sont soustraites. Une disponibilité non renseignée ne vaut pas un stock confirmé.

Le classement retient le total TTC avec livraison, puis le délai et le jeton opaque pour départager. Un professionnel conserve l’accès aux prix publics lorsque ceux-ci sont meilleurs. Les paliers applicables sont évalués et le total le plus bas est retenu pour chaque offre. Les prix historiques 2021 ne sont jamais utilisés comme offres actuelles.

Les taux sont des fractions explicites (ex. `0.18` est un taux de test, aucune fiscalité malienne n’est présumée). Les calculs utilisent Decimal : sous-total HT et taxe arrondis séparément au franc XOF, arrondi demi-supérieur, puis addition des postes. Cette convention technique devra être confirmée avec les règles comptables retenues avant paiements.

## Vérifications

```sh
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Les tests PostgreSQL utilisent PGlite en mémoire, sans URL de base distante. Les fixtures sont exclusivement dans les tests. Playwright lance un serveur local isolé sans secrets ni connexion base ; la comparaison dans le formulaire utilise des réponses de test interceptées. La connexion SMTP/Neon et le parcours administrateur authentifié complet restent à vérifier avec leurs services configurés.

Le verrouillage npm contient des versions exactes. Deux overrides documentés dans `docs/implementation.md` évitent des dépendances vulnérables. Ne pas lancer `npm audit fix --force` sans revue.

## Périmètre livré

Accueil responsive, sélection catalogue/ville/zone, moteur de comparaison et API, configuration Auth.js/RBAC, schéma Prisma et migration SQL, analyse CSV, staging administrateur, publication contrôlée du catalogue et tests. Commandes, paiement réel, tableaux de bord commerciaux, import des offres/tarifs et enchères restent dans la roadmap. Aucun déploiement réalisé. Le dossier `atp_olds/` est conservé comme référence séparée et n’est pas utilisé par l’application.

## Anciennes versions et reprise client

L'audit de `atp_olds/` est disponible dans [docs/legacy-audit.md](docs/legacy-audit.md). Le logo et le symbole historiques sont repris à l'identique ; leur provenance est enregistrée dans `docs/legacy-assets.json`. Le [support de relance client](docs/client-relaunch.md) distingue la version de travail présentable des prochaines étapes métier. Aucun message n'a été envoyé au client.

## Configuration Neon par le CLI

Le raccordement demandé est décrit dans [docs/neon-setup.md](docs/neon-setup.md). `neon.ts` déclare un bucket privé et `.neon` cible le projet fourni. Les deux migrations et le bucket privé sont déployés ; les tests réels PostgreSQL/S3 et le parcours d’import HTTP sur branche isolée ont réussi. Après provisionnement, les scripts lisent `.env.local` ou `.env` ; `DATABASE_URL_UNPOOLED` est reconnu pour les migrations et les variables `AWS_*` servent au stockage privé des sources CSV. `npm run neon:check` fournit une sonde des deux services avec nettoyage.

## Visite guidée et invitations

La page /demo est autonome. Les 500 produits, les 50 fournisseurs et les simulations restent dans le navigateur. Certains articles (ordinateurs, tablette, imprimante laser, chaise) se configurent avec caractéristiques et accessoires, à des suppléments fictifs (`src/app/demo/options.ts`). Un changement de profil, un redémarrage ou une actualisation efface les modifications. L’ancien second comparateur /demo/instat et le paramètre `demo=true` des API publiques ont été retirés ; l’adresse redirige vers /comparaison.

Avant mise en service, appliquer la migration 202612220001_access_requests via le processus de déploiement Prisma, vérifier NEXTAUTH_URL et le SMTP et confirmer qu’un utilisateur existant possède la permission globale access-requests:review. Sur une base neuve, provisionner ce premier responsable avant d’ouvrir les inscriptions. Ne jamais donner cette permission aux visiteurs de la démo.

Les comptes existants peuvent se connecter. Une nouvelle adresse doit être acceptée dans /admin/demandes avant d’utiliser /connexion. Exception : une adresse invitée par une entreprise se connecte directement tant que l’invitation est en cours. La validation envoie une invitation à demander un lien personnel et ne crée aucune adhésion professionnelle. Si l’envoi échoue, l’approbation reste acquise et l’opérateur peut réessayer après 30 secondes. Une seule demande est conservée par adresse, y compris après un refus.

Les compteurs cumulés de vues et de simulations ne contiennent aucun identifiant visiteur. Ils sont indicatifs et ne permettent pas d’attribuer une inscription à une visite précise. Les demandes contiennent des coordonnées personnelles et doivent être gérées selon la politique de conservation de l’exploitant.

Les limites de débit publiques s’appliquent par visiteur (réseau fourni par Vercel, enregistré sous forme d’empreinte) et les liens de connexion à cinq par adresse e-mail et par quart d’heure. Derrière un autre hébergeur que Vercel, adapter src/lib/visitor-limit.ts : sans cet en-tête, tous les visiteurs partagent le même compteur.

## Tableau de bord de gestion

Depuis Mon compte, ouvrir Administration. Les rubriques dépendent des permissions existantes. La revue des demandes donne accès aux statistiques agrégées, aux dossiers et à leur historique. Le taux d’activation compte les comptes créés après l’envoi de l’invitation et vérifiés, rapportés aux invitations envoyées. Les visites ne sont pas rattachées à des personnes.

La gestion des offres reste réservée à offers:manage. Les imports de catalogue nécessitent imports:review et la publication exige catalog:publish. Les acheteurs et entreprises utilisent les habilitations globales ou celles du Mali. Aucun rôle n’est attribué depuis cette interface.

Les imports acceptent CSV et XLSX. Pour Excel, placer les en-têtes sur la première ligne de la première feuille. Mettre les codes avec zéros initiaux au format texte. Les valeurs sont converties localement en CSV avant analyse. Le serveur reçoit le CSV et applique les validations existantes. Conserver le classeur original séparément.

Dans Scénarios de démo, choisir une référence, une quantité et une destination puis copier le lien. Il ne contient pas de coordonnées client et ne modifie aucun prix. Les indices du produit et de la zone dépendent de l’ordre du catalogue de démonstration.

## Catégories du catalogue

Trois niveaux au plus (rayon, type, sous-type), définis dans `src/features/catalog/taxonomy.ts` et enregistrés dans la table `categories`. Une catégorie sans produit publié n’est pas affichée. `npm run categories:preview` montre le classement sans rien écrire ; `npm run categories:apply` crée les catégories manquantes et range les produits restés à un niveau trop général, sans défaire un classement fait à la main. À lancer après l’ajout d’un rayon.
