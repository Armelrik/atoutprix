# Atoutprix — contexte à reprendre dans un nouveau chat

État vérifié le 12 novembre 2026. Document de travail interne, sans secret. Les éléments « réalisés » décrivent une version locale fonctionnelle connectée à Neon, pas une plateforme commerciale déjà ouverte.

## Demande pour le nouveau chat

Je développe Atoutprix pour un client. Le projet a beaucoup tardé et je veux reprendre la relation avec une présentation crédible et un périmètre réaliste. Aide-moi à préparer la stratégie commerciale, le discours de relance, la proposition de valeur, le modèle économique et un pilote fournisseur/acheteur. N’invente ni résultats, ni partenaires, ni délais, ni tarifs validés. Distingue clairement les propositions des décisions acquises. Commence par les décisions qui conditionnent un premier pilote, puis prépare les supports client.

## Concept et décisions acquises

Atoutprix est une plateforme de comparaison destinée aux particuliers et aux entreprises. La comparaison doit tenir compte du produit et du conditionnement, de la ville et de la zone de livraison, de la quantité, du type d’acheteur, des taxes et des frais de livraison. Tarifs publics, professionnels et dégressifs par quantité sont prévus. Les fournisseurs restent anonymes dans les résultats publics.

Marché de départ : Mali, montants en XOF. L’interface propose déjà Mali, Sénégal, Côte d’Ivoire, Burkina Faso et Bénin, tous en XOF. Cela prépare une extension géographique ; cela ne signifie pas que ces pays sont opérationnellement desservis. Identité visuelle teal, interface française, logo repris des anciennes versions. Le client souhaite à terme une extension africaine.

## Réalisé techniquement

- Application Next.js/React, TypeScript, Prisma et PostgreSQL Neon ; stockage privé des sources CSV.
- Accueil responsive, recherche, comparateur, sélecteur de pays et marges adaptées aux ordinateurs portables.
- Moteur de comparaison avec taxes, livraison, quantités et accès professionnel contrôlé ; tests des calculs et de la non-exposition des fournisseurs.
- Connexion par lien e-mail via Brevo : SMTP vérifié et connexion réelle réussie. Compte administrateur habilité à examiner et publier les imports.
- Administration : aperçu CSV, correspondance des colonnes, doublons, décisions créer/rapprocher/écarter, validation et publication distinctes, historique d’audit et contrôles de concurrence.
- Catalogue administratif avec recherche et pagination.
- Connexion réelle Neon et stockage testés ; parcours d’import testé sur branche isolée. Plusieurs builds et suites de tests passent. Ces vérifications ne constituent pas une recette commerciale complète.

Hébergement Vercel envisagé, pas de déploiement public confirmé. Aucun domaine d’expédition dédié ni accès DNS confirmé. Brevo sert au démarrage ; un expéditeur sur domaine authentifié reste à préparer pour le lancement.

## Données disponibles et limites

16 classeurs XLS de bulletins 2021 couvrant différentes villes du Mali ont été analysés. Après exclusion des onglets Bamako strictement identiques : 55 394 lignes candidates, réparties en 330 lots CSV. Ce ne sont pas 55 394 produits uniques ni validés. 6 802 groupes désignation/unité répétés sont à examiner.

Un premier lot de 40 références informatiques de Bamako a été préparé. Une version dérivée raccourcit 13 titres et conserve les descriptions complètes, avec une mention de caractéristiques historiques non vérifiées. Le porteur du projet demande de poursuivre malgré les contradictions des descriptions. Ces contradictions ne sont ni corrigées ni présentées comme des spécifications vérifiées.

Les prix minimum/moyen/maximum de 2021 restent historiques. Ils ne représentent ni des fournisseurs distincts, ni des tarifs actuels, ni des offres commandables. Aucun fournisseur, stock, zone livrée ou tarif commercial n’a été inventé. Au contrôle initial de ce jour : zéro produit publié et zéro offre en base. Le lot corrigé est maintenant READY, révision 42 : mapping enregistré, 40 décisions de création examinées, validation réussie. Il attend la confirmation de publication dans l’interface ; zéro produit et zéro offre après cette préparation.

## Non réalisé ou non validé

Pas encore de fournisseurs commerciaux intégrés, de tarifs actuels exploitables ni de comparaison réelle de plusieurs offres disponibles. Onboarding fournisseur et entreprise complet, gestion des offres/prix/stocks, panier, commandes, réservations, paiement, facturation, commissions, reversements, litiges et abonnements restent à développer. Aucun revenu, volume de vente ou partenariat confirmé.

Le catalogue historique peut aider à structurer les références et la démonstration. Il ne suffit pas à lancer un service de vente ou à promettre des économies mesurées.

## Décisions commerciales à prendre

1. Choisir un premier segment et quelques catégories, une ville et des zones concrètes pour un pilote.
2. Définir le rôle d’Atoutprix : comparateur, apporteur d’affaires, intermédiaire transactionnel ou vendeur ; déterminer qui facture et répond de la livraison/du SAV.
3. Définir le modèle économique : commission, abonnement, leads ou combinaison, sans fixer de taux avant analyse des coûts et des engagements.
4. Définir le recrutement et la vérification des fournisseurs, la mise à jour des prix/stocks, les engagements de livraison et les conditions d’accès professionnel.
5. Préciser à quel moment l’identité fournisseur devient accessible dans les parcours privés et documents commerciaux, selon le modèle retenu.
6. Choisir les moyens de paiement, règles d’annulation, remboursement et traitement des litiges avant leur implémentation.
7. Définir des critères de réussite du pilote, puis un calendrier conditionné aux données, au budget et aux validations client.

## Relance client proposée

Reconnaître sobrement le retard, montrer la version de travail et distinguer ce qui fonctionne de ce qui manque. Proposer une démonstration courte, puis un accord sur un pilote restreint avec de vrais fournisseurs et de vrais prix. Ne pas présenter la plateforme comme prête à encaisser des commandes.

Livrables attendus du nouveau chat : message de relance, trame de rendez-vous, proposition de valeur par audience, options de modèle économique, questionnaire fournisseur, données à collecter, périmètre et critères du pilote. Aucun message n’a été envoyé au client par l’assistant.

## Repères techniques si nécessaire

Projet local : `/Users/armelkima/Code/atp`. Administration : `/admin`, `/admin/imports`, `/admin/catalogue`. Lot à utiliser : `bamako-informatique-2021.csv`, ID `b63d0191-7006-43d3-ae41-5b73fa2e7dd5`. L’ancien lot au nom technique conserve un mapping erroné saisi pendant les essais : ne pas l’utiliser pour publier.

Documents : `docs/roadmap.md`, `docs/implementation.md`, `docs/incoming-xls.md`, `docs/first-xls-review.md`, `docs/client-relaunch.md`. Les passages datés antérieurs peuvent décrire des états dépassés ; utiliser ce résumé pour l’état commercial actuel.
