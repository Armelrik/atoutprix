# Pilote fournisseurs et comparaison

## Données réelles attendues

Le modèle vierge `data/templates/offres-pilote.csv` sert à collecter les tarifs auprès de deux fournisseurs réels pour quelques variantes communes. Il ne contient aucune donnée fictive et ne doit pas être publié par l’import catalogue : les offres se saisissent dans `/admin/offres`.

Confirmer le nom légal et l’immatriculation si disponible, la référence exacte et son conditionnement, le pays, la ville et la zone effectivement livrée. Collecter les prix unitaires HT XOF, les taux de taxe explicites, le type de client, les seuils et périodes de validité, le stock physique, les frais fixes/par unité et taxes de livraison ainsi que les délais minimum/maximum. Garder la source du tarif et sa date de vérification. Aucune conversion automatique TTC→HT et aucun taux présumé.

Une ligne correspond à un tarif/palier d’une offre. Plusieurs lignes peuvent partager fournisseur, référence et zone. Les dates saisies dans l’interface sont en UTC. La fin de validité est exclusive. Un taux de 0.18 signifie 18 % ; 0 doit être confirmé si aucune taxe ne s’applique.

## Parcours administratif

1. Disposer de `offers:manage` (attribution opérateur : `npm run access:grant-import-reviewer -- ADRESSE_ADMIN --offers`). Cette permission est distincte de la publication du catalogue.
2. Créer le fournisseur, initialement à vérifier, puis l’approuver avec un motif après contrôle réel. Un fournisseur suspendu ou refusé est exclu de la comparaison.
3. Ajouter la ville et la zone confirmées. Une ville de bulletin historique n’est pas automatiquement une zone desservie.
4. Choisir une variante existante. Tant que le catalogue n’est pas publié, les variantes issues du staging n’existent pas encore : les fournisseurs et zones peuvent être préparés, puis les offres rattachées après publication. Aucun produit n’est créé par cet écran.
5. Saisir l’offre, les tarifs publics/professionnels et les paliers, le stock et la livraison. L’offre est inactive par défaut. Son activation nécessite un fournisseur approuvé. Un produit ou une variante non publié reste exclu du moteur public.
6. Pour modifier une offre, recharger puis utiliser « Modifier tarifs et stock ». Le fournisseur et la variante restent fixes ; la version empêche d’écraser une modification concurrente. Les anciens tarifs/livraisons sont remplacés atomiquement avec historique privé avant/après et audit. Le stock ne peut pas devenir inférieur aux réservations.

Première tranche : une zone par offre, 30 tarifs au maximum, 20 offres par page. Sélections limitées à 100 fournisseurs, 100 zones et 50 variantes avec recherche par produit. L’édition des profils légaux, l’édition multi-zone et la pagination des sélections au-delà du pilote sont à étendre avant montée en volume.

## Validation de la comparaison

La recette isolée utilise des noms explicitement fictifs et une branche jetable, jamais la production. Elle vérifie les créations via l’API privée, les fournisseurs non approuvés, l’absence de résultats pour produit non publié, le classement TTC livré, le palier de quantité, le stock, la suspension, l’accès aux tarifs professionnels, les versions périmées et l’absence d’identités/SKU fournisseurs dans les réponses publiques.

La validation commerciale finale attend les tarifs actuels et la publication du catalogue par le propriétaire. Ne pas confondre recette technique synthétique et validation des fournisseurs réels.
