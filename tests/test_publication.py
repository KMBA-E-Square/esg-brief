"""The raw archive can contain unlimited feed hits; the public site never should."""
import sys, tempfile, unittest, json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from publication import publishable,daily_publishable,select_public

class ReviewGateTests(unittest.TestCase):
    def setUp(self):
        self.vetted={"id":"manual-x","curated":True,"daily_brief":True,
                     "title_ko":"국내 ESG 실사 이슈","summary":"원문을 검증한 한국어 요약",
                     "verified_at":"2026-12-30","url":"https://example.org/source"}
    def test_raw_discovery_is_not_public(self):
        new={"id":"auto-n","kind":"research","title":"PwC Alumni",
             "curated":False,"summary":"","title_ko":"","url":"https://example.org"}
        self.assertFalse(publishable(new))
        self.assertEqual(select_public([self.vetted,new])[1]["pending_review_count"],1)
    def test_ai_translation_without_review_is_not_public(self):
        r={**self.vetted,"curated":False,"daily_brief":False,"summary_type":"ai"}
        self.assertFalse(publishable(r))
    def test_reviewed_seed_is_preserved(self):
        r={**self.vetted,"daily_brief":False}
        self.assertTrue(publishable(r))
        self.assertFalse(daily_publishable(r))
    def test_editor_approved_record_requires_verified_original(self):
        r={**self.vetted,"curated":False,"review_status":"approved","source_checked":True}
        self.assertTrue(publishable(r))
        self.assertFalse(publishable({**r,"source_checked":False}))
        self.assertFalse(publishable({**r,"summary":""}))
        self.assertFalse(publishable({**r,"verified_at":""}))
        self.assertFalse(publishable({**r,"url":"http://example.org"}))
    def test_editor_rejection_supersedes_curated_flag(self):
        self.assertFalse(publishable({**self.vetted,"review_status":"rejected"}))
    def test_reviewed_law_firm_reports_publish_as_research_not_daily_news(self):
        from publication import daily_publishable
        root=Path(__file__).resolve().parents[1]
        rows=json.loads((root/"data/archive/2026-12.json").read_text(encoding='utf-8'))['articles']
        law=[r for r in rows if r.get('source_group')=='법무법인' and r.get('review_status')=='approved']
        self.assertGreaterEqual(len(law),5)
        self.assertTrue(all(r['kind']=='research' and publishable(r) and not daily_publishable(r) for r in law))
        self.assertTrue(all(r['url'].startswith('https://') and r.get('summary') for r in law))

    def test_real_archive_content_is_not_published_unreviewed(self):
        root=Path(__file__).resolve().parents[1]
        rows=[]
        for path in (root/"data/archive").glob("*.json"):
            rows+=json.loads(path.read_text(encoding="utf-8")).get("articles",[])
        public,meta=select_public(rows)
        self.assertTrue(public)
        self.assertTrue(all(publishable(x) for x in public))
        self.assertEqual(meta["raw_count"],len(rows))
        self.assertEqual(len([r for r in public if r.get("id") in
                  ("seed-deloitte-2026","review-2026-bcg-20260518","seed-mckinsey-2026")]),3)

    def test_public_builder_quarantines_discovered_materials(self):
        import build_site
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)
            payload=build_site.build(out=out)
            rows=payload['articles']
            ids={r['id'] for r in rows}
            self.assertIn('seed-deloitte-2026',ids)
            self.assertIn('review-2026-bcg-20260518',ids)
            self.assertNotIn('seed-bcg-2026',ids)  # same report, registered twice
            self.assertIn('seed-mckinsey-2026',ids)
            self.assertIn('manual-20261229-kr-circular',ids)
            self.assertFalse(any(r.get('id','').startswith('auto-') for r in rows))
            self.assertTrue(all(r.get('title_ko') and r.get('summary') for r in rows))
            self.assertGreater(payload['meta']['pending_review_count'],0)
            self.assertTrue((out/'brief/2026-12-30/index.html').exists())
            self.assertTrue((out/'brief/2026-12-29/index.html').exists())

if __name__=="__main__":
    unittest.main()
