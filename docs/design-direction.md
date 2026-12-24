# Direction visuelle retenue — 11 novembre 2026

Le choix utilisateur est le mélange des pistes précédentes, complété par l’examen du tout premier projet ajouté dans `atp_olds/dev`.

## Premier projet retrouvé

`dev/atp-react` est un frontend React 17 / React Router 5 / Bootstrap 5 / Material UI 4. Le dossier voisin `dev/atp-laravel` contient notamment des fichiers de cache Laravel ; les logs, sessions, secrets et données de cache métier n’ont pas été utilisés pour la revue visuelle. Ce nouvel ajout complète le précédent audit qui ne disposait pas de cette archive.

L’accueil d’origine (`components/frontend/Home.js`) associe bannière graphique et présentation de la mission : achats pour professionnels et particuliers, transparence, confidentialité et équité. La route `/all` (`pages/Home/index.jsx`) présente recherche, catégories et panneau latéral ville/prix/popularité. Les listes produits/villes/catégories viennent d’une API Laravel absente de la recette ; elles sont donc laissées vides, sans inventer de données.

Les captures ont été réalisées avec les composants d’origine dans une copie temporaire : montage de React Router, CSS Bootstrap, adaptateur Axios retournant des listes vides et redirection des images de bannière vers les copies locales. Aucun serveur Laravel ni ancien compte n’a été démarré. Les dépendances anciennes ne sont installées que sous `/private/tmp/atoutprix-first-review`, pas dans le nouveau projet.

Captures : `design-review/04-premier-atoutprix-desktop.png`, `04-premier-atoutprix-mobile.png`, `04-premier-catalogue-desktop.png`. Les archives restent intactes.

## Mélange mis en œuvre

- Ancien Atoutprix : grand bandeau teal, recherche au premier plan, accès rapides par mots-clés.
- Boutique : présence visuelle des équipements, coins arrondis et contraste de surfaces ; les effets de transparence et le jaune dominant ne sont pas repris.
- Premier projet : mission d’achat transparent, repères des critères de recherche, importance de la ville. Les filtres de popularité non étayés ne sont pas ajoutés.
- Socle actuel : langue française, Mali/XOF, comparateur réel, règles d’accès aux tarifs professionnels et résultats fournisseurs anonymisés.

Le formulaire de recherche d’accueil et ses raccourcis transmettent le terme au comparateur. Chaque nouvelle recherche réinitialise les anciennes sélections et les offres. La navigation mobile conserve les liens importants. Le panneau explicatif latéral se masque sur petits écrans ; tous les contrôles de ville/zone/quantité restent disponibles dans le formulaire.

Aucune offre ni aucun prix fictif n’est affiché. Les cartes de catégories décrivent les familles de besoins ; elles ne prétendent pas établir un inventaire disponible. Le visuel du bandeau est explicitement une image d’ambiance, distincte des produits du catalogue.

## Visuel d’ambiance

Skill appliqué : `imagegen`, outil intégré `image_gen__imagegen`, sans CLI ni clé API utilisateur. Fichier projet : `public/images/office-still-life.png`, 1536 × 1024. Affichage optimisé par Next Image avec tailles responsives et préchargement du visuel principal.

Prompt final :

> Create a photorealistic editorial still-life for the French Malian office-supplies comparison website Atoutprix. Landscape 3:2 composition, entire image is a tasteful unbranded collection of practical office equipment on warm ivory sculptural display plinths: open slim silver laptop with blank muted teal screen at back right, compact matte ivory laser printer back left, stack of white A4 paper in plain kraft paper sleeve, deep teal ring binder, small notebooks, black pen and brass binder clips in foreground. Soft morning sunlight from upper left, tactile paper and matte materials, subtle realistic shadows, warm sand seamless studio background, rich dark teal accents and a touch of ochre. Premium but approachable product photography, realistic modest equipment, generous space between objects, crisp readable silhouettes. No text, no brand names, no logos, no badges, no prices, no people, no watermarks. This is a decorative mood image, not a particular product listing.

## Évolution du 13 novembre 2026

Références visuelles fournies par l’utilisateur : tableau de bord clair à navigation latérale pour les espaces comparaison/compte/administration ; landing éditoriale aérée pour l’accueil. Déclinaison teal, fond menthe, typographie agrandie, navigation arrondie et cartes claires. Le visuel d’ambiance déjà disponible est conservé. Les indicateurs de comparaison utilisent uniquement les offres effectivement retournées ; les indicateurs administratifs utilisent les lots en base.

## Refonte de l’accueil du 24 décembre 2026

À la demande de l’utilisateur, l’accueil devient une vitrine : il présente le produit, le comparateur vit uniquement sur `/comparaison`.

- Une bascule « Je suis Particulier / Entreprise, en tant que Client / Fournisseur » reste visible pendant la lecture et change le titre, l’étiquette, le mur et l’appel final. Les textes sont dans `src/components/home/views.ts` et ne décrivent que des fonctions existantes.
- « Créer un compte » et « Lancer la démo » s’ouvrent sur le profil choisi (`?profil=`). Un particulier fournisseur utilise le profil Fournisseur et indique le nom de son activité.
- La navigation publique suit ce choix (liens et action principale) sur toutes les pages ; il est conservé dans le navigateur (`src/components/home/selection.ts`) et ne donne aucun droit.
- Signature visuelle : une étiquette de prix suspendue et un mur de tuiles à motifs tissés géométriques, uniquement en teal.
- Carrousel d’annonces : `src/components/home/ads.ts`. Une entrée avec `sponsor` porte la mention « Publicité » ; les autres sont des annonces maison. Défilement automatique avec bouton d’arrêt, désactivé si l’utilisateur réduit les animations.

Reste valable : aucun prix fictif sur l’accueil. L’étiquette et les barres de comparaison ne portent aucun montant.
