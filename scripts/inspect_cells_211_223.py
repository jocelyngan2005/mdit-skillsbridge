import json

with open('MDIT_DATATHON_NOTEBOOK.ipynb', 'r', encoding='utf-8') as f:
    nb = json.load(f)

for i in [211, 215, 217, 218, 219, 220, 221, 222, 223]:
    if i < len(nb['cells']):
        c = nb['cells'][i]
        print(f"*** CELL {i} [{c['cell_type']}] ***")
        src = ''.join(c.get('source', []))
        print(src[:1000])
        print('\n' + '='*50 + '\n')
