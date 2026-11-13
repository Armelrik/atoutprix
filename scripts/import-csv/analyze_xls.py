"""Analyse locale en lecture seule : python analyze_xls.py fichier.xls rapport.json.
Dépendance d'analyse : xlrd==2.0.2. Aucune connexion à une base de données.
"""
import hashlib
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import xlrd


def normalize(value):
    return ' '.join(unicodedata.normalize('NFKC', str(value)).casefold().split())


def analyze(path):
    book = xlrd.open_workbook(path, formatting_info=True)
    report = {'file': path.name, 'bytes': path.stat().st_size,
              'sha256': hashlib.sha256(path.read_bytes()).hexdigest(),
              'format': 'XLS OLE/BIFF', 'biff_version': book.biff_version,
              'codepage': book.codepage, 'sheets': []}
    for sheet in book.sheets():
        stats = {'name': sheet.name, 'rows': sheet.nrows, 'columns': sheet.ncols,
                 'merged_ranges': len(sheet.merged_cells), 'hidden': sheet.visibility,
                 'candidates': 0, 'structural_or_other': 0, 'blank_rows': 0,
                 'missing': Counter(), 'price_types': Counter(), 'anomalies': [],
                 'notes': [], 'duplicate_keys': [], 'duplicate_designation_unit': [],
                 'exact_duplicate_rows': [], 'similar_designations': [], 'titles': []}
        codes, labels, exact, names = defaultdict(list), defaultdict(list), defaultdict(list), defaultdict(set)
        for i in range(sheet.nrows):
            row = sheet.row_values(i)
            original = row[:]
            alternate = sheet.name == '5.5 AUTO'
            if alternate and i >= 7 and any(v != '' for v in row[2:5]):
                row = ['', '', str(row[0]) + ' — ' + str(row[1]), '', *row[2:5]]
            row += [''] * max(0, 7-len(row))
            if not any(v != '' for v in row):
                stats['blank_rows'] += 1
                continue
            if i < 7:
                stats['titles'].append({'row': i+1, 'cells': row[:7]})
            if any(isinstance(v, str) and re.search(r'prix\s+2020|NB:', v, re.I) for v in original[:7]):
                stats['notes'].append({'row': i+1, 'cells': row[:7]})
            # Hypothèse de classification, pas une validation d'import.
            candidate = i >= 7 and row[2] != '' and (row[3] != '' or any(v != '' for v in row[4:7]))
            if not candidate:
                stats['structural_or_other'] += 1
                continue
            stats['candidates'] += 1
            if not alternate:
                codes[(str(row[0]), str(row[1]))].append(i+1)
            labels[(normalize(row[2]), normalize(row[3]))].append(i+1)
            exact[tuple(str(v) for v in row[:7])].append(i+1)
            names[normalize(row[2])].add(str(row[3]).strip())
            for column, value in zip(['group','code','designation','unit','minimum','mean','maximum'], row):
                if value == '': stats['missing'][column] += 1
            for v in row[4:7]:
                stats['price_types'][type(v).__name__] += 1
            if all(isinstance(v, (int,float)) for v in row[4:7]):
                if not 0 <= row[4] <= row[5] <= row[6]:
                    stats['anomalies'].append({'row': i+1, 'kind': 'price_order', 'values': row[:7]})
            else:
                stats['anomalies'].append({'row': i+1, 'kind': 'non_numeric_price', 'values': row[:7]})
        for field, groups in [('duplicate_keys', codes), ('duplicate_designation_unit', labels), ('exact_duplicate_rows', exact)]:
            stats[field] = [{'key': list(k), 'rows': v} for k,v in groups.items() if len(v)>1]
        stats['similar_designations'] = [{'designation': k, 'units': sorted(v)} for k,v in names.items() if len(v)>1]
        report['sheets'].append(stats)
    return report


if __name__ == '__main__':
    source, target = map(Path, sys.argv[1:3])
    if source.resolve() == target.resolve():
        raise SystemExit('La sortie doit être distincte de la source.')
    target.write_text(json.dumps(analyze(source), ensure_ascii=False, indent=2)+'\n', encoding='utf-8')
