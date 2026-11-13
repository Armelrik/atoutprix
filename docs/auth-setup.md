# Connexion et administration

La connexion utilise un lien envoyé par e-mail. `/compte` affiche les accès du compte connecté ; `/admin` et les API d’import contrôlent les permissions côté serveur.

## Brevo sans domaine dédié

Brevo peut temporairement remplacer l’adresse d’un expéditeur utilisant une messagerie gratuite par une adresse technique conforme. Ce fonctionnement convient aux premiers essais ; un domaine authentifié reste à prévoir pour le lancement public. L’hébergement Vercel ne fournit pas l’authentification du domaine d’expédition.

1. Créer le compte Brevo et vérifier l’adresse d’expéditeur.
2. Dans **Paramètres → SMTP et API**, récupérer l’identifiant SMTP et créer une clé **SMTP**, distincte d’une clé API.
3. Renseigner uniquement dans `.env.local` les variables suivantes, en remplaçant les exemples :

```dotenv
EMAIL_SERVER="smtp://IDENTIFIANT_ENCODE:CLE_SMTP_ENCODE@smtp-relay.brevo.com:587"
EMAIL_FROM="Atoutprix <adresse-expediteur-verifiee>"
```

Encoder séparément l’identifiant et la clé comme composants d’URL, notamment `@` en `%40`. Ne jamais publier les secrets ni utiliser un outil d’encodage en ligne pour une clé.

4. Exécuter `npm run auth:check` : vérifie la connexion SMTP sans envoyer de message. Cela ne prouve pas la livraison ni l’autorisation de l’expéditeur.
5. Redémarrer l’application, ouvrir `/connexion`, demander un lien puis le suivre pour valider le parcours réel.
6. Pour le compte administrateur autorisé, après vérification de son e-mail :

```sh
npm run access:grant-import-reviewer -- ADRESSE_ADMIN --publish
```

Cette commande accorde la revue d’import et la publication du catalogue et journalise l’attribution. Elle refuse un compte absent ou non vérifié.

## Déploiement Vercel

Configurer les secrets serveur dans les variables d’environnement du projet Vercel : connexion PostgreSQL, stockage privé, `NEXTAUTH_SECRET`, `EMAIL_SERVER`, `EMAIL_FROM`. Définir `NEXTAUTH_URL` avec l’URL HTTPS publique exacte du déploiement. Les variables locales ne sont pas automatiquement transférées. Redéployer après modification des paramètres et vérifier la réception du lien ainsi que sa destination publique.

Sources : [SMTP Brevo](https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP), [remplacement temporaire de l’expéditeur](https://help.brevo.com/hc/en-us/articles/14925263522578-Comply-with-Gmail-Yahoo-and-Microsoft-s-requirements-for-email-senders).
