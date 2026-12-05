from pathlib import Path
import json
import xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]
for f in root.rglob('*.json'): json.loads(f.read_text(encoding='utf-8'))
for f in root.rglob('*.svg'): ET.parse(f)
def load(n): return json.loads((root/'data/demo'/f'{n}.json').read_text(encoding='utf-8'))
v=load('vendors'); ids={x['id'] for x in v}; assert len(ids)==len(v)==10; assert all(x['is_demo'] for x in v)
for x in v:
    for a in x['approved_photo_keys']: assert (root/'public'/a.lstrip('/')).is_file()
for k in ['menu_items','selling_points','vendor_consents','field_surveys','feedback','reports','exposure_history']:
    for x in load(k): assert x['vendor_id'] in ids
points={x['id'] for x in load('selling_points')}
for x in load('schedules'): assert x['point_id'] in points
for x in load('exposure_history'): assert 0<=x['displayed_sessions']<=x['eligible_sessions'] and x['is_demo']
for x in load('menu_items'): assert type(x['price_vnd'])==int and x['price_vnd']>=0
assert len(list((root/'prompts').glob('PHASE_*.md')))==8
assert (root/'AGENTS.md').is_file()
print('PASS: JSON, SVG, demo IDs/FKs, asset paths, exposure bounds, 8 phase prompts.')
