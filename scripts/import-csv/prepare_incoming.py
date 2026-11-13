"""Extract source candidates, never commercial offers. Requires xlrd==2.0.2."""
import csv
import hashlib
import json
import re
from pathlib import Path
from collections import defaultdict
import xlrd
from analyze_xls import analyze, normalize

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'data/incoming'
REPORTS = ROOT / 'data/reports/xls'
OUTPUT = ROOT / 'data/imports/xls'


def text(value):
    return str(int(value)) if isinstance(value, float) and value.is_integer() else str(value)


def main():
    REPORTS.mkdir(parents=True, exist_ok=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    inventory, sheets_seen, labels = [], {}, defaultdict(list)
    headers = ['designation', 'unite', 'categorie_source', 'contexte_source', 'code_groupe_source',
               'code_article_source', 'minimum_historique', 'moyenne_historique', 'maximum_historique',
               'entete_prix_source', 'fichier_source', 'sha256_source', 'onglet_source', 'ligne_source', 'alertes']
    for path in sorted(SOURCE.rglob('*.xls')):
        report = analyze(path)
        digest = report['sha256']
        book = xlrd.open_workbook(path)
        item = {'file': path.name, 'sha256': digest, 'candidates': 0, 'exports': [], 'duplicate_sheets': []}
        for sheet, stats in zip(book.sheets(), report['sheets']):
            if not stats['candidates']:
                continue
            # Exact cell content only; no semantic deduplication across cities.
            signature = hashlib.sha256(json.dumps([sheet.row_values(i) for i in range(sheet.nrows)], ensure_ascii=False).encode()).hexdigest()
            if signature in sheets_seen:
                item['duplicate_sheets'].append({'sheet': sheet.name, 'same_as': sheets_seen[signature]})
                continue
            sheets_seen[signature] = {'file': path.name, 'sheet': sheet.name}
            title = ' | '.join(text(v) for i in range(min(7, sheet.nrows)) for v in sheet.row_values(i)[:7] if v != '')
            category = ' | '.join(text(v) for v in sheet.row_values(2)[:7] if v != '') if sheet.nrows > 2 else ''
            context, records = '', []
            anomalies = {a['row']: a['kind'] for a in stats['anomalies']}
            for i in range(7, sheet.nrows):
                raw = sheet.row_values(i)
                row = raw[:7] + [''] * max(0, 7-len(raw))
                auto = sheet.name.strip() == '5.5 AUTO'
                if auto and any(v != '' for v in raw[2:5]):
                    row = ['', '', str(raw[0]) + ' — ' + str(raw[1]), '', *raw[2:5]]
                candidate = row[2] != '' and (row[3] != '' or any(v != '' for v in row[4:7]))
                if not candidate:
                    if any(v != '' for v in raw[:7]):
                        context = ' | '.join(text(v) for v in raw[:7] if v != '')
                    continue
                alerts = ['validation_metier_requise', 'conditionnement_a_confirmer']
                if i+1 in anomalies: alerts.append(anomalies[i+1])
                if auto: alerts.append('unite_absente')
                if '*' in str(row[2]) or stats['notes']: alerts.append('periode_a_revoir_notes_source')
                record = [text(row[2]), text(row[3]), category, context, text(row[0]), text(row[1]),
                          *[text(v) for v in row[4:7]], title, path.name, digest, sheet.name, str(i+1), '|'.join(alerts)]
                records.append(record)
                labels[(normalize(row[2]), normalize(row[3]))].append({'file': path.name, 'sheet': sheet.name, 'row': i+1})
            if len(records) != stats['candidates']:
                raise ValueError(f'Classification incohérente : {path.name}/{sheet.name}')
            item['candidates'] += len(records)
            for offset in range(0, len(records), 250):
                filename = f'{digest[:12]}-{signature[:12]}-{offset//250+1:03}.csv'
                with (OUTPUT / filename).open('w', encoding='utf-8', newline='') as handle:
                    writer = csv.writer(handle)
                    writer.writerow(headers)
                    writer.writerows(records[offset:offset+250])
                item['exports'].append({'file': filename, 'sheet': sheet.name, 'rows': len(records[offset:offset+250])})
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError('Source modifiée pendant la lecture')
        (REPORTS / f'{digest}.json').write_text(json.dumps(report, ensure_ascii=False, indent=2)+'\n')
        inventory.append(item)
    (REPORTS / 'inventory.json').write_text(json.dumps(inventory, ensure_ascii=False, indent=2)+'\n')
    duplicates = [{'designation': k[0], 'unite': k[1], 'sources': v} for k,v in labels.items() if len(v)>1]
    (REPORTS / 'cross-source-candidates.json').write_text(json.dumps(duplicates, ensure_ascii=False, indent=2)+'\n')
    lines = ['# Préparation des XLS incoming', '',
             'Extraction locale reproductible, sans publication ni écriture Neon. Les prix restent historiques.', '',
             '| Classeur | Lignes candidates exportées | Lots CSV | Onglets identiques ignorés |', '|---|---:|---:|---:|']
    for item in inventory:
        lines.append(f"| {item['file']} | {item['candidates']} | {len(item['exports'])} | {len(item['duplicate_sheets'])} |")
    lines += ['', f"Total : {sum(i['candidates'] for i in inventory)} lignes candidates, {sum(len(i['exports']) for i in inventory)} lots, {len(duplicates)} groupes désignation/unité répétés à examiner.", '',
              '## Correspondance Prisma', '',
              '| Colonne CSV | Destination après validation |', '|---|---|',
              '| designation | Product.name / ProductVariant.label |',
              '| unite | ProductVariant.unit ; packSize à confirmer explicitement |',
              '| categorie_source | Category.name à choisir ou nettoyer dans le mapping |',
              '| code_groupe_source, code_article_source, contexte_source | SourceCatalogEntry ; actuellement conservés dans ImportRow.raw |',
              '| minimum_historique, moyenne_historique, maximum_historique | ReferencePriceObservation après validation de période et localité ; aucun SupplierOfferPrice |',
              '| fichier_source, sha256_source, onglet_source, ligne_source, entete_prix_source, alertes | Provenance privée conservée dans ImportRow.raw |', '',
              '## Utilisation', '',
              'Les lots de `data/imports/xls/` contiennent au maximum 250 lignes. Choisir un lot dans `/admin/imports`, mapper designation et unite, saisir une catégorie validée et confirmer le conditionnement. Les titres de groupes source ne sont pas automatiquement des catégories publiques. Ne pas mapper les codes du bulletin comme SKU constructeur. Examiner CREATE/MATCH/SKIP avant publication.', '',
              'Les répétitions entre villes restent séparées : une désignation identique ne prouve pas une variante identique. Seuls les onglets strictement identiques sont exclus des exports, avec renvoi vers leur origine dans inventory.json. Les notes et les lignes non candidates restent dans les XLS originaux et les rapports. Aucun fournisseur, stock, taxe détaillée ou tarif livré actuel n’est déduit.', '',
              'Reproduction : `/private/tmp/atp-xls-env/bin/python scripts/import-csv/prepare_incoming.py`, puis `npm run imports:analyze`. Dépendance : xlrd==2.0.2.']
    (ROOT / 'docs/incoming-xls.md').write_text('\n'.join(lines)+'\n')
    print(f"{len(inventory)} XLS ; {sum(i['candidates'] for i in inventory)} candidats ; {sum(len(i['exports']) for i in inventory)} CSV")


if __name__ == '__main__':
    main()
