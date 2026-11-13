# Modèle de données proposé

Statut : modèle logique cible, à distinguer du sous-ensemble exécutable dans prisma/schema.prisma. Le XLS fourni contient un bulletin statistique historique, sans offres fournisseurs ; le schéma Prisma initial et sa migration existent désormais pour les fondations autorisées ; le mapping de publication métier reste à valider. Les noms ci-dessous désignent les tables PostgreSQL ; les modèles Prisma pourront utiliser PascalCase et `@@map`.

## Conventions

UUID pour les identifiants métier, clés étrangères explicites, dates `timestamptz`, codes pays ISO 3166-1 et devises ISO 4217. Montants `Decimal(20,6)` candidats, taux `Decimal(9,6)`, jamais Float. Précision, règles d'arrondi et nombre de décimales facturables à confirmer selon devise et fiscalité. Calculs financiers via arithmétique décimale, sérialisation en chaînes.

`created_at`, `updated_at`, et `deleted_at` sur les entités archivables. Suppression restrictive pour les données commerciales ; cascade uniquement sur dépendances techniques sans obligation de conservation. Unicités partielles sur les enregistrements actifs si nécessaire via SQL de migration. Les contraintes CHECK et index non représentables dans Prisma seront documentés dans les migrations SQL.

## Entités et contraintes

| Domaine | Tables et contenu essentiel | Invariants proposés |
|---|---|---|
| Identité | users, accounts, sessions, verification_tokens | email normalisé unique ; couple provider/provider_account_id unique ; jeton de session unique ; contrat de l'adaptateur Auth.js à respecter |
| Organisations | organizations, organization_members, roles, permissions, role_permissions, member_roles, platform_user_roles | membre unique (organization_id, user_id) ; rôles plateforme séparés ; pas de rôle hors périmètre |
| Profils | supplier_profiles, buyer_profiles, addresses | profil fournisseur unique par organisation ; statut pending/approved/rejected/suspended ; adresse liée à un utilisateur ou une organisation avec CHECK d'appartenance |
| Géographie | countries, regions, cities, delivery_zones, delivery_zone_cities | pays.code unique ; ville identifiée par pays/région/code, pas seulement son nom ; zones à villes multiples |
| Catalogue | categories, brands, products, product_images | catégorie parente optionnelle sans cycle ; slug unique ; images = clés objet, jamais binaire |
| Identité produit | product_variants, product_identifiers, product_attributes, product_attribute_values | variante représente unité, conditionnement et caractéristiques vendables ; identifiant avec type, valeur normalisée et portée ; attribut unique par variante et définition |
| Offres | supplier_offers, supplier_offer_prices, supplier_inventory, supplier_delivery_zones, price_history | offre rattachée à une variante et une organisation fournisseur ; référence fournisseur unique dans son organisation ; jeton public aléatoire unique |
| Prix et stock | prix par offre, ville, devise, palier de quantité et intervalle de validité ; stock par offre et emplacement | périodes incompatibles interdites pour un même palier ; montants ≥ 0 ; stock et réservé ≥ 0, réservé ≤ stock ; historique append-only |
| Panier | carts, cart_items | panier lié au propriétaire ; quantité > 0 ; unicité panier/offre/ville ; prix du panier indicatif |
| Commandes | orders, supplier_orders, order_items, order_status_history | numéro public unique ; sous-commande unique commande/fournisseur ; chaque ligne liée à sa sous-commande ; devise unique par commande |
| Réservations | inventory_reservations | lien stock et ligne de commande ; quantité > 0 ; expiration ; libération/consommation unique |
| Livraison | shipments, shipment_items, shipment_events | expédition liée à une sous-commande ; quantités cumulées expédiées ≤ commandées ; événements horodatés |
| Finance | invoices, invoice_items, payment_transactions, payment_events, refunds, commissions, supplier_settlements, settlement_items | référence prestataire unique par prestataire ; clé idempotente unique par opération ; numéro facture unique dans son périmètre légal |
| Abonnements | subscription_plans, subscriptions, subscription_payments, registration_fees | versionner les conditions commerciales ; périodes et statuts explicites ; lien paiement séparé |
| Exploitation | notifications, disputes, audit_logs, homepage_banners, site_settings, import_batches, import_rows, outbox_events | événement webhook unique ; ligne import unique batch/numéro ; clé settings unique ; audit et événements append-only |
| V2 inactive | reverse_auctions, auction_items, auction_invitations, auction_bids | invitation unique enchère/fournisseur ; offre versionnée ; aucune attribution automatique |

`product_identifiers` distingue identifiants vérifiés globaux (ex. GTIN) et références constructeur contextualisées par marque. Une désignation seule n'est jamais unique. Chaque produit possède au moins une variante, même si une seule unité de vente existe. Les attributs techniques déterminants sont attachés à la variante. Les prix de livraison doivent préciser montant, conditions, délai et zone ; aucune livraison inconnue ne doit être traitée comme gratuite.

Pour préserver la cohérence multi-organisation, utiliser des clés étrangères composites sur les relations sensibles (par exemple sous-commande/commande et ligne/sous-commande), en complément des contrôles serveur. Le fournisseur d'une sous-commande doit correspondre à celui de l'offre de chaque ligne.

## Snapshots et comptabilité

Les lignes confirmées figent nom, référence, variante, unité, quantité, prix HT, taux et montant de taxe, livraison allouée, TTC, devise et conditions. La commande fige les adresses et les identités légales nécessaires. Les factures possèdent leurs propres snapshots et références d'objets privés. Aucun recalcul depuis un prix catalogue courant ; correction financière par avoir/remboursement tracé.

Réconcilier sommes des lignes, taxes, livraison et total ; définir l'arrondi et l'allocation livraison/remises avant codage. Conserver montant brut, commission, taxe de commission, remboursement et net fournisseur. `settlement_items` rattache chaque règlement à ses créances et empêche le double reversement. Les écritures financières confirmées ne sont pas modifiables par les fonctions ordinaires.

## Index prioritaires

Index sur toutes les FK utilisées dans les parcours, (variante, statut) des offres, (offre, ville, devise, validité) des prix, (offre, emplacement) du stock, (organisation, statut, date) des sous-commandes, (acheteur, date) des commandes et (batch, statut) des imports. Index de recherche texte français et éventuellement trigrammes à évaluer avec les CSV réels et EXPLAIN. Ne pas créer d'index sans requête cible.

## ERD central

Ce diagramme décrit les relations principales ; les tables techniques et satellites sont inventoriées ci-dessus.

```mermaid
erDiagram
    USERS ||--o{ ORGANIZATION_MEMBERS : appartient
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : regroupe
    ORGANIZATION_MEMBERS ||--o{ MEMBER_ROLES : recoit
    ROLES ||--o{ MEMBER_ROLES : attribue
    ROLES ||--o{ ROLE_PERMISSIONS : autorise
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : definit
    ORGANIZATIONS ||--o| SUPPLIER_PROFILES : fournisseur
    ORGANIZATIONS ||--o| BUYER_PROFILES : acheteur
    CATEGORIES ||--o{ PRODUCTS : classe
    BRANDS ||--o{ PRODUCTS : marque
    PRODUCTS ||--|{ PRODUCT_VARIANTS : decline
    PRODUCT_VARIANTS ||--o{ PRODUCT_IDENTIFIERS : identifie
    PRODUCT_VARIANTS ||--o{ SUPPLIER_OFFERS : propose
    ORGANIZATIONS ||--o{ SUPPLIER_OFFERS : publie
    SUPPLIER_OFFERS ||--o{ SUPPLIER_OFFER_PRICES : tarifie
    SUPPLIER_OFFERS ||--o{ SUPPLIER_INVENTORY : stocke
    SUPPLIER_OFFERS ||--o{ PRICE_HISTORY : historise
    COUNTRIES ||--o{ REGIONS : contient
    REGIONS ||--o{ CITIES : contient
    CITIES ||--o{ SUPPLIER_OFFER_PRICES : localise
    DELIVERY_ZONES ||--o{ DELIVERY_ZONE_CITIES : couvre
    CITIES ||--o{ DELIVERY_ZONE_CITIES : appartient
    ORGANIZATIONS ||--o{ SUPPLIER_DELIVERY_ZONES : dessert
    DELIVERY_ZONES ||--o{ SUPPLIER_DELIVERY_ZONES : configure
    USERS ||--o{ CARTS : possede
    CARTS ||--o{ CART_ITEMS : contient
    USERS ||--o{ ORDERS : commande
    ORDERS ||--|{ SUPPLIER_ORDERS : repartit
    ORGANIZATIONS ||--o{ SUPPLIER_ORDERS : traite
    SUPPLIER_ORDERS ||--|{ ORDER_ITEMS : contient
    SUPPLIER_OFFERS ||--o{ ORDER_ITEMS : origine
    ORDER_ITEMS ||--o{ INVENTORY_RESERVATIONS : reserve
    SUPPLIER_INVENTORY ||--o{ INVENTORY_RESERVATIONS : bloque
    SUPPLIER_ORDERS ||--o{ SHIPMENTS : expedie
    SHIPMENTS ||--|{ SHIPMENT_ITEMS : contient
    ORDER_ITEMS ||--o{ SHIPMENT_ITEMS : livre
    ORDERS ||--o{ PAYMENT_TRANSACTIONS : finance
    PAYMENT_TRANSACTIONS ||--o{ PAYMENT_EVENTS : recoit
    PAYMENT_TRANSACTIONS ||--o{ REFUNDS : rembourse
    ORDERS ||--o{ INVOICES : documente
    SUPPLIER_ORDERS ||--o{ COMMISSIONS : genere
    SUPPLIER_SETTLEMENTS ||--|{ SETTLEMENT_ITEMS : regle
    SUPPLIER_ORDERS ||--o{ SETTLEMENT_ITEMS : rapproche
    SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTIONS : definit
    ORGANIZATIONS ||--o{ SUBSCRIPTIONS : souscrit
    IMPORT_BATCHES ||--o{ IMPORT_ROWS : analyse
```

## Adaptations issues du bulletin XLS

Ajouter `source_documents` (empreinte unique, nom, provenance déclarée, année, clé objet privée), `source_catalog_entries` (document, onglet, ligne, codes bruts, catégorie/contexte, désignation et unité brutes, statut de validation, lien optionnel vers variante) et `reference_price_observations` (entrée source, ville, année/période, devise, nature TTC déclarée, minimum/moyenne/maximum Decimal, précision source et anomalies). Unicité (document, onglet, ligne) pour le staging. Ne pas confondre cette identité technique avec une identité produit stable entre éditions.

Les observations historiques ne créent ni `supplier_offers`, ni `supplier_inventory`, ni `price_history` d'offre. Ne pas imposer l'ordre des trois montants au staging : conserver les 39 incohérences et empêcher leur publication avant revue. Une observation validée doit respecter minimum ≤ moyenne ≤ maximum. Les taux de taxe et prix HT ne sont pas présents et restent inconnus.

XOF est la devise commerciale validée par l'utilisateur. Conserver les moyennes fractionnaires des observations en Decimal ; définir séparément l'arrondi des montants effectivement payables. Aucun taux fiscal malien présumé.

```mermaid
erDiagram
    SOURCE_DOCUMENTS ||--o{ SOURCE_CATALOG_ENTRIES : contient
    SOURCE_CATALOG_ENTRIES ||--o{ REFERENCE_PRICE_OBSERVATIONS : observe
    PRODUCT_VARIANTS o|--o{ SOURCE_CATALOG_ENTRIES : rapproche
    CITIES ||--o{ REFERENCE_PRICE_OBSERVATIONS : localise
```

## Schéma exécutable des fondations

`prisma/schema.prisma` et la migration `202611100001_foundations` matérialisent les domaines identité/RBAC, catalogue, offres/prix/stock/livraison, géographie Mali, historiques et staging. Le CLI Prisma valide le schéma ; la migration est testée sur PGlite. Les noms physiques sont mappés par `@@map`, les colonnes utilisent actuellement les noms camelCase Prisma. Les domaines commandes et monétisation du modèle cible ne sont pas encore matérialisés.

`SupplierOfferPrice` comporte audience, minQuantity/maxQuantity, devise, unité HT, taux explicite et validité temporelle. `SupplierDeliveryRule` porte les frais HT fixes et par unité ainsi que la taxe et le délai par offre/zone. `DeliveryZone` appartient à une ville, plutôt qu'une relation multi-villes dans cette première version. Les taxes sont des fractions de 0 à 1. La disponibilité confirmée sans stock n'est pas activée. Les permissions plateforme et organisation sont séparées par règles serveur et triggers SQL.

## Migration catalogue exécutable

`202611100002_catalog_import` ajoute la révision, le mapping catalogue, le résultat et la date d’application au lot ; la résolution, la variante cible et la date d’application aux lignes. `APPLIED` désigne un lot publié ; les lignes sont `APPLIED` ou `SKIPPED`. Contraintes de cohérence, FK vers la variante, index de provenance et triggers protègent les données source et les enregistrements publiés. Les deux migrations sont vérifiées sur PostgreSQL embarqué ; aucune application distante n’a été effectuée.
