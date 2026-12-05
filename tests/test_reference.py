import unittest, copy
from datetime import datetime
from reference_engine import *
class ReferenceTests(unittest.TestCase):
    def setUp(self): self.f=load('default_filters'); self.d={k:load(k) for k in ['vendors','menu_items','selling_points','schedules','vendor_consents','context']}
    def test_filter_and_selection_fixtures(self):
        cases=json.loads((ROOT/'tests/fixtures/test_cases.json').read_text(encoding='utf-8'))
        for t in cases:
            with self.subTest(case=t['id']):
                f={**self.f,**t['filter_overrides']}; candidates=filter_candidates(f,self.d)
                self.assertEqual(sorted(x['vendor_id'] for x in candidates),sorted(t['expected_eligible_ids']))
                self.assertEqual(sorted(x['vendor_id'] for x in recommend(candidates,history_for('food'))),sorted(t['expected_selected_ids']))
    def test_new_vendor_prior(self): self.assertEqual(exposure(0,0),.5)
    def test_invalid_history(self):
        for n,i in [(1,2),(-1,0),(2,-1)]:
            with self.subTest(n=n,i=i),self.assertRaises(ValueError): exposure(n,i)
    def test_weight(self): self.assertGreater(weight(100,10),weight(100,80)); self.assertAlmostEqual(weight(0,0),.6)
    def test_relevance_first(self):
        c=[{'vendor_id':'a','relevance':100},{'vendor_id':'b','relevance':80}]; self.assertEqual(reveal(c,{'a':(100,100),'b':(100,0)},[],.99)['vendor_id'],'a')
    def test_reroll_limit_and_unique(self):
        c=filter_candidates(self.f,self.d); seen=[]
        for draw in [0,.5,.999]: seen.append(reveal(c,history_for('surprise'),seen,draw)['vendor_id'])
        self.assertEqual(len(set(seen)),3); self.assertIsNone(reveal(c,history_for('surprise'),seen,0))
    def test_weight_boundaries(self):
        c=[{'vendor_id':'a','relevance':100},{'vendor_id':'b','relevance':100}]; h={'a':(100,80),'b':(100,10)}
        cutoff=weight(*h['a'])/(weight(*h['a'])+weight(*h['b']))
        self.assertEqual(reveal(c,h,[],cutoff-1e-6)['vendor_id'],'a'); self.assertEqual(reveal(c,h,[],cutoff+1e-6)['vendor_id'],'b')
    def test_empty_reveal(self): self.assertIsNone(reveal([],{},[],0))
    def test_schedule_overnight(self):
        s={'active':True,'weekday_iso':3,'start_local':'22:00','end_local':'02:00'}
        for value,expected in [('2026-11-25T22:00:00+07:00',True),('2026-11-26T01:59:00+07:00',True),('2026-11-26T02:00:00+07:00',False),('2026-11-26T22:00:00+07:00',False)]:
            self.assertEqual(schedule_open(s,dt(value)),expected)
    def test_expired_exact_boundary(self):
        self.d['vendors'][0]['expires_at']=self.d['context']['now']; self.assertNotIn('v01',[x['vendor_id'] for x in filter_candidates(self.f,self.d)])
    def test_withdrawn(self):
        self.d['vendor_consents'][0]['revoked_at']=self.d['context']['now']; self.assertNotIn('v01',[x['vendor_id'] for x in filter_candidates(self.f,self.d)])
    def test_production_no_demo(self):
        self.d['context']['data_mode']='production'; self.assertEqual(filter_candidates(self.f,self.d),[])
    def test_unknown_time(self):
        self.d['vendors'][0]['service_minutes']=None; self.assertNotIn('v01',[x['vendor_id'] for x in filter_candidates(self.f,self.d)])
    def test_unknown_ingredients(self):
        self.d['menu_items'][0]['ingredients_complete']=False; f={**self.f,'excludedIngredients':['peanut']}; self.assertNotIn('v01',[x['vendor_id'] for x in filter_candidates(f,self.d)])
    def test_item_price_not_vendor_min(self):
        f={**self.f,'tastePreferences':['crispy']}; a=next(x for x in filter_candidates(f,self.d) if x['vendor_id']=='v01'); self.assertEqual(a['item_id'],'m01')
        f['maxPriceVnd']=45000; a=next(x for x in filter_candidates(f,self.d) if x['vendor_id']=='v01'); self.assertEqual(a['item_id'],'m01b')
    def test_invalid_cap(self):
        with self.assertRaises(ValueError): filter_candidates({**self.f,'maxPriceVnd':-1},self.d)
    def test_idempotent_ledger(self):
        l=Ledger(); l.start('s',['a','b']); l.start('s',['a','b']); l.generate('s','a'); l.generate('s','a'); l.impression('s','a'); l.impression('s','a'); self.assertEqual((len(l.eligible),len(l.generated),len(l.impressions)),(2,1,1))
        with self.assertRaises(ValueError): l.impression('s','b')
        with self.assertRaises(ValueError): l.impression('s','a',False)
    def test_stable_retry(self):
        c=filter_candidates(self.f,self.d); self.assertEqual(recommend(c,history_for('food'),'same'),recommend(c,history_for('food'),'same'))
    def test_gate_fields(self):
        for field,val in [('status','pending'),('blocking_flag',True),('screening_status','pending')]:
            d=copy.deepcopy(self.d);d['vendors'][0][field]=val;self.assertNotIn('v01',[x['vendor_id'] for x in filter_candidates(self.f,d)])
    def test_sold_out(self):
        for s in self.d['schedules']:
            if s['point_id']=='p01':s['override_status']='sold_out'
        self.assertNotIn('v01',[x['vendor_id'] for x in filter_candidates(self.f,self.d)])
if __name__=='__main__': unittest.main()
