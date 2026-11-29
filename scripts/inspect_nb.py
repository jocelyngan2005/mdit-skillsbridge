import json

with open('MDIT_DATATHON_NOTEBOOK.ipynb', 'r', encoding='utf-8') as f:
    nb = json.load(f)

print(f"Total cells: {len(nb['cells'])}")

for i, cell in enumerate(nb['cells']):
    src = ''.join(cell.get('source', []))
    lines = [l.strip() for l in src.split('\n') if l.strip()]
    headers = [l for l in lines if l.startswith('#')]
    low = src.lower()
    keywords = ['model', 'train', 'fit(', 'predict', 'cluster', 'kmeans', 'regression', 
                'randomforest', 'xgboost', 'linear', 'elasticnet', 'ridge', 'lasso',
                'pca', 'tsne', 'forecast', 'arima', 'prophet', 'shap', 'feature_import', 'cross_val', 'r2_score']
    matches = [k for k in keywords if k in low]
    if headers or matches:
        print(f"Cell {i} [{cell['cell_type']}]: headers={headers[:2]} matches={matches[:4]}")
