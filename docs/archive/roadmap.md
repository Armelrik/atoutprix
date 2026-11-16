# Plan de développement MVP

## État actuel

Phase 0 : audit du dossier vide terminé ; architecture, modèle logique, pipeline, ERD et arbitrages documentés. Classeur XLS analysé : 15 onglets, 7 999 lignes candidates et mapping proposé. Validation du périmètre et du mapping en attente ; tarifs fournisseurs actuels manquants. Ce constat décrit la phase 0 initiale ; l'avancement des fondations autorisées ensuite est détaillé en fin de document et dans implementation.md.

La dernière demande utilisateur autorise la phase 1. Les fondations, le premier moteur de comparaison et le staging CSV sont implémentés ; leur état détaillé est dans implementation.md. Le mapping métier et les données actuelles restent nécessaires avant publication.

| Phase | Livrables | Critère de sortie |
|---|---|---|
| 0 — Analyse | inventaire réel CSV, rapport qualité, mapping versionné, modèle validé | architecture et mapping approuvés ; ambiguïtés identifiées |
| 1 — Fondations | Git et exclusions, Next.js, TypeScript strict, Tailwind/shadcn, Prisma/Neon de développement, Auth.js, RBAC, env exemple, CI | lint, types, tests RBAC et build réussis ; schéma validé ; migration appliquée et rejouée sur base de test vide |
| 2 — Catalogue | catégories, variantes, fournisseurs, villes, offres, prix, stock, historique et import staging | import idempotent vérifié ; aucun rapprochement ambigu publié ; provenance consultable |
| 3 — Marketplace | accueil administrable, recherche, produit, comparaison par ville/quantité et filtres | classement TTC exact ; offre inéligible exclue ; aucune identité fournisseur divulguée |
| 4 — Espaces privés | acheteur, fournisseur et admin, tableaux paginés, validations et exports | isolation des organisations testée ; opérations sensibles auditées |
| 5 — Commandes | panier, adresses, checkout, réservations, sous-commandes, suivi et litiges | snapshots immuables ; concurrence sans survente ; transitions et annulation vérifiées |
| 6 — Monétisation | PaymentProvider simulé puis prestataire validé, webhooks, abonnements, commissions, reversements | signatures et idempotence testées ; rapprochement financier ; validation en sandbox du prestataire |
| 7 — Mise en production | SEO, accessibilité, performance, supervision, restauration et documentation d'exploitation | E2E critiques réussis ; configuration de production validée ; absence de paiement simulé en production |

## Première tranche après validation

Sélectionner les versions stables compatibles et verrouiller les dépendances. Initialiser l'application et les outils de qualité, puis traduire le modèle approuvé en Prisma et SQL complémentaire. Créer une migration sur environnement isolé et vérifier sa reproductibilité. Configurer la méthode Auth.js choisie et les permissions par organisation. Livrer un premier parcours vertical lecture catalogue → comparaison avec données de test explicitement synthétiques, après le pipeline catalogue.

Ne pas connecter une production ni importer les CSV en production dans cette tranche. Les identifiants Neon de développement et de préproduction doivent être distincts. Aucune version logicielle précise n'est affirmée sans vérification au moment de l'installation.

## Vérifications essentielles prévues

Vitest : éligibilité des offres, arrondis et total, anonymisation, RBAC, mapping et déduplication. Intégration PostgreSQL : contraintes, transactions concurrentes, réservations, reprise d'import, isolation fournisseur et idempotence webhook. Playwright : recherche/comparaison, connexion, parcours commande, import administrateur et refus d'accès inter-organisations. Vérifier aussi navigation clavier, états vides, erreurs, chargements et affichage mobile.

Les économies acheteur seront calculées uniquement contre une référence documentée : par exemple différence avec le total le plus élevé des offres éligibles capturées pour le même produit, quantité, ville et instant. Conserver la référence et afficher la méthode ; ne pas présenter cette estimation comme une économie sur tout le marché. Méthode à approuver avant affichage.

## Hors MVP proposé

Enchères inversées actives, attribution automatique, abonnement acheteur, conversion multi-devises et score intelligent public sans historique fiable. Préparer leurs frontières et modèles sans activer de règles commerciales non validées.

## Vérification documentaire de phase 0

Vérifier l'existence et la cohérence des cinq documents et l'inventaire du dossier. Les tests applicatifs, build et validation Prisma ne sont pas exécutables tant que l'application et le schéma ne sont pas créés. Le diagramme Mermaid est fourni en source ; son rendu reste à vérifier dans un lecteur compatible.

Paramètres confirmés : Mali, XOF et identité principale teal. Voir le rapport XLS pour les adaptations du modèle.

## Avancement actuel

Le socle est créé : Next.js, TypeScript, Tailwind/shadcn, Prisma/SQL, Auth.js/RBAC, accueil, API de comparaison et préparation CSV. Neon et le stockage privé sont connectés ; la connexion par e-mail est vérifiée et le compte administrateur habilité. Pas de données métier importées, de commandes ni de paiements. Les phases 2 et 3 ont une première tranche, sans être achevées. Le schéma financier, le pipeline de publication des offres/prix et les espaces commerciaux complets restent à développer.

## Reprise client après audit des anciennes versions

Audit terminé dans `legacy-audit.md` ; logo et symbole réintégrés, archives préservées. La prochaine étape produit est un premier catalogue réel en préproduction : configurer Neon et l'authentification, sélectionner les produits du périmètre retenu, utiliser le mapping éditable et les rapprochements désormais implémentés, puis préparer le chargement de des tarifs fournisseurs actuels après validation. Le parcours de présentation et les critères des jalons sont dans `client-relaunch.md`. Les écrans de commandes/messages des archives sont des références de parcours, pas des modules achevés à transférer.

## Tranche catalogue livrée — 11 novembre 2026

L’administration dispose du mapping éditable, de la résolution par ligne et de la publication catalogue atomique auditée. Voir `catalog-import.md`. La prochaine tranche concerne la configuration de préproduction et la recette authentifiée, puis l’onboarding fournisseur et les tarifs actuels. La publication catalogue ne crée aucune offre et ne transforme pas les prix historiques en prix commerciaux.

## Administration et prochain catalogue — 12 novembre 2026

La connexion Brevo a été vérifiée par SMTP puis par une connexion utilisateur réelle. Les droits de revue et de publication ont été attribués au compte vérifié et audités. `/admin/catalogue` permet maintenant de consulter les variantes, rechercher par produit/variante/SKU et parcourir les résultats par pages de 20. La lecture exige `imports:review`, sans exposer les relations fournisseurs.

La prochaine étape métier est de fournir un premier CSV catalogue puis de valider son mapping et ses rapprochements dans l’administration. `data/imports/` ne contient actuellement aucun CSV. Le classeur historique reste une source candidate, pas un tarif fournisseur actuel.
