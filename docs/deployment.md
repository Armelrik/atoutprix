# Publication GitHub et Vercel

Destination choisie le 13 novembre 2026 : nouveau dépôt **privé `atoutprix`**. L’ancien dépôt `atp` reste distinct.

## Préparation locale

- Dépôt Git initialisé sur `main`.
- Archives `atp_olds`, variables d’environnement, sources commerciales XLS et rapports privés exclus du suivi.
- `.vercelignore` exclut également ces fichiers des envois par CLI.
- Tests du seed autonomes avec une fixture locale ; les scripts de seed de production continuent de lire et vérifier les XLS réels.
- Validation du schéma des commandes désormais effectuée sur le schéma principal approuvé.
- 111 tests réussis, lint et build de production réussis.

## À terminer

Les deux accès sont confirmés. Dépôt privé créé : https://github.com/Armelrik/atoutprix. Projet Vercel : `prj_7inF72gFTUT0eRRvb7YQrTycobc3`, équipe `armelriks-projects`. Domaine attribué : https://atoutprix-app.vercel.app (le nom atoutprix.vercel.app est déjà utilisé ailleurs).

Le transfert des huit variables privées en Production a été explicitement autorisé et effectué, sans les publier dans le dépôt. NEXTAUTH_URL est configuré avec le domaine Vercel attribué.

Après authentification : terminer la refonte visuelle demandée, vérifier les parcours navigateur, créer le dépôt privé, transférer les variables serveur par un canal protégé, configurer l’URL de connexion avec le domaine Vercel réel, puis déployer et contrôler les routes publiques et les accès protégés.

Ne pas exécuter les migrations ou les seeds au build Vercel. La publication du catalogue réel reste une action administrative distincte.
