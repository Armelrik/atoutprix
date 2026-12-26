# Commandes (pilote sans paiement en ligne)

## Parcours

1. Le client compare, puis clique « Réserver ». Sans session, il se connecte et revient à son offre.
2. Le serveur recalcule l'offre. Si le total affiché a changé, la commande est refusée et le nouveau total est montré.
3. Le stock est réservé 48 heures (`ORDER_HOLD_HOURS`), avec 5 commandes à confirmer au plus par client.
4. Un administrateur appelle le client, puis confirme ou annule dans `/admin/commandes`.
5. À la livraison, la marchandise sort du stock. Une annulation ou une expiration rend le stock.

États : `RESERVED` → `CONFIRMED` → `DELIVERED`, ou `CANCELLED` / `EXPIRED`. La base refuse toute autre transition.

Le client ne voit jamais le nom du fournisseur ; seuls les comptes `offers:manage` le voient.

## Limites actuelles

- Une commande contient une seule offre, au tarif public. Pas de panier ni de commande au tarif professionnel.
- Pas de paiement ni de facture. Sans l'espace fournisseur (`supplier-portal.md`), Atoutprix transmet la commande au fournisseur.
- Les e-mails partent après la réponse. Un échec est journalisé (`atoutprix.order_mail`), sans nouvel essai.
- La durée de conservation des coordonnées (`purchase_order_contacts`) reste à décider.

## Mise en production

1. Sauvegarder la base.
2. Migration `202612240001_order_fulfilment` : appliquée en production le 26/12/2026.
3. Dans Vercel, définir `CRON_SECRET` (valeur aléatoire) et `ORDERS_ENABLED=true`, puis redéployer.

Les réservations échues sont libérées à chaque lecture ou création de commande, et chaque jour à 5 h UTC par `/api/cron/orders`.
Sans `ORDERS_ENABLED`, les écrans répondent 404 et le bouton « Réserver » n'apparaît pas.

## Tests

`tests/integration/order-fulfilment.test.ts` vérifie les règles de la base. `tests/integration/orders-concurrency.test.ts` exige un vrai Postgres vide et jetable ; il est ignoré sans `ORDERS_CHECK_DATABASE_URL`.
