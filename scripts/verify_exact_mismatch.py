import json

with open('data/generated/dashboard.json', 'r', encoding='utf-8') as f:
    d = json.load(f)

states = d['states']

def min_max_norm(values, invert=False):
    mn = min(values)
    mx = max(values)
    if mx == mn:
        return [0.0] * len(values)
    if invert:
        return [1.0 - (v - mn) / (mx - mn) for v in values]
    return [(v - mn) / (mx - mn) for v in values]

u_vals = [s['u_rate'] for s in states]
sf_vals = [s['T_shortfall'] for s in states]
ipta_vals = [s['T_ipta'] for s in states]
wage_vals = [s['prodPerWorker'] for s in states]

u_n = min_max_norm(u_vals)
sf_n = min_max_norm(sf_vals)
ipta_n = min_max_norm(ipta_vals, invert=True)
wage_n = min_max_norm(wage_vals, invert=True)

for i, s in enumerate(states):
    mm = 100.0 * (u_n[i] + sf_n[i] + ipta_n[i] + wage_n[i]) / 4.0
    print(f"{s['state']}: mm={mm:.2f}, u={s['u_rate']}, sf={s['T_shortfall']}, ipta={s['T_ipta']:.2f}, wage={s['prodPerWorker']}")
