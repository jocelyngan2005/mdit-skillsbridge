import re

with open('components/pages/Evidence.tsx', 'r', encoding='utf-8') as f:
    text = f.read()

matches = re.findall(r'<Section\s+id=[\'"]([^\'"]+)[\'"]\s+title=[\'"]([^\'"]+)[\'"]', text)
for m in matches:
    print(m)
