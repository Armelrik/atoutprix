# API du socle

Toutes les réponses JSON d’erreur masquent les détails Prisma et les données internes. Les routes privées et de comparaison utilisent `Cache-Control: private, no-store`. Aucun identifiant fournisseur n’est public.

| Méthode et chemin | Autorisation | Réponse |
|---|---|---|
| GET `/api/public/catalog?q=` (ou `produit=`, `variante=`) | publique | Variantes actives des 50 premiers produits publiés, avec les caractéristiques lues dans la fiche |
| GET `/api/public/guide` | publique | Première étape de la recherche : arbre des catégories qui ont des produits publiés |
| GET `/api/public/guide?categorie=` | publique | Deuxième étape : références de la catégorie, sous-catégories comprises, et leurs caractéristiques, 300 produits au maximum |
| GET `/api/public/locations` | publique | villes actives du Mali et zones actives, maximum 200 villes |
| GET `/api/public/comparison` | publique ou membre entreprise vérifié | offres anonymisées éligibles classées par coût total |
| GET `/api/account/organizations` | session pour obtenir des résultats | organisations propres à l’utilisateur ayant droit aux tarifs professionnels ; liste vide sans session |
| GET/POST `/api/auth/[...nextauth]` | protocole Auth.js et CSRF intégré | connexion e-mail et sessions ; 503 sans configuration |
| POST `/api/admin/imports/preview` | permission plateforme `imports:review` | multipart `file`, lot staging idempotent et résumé privé |
| GET `/api/admin/imports/:id` | même permission | rapport, mapping enregistré et lignes paginées (`?page=1`, 20 lignes/page) |
| GET `/api/admin/imports` | `imports:review` | 50 lots récents |
| POST `/api/admin/imports/:id/mapping` | `imports:review` et origine canonique | mapping enregistré, décisions et revue réinitialisées |
| GET `/api/admin/imports/:id/rows/:rowId/candidates?q=` | `imports:review` | 20 variantes candidates maximum, données privées |
| POST `/api/admin/imports/:id/rows/:rowId/resolution` | `imports:review` et origine canonique | décision CREATE, MATCH ou SKIP auditée |
| POST `/api/admin/imports/:id/apply` | `catalog:publish` et origine canonique | publication atomique du catalogue, résultat idempotent |
| POST `/api/admin/imports/:id/review` | même permission et origine canonique | décision de revue du staging, sans publication métier |

Comparaison : `variantId`, `cityId`, `zoneId` au format UUID, `quantity` entier de 1 à 100 000, `buyerType=PUBLIC|PROFESSIONAL` (PUBLIC par défaut). `organizationId` requis pour un acheteur professionnel et contrôlé contre la session. Le type d’acheteur ne constitue jamais une preuve d’accès. Les routes d’offre vérifient les critères côté serveur ; les références produit et zone restent publiques.

DTO comparaison : `token`, `label` (Offre A, B…), `currency`, `quantity`, `unitNet`, `merchandiseNet`, `merchandiseTax`, `deliveryNet`, `deliveryTax`, `totalTax`, `total`, `deliveryMinDays`, `deliveryMaxDays`, `lowestPrice`, `fastestDelivery`. Tous les montants sont des chaînes décimales. Aucun spread de modèle Prisma dans une réponse publique. Le jeton opaque est distinct de l’identifiant fournisseur.

Revue : JSON `{expectedRevision: 3, decision: "APPROVE_STAGING" | "REJECT", mappingConfirmed: true, encodingConfirmed: true, duplicatesAcknowledged: true, notes: "…"}`. Notes : 5 à 2 000 caractères. `READY` signifie que toutes les décisions catalogue ont été vérifiées. Les mutations exigent `expectedRevision` ; une version périmée renvoie 409. Modifier le mapping remet le lot à `PREVIEW` et efface les décisions.

Publication : `{expectedRevision: 4, publicContentConfirmed: true}`. Seul un lot `READY` peut être appliqué. Un lot déjà `APPLIED` retourne son résultat sans nouvelle écriture. Les schémas stricts de mapping et de résolution sont dans `src/features/imports/catalog-schema.ts`. Les JSON de mutation sont bornés à 32 Ko (8 Ko pour la revue).

Statuts : 400 paramètres/CSV invalides, 401 session absente, 403 permission/origine refusée, 404 lot inexistant, 409 conflit de revue, 413 requête trop grosse, 422 données catalogue ou rapprochements invalides, 429 budget dépassé, 503 configuration/service indisponible. Des budgets globaux PostgreSQL protègent les lectures publiques, un budget par utilisateur les imports. Auth.js a un budget de mutations global. En production, compléter avec les règles de protection de l’hébergeur et le nettoyage périodique des fenêtres expirées ; aucun en-tête IP non vérifié n’est utilisé comme identité.
