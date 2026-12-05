"""Offline reference oracle for the specification. Not production backend."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from math import radians, sin, cos, asin, sqrt, ceil
from pathlib import Path
import hashlib, json
ROOT=Path(__file__).resolve().parents[1]
def load(name): return json.loads((ROOT/'data/demo'/f'{name}.json').read_text(encoding='utf-8'))
def dt(s): return datetime.fromisoformat(s)
def exposure(n,i):
    if type(n)!=int or type(i)!=int or not 0<=i<=n: raise ValueError('invalid history')
    return (i+2)/(n+4)
def weight(n,i): return .2+.8*(1-exposure(n,i))
def dist(a,b):
    la,lb=radians(a['lat']),radians(b['lat']); dlat=lb-la; dlng=radians(b['lng']-a['lng'])
    return 2*6371000*asin(min(1,sqrt(sin(dlat/2)**2+cos(la)*cos(lb)*sin(dlng/2)**2)))
def schedule_open(s,when):
    if not s['active'] or s.get('override_status') in ('closed','sold_out'): return False
    w=when.astimezone(ZoneInfo('Asia/Ho_Chi_Minh')); hm=w.strftime('%H:%M'); a,b=s['start_local'],s['end_local']; day=w.isoweekday()
    if a==b: return False
    if a<b: return day==s['weekday_iso'] and a<=hm<b
    return (day==s['weekday_iso'] and hm>=a) or ((w-timedelta(days=1)).isoweekday()==s['weekday_iso'] and hm<b)
def valid(v,c,point,now,mode='demo'):
    if not c: return False
    return (v['status']=='published' and not v['blocking_flag'] and v['screening_status']=='clear'
        and v['is_demo']==(mode=='demo') and point['is_demo']==v['is_demo'] and point['is_public_approved'] and point['location_reviewed']
        and dt(v['verified_at'])<=now<dt(v['expires_at']) and dt(c['granted_at'])<=now and c['revoked_at'] is None
        and (c['expires_at'] is None or now<dt(c['expires_at'])) and c['scope'].get('profile') and c['scope'].get('point'))
def filter_candidates(f, dataset=None):
    d=dataset or {k:load(k) for k in ['vendors','menu_items','selling_points','schedules','vendor_consents','context']}
    now=dt(d['context']['now']); when=dt(f['intendedAt']); origin=next(x for x in d['context']['landmarks'] if x['id']==f['landmarkId'])
    for cap in ['maxPriceVnd','maxDistanceM','maxMinutes']:
        if f[cap] is not None and (type(f[cap])!=int or f[cap]<=0): raise ValueError('invalid cap')
    out=[]
    for v in d['vendors']:
        c=next((x for x in d['vendor_consents'] if x['vendor_id']==v['id']),None)
        if f['serviceMode'] in ('takeaway','dine_in') and not v[f['serviceMode']]: continue
        candidates=[]
        for p in d['selling_points']:
            if p['vendor_id']!=v['id'] or not valid(v,c,p,now,d['context']['data_mode']): continue
            if not any(s['point_id']==p['id'] and schedule_open(s,when) for s in d['schedules']): continue
            distance=dist(origin,p); minutes=None if v['service_minutes'] is None else ceil(distance*1.3/75)+v['service_minutes']
            if f['maxDistanceM'] is not None and distance>f['maxDistanceM']+1e-8: continue
            if f['maxMinutes'] is not None and (minutes is None or minutes>f['maxMinutes']): continue
            for m in d['menu_items']:
                if m['vendor_id']!=v['id'] or not m['available']: continue
                if f['maxPriceVnd'] is not None and m['price_vnd']>f['maxPriceVnd']: continue
                if f['category']!='any' and m['category']!=f['category']: continue
                if f['vegetarianRequired'] and m['vegetarian'] is not True: continue
                excluded=set(f['excludedIngredients'])
                if excluded and (not m['ingredients_complete'] or excluded.intersection(m['ingredients'])): continue
                if excluded and f['allergyRelated'] and (not m['cross_contact_known'] or excluded.intersection(m['cross_contact_ingredients'])): continue
                pref=set(f['tastePreferences']); score=100*len(pref.intersection(m['taste_tags']))/len(pref) if pref else 100
                candidates.append(dict(vendor_id=v['id'],item_id=m['id'],point_id=p['id'],price=m['price_vnd'],distance=distance,minutes=minutes,relevance=score))
        if candidates: out.append(min(candidates,key=lambda x:(-x['relevance'],x['price'],x['item_id'],x['distance'],x['point_id'])))
    return out
def bands(candidates):
    remaining=list(candidates)
    while remaining:
        best=max(x['relevance'] for x in remaining); group=[x for x in remaining if x['relevance']>=best-10]; ids={x['vendor_id'] for x in group}
        yield group; remaining=[x for x in remaining if x['vendor_id'] not in ids]
def hashkey(session,vendor): return hashlib.sha256((session+'|'+vendor).encode()).hexdigest()
def history_for(mode): return {x['vendor_id']:(x['eligible_sessions'],x['displayed_sessions']) for x in load('exposure_history') if x['mode']==mode}
def recommend(candidates, history, session='test', last_generated=None):
    out=[]; last_generated=last_generated or {}
    for group in bands(candidates):
        ordered=sorted(group,key=lambda x:(exposure(*history.get(x['vendor_id'],(0,0))),last_generated.get(x['vendor_id'],'0000'),hashkey(session,x['vendor_id'])))
        chosen=ordered[:5-len(out)]; out.extend(sorted(chosen,key=lambda x:hashkey(session,x['vendor_id'])))
        if len(out)==5: break
    return out
def reveal(candidates,history,seen,draw):
    if not 0<=draw<1: raise ValueError('draw outside [0,1)')
    if len(seen)>=3: return None
    remaining=[x for x in candidates if x['vendor_id'] not in seen]
    if not remaining: return None
    group=sorted(next(bands(remaining)),key=lambda x:x['vendor_id']); weights=[weight(*history.get(x['vendor_id'],(0,0))) for x in group]; point=draw*sum(weights)
    for x,w in zip(group,weights):
        if point<w: return x
        point-=w
    return group[-1]
class Ledger:
    """Set model of idempotency only; not a DB or concurrency implementation."""
    def __init__(self): self.eligible=set(); self.generated=set(); self.impressions=set()
    def start(self,s,ids): self.eligible.update((s,v) for v in ids)
    def generate(self,s,v):
        if (s,v) not in self.eligible: raise ValueError('not eligible')
        self.generated.add((s,v))
    def impression(self,s,v,current_public=True):
        if (s,v) not in self.generated or not current_public: raise ValueError('not valid')
        self.impressions.add((s,v))
