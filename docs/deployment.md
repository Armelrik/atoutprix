# Publication GitHub et Vercel

Destination choisie le 13 novembre 2026 : nouveau dépôt **privé `atoutprix`**. L’ancien dépôt `atp` reste distinct.

## Préparation locale

- Dépôt Git initialisé sur `main`.
- Archives `atp_olds`, variables d’environnement, sources commerciales XLS et rapports privés exclus du suivi.
- `.vercelignore` exclut également ces fichiers des envois par CLI.
- Tests du seed autonomes avec une fixture locale ; les scripts de seed de production continuent de lire et vérifier les XLS réels.
- Validation du schéma des commandes désormais effectuée sur le schéma principal approuvé.
- 111 tests réussis, lint et build de production réussis.

## Publication confirmée

- Dépôt privé : https://github.com/Armelrik/atoutprix ; branche `main`.
- Projet Vercel : `prj_7inF72gFTUT0eRRvb7YQrTycobc3`, équipe `armelriks-projects`, fonctions à Francfort.
- Site : https://www.atoutprix.site, adresse principale depuis le 28 décembre 2026 (`atoutprix.site` y redirige). Les adresses https://atoutprix-app.vercel.app et https://atoutprix.vercel.app restent servies, mais la connexion et les actions du compte ne fonctionnent que sur l’adresse principale.
- Déploiement `dpl_3ScdZNiN6qbqwvHf4U3mDVCAF2t2`, commit `85bb2ff2729e09b75107e592e9591783465c762f`, statut READY.
- Les huit variables privées ont été transférées en Production après accord explicite, sans être publiées dans GitHub. NEXTAUTH_URL vaut `https://www.atoutprix.site`.
- CI GitHub `43504221581` : succès (Prisma, format, lint, types, tests, build, navigateur).

## Recette distante

Accueil, comparaison, connexion et catalogue public : HTTP 200. API administrative sans session : HTTP 401. Lecture de démonstration sur Neon : 3 produits, 2 villes, 2 offres pour la référence testée, comparaison HTTP 200. Les champs légaux, immatriculation, identifiants d’organisation, SKU fournisseur, e-mail et stock brut sont absents de la réponse de comparaison testée.

Aucun nouvel e-mail de connexion n’a été envoyé pendant cette recette ; le parcours connecté administrateur et le téléchargement privé S3 restent à contrôler depuis une session utilisateur Vercel. Les identifiants sont configurés, mais ceci ne vaut pas une nouvelle recette SMTP/S3 distante complète.

Ne pas exécuter les migrations ou les seeds au build Vercel. La publication du catalogue réel reste une action administrative distincte.

## Surveillance

- **Erreurs serveur** : événements JSON `atoutprix.request_error` dans les logs Vercel (`src/instrumentation.ts`), sans message, en-têtes ni paramètres.
- **CSP** : la politique est bloquante. Les violations arrivent sur `/api/csp-report` et sont journalisées en `atoutprix.csp_violation` (directive, origine et chemin seulement). Une violation après un ajout de script, police ou service externe signifie qu'il faut étendre la directive concernée dans `next.config.ts`.
- **Disponibilité** : `.github/workflows/uptime.yml` sonde toutes les 15 minutes l'accueil et `/api/public/locations`. Un échec ouvre ou complète un ticket `incident` (GitHub prévient par e-mail), fermé automatiquement au retour. Lancement manuel possible depuis l'onglet Actions. Pour sonder un autre domaine, définir la variable de dépôt `PRODUCTION_URL`.
