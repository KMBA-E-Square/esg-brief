"""Coverage and archive publishing contracts for the December 2026 launch."""
import json,sys,unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from build_site import load_all
from publication import select_public
from taxonomy import enrich_records

class BackfillTests(unittest.TestCase):
 def test_news_from_december_29_and_december_30(self):
  published,_=select_public(load_all())
  news=[r for r in published if r.get('kind')=='news' and r.get('daily_brief') is True]
  dates={r.get('date_kst') or r.get('date') for r in news}
  self.assertIn('2026-12-29',dates)
  self.assertIn('2026-12-30',dates)
  self.assertTrue(all(d>='2026-12-29' for d in dates))
  self.assertTrue(all(r.get('title_ko') and r.get('summary') for r in news))

 def test_research_full_2026_window_not_all_publishers_claim(self):
  published,_=select_public(load_all())
  research=[r for r in published if r.get('kind')=='research' and str(r.get('date','')).startswith('2026')]
  months={r['date'][:7] for r in research}
  self.assertGreaterEqual(len(research),12)
  self.assertIn('2026-01',months)
  self.assertIn('2026-12',months)
  self.assertEqual(months,{f'2026-{m:02d}' for m in range(1,13)})
  self.assertTrue(all(r.get('daily_brief') is not True for r in research))

 def test_regulation_sources_have_status_review(self):
  doc=json.loads((ROOT/'data/regulations.json').read_text(encoding='utf-8'))
  self.assertGreaterEqual(len(doc['regulations']),10)
  self.assertTrue(all(r.get('source') and r.get('status') and r.get('official_url') for r in doc['regulations']))
 def test_policy_articles_cover_every_month_of_2026(self):
  published,_=select_public(load_all())
  months={r['date'][:7] for r in published if r.get('kind')=='regulation' and str(r.get('date','')).startswith('2026')}
  self.assertEqual(months,{f'2026-{m:02d}' for m in range(1,13)})

 def test_social_and_governance_are_represented(self):
  # Guard against the archive drifting back to climate/energy only.
  published,_=select_public(load_all())
  rows=enrich_records([r for r in published if r.get('kind') in ('regulation','research')])
  for pillar in ('S','G'):
   self.assertGreaterEqual(sum(pillar in r['esg_pillars'] for r in rows),8,pillar)

 def test_no_source_is_published_twice(self):
  published,_=select_public(load_all())
  urls=[r['url'].rstrip('/') for r in published]
  self.assertEqual(sorted({u for u in urls if urls.count(u)>1}),[])

 def test_social_insights_are_represented(self):
  published,_=select_public(load_all())
  rows=enrich_records([r for r in published if r.get('kind')=='research'])
  self.assertGreaterEqual(sum('S' in r['esg_pillars'] for r in rows),8)

if __name__=='__main__':unittest.main()
