import json

with open('MDIT_DATATHON_NOTEBOOK.ipynb', 'r', encoding='utf-8') as f:
    nb = json.load(f)

for i in range(194, len(nb['cells'])):
    cell = nb['cells'][i]
    src = ''.join(cell.get('source', []))
    ctype = cell['cell_type']
    print(f"=== Cell {i} [{ctype}] ===")
    print(src[:1000])
    print("-" * 50)
