# Espace fournisseur

Chaque fournisseur gère ses offres et prépare ses commandes sur `/fournisseur`. Il ne voit jamais les données d'un autre fournisseur.

## Parcours

1. Atoutprix crée et approuve le fournisseur dans `/admin/offres`, puis invite son administrateur dans `/admin/fournisseurs`.
2. L'invité se connecte avec l'adresse invitée et accepte. L'invitation vaut 7 jours.
3. Il modifie stock, prix HT, validité et visibilité de ses offres, ou importe son fichier (modèle Excel ou CSV).
4. Une commande lui apparaît une fois confirmée par Atoutprix. Il la prépare, puis clique « Commande prête à livrer ».
5. Atoutprix enregistre la livraison dans `/admin/commandes`.

## Rôles

| Rôle | Offres et import | Commandes | Équipe |
| --- | --- | --- | --- |
| Administrateur fournisseur | Oui | Oui | Oui |
| Gestionnaire catalogue | Oui | Non | Non |
| Responsable logistique | Non | Oui | Non |

## Règles

- Le contrôle d'accès est dans `src/server/services/supplier-portal.ts`, à chaque lecture et écriture.
- Le stock ne peut pas descendre sous la quantité réservée.
- Si une offre a changé depuis l'ouverture de la page, l'enregistrement est refusé.
- Un fournisseur suspendu garde la lecture, sans pouvoir écrire. Un fournisseur en attente prépare ses offres sans les activer.
- Nom, téléphone et adresse du client sont visibles seulement entre la confirmation et la livraison.
- Chaque écriture est tracée dans `audit_logs`.

## Limites actuelles

- Les paliers, zones et délais se modifient par import, pas à l'écran.
- Le fournisseur ne peut pas créer de produit : il utilise les références Atoutprix affichées sur la page d'import.
- Un e-mail d'invitation en échec n'est pas renvoyé. L'invitation reste valable : il suffit de se connecter.

## Mise en production

Migration requise : `202612260001_offer_accessories` (`docs/offer-import.md`). Les commandes demandent celle de `docs/orders.md`.
Définir `SUPPLIER_PORTAL_ENABLED=true` dans Vercel, puis redéployer. Sans cette variable, les écrans répondent 404.
