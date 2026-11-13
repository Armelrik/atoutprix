# Reprise des anciennes versions Atoutprix

Audit du 10 novembre 2026, réalisé à partir des fichiers fournis dans `atp_olds/`. Lecture du code, des routes, des modèles et des visuels ; aucune installation ni exécution des anciennes applications, aucune connexion à leurs services externes. Les constats de fonctionnement ci-dessous sont donc des constats de code, pas une validation en production.

## Ce qui a été retrouvé

| Dossier | Technologie constatée | État observable | Intérêt pour la reprise |
|---|---|---|---|
| `atp_olds/atp/` | React 18, Vite, React Router, SCSS | interface de marketplace : accueil, inscription/connexion, catégories, fiche, produits fournisseur, commandes et messages | identité Atoutprix, intention des parcours, mise en avant des fournitures et d’une offre entreprises |
| `atp_olds/atp_api/` | Express, MongoDB/Mongoose, bcrypt, JWT | début d’authentification et de CRUD produit ; modèles de prix, commande, avis et messages ; plusieurs contrôleurs TODO | vocabulaire métier et idée de prix par ville, mais pas de processus commercial complet à migrer |
| `atp_olds/boutique/` | React 18, Create React App | petite vitrine de produits de beauté, avec articles et prix d’exemple et lorem ipsum | essai de mise en page ; pas de contenu métier Atoutprix exploitable tel quel |

Aucun fichier PHP, `composer.json`, dump SQL, CSV ou classeur n’a été trouvé dans ces trois versions. Le contenu reçu est React/Node, même si une autre ancienne version a pu être réalisée en Laravel. Aucun export de comptes, fournisseurs, commandes ou catalogue réel n’est disponible dans ce dossier.

## Fonctionnalités réellement présentes dans le code ancien

| Fonctionnalité | Preuve dans les fichiers | Conclusion |
|---|---|---|
| Inscription et connexion | `atp/src/pages/register/Register.jsx`, `pages/login/Login.jsx`, `atp_api/controls/auth.control.js` | formulaires reliés à des endpoints d’authentification ; fonctionnement non exécuté, dépend de MongoDB et de la configuration d’origine |
| Ajout et suppression de produits côté API | `atp_api/controls/product.control.js` et `routes/product.route.js` | code présent ; le formulaire `atp/src/pages/add/Add.jsx` n’envoie pas ces données et son bouton ne finalise pas un ajout |
| Recherche de produits | `atp/src/components/featured/Featured.jsx` | champ et bouton visuels ; pas de recherche métier reliée à la saisie |
| Liste et fiche publiques | `atp/src/Data.js`, `pages/categories/Categories.jsx`, `pages/category/Category.jsx` | noms, prix, avis et profils d’exemple écrits dans le code ; pas un catalogue fournisseur vérifié |
| Prix par ville | `atp_api/models/price.model.js` | intention pertinente (`town`, prix, fournisseur, activation), sans route ni moteur associé ; les valeurs par défaut `price` ne sont pas définies dans le module |
| Commandes | `atp/src/pages/orders/Orders.jsx`, `atp_api/controls/order.control.js` | tableau statique ; contrôleur TODO ; pas de checkout complet ni validation de paiement |
| Messages et avis | pages `messages`, `message`, modèles Mongoose et contrôleurs correspondants | écrans et modèles esquissés ; contrôleurs TODO et routes de test sans logique métier |
| Administration et validation fournisseur | inscription avec champ `isSeller`, pas de workflow d’approbation retrouvé | manque le contrôle administratif exigé aujourd’hui |

Les catégories « AI Artists », « Logo Design », « WordPress », les noms d’exemple et les prix en dollars proviennent de contenu statique. Ils ne constituent pas des données commerciales à reprendre. Le bandeau de marques `TrustedBy` ne fournit aucune preuve de partenariat et n’est pas réutilisé comme témoignage.

## Ce qui est réutilisé ou retenu

| Élément | Décision | Application |
|---|---|---|
| Logo transparent Atoutprix.net | récupérer le fichier original intact | copié dans `public/brand/atoutprix-original.png`, affiché dans l’en-tête et le pied de page du nouveau site |
| Symbole Atoutprix | récupérer le fichier original intact | `public/brand/atoutprix-symbol.png`, icône du site |
| Teal historique | conserver la cohérence de marque | interface principalement teal ; le rouge reste dans le fichier logo original, sans devenir la couleur d’action |
| Fournitures, informatique et équipements | conserver le positionnement cohérent avec le cahier des charges | catégories de départ déjà présentes dans la nouvelle interface |
| « Atoutprix Business » | retenir la distinction entreprises/particuliers | prix professionnels soumis à vérification d’organisation, pas une auto-déclaration client |
| Recherche et filtre géographique | reconstruire le comportement métier | moteur Next.js/Prisma ville + zone + quantité + taxe + livraison ; recherche du formulaire désormais effectuée dans le catalogue en base, au lieu de filtrer seulement les 50 premières références |
| Espaces fournisseur, commandes et messages | conserver comme pistes de parcours | à réaliser dans les jalons fonctionnels, avec permissions et états métier explicites |
| Bannières historiques | conserver comme mémoire du projet | non publiées : mélange de secteurs hors MVP, portrait et promotions non raccordées aux offres actuelles |
| Autres photographies et vidéo | garder dans l’archive | pas d’association fiable à un produit canonique ou une offre actuelle |

Aucun composant de l’ancienne application n’est importé à l’exécution. Les fichiers graphiques sont copiés à l’identique, sans retouche ni modification de l’archive. Le registre `docs/legacy-assets.json` conserve leur provenance et leur empreinte.

## Pourquoi les anciennes règles ne sont pas transposées directement

Les points suivants sont visibles dans le code et ont des conséquences précises :

- `auth.control.js` accepte `...req.body` à l’inscription, dont `isSeller`. Le client peut demander lui-même le statut fournisseur. La nouvelle version exige une approbation serveur.
- `product.control.js` construit `{ userId: req.userId, ...req.body }`. Un `userId` envoyé dans le corps peut écraser celui de la session. Les futures mutations doivent fixer les propriétés d’organisation depuis la session, après validation des champs autorisés.
- Les lectures produit renvoient les documents Mongoose complets, incluant le propriétaire. Ces routes sont protégées par JWT mais ne sont pas adaptées aux résultats publics anonymes. Le nouveau comparateur utilise des projections limitées et un DTO public sans identité fournisseur.
- `price` est un `Number` dans les anciens modèles. Le nouveau système utilise Decimal pour prix et taxes, avec devise explicite et snapshots prévus pour les commandes.
- Le modèle produit est centré sur un vendeur et mélange produit, tarif et propriétés de service. Le modèle actuel sépare produit canonique, variante, offre fournisseur et prix par audience/quantité/ville.
- Les jetons anciens n’ont pas d’expiration explicite dans `jwt.sign`, et les options du cookie diffèrent entre connexion et déconnexion. La nouvelle authentification utilise les sessions Auth.js et un contrôle serveur des permissions.

Un fichier `.env` existe dans `atp_olds/atp_api/`. Ses valeurs ne sont pas affichées, copiées dans le projet actuel ou chargées. Les anciennes connexions MongoDB et Cloudinary ne sont pas réutilisées. Si ces accès ont été publiés ou partagés par le passé, leur propriétaire devra les révoquer avant toute réutilisation ; aucune exposition extérieure n’est affirmée ici.

## Ce que l’on peut présenter au client

Une interface française cohérente avec la marque d’origine, utilisable sur mobile ; le parcours de recherche et de comparaison construit ; les règles de coût total et d’anonymisation couvertes par des tests ; le parcours administratif de prévisualisation CSV. Le catalogue de production reste vide tant que les données actuelles n’ont pas été validées et Neon configuré.

La reprise commerciale doit s’appuyer sur une démonstration bornée et vérifiable, puis sur un premier lot réel de produits et de fournisseurs. Le document `docs/client-relaunch.md` prépare ce rendez-vous et un brouillon de message, sans annoncer que les commandes et paiements sont ouverts.

## Ajout ultérieur : dossier dev (11 novembre 2026)

Le dossier `dev` ajouté après l’audit contient un frontend React 17 associé à une ancienne arborescence Laravel. Le constat initial d’absence de fichiers PHP portait sur les trois dossiers disponibles à cette date ; il ne s’applique pas à cet ajout. La revue du frontend, ses captures et les éléments de design repris sont décrits dans `design-direction.md`. Le contenu sensible des logs/sessions Laravel n’a pas été consulté ni réutilisé.
