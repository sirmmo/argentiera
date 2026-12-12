"""Adds texts to the game's i18n TOML files, each key into its table (made at the end if missing):
    python3 tools/i18n_add.py <lang> <file of lines "table.path | key | value">
A small helper for editing the texts by hand in bulk; values are written as TOML basic strings."""
import sys, re, json

lang, src = sys.argv[1], sys.argv[2]
path = f'game/i18n/{lang}.toml'
text = open(path, encoding='utf8').read()
lines = text.split('\n')

def header_index(table):
    for i, l in enumerate(lines):
        if l.strip() == f'[{table}]':
            return i
    return None

for raw in open(src, encoding='utf8'):
    raw = raw.rstrip('\n')
    if not raw.strip() or raw.startswith('#'):
        continue
    table, key, value = [x.strip() for x in raw.split('|', 2)]
    k = key if re.match(r'^[A-Za-z0-9_-]+$', key) else json.dumps(key)
    entry = f'{k} = {json.dumps(value, ensure_ascii=False)}'
    i = header_index(table)
    if i is None:
        lines += ['', f'[{table}]', entry]
        continue
    # Replace the key if the table has it, else add it after the header.
    j = i + 1
    while j < len(lines) and not lines[j].startswith('['):
        if re.match(rf'^{re.escape(k)}\s*=', lines[j]):
            lines[j] = entry
            break
        j += 1
    else:
        lines.insert(i + 1, entry)
        continue
open(path, 'w', encoding='utf8').write('\n'.join(lines))
