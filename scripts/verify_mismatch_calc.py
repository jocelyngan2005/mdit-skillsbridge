import json

with open('data/generated/dashboard.json', 'r', encoding='utf-8') as f:
    d = json.load(f)

states = d['states']

def norm(vals, invert=False):
    mn = min(vals)
    mx = max(vals)
    if mx == mn:
        return [0.0]*len(vals)
    if invert:
        return [1.0 - (v - mn)/(mx - mn) for v in vals]
    return [(v - mn)/(mx - mn) for v in vals]

u_norm = norm([s['u_rate'] for s in states])
sh_norm = norm([s['T_shortfall'] for s in states])
ipta_norm = norm([s['T_ipta'] for s in states], invert=True)
wage_norm = norm([s['prodPerWorker'] for s in states], invert=True)

for i, s in enumerate(states):
    mm = 100 * (u_norm[i] + sh_norm[i] + ipta_norm[i] + wage_norm[i]) / 4.0
    print(f"{s['state']}: {mm:.2f}")
