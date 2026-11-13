# Support de reprise client — Atoutprix

Document de préparation interne. Le message ci-dessous est un brouillon et n’a pas été envoyé. Aucun délai ni fonctionnalité future n’est présenté comme acquis.

## Objectif du premier rendez-vous

Montrer la nouvelle version de travail, confirmer le périmètre de lancement au Mali et convenir d’un premier jeu de données réel. Partir d’un parcours précis : rechercher un produit, choisir une ville et une zone, indiquer une quantité, comparer les montants TTC livrés sans exposer les fournisseurs.

## Ce qui peut être montré aujourd’hui

- L’accueil français, le logo historique retrouvé, l’identité teal et l’affichage mobile.
- Les choix particulier/entreprise, produit/conditionnement, ville/zone et quantité du comparateur.
- Le principe de classement par total TTC livré et les tests de calcul et d’anonymisation. Les résultats ne seront visibles avec de vraies offres qu’après connexion et alimentation de Neon.
- Le rapport d’analyse du bulletin XLS de Bamako 2021 et la séparation entre références historiques et tarifs commerciaux actuels.
- La préparation de l’import CSV : détection des colonnes, mapping proposé, doublons et validation du staging. L’interface administrateur authentifiée nécessite la configuration Neon et SMTP et un compte habilité.

Ne pas présenter les prix d’exemple des anciennes applications comme des offres réelles. Les commandes, paiements, reversements et espaces fournisseur complets sont encore à réaliser. Les secrets et documents internes restent hors de la présentation.

## Déroulé proposé — 15 minutes

1. **2 minutes** : reconnaître le délai, rappeler le besoin client et présenter le périmètre resserré.
2. **5 minutes** : montrer l’accueil et le formulaire sur ordinateur et mobile ; expliquer le prix total avec livraison, les audiences et l’anonymisation.
3. **3 minutes** : montrer le rapport du fichier reçu et préciser les informations manquantes pour afficher des offres actuelles.
4. **5 minutes** : valider le premier périmètre de données et le prochain livrable vérifiable.

## Jalons de relance

| Jalon | Livrable visible | Condition de validation |
|---|---|---|
| 1 — Présentation de la reprise | accueil et identité de marque, périmètre de lancement | accord sur les catégories, la première ville et les zones à desservir |
| 2 — Premier catalogue réel | un lot restreint choisi avec le client, produits rapprochés et fournisseurs vérifiés | données actuelles, droits d’utilisation, unités, fiscalité et livraison connus ; Neon de préproduction configuré |
| 3 — Comparaison de bout en bout | recherches et résultats publics/professionnels calculés depuis ce lot | résultats contrôlés manuellement contre les tarifs source ; aucun fournisseur visible publiquement |
| 4 — Gestion et commande pilote | fournisseur, stock, panier, commande et suivi | permissions, concurrence, snapshots, annulation et notifications testés |
| 5 — Paiement pilote et lancement | prestataire validé, rapprochement financier et environnement de production | tests sandbox prestataire et recette client avant ouverture |

Planifier les dates après confirmation des données et des décisions du jalon concerné. La présence d’un écran ne vaut pas achèvement de son parcours complet.

## Informations à obtenir pendant le rendez-vous

Ville de départ et zones desservies ; catégories prioritaires ; premiers fournisseurs autorisés ; tarifs publics et professionnels, paliers et unités ; taxes et frais/délais de livraison ; interlocuteur qui valide les données ; responsabilités de facturation et moyens de paiement attendus. Le Mali, le XOF et la clientèle particuliers/entreprises sont déjà confirmés.

## Brouillon de message

Bonjour,

Je reviens vers vous au sujet d’Atoutprix. Le projet a pris du retard et je comprends que cette attente ait pu entamer votre confiance.

J’ai repris le travail sur une base structurée, avec l’identité Atoutprix, une nouvelle interface en français et le parcours de comparaison adapté au Mali : ville, zone de livraison, quantité et coût total en FCFA. Les anciennes versions ont été examinées pour conserver les éléments utiles et clarifier ce qu’il reste à réaliser.

Je vous propose une courte présentation de cette version de travail. Nous pourrons confirmer ensemble le périmètre de départ et choisir un premier lot de produits et de tarifs actuels pour aboutir à une comparaison réelle, puis convenir des prochaines étapes avec des livrables vérifiables.

L’objectif est de reprendre avec une visibilité claire sur l’avancement et les validations nécessaires. Auriez-vous un créneau pour cette présentation ?

Bien cordialement
