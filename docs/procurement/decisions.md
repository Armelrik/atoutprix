# Registre des décisions

14 novembre 2026 — phase 0. **Registre initial de phase 0 ; autorisation ultérieure de phase 1 consignée en fin de document.** Le prompt impose d'attendre l'accord avant la phase 1 ; ce n'est pas une obligation ajoutée par un outil.

## Acquis issus de la demande

- Continuer dans `atp` ; conserver fonctionnalités et authentification existantes.
- Mali/Bamako, XOF ; anonymat fournisseur public et informations transactionnelles à traiter selon le modèle contractuel.
- Aucun fournisseur, prix, stock ou achat réel inventé ; historique 2021 distinct.
- TypeScript strict, Zod côté serveur, permissions serveur, transactions et audit.
- Pas de migration destructive, de paiement réel ou de fournisseur IA fixé sans validation.
- Phase 0 uniquement maintenant, puis validation à chaque phase.

## Accord nécessaire pour commencer la phase 1

| ID | Proposition recommandée | Conséquence de l'accord |
| --- | --- | --- |
| D01 | Étendre les rôles/membres/permissions existants ; rôles système réutilisables, pas de seconde table `organization_roles` | Préserve les accès actuels et évite leur migration artificielle |
| D02 | Un seul moteur politiques/étapes/instances/événements pour phases 1 et 5 | Pose l'approbation auditable tôt, puis complète les parcours |
| D03 | Refus par défaut, DENY individuel prioritaire, séparation des portées plateforme/pays/organisation | Tests de non-escalade et contrôle de chaque ressource |
| D04 | Pas d'auto-approbation ; seuils sur TTC livraison incluse, devise explicite, version figée | Sans politique ou approbateur éligible, exécution bloquée |
| D05 | Phase 1 sur environnement isolé, migrations additives et recette avant toute application distante | L'accord de phase ne vaut pas activation commerciale ni paiement |

Les montants des seuils et délégations restent à fournir par chaque entreprise ; aucune valeur réelle ne sera préremplie. Les rôles proposés dans les spécifications sont une matrice de départ, pas des habilitations déjà attribuées.

## Arbitrages avant les phases concernées

| Quand | Décision à obtenir | Proposition de travail |
| --- | --- | --- |
| P1 | Qui crée/vérifie une entreprise, invite ses membres et récupère le dernier compte admin ? | Vérification plateforme, invitation explicite, récupération auditée |
| P2 | Catégories pilotes, unités et responsabilité de vérification technique | Informatique/fournitures comme exemples, quantités entières de conditionnements ; confirmer périmètre réel |
| P3 | Conservation, partage et formats d'export des devis | Privés par défaut, droits d'export dédiés, durée à définir |
| P3/P4 | Moment de révélation fournisseur, destinataire contractuel et rôle d'Atoutprix | Comparaison publique anonyme ; décision contractuelle avant transaction |
| P4 | Engagements fournisseurs, fraîcheur stock/prix et remise partenaire | Confirmation explicite, pas de stock garanti sans preuve |
| P5 | Plafonds, départements, quorum/délégation et budget | Un approbateur éligible par niveau au départ, sans auto-approbation ; extension après accord |
| P6 | Fournisseur IA, région, rétention, budget et OCR | Aucun fournisseur activé ; interfaces et tests déterministes d'abord |
| P6 | Limites fichiers et durées de conservation | Plafonds proposés dans les spécifications, validation avant activation |
| P7 | Hébergeur des jobs, fuseau/rattrapage et autorisations | Rappels/préparation d'abord ; exécution réelle désactivée |
| P8 | Modèle commercial, facturation, paiement, commissions, litiges, location et versions ERP | Modules séparés, aucun prestataire ou tarif supposé acquis |

## Limites de l'accord demandé

La validation de ce dossier autoriserait la réalisation de la phase 1 définie ici. Elle ne valide ni toutes les phases suivantes, ni un déploiement de production, ni les points commerciaux encore ouverts. Les documents historiques restent conservés ; le présent audit fournit le point de reprise Procurement.

## Autorisation de poursuite

L'utilisateur a demandé de continuer à la prochaine étape pendant la finalisation de l'audit. La phase 1 locale est donc engagée avec les choix conservateurs D01–D05 ; les seuils réels et les décisions commerciales restent ouverts. Aucun accès existant ne sera élevé automatiquement.

Choix de réalisation P1 : invitations dans l’application sans envoi d’e-mail, approbateur distinct par niveau, plafonds explicites, politiques archivables et non réécrites. Référentiel fournisseur/support/finance préparé sans activer les modules futurs. Voir [phase-1.md](phase-1.md).
