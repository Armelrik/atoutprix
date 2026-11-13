# Décisions et arbitrages

Statut actualisé au 10 novembre 2026 : création du projet autorisée par la dernière demande utilisateur ; arbitrages métier restants ci-dessous. La stack imposée et l'anonymisation publique constituent des exigences du cahier des charges, pas des sujets à redéfinir.

## Décisions confirmées par l'utilisateur

Le 10 novembre 2026 : Mali (`ML`), devise XOF et teal comme couleur principale. Le classeur `Bulletin Résult Bko21.xls` a été déposé et analysé en lecture seule. L'autorisation ultérieure de création lance les fondations ; le mapping d'application métier reste à revoir avant publication.

## Avant publication des données métier

1. Valider l’usage du bulletin 2021 : proposition de catalogue candidat et références historiques uniquement. Fournir ensuite les catalogues fournisseurs actuels avec stock, livraison et tarifs pour rendre la comparaison transactionnelle possible.
2. Valider le périmètre catalogue et les mappings métier avant publication. La dernière demande autorise désormais la création du projet et les fondations.

## Arbitrages métier

| Décision | Proposition ou question | Échéance |
|---|---|---|
| Marché initial | Mali et XOF confirmés ; quelles villes seront réellement desservies ? | avant mapping final et configuration métier |
| Fiscalité et rôle juridique | Atoutprix vend-il en son nom ou agit-il comme intermédiaire ? Qui facture produit, livraison et commission ? Quel régime de taxes et quelles mentions fournisseur communiquer à quel moment ? | avant modèle financier définitif |
| Périmètre acheteur | Particuliers et entreprises confirmés ; qui peut engager une commande pour une organisation ? | avant RBAC final |
| Connexion | Choisir lien de connexion par e-mail, fournisseur OAuth ou mots de passe ; définir vérification et récupération. Proposition : lien e-mail si le service d'envoi est disponible. | avant activation SMTP réelle |
| Livraison | Qui livre, sur quelles zones et avec quels frais/paliers/délais ? Autoriser les livraisons partielles ? | avant comparaison TTC |
| Stock | Accepter seulement stock disponible au MVP, ou aussi disponibilité confirmée avec quantité et expiration ? | avant commandes |
| Monétisation | Frais d'inscription, plans, commissions HT/TTC, remboursements, délai et conditions de reversement. Aucun taux présumé. | avant paiements |
| Paiement | Choisir le prestataire selon pays, moyens locaux et capacité de remboursement/reversement. Simulation en développement en attendant. | avant intégration réelle |
| Qualité catalogue | Confirmer le responsable de validation des rapprochements et des nouveaux fournisseurs. Proposition : administrateur. | avant premier import |
| Économies et score | Approuver la référence d'économie et les métriques de fiabilité ; désactiver les métriques insuffisamment documentées. | avant affichage des indicateurs |
| Hébergement | Projet Neon, hébergement Next.js, stockage objet, région des données et service e-mail. Environnements isolés. | avant configuration externe |
| Conservation | Durée de conservation des sources CSV, données personnelles, audits et pièces comptables selon le pays. | avant production |

## Hypothèses techniques proposées

- Une variante est l'unité réellement comparable et vendable ; un produit possède au minimum une variante.
- Une organisation peut être acheteuse et fournisseur, avec permissions distinctes.
- Une commande utilise une seule devise ; aucune conversion implicite.
- Des informations fiscales ou de livraison inconnues empêchent une comparaison TTC présentée comme complète.
- Les offres publiques utilisent un jeton opaque et des champs explicitement autorisés.
- Les enchères inversées restent inactives en MVP.
- Aucune donnée fournisseur réelle ne sera inventée et aucun CSV ne sera importé sans son analyse préalable.

Ces hypothèses doivent être confrontées aux données réelles. Les décisions validées seront enregistrées ici avec date, auteur et conséquences ; aucune n'est considérée comme approuvée par le seul écoulement du temps.

## Arbitrage issu du XLS

Le bulletin couvre de nombreux secteurs dépassant le marché initial. Proposition MVP : examiner d'abord `1Fournit. Bko`, `8.1EquipemBureau. Bko` et `8.3  ordinat Bko` (1 570 lignes candidates, à filtrer). Les autres groupes restent archivés en staging. Les codes sont des références du bulletin, pas des SKU constructeur. Valider ce périmètre et la séparation entre prix historiques et offres actuelles avant phase 1.

## Précisions confirmées et appliquées

Création du projet dans le dossier autorisée. Particuliers et entreprises, tarifs publics et professionnels, dégressivité par quantité, comparaison ville/zone et anonymisation publique confirmés. Sources CSV attendues dans `data/imports/`. Connexion Neon préparée par variables privées. L'ancien contenu pourra inspirer le développement après revue, sans changer la stack obligatoire.

Le lien e-mail Auth.js est implémenté comme choix technique provisoire, sans prestataire SMTP imposé. La tarification nette, les taxes explicites et l'arrondi XOF sont détaillés dans README.md ; la conformité fiscale reste à valider. Le stock réel uniquement est pris en compte dans ce premier moteur.

## Tranche catalogue — 11 novembre 2026

La poursuite autorisée implémente le mapping éditable et la publication catalogue. CREATE/MATCH/SKIP sont des décisions explicites par ligne ; aucune fusion sémantique automatique. La publication exige une permission distincte `catalog:publish`, une révision à jour et une confirmation des champs publics. Une transaction conserve l’atomicité pour 250 lignes retenues maximum. Les données fournisseurs, offres, tarifs, stocks et observations historiques ne sont pas importés dans cette tranche. Les choix de catégorie commune et de conditionnement sont saisis par l’administrateur, jamais inférés. Voir `catalog-import.md`.

## Design — mélange confirmé le 11 novembre 2026

L’utilisateur retient le mélange et demande d’intégrer la lecture du premier projet `atp_olds/dev`. Direction : grand bandeau teal et recherche de l’ancien Atoutprix, visuel d’équipements et cartes arrondies inspirés de Boutique, clarté du socle actuel. Le premier projet apporte les valeurs transparence/confidentialité/équité et les repères de recherche par ville. Voir `design-direction.md` et les captures de `design-review/`.
