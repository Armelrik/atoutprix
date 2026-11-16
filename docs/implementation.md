# État d’implémentation — 10 novembre 2026

La demande utilisateur de créer le projet lève l’attente de validation de la phase 1. Elle confirme aussi particuliers et entreprises, prix publics/professionnels, paliers de quantité, ville et zone, anonymisation fournisseur, configuration Neon et préparation d’import CSV. Les décisions commerciales non précisées restent ouvertes.

## Code livré

- Application Next.js App Router/React en TypeScript strict, Tailwind, configuration shadcn/ui et bouton réutilisable basé sur Radix. Accueil français teal, responsive, comparateur, états vides/erreurs/chargement, connexion et administration imports.
- Prisma 7 et adapter PostgreSQL, connexion Neon exclusivement serveur avec variables d’environnement ; génération et migration initiale locale sans connexion distante.
- Tables identité/Auth.js, organisations et permissions, catalogue/variantes/attributs, villes/zones, fournisseurs/offres/prix/stock/livraison, historique, observations historiques et staging/audit. Les tables commerce et monétisation du modèle logique restent à ajouter avec leurs services dans les phases suivantes.
- Contraintes SQL : montants positifs, taux 0–1, périodes valides, quantité et stock réservé, absence de périodes incompatibles pour un même seuil de prix, périmètre des rôles et historique immuable. Les seuils différents peuvent se recouvrir ; le moteur évalue le meilleur total applicable.
- Moteur Decimal TTC avec prix publics et professionnels autorisés, quantité et livraison. Sélection Prisma limitée et sérialisation publique en liste blanche. Tests couvrant les données confidentielles injectées en entrée et les refus d’autorisation.
- Analyse CSV locale, suggestions de correspondance, aperçu privé, détection des répétitions, staging idempotent en base et revue administrative auditée. Publication catalogue contrôlée implémentée ; aucun import réel exécuté.

## Choix de versions

Versions exactes enregistrées dans `package.json`/`package-lock.json`. Next.js 16.4.6, React 19.3.1, Prisma 7.10.1 et NextAuth/Auth.js 4.24.15 stable. La version NextAuth 5 consultée est encore bêta ; elle n’est pas retenue. TanStack Table 8.21.3 est disponible pour les futurs tableaux ; la revue détaillée des imports utilise des fiches paginées.

L’audit initial a identifié une branche Nodemailer 7 vulnérable et une dépendance minimatch vulnérable. Les overrides npm épinglent Nodemailer 10.5.0 (peer Auth.js remplacé explicitement) et minimatch 11.0.6. Le message e-mail est envoyé par une fonction dédiée en français ; le transport standard Nodemailer est testé localement sans réseau. L’envoi SMTP et les callbacks complets Auth.js doivent encore être vérifiés contre un fournisseur réel. Maintenir ces overrides sous revue à chaque mise à jour. L’audit après installation a rapporté zéro vulnérabilité connue ; ce n’est pas une garantie d’absence de défaut.

Sources techniques consultées : [installation Next.js](https://nextjs.org/docs/app/getting-started/installation), [configuration Prisma](https://docs.prisma.io/docs/orm/reference/prisma-config-reference), [adaptateur Auth.js Prisma](https://authjs.dev/getting-started/adapters/prisma). Le registre npm a servi à vérifier les versions et les peerDependencies réellement installées.

## Limites et suite

Aucun secret n’a été ajouté ni demandé en clair. Aucun schéma n’a été appliqué à Neon ; le test SQL tourne sur PostgreSQL embarqué en mémoire. L’application démarre sans base, avec un catalogue vide ; elle n’invente pas de villes desservies, de fournisseurs ou d’offres. Les données de test ne sont jamais des données de production.

Le XLS de 2021 est toujours une source historique indépendante. Aucun nouveau CSV n’a été trouvé dans `data/imports/` lors de l’exécution initiale de l’analyseur. La commande doit être relancée après dépôt.

Restent à implémenter : import des offres, prix et stocks, onboarding/validation entreprises et fournisseurs, gestion catalogue et tarifs, commandes/réservations, paiement, documents et stockage objet, abonnements, métriques et enchères. L’inscription fournisseur n’est pas annoncée comme ouverte. Les tests de concurrence multiconnexion, l’envoi e-mail réel et les parcours authentifiés sur Neon devront accompagner la configuration de préproduction.

Un dossier `atp_olds/` a été ajouté pendant le travail. Il est préservé et exclu du lint du nouveau projet ; aucune fusion automatique ou migration depuis cette ancienne base n’a été tentée.

## Reprise des archives

Les trois projets de `atp_olds/` ont été examinés : interface React/Vite, API Express/Mongoose et vitrine Create React App. Aucun Laravel ni export métier n'a été trouvé dans les fichiers fournis. Voir `legacy-audit.md` pour les preuves et les décisions de reprise. Le logo transparent et le symbole ont été copiés à l'identique dans `public/brand/`, puis intégrés à l'en-tête, au pied de page et aux icônes du site. La recherche du comparateur interroge désormais le catalogue côté serveur après temporisation ; elle ne se limite plus à filtrer les 50 premières références chargées.

`client-relaunch.md` contient un support de présentation et un brouillon de message non envoyé. La compilation de production utilise Webpack (`next build --webpack`) pour éviter le blocage des ports internes Turbopack observé dans l'environnement d'exécution restreint.

## Vérification de la reprise des archives

Après intégration de la marque et correction de la recherche : lint, TypeScript et formatage validés ; 51 tests unitaires/intégration réussis, dont migration PostgreSQL en mémoire ; build de production Webpack réussi ; 6 parcours Playwright réussis sur Chromium, dont affichage mobile et recherche d'un produit absent de la liste initiale. Les tests navigateur utilisent des réponses interceptées pour le scénario avec offres. Aucune recette SMTP/Neon réelle n'est revendiquée. Les empreintes des fichiers archivés sont inchangées et les deux copies graphiques sont identiques à leurs sources.

## Publication catalogue — 11 novembre 2026

Mapping éditable, rapprochements explicites CREATE/MATCH/SKIP, pagination, reprise des 50 derniers lots et publication séparée. Chaque mutation contrôle la révision. Les transactions sérialisables revalident les références et décisions ; les créations sont plafonnées avec les rapprochements à 250 lignes retenues par lot. Les lots/lignes publiés et les valeurs source sont protégés par des triggers SQL. La permission `catalog:publish` est distincte de `imports:review` ; le CLI accepte `--publish` pour un compte déjà vérifié.

Les tests de services utilisent des doublures Prisma : ils vérifient l’orchestration, les refus et l’idempotence, sans constituer une recette réseau Neon. Les migrations, contraintes et rollback sont testés réellement sur PostgreSQL embarqué. Le parcours administrateur authentifié et la concurrence multiconnexion restent à vérifier en préproduction. Aucun CSV réel trouvé lors de la nouvelle analyse ; aucune donnée chargée ni migration distante appliquée.

Vérification finale de cette tranche : 80 tests Vitest réussis, 7 parcours Playwright réussis, lint, formatage, TypeScript, validation Prisma et build Webpack réussis. Les tests navigateur couvrent le parcours public et les refus d’accès des nouveaux endpoints ; ils ne simulent pas une session administrateur autorisée. L’analyse récursive retrouve 0 CSV. Le serveur Playwright a nécessité l’autorisation d’ouvrir un port local dans cet environnement restreint.

## Raccordement Neon achevé — 11 novembre 2026

Le projet demandé est désormais connecté sur sa branche `production`, région Francfort. Les deux migrations ont été appliquées après test sur une branche jetable. Le bucket privé `assets` conserve les sources CSV ; une route administrateur assure leur téléchargement protégé. `.env.local` contient les variables récupérées par Neon, jamais exposées au client.

Les sondes réelles PostgreSQL et S3 passent sur production. Le parcours HTTP complet d’import/publication et d’idempotence a aussi été testé sur une branche isolée, avec une session Auth.js en base. Ceci ne teste pas la livraison SMTP : elle reste à configurer. Aucun compte ni catalogue fictif n’est créé en production. Les mentions antérieures d’absence de connexion distante décrivent les étapes précédentes. Voir `neon-setup.md` pour les sorties et les incidents résolus.

## Refonte visuelle — mélange choisi le 11 novembre 2026

Le dossier `atp_olds/dev` a été examiné après son ajout : premier frontend React/Bootstrap associé à une ancienne arborescence Laravel. Les captures de l’accueil et de la page de recherche sont disponibles dans `docs/design-review/`. L’archive n’a pas été modifiée (109 fichiers du frontend vérifiés par empreinte).

Le mélange implémenté associe bandeau teal et recherche centrale, photographie d’ambiance d’équipements, cartes arrondies, repères des critères de comparaison et valeurs transparence/confidentialité/équité du premier projet. La recherche d’accueil transmet son terme au comparateur et réinitialise la sélection précédente ; la navigation mobile conserve les liens des sections. Le visuel généré est signalé comme ambiance, sans fausse disponibilité produit.

Vérifications : TypeScript, lint, formatage et build réussis ; 83 tests unitaires/intégration et 8 parcours navigateur réussis, dont le passage recherche d’accueil → comparateur. Contrôle visuel à 1440 et 390 pixels : aucune erreur JavaScript, aucune image manquante, aucun débordement horizontal de la page. Voir `design-direction.md` pour la provenance, le prompt du visuel et les arbitrages.

## Pays, marges et accès compte — 11 novembre 2026

Les sélecteurs d’en-tête et de pied de page proposent Mali, Sénégal, Côte d’Ivoire, Burkina Faso et Bénin (XOF), avec choix synchronisé et mémorisé. Le changement de pays réinitialise la comparaison ; les villes et les zones sont filtrées côté serveur. Aucune ville ni offre n’est inventée. Les mentions fixes du Mali ont été retirées du discours général. Les marges latérales sont adaptatives, notamment 64 px à 1280 px de largeur.

Les espaces `/compte` et `/admin` affichent les accès autorisés. Les permissions sont contrôlées côté serveur ; le lien d’administration est réservé aux comptes habilités. Le script `auth:check` vérifie SMTP sans envoyer d’e-mail. La configuration réelle reste incomplète : `EMAIL_SERVER` et `EMAIL_FROM` manquent. L’envoi du lien et l’attribution du rôle au compte administrateur attendent cette configuration et la vérification de son adresse. Voir `auth-setup.md` pour Brevo et la préparation Vercel.

Validation de cette tranche : build de production réussi, 10 parcours Playwright réussis après correction du mock catalogue du scénario pays. Les contrôles précédents de cette tranche ont validé 94 tests unitaires/intégration, TypeScript, lint et formatage. La livraison SMTP reste non testée faute de configuration.

## Administration catalogue — 12 novembre 2026

SMTP Brevo validé ; livraison du lien confirmée par la connexion de l’utilisateur. Attribution des permissions imports:review et catalog:publish effectuée et auditée sur le compte vérifié. Les mentions précédentes de configuration SMTP manquante sont historiques.

Ajout de `/admin/catalogue`, accessible depuis le tableau de bord : recherche par nom produit, libellé de variante et SKU ; pagination de 20 variantes ; catégorie, conditionnement et visibilité au catalogue. Lecture seule, sans relations fournisseurs ni modification métier. Permission `imports:review` contrôlée dans la page et le service ; paramètres invalides refusés et produits supprimés exclus.

## Exploitation des XLS incoming — 12 novembre 2026

Ajout de `scripts/import-csv/prepare_incoming.py` (xlrd 2.0.2) : extraction avec provenance, contexte de rubrique, titres et alertes, découpage en lots de 250 candidats, exclusion des seuls onglets strictement identiques. Les 16 sources sont inchangées ; 55 394 lignes candidates et 330 CSV ont été préparés. L’analyseur CSV accepte les 330 fichiers, sans rejet de format. Ce résultat ne signifie pas que les données sont publiables sans revue. 6 802 groupes de désignation/unité répétés sont signalés entre sources. Aucun prix commercial, fournisseur ou stock créé et aucune écriture en base réalisée. Rapports dans `data/reports/xls/`, synthèse et mapping dans `docs/incoming-xls.md`.

## Premier staging réel issu des XLS — 12 novembre 2026

Le lot informatique Bamako de 40 lignes a été chargé via `previewImport`, sous le compte administrateur vérifié et autorisé. ID : `d8b4fe6c-e7ae-417e-a50b-69ce2fc903a3`, statut PREVIEW, 0 résolution. Le CSV archivé dans le stockage privé a été relu et comparé octet par octet. Aucun produit, offre ou prix commercial publié.

Le CLI `scripts/stage-catalog.ts` limite ses entrées aux CSV de data/imports, exige un compte vérifié avec imports:review et utilise les services de staging existants. Exécution : `node --conditions=react-server --import tsx scripts/stage-catalog.ts ADRESSE_ADMIN CHEMIN_CSV`. La proposition de mapping et les ambiguïtés sont consignées dans `first-xls-review.md`, sans enregistrer de choix métier comme déjà validés.

## Déblocage du premier lot — 12 novembre 2026

Diagnostic en lecture : le lot original avait un mapping erroné (maximum historique vers conditionnement, onglet vers marque, contexte vers nom). Il est conservé intact. Le lot dérivé `bamako-informatique-2021.csv` a été préparé via les services existants : mapping correct, 40 résolutions CREATE, validation READY à la révision 42. Aucun produit ni offre publié. Le script `publish-first-xls.ts` prépare désormais seulement le lot par défaut ; la publication nécessite `--publish` explicite. Le contrôle TypeScript est exécuté après modification. Le résumé commercial autonome est `archive/commercial-handoff.md`.

## Catalogue public — 12 novembre 2026

Ajout de `/catalogue`, accessible depuis les navigations desktop et mobile : recherche par nom, pagination de 12 références, catégorie et descriptions dépliables. Les requêtes sélectionnent explicitement les seuls champs publics et excluent produits inactifs, supprimés et sans variante active. Aucun prix, stock ou fournisseur n’est affiché. Les paramètres invalides disposent d’un écran explicite ; le catalogue vide est annoncé.

Le lot informatique est toujours READY au contrôle de cette tranche, avec zéro produit et zéro offre en base : cette évolution ne publie aucune donnée. Quatre tests dédiés couvrent sélection, filtrage, pagination, entrées invalides et absence de configuration.

## Seed Faker compatible production — 13 novembre 2026

À la demande explicite de l’utilisateur, création et chargement d’un petit seed déterministe Faker/XLS en production sans modifier le schéma. Tag ATP-SEED-ML-V1, manifeste d’audit, 3 produits/variantes, 2 fournisseurs, 2 acheteurs, 6 offres, 36 tarifs, Bamako/Sikasso. Toutes les données commerciales sont inactives ; références et noms marqués DÉMO. Les commandes sont générées localement uniquement, car leur modèle est absent. Voir `seed-atoutprix.md`. Les migrations isDemo et le jeu de présentation actif préparés auparavant ne sont pas déployés par ce travail.

## Proposition commandes — 13 novembre 2026

Quatre tables et leurs contraintes préparées dans `prisma/proposals/orders/`, hors des migrations exécutables : commande principale, sous-commandes fournisseur, snapshots de lignes et réservations. Aucun changement de production. Fragment Prisma validé par assemblage temporaire. Quatre tests PostgreSQL embarqués passent ; trois brouillons du seed Faker/XLS enregistrés puis réutilisés sans doublon uniquement en base isolée. Pas de paiement, checkout public, réservation de production ni expédition. Voir `archive/orders-proposal.md` pour l’accord attendu et les limites avant utilisation commerciale.

## Interface et préparation de publication — 13 novembre 2026

L’accueil adopte un fond clair menthe/teal, une navigation arrondie et des cartes translucides autour du visuel existant. Un espace de travail commun avec navigation latérale équipe `/comparaison`, `/compte` et `/admin`. Le comparateur présente quatre indicateurs calculés sur les offres reçues : nombre, minimum livré, écart de prix et délai maximum le plus court. Aucun chiffre commercial inventé.

Les quatre modèles de commandes approuvés figurent désormais dans le schéma principal et dans la migration `202611130001_orders`. L’ancienne proposition isDemo reste hors des migrations déployables. Les tests du seed utilisent une fixture autonome pour fonctionner sur GitHub sans les fichiers XLS privés ; la génération réelle continue d’utiliser les sources locales vérifiées.

Validation locale : 111 tests réussis, 10 parcours navigateur réussis, lint et build réussis. Les tests navigateur disposent d’un port configurable et d’un dossier `.next-e2e` distinct, afin de conserver le serveur de développement ouvert. Contrôle visuel de l’accueil à 1280 px et vérification automatique du débordement mobile. La publication distante est suivie dans `deployment.md`.

## Recherche et destinations — 14 novembre 2026

Diagnostic en production : la recherche simple retourne les références publiées, mais cherchait une expression contiguë uniquement dans le titre. Le catalogue et le comparateur utilisent maintenant chaque mot séparément dans le titre ou la description publique. Le formulaire affiche le nombre de références et propose des cartes de sélection. Les villes/zones vides et le bouton de comparaison sont explicitement désactivés tant qu’aucune destination n’est disponible.

L’API des destinations réelles retourne une liste vide : aucune ville/zone réelle n’est configurée. La liste des destinations effectivement desservies a été demandée à l’utilisateur ; aucune couverture de livraison n’est déduite des XLS historiques. Les destinations de démonstration restent séparées. Validation : 112 tests, lint, types, build et 10 parcours navigateur réussis.

### Villes issues des XLS

Sur demande de l’utilisateur, ajout audité des 15 villes présentes dans les bulletins : Bamako, Bougouni, Dioïla, Gao, Kayes, Kidal, Koulikoro, Koutiala, Ménaka, Mopti, Nioro, Ségou, Sikasso, Taoudéni et Tombouctou. Le script `scripts/import-xls-cities.ts` vérifie les empreintes des XLS et refuse les noms inconnus ou les rapprochements ambigus. Première exécution : 15 créations ; répétition : 0 création, 15 réutilisations. Aucune zone, offre ou couverture fournisseur inventée. Bamako est sélectionné au chargement du formulaire réel pour le Mali ; les autres pays et le mode démo restent indépendants.

## Zones de livraison par défaut — 16 novembre 2026

Sur demande de l’utilisateur, chaque ville réelle active reçoit une zone `VILLE` nommée « Toute la ville ». Elle rend la ville sélectionnable dans le comparateur ; elle ne crée **aucune règle de livraison** : une offre reste exclue tant qu’un fournisseur n’a pas de règle active (frais, délais) sur cette zone, à saisir dans `/admin/offres`. Les villes de démonstration et inactives sont ignorées ; une zone par défaut désactivée n’est jamais réactivée.

Script : `node --conditions=react-server --import tsx scripts/create-default-zones.ts ADRESSE_ADMIN [--country=ML] [--apply]`. Sans `--apply`, aperçu en lecture seule. Le compte doit être vérifié et porter `catalog:publish` ; chaque création est auditée (`commerce.default-zone.create`) dans une transaction sérialisable avec verrou consultatif. Le comparateur présélectionne la zone quand une ville n’en a qu’une. Des zones plus fines (communes de Bamako, par exemple) peuvent s’ajouter ensuite depuis l’administration ; la ville repasse alors en choix explicite.
