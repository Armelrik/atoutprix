# Prix de référence INSTAT 2021

Chargés en production le 18 novembre 2026 sous le tag **`ATP-REF-INSTAT-2021-V1`**, pour être archivés en bloc plus tard.

## Contenu

| Élément | Valeur |
|---|---|
| Source | 15 bulletins « Prix de vente au détail » 2021 (`data/incoming`, empreintes SHA-256 vérifiées), via les lots extraits de `data/imports/xls` (`incoming-xls.md`) |
| `source_documents` | 15 (un par ville ; `Bko21.xls`, onglets identiques à `Bko21-1.xls`, est exclu) |
| `source_catalog_entries` | 55 394, `context.tag` = tag, alertes d'extraction conservées |
| `reference_price_observations` | 55 394, TTC, XOF, année 2021, **`validated = false`** |
| Liens catalogue | 40 variantes, uniquement par provenance exacte (fichier, onglet, ligne) d'une ligne d'import publiée ; jamais par ressemblance de désignation |
| Alertes | 222 lignes « période à revoir » (note « prix 2020 »), 42 ordres min/moy/max incohérents, 127 sans unité |
| Manifeste | `audit_logs`, action `reference-prices.loaded`, empreinte du plan `3f5599a0…51fcc` |

## Usage

Seulement dans l'espace devis privé (`/entreprise/[id]/devis`), pour les besoins rattachés à une variante du catalogue :

- sous chaque besoin : fourchette min–max et moyenne, ville, « non validé », « période à revoir » ;
- dans le détail par besoin de chaque devis : prix unitaire TTC hors livraison du devis, position (sous le minimum, dans la fourchette, au-dessus du maximum) et écart en % à la borne dépassée.

Aucune comparaison si l'unité du bulletin est absente ou différente de celle du besoin, ou si la devise diffère. Les repères n'entrent **ni** dans le classement, **ni** dans les dossiers figés, **ni** dans le comparateur public. Ce ne sont ni des prix actuels, ni la preuve d'une économie (D11).

Code : `src/features/quotes/reference.ts` (calcul), `referencePrices` dans `src/server/services/procurement/quotes.ts` (lecture), `scripts/reference-prices/` (plan et écriture).

## Commandes

```sh
npm run reference:preview                         # plan, sans base
npm run reference:apply -- --production           # chargement (idempotent)
npm run reference:archive -- --production         # retrait de tout le tag
```

`--production` est exigé quand `NEON_BRANCH=production`. L'acteur audité est l'unique administrateur vérifié ayant `catalog:publish` ; préciser `--actor EMAIL` s'il y en a plusieurs. Une transaction sérialisable et un verrou sur le tag couvrent chaque opération : un échec n'écrit rien.

- Rechargement du même plan : rien n'est réécrit (`reused: true`).
- Contenu différent sous le même tag : refusé, archiver d'abord (ou créer un tag `-V2`).
- Archivage : supprime observations, entrées et documents du tag (données de référence sans dépendance) et journalise `reference-prices.archived` avec les comptes. Rechargeable ensuite depuis les mêmes sources.

## Recette

Tests : `tests/unit/quote-reference.test.ts`, `tests/integration/reference-prices.test.ts` (PGlite : idempotence, refus, lien par provenance, archivage, rechargement). Branche Neon jetable `atoutprix-reference-check-20261118` : chargement 10 s, second passage réutilisé, archivage puis rechargement, lecture Prisma de l'espace devis vérifiée.

## Avant de valider ces prix

Revue métier des alertes, confirmation de la période (2020/2021) et de l'unité, droit de réutilisation des bulletins INSTAT. Une validation passerait `validated` à `true` ligne par ligne ; la contrainte `validated_reference_order` refuse alors un ordre min ≤ moy ≤ max incohérent.
