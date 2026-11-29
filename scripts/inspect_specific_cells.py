import json

with open('MDIT_DATATHON_NOTEBOOK.ipynb', 'r', encoding='utf-8') as f:
    nb = json.load(f)

for idx in [215, 219, 221, 222, 226, 229, 231]:
    cell = nb['cells'][idx]
    print(f"=== CELL {idx} ===")
    print(''.join(cell.get('source', [])))
    print("\n" + "="*60 + "\n")
