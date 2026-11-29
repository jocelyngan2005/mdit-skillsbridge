import json

with open('MDIT_DATATHON_NOTEBOOK.ipynb', 'r', encoding='utf-8') as f:
    nb = json.load(f)

print('=== Cell 215 code ===')
print(''.join(nb['cells'][215].get('source', [])))
if len(nb['cells'][215].get('outputs', [])) > 0:
    for out in nb['cells'][215]['outputs']:
        if 'text' in out:
            print(''.join(out['text']))
        elif 'data' in out:
            print(out['data'].get('text/plain', ''))
