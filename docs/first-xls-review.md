# Revue du premier lot informatique Bamako

Source : onglet `8.3  ordinat Bko`, 40 lignes candidates. Prix historiques 2021 exclus de la publication catalogue.

## Proposition de mapping

- Désignation : `designation` ; unité : `unite`.
- Catégorie proposée : Informatique (à confirmer).
- Les 40 unités source sont « Unité » ; conditionnement proposé : 1 (à confirmer).
- Aucun code du bulletin utilisé comme SKU constructeur.
- Les prix, titres et coordonnées de source restent privés.

## Points à traiter avant publication

13 désignations dépassent la limite de 240 caractères : lignes XLS 9, 10, 16, 18, 20, 21, 22, 41, 42, 43, 46, 48, 50. Préparer un titre court fidèle et conserver le texte complet en description ; aucune troncature automatique.

- Ligne 9 : Pentium E2200 et Core i5 dans une même description.
- Ligne 21 : Core i3 et Pentium T3400 dans une même description.
- Lignes 26 et 27 : même référence R510 XE2V 5750 pour Samsung et Sony ; ne pas fusionner.
- Ligne 29 : MacBook Pro ou Air sans modèle précis.
- Lignes 35 à 37 : ordinateurs dits portables avec écran 27 pouces ; vérifier les descriptions et les mémoires indiquées.

Ces signalements ne constituent pas un audit exhaustif des caractéristiques. Aucune caractéristique ne doit être corrigée sans source. Les décisions CREATE/MATCH/SKIP restent à valider dans l’administration.

## Préparation finale demandée

L’utilisateur demande de poursuivre sans bloquer sur les contradictions et les titres longs. Une version dérivée est préparée dans `data/imports/prepared/bamako-informatique-2021.csv` : titres limités à 240 caractères (13 raccourcis à une frontière de mot avec ellipse), descriptions intégrales et mention du caractère historique non vérifié, catégorie Informatique, une unité par conditionnement d’après la colonne Unité. Les 40 titres sont distincts. Les valeurs contradictoires ne sont pas corrigées.

Le script `scripts/publish-first-xls.ts` prépare le mapping, les résolutions et la publication via les services existants, vérifie les permissions et refuse de créer ces références dans un catalogue déjà peuplé. La publication a été refusée avant exécution par le contrôle automatique d’approbation, qui exige une autorisation explicite pour cette écriture durable. Le fichier final est disponible pour revue ; aucun succès de publication n’est revendiqué.
