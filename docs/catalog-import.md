# Publication du catalogue depuis un CSV

Cette tranche concerne uniquement les produits, variantes, catégories, marques et références source. Elle ne publie ni fournisseur, offre, prix, stock, ville ou observation statistique.

## Parcours administrateur

1. Configurer une branche Neon de développement et Auth.js, appliquer les deux migrations, vérifier un compte par e-mail puis lui attribuer `imports:review` avec le CLI documenté dans le README.
2. Ouvrir `/admin/imports`, envoyer le CSV ou reprendre un des 50 lots récents. L’analyse conserve les valeurs source privées et signale les doublons ; elle ne publie rien.
3. Choisir les colonnes pour la désignation, l’unité et la catégorie. Une catégorie commune peut être saisie explicitement si aucune colonne n’existe. Le conditionnement commun doit être renseigné explicitement ; une colonne choisie prime, sans remplacer silencieusement une cellule vide. Marque, description et référence sont facultatives. Une référence exige une portée source pour distinguer les catalogues.
4. Examiner chaque ligne : CREATE exige une confirmation de produit distinct ; MATCH exige une variante existante avec unité et conditionnement compatibles ; SKIP écarte la ligne. Chaque décision a un motif de 5 à 1 000 caractères. La recherche propose au plus 20 variantes et ne fusionne rien automatiquement. Un rattachement conserve le contenu et l’activation existants.
5. Après examen de toutes les lignes, confirmer le mapping, l’encodage et les doublons puis valider le lot. Le serveur revalide toutes les décisions. Le statut `READY` ne rend encore aucun produit public.
6. Un compte possédant `catalog:publish` confirme que les champs publics ne contiennent aucune donnée confidentielle puis publie. Les produits créés et leurs variantes deviennent actifs. Les références source restent privées, de type SOURCE et non vérifiées. Le résultat distingue créations, rapprochements et lignes écartées.

Les colonnes non sélectionnées restent dans le staging. L’administrateur doit contrôler le contenu libre des désignations, descriptions, catégories et marques : aucune détection automatique ne peut garantir qu’une cellule ne contient pas une identité fournisseur.

## Garanties et limites

- Révision obligatoire sur chaque mutation : une modification concurrente renvoie 409. Recharger le lot avant de reprendre. Modifier le mapping efface toutes les décisions et invalide la revue précédente.
- Prévisualisation : 5 Mo, 10 000 enregistrements maximum ; lecture par pages de 20. Publication : 250 lignes retenues maximum, les autres doivent être explicitement écartées ; scinder un gros catalogue en fichiers distincts.
- Publication dans une transaction PostgreSQL sérialisable avec délai maximal de 60 secondes. Une erreur annule toutes les écritures. Aucun succès partiel annoncé.
- Revalidation avant publication : cible présente et compatible, références source non attribuées à une autre variante, aucune double création identique dans le lot, aucune ligne précédemment publiée recréée sans rapprochement.
- Un appel sur un lot déjà publié retourne le résultat enregistré. Les lots et lignes publiés sont immuables ; aucune modification destructive des sources n’est autorisée.
- Une catégorie ou marque est réutilisée par nom exact, insensible à la casse, seulement si la correspondance est unique. Les cas ambigus échouent ; les nouvelles valeurs proviennent de la source ou du choix administratif explicite.
- Les créations sans identifiant fort ne permettent pas de prouver automatiquement l’unicité sémantique dans tout le catalogue. L’examen des candidats et la confirmation humaine restent indispensables.
- Les audits, références et données source sont accessibles exclusivement via les routes privées. Les API publiques conservent leur sélection explicite de champs.

Les tests locaux couvrent le mapping, les refus d’accès, les décisions périmées, la revalidation et les contraintes PostgreSQL. Les tests de service utilisent des doublures Prisma ; la recette authentifiée complète et la concurrence réseau nécessitent une branche Neon de test. Aucune publication réelle n’a été effectuée.

## Sources XLS préparées — 12 novembre 2026

Les 16 classeurs de `data/incoming/` ont été analysés et convertis en 330 lots de 250 lignes maximum dans `data/imports/xls/`. Voir [le rapport XLS](incoming-xls.md) et `data/reports/xls/inventory.json` pour retrouver chaque fichier par ville et onglet. Les CSV conservent les prix historiques et la provenance en colonnes privées ; leur analyse ne constitue pas une validation commerciale.

Premier lot court pour examiner le matériel informatique de Bamako : `data/imports/xls/45be17f62b5e-efcdb5efdb90-001.csv` (40 lignes). Dans l’administration, mapper `designation` et `unite`, choisir explicitement la catégorie publique et le conditionnement. Ne pas utiliser les statistiques de prix de 2021 comme tarifs actuels. Les descriptions techniques et les rapprochements doivent être revus avant publication.

## Publication réelle — 13 novembre 2026

Après accord explicite de l’utilisateur, le lot `b63d0191-7006-43d3-ae41-5b73fa2e7dd5` (Bamako informatique, 40 références issues des XLS) est passé de READY révision 42 à APPLIED révision 43 via le service transactionnel audité : 40 créations, 0 rapprochement, 0 ligne ignorée. Les démos restent exclues du catalogue public. Aucun prix historique converti en offre : 0 offre commerciale active. Vérification sur Vercel : API publique HTTP 200, 40 références, aucune référence DÉMO ni champ fournisseur confidentiel recherché dans la réponse.
