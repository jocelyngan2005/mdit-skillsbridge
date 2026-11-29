import json

with open('data/generated/dashboard.json', 'r', encoding='utf-8') as f:
    d = json.load(f)

print('Keys in StateRecord:', list(d['states'][0].keys()))
for s in d['states']:
    print(f"{s['state']}: nbIntervention='{s.get('nbIntervention')}', u_rate={s.get('u_rate')}, wage={s.get('wageMedianReal')}, prod={s.get('prodPerWorker')}, ipta={s.get('T_ipta')}, shortfall={s.get('T_shortfall')}")
