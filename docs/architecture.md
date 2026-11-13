# Architecture Atoutprix

Statut : architecture de référence ; fondations autorisées et implémentées partiellement le 10 novembre 2026. Voir implementation.md pour le périmètre réel.

## Audit du dossier

Le dossier `/Users/armelkima/Code/atp` était vide au démarrage : aucun code, manifeste, configuration, fichier CSV, instruction AGENTS.md locale ou dépôt Git. Aucun composant réutilisable identifié. Les versions et dépendances ne sont pas encore sélectionnées ni installées. Aucune connexion Neon, importation ou migration exécutée.

Source fonctionnelle : cahier des charges fourni en pièce jointe. Le présent dossier prépare la phase 1, sans la démarrer.

## Paramètres validés le 10 novembre 2026

Pays de lancement : Mali (`ML`). Devise : XOF, confirmée par l'utilisateur. Couleur principale : teal, qui remplace la direction bleue initiale. Palette proposée : primaire `#0F766E`, survol `#115E59`, fond discret `#F0FDFA`, texte `#134E4A`, blanc et gris clair. Contrastes et états clavier à vérifier lors de l'implémentation. Interface française ; formatage monétaire explicite XOF/FCFA. Le fuseau métier proposé est `Africa/Bamako`, distinct du fuseau utilisateur.

Un classeur XLS est désormais disponible ; son analyse figure dans `csv-import.md` et `xls-analysis.md`. Bamako est le seul territoire observé dans cette source ; les villes commerciales desservies restent à confirmer.

## Périmètre et choix proposés

Monolithe modulaire Next.js App Router et TypeScript strict. React Server Components pour les lectures, Server Actions pour les mutations internes et Route Handlers pour les API et webhooks. PostgreSQL Neon constitue la source de vérité. Prisma porte les relations, migrations et transactions. Les fichiers sont conservés dans un stockage objet privé compatible S3 avec accès temporaire autorisé côté serveur.

Tailwind, composants shadcn/ui et Lucide constituent le socle visuel français et accessible. Auth.js gère les sessions ; Zod valide les entrées côté serveur. React Hook Form accompagne les formulaires complexes, TanStack Table les tableaux et Recharts les statistiques lorsque ces fonctionnalités seront développées. Vitest couvre les règles métier et Playwright les parcours essentiels. Les versions stables compatibles seront vérifiées et verrouillées en phase 1.

Modules : identité et organisations, catalogue, offres et comparaison, imports, commandes, paiements, abonnements, administration. Les composants ne requêtent pas librement les tables : des services appliquent les règles métier et des repositories limitent les données accessibles.

```text
src/app/{(public),(auth),(buyer),(supplier),(admin),api}/
src/components/{ui,layout,products,comparison,checkout,dashboards}/
src/features/{auth,catalog,suppliers,comparison,orders,payments,subscriptions,imports}/
src/lib/{db,auth,permissions,validation}/
src/server/{services,repositories}/
src/types/
prisma/{schema.prisma,migrations/,seed.ts}
scripts/import-csv/
tests/{unit,integration,e2e}/
docs/
```

## Identités et autorisations

Un utilisateur peut appartenir à plusieurs organisations. Le visiteur est un contexte non authentifié, pas un rôle enregistré. Les permissions acheteur et fournisseur s'appliquent à une organisation ; l'administration plateforme est distincte des rôles d'organisation. Chaque lecture et mutation privée vérifie session, permission, organisation et propriété de la ressource côté serveur. Un rôle envoyé par le navigateur n'est jamais une preuve d'autorisation. L'activation fournisseur exige une validation administrative, tracée dans l'audit.

La méthode de connexion reste à arbitrer. Préférer un flux Auth.js compatible avec l'adaptateur Prisma, après vérification des versions. Aucun compte administrateur ou secret par défaut.

## Comparaison et confidentialité

Entrées validées : produit canonique, ville et quantité entière positive. Filtrer les fournisseurs validés et actifs, offres actives non supprimées, période de prix valide, devise commune, livraison possible et stock suffisant ou disponibilité explicitement confirmée. Une règle de disponibilité confirmée doit préciser la quantité et la validité de cette confirmation.

Calculer montant HT × quantité, taxes et livraison pour afficher le total TTC croissant. Expliciter devise, taxes, quantité et conditions. Ne pas comparer directement des devises différentes. Les lots, unités et variantes doivent correspondre. Le score intelligent, distinct du tri prix, pondère prix 40 %, délai 20 %, fiabilité 20 %, disponibilité 10 %, stabilité 10 %. Définir normalisation, données manquantes et règles de départage avant activation ; tant que les métriques ne sont pas fiables, conserver uniquement le tri prix et les distinctions vérifiables.

Les réponses publiques sont des DTO en liste blanche : jeton d'offre aléatoire opaque indépendant des clés fournisseur, libellé Offre A/B/C, prix, disponibilité et délai. Aucun nom, adresse, contact ou identifiant fournisseur. Contrôler aussi images, métadonnées, erreurs, caches et journaux publics. La résolution du jeton a lieu côté serveur ; un jeton ne remplace pas une vérification d'éligibilité. Les documents légaux peuvent révéler les informations obligatoires selon les règles du pays à valider.

## Commandes et paiements

La validation du panier utilise une transaction, revalide prix et disponibilité, réserve le stock par mise à jour conditionnelle atomique et crée commande principale, sous-commandes et snapshots. Les réservations ont une expiration et une libération idempotente. Définir une stratégie de verrouillage et de reprise sur conflit pour empêcher la survente. Un changement de prix exige une nouvelle confirmation de l'acheteur.

Transitions autorisées explicites : attente de paiement → paiement confirmé → transmise → acceptée → préparation → expédiée → livrée → terminée. Annulation et litige suivent des transitions métier contrôlées ; remboursements et paiements restent des états financiers distincts. Les statuts des sous-commandes déterminent l'état agrégé de la commande principale, avec prise en charge des expéditions partielles.

Interface PaymentProvider : créer une intention, consulter son état, vérifier un webhook signé, demander un remboursement. Simulation uniquement en développement, désactivée en production. Les événements vérifiés sont dédupliqués et rapprochés du montant, de la devise et de la commande ; une redirection ne valide jamais le paiement. Les appels externes ne restent pas dans une transaction PostgreSQL ouverte. Prévoir une outbox transactionnelle et un worker pour envoi fournisseur, notifications et reprises.

## Exploitation et sécurité à implémenter

Secrets exclusivement serveur, `.env.example` sans valeurs réelles, environnement de préproduction séparé. Limites distribuées sur connexion, recherche intensive et imports ; limites de taille et de durée des uploads, stockage privé et validation de contenu. Audit des actions sensibles avec minimisation des données personnelles. Sauvegardes et test de restauration, suivi d'erreurs sans secrets, surveillance des jobs et webhooks. Les exports CSV neutralisent les cellules pouvant déclencher des formules.

Les pages publiques peuvent être mises en cache uniquement avec clés incluant les critères utiles. Les espaces privés ne doivent pas partager de cache entre organisations. Définir avant production rétention, suppression, obligations légales et résidence des données.

## Actualisation d'implémentation

La nouvelle demande autorise le démarrage de la création. Le code utilise Auth.js stable v4 avec liens e-mail, Prisma 7 et adapter pg. La première version de zone est rattachée à une ville ; une offre a des règles de livraison par zone. Le modèle logique multi-villes reste une extension future. Les prix possèdent audience PUBLIC/PROFESSIONAL et seuils de quantité. Le score intelligent n'est pas activé. Voir `implementation.md` pour les fonctionnalités effectives et les limites ; les sections ci-dessus restent la cible d'architecture, pas une déclaration d'achèvement global.
