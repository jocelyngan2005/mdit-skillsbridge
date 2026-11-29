import json

with open('MDIT_DATATHON_NOTEBOOK.ipynb', 'r', encoding='utf-8') as f:
    nb = json.load(f)

for i in range(194, len(nb['cells'])):
    cell = nb['cells'][i]
    src = ''.join(cell.get('source', []))
    ctype = cell['cell_type']
    print(f"=== Cell {i} [{ctype}] ===")
    for line in src.split('\n'):
        if line.strip().startswith('#') or any(k in line.lower() for k in ['def ', 'class ', 'plt.', 'sns.', 'score', 'model', 'cluster', 'metric', 'spearman', 'kendall', 'archetype', 'cophenetic', 'silhouette', 'scipy', 'sklearn', 'export', 'to_csv']):
            print("  ", line.strip())
