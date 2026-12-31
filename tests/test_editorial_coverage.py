import json
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

class EditorialCoverageTests(unittest.TestCase):
    def test_us_regulation_tracker_has_federal_and_state(self):
        rows=json.loads((ROOT/'data/regulations.json').read_text(encoding='utf-8'))['regulations']
        us=[r for r in rows if r.get('jurisdiction')=='미국']
        self.assertTrue(any(r.get('jurisdiction_level')=='연방' for r in us))
        self.assertTrue(any(r.get('jurisdiction_level')=='캘리포니아' for r in us))
        self.assertTrue(all(r.get('official_url') and r.get('verified_at') for r in us))
        self.assertTrue(all(r.get('history') and r.get('status') for r in us))

    def test_expanded_research_sources_exist(self):
        feed=json.loads((ROOT/'scripts/feeds.json').read_text(encoding='utf-8'))
        publishers={r.get('publisher') for r in feed}
        for pub in ('Harvard Business Review','MIT Sloan Management Review',
                    'Stanford Social Innovation Review','IEA','OECD',
                    'World Economic Forum','World Bank','World Resources Institute',
                    'UN Global Compact','U.S. SEC','California CARB'):
            self.assertIn(pub,publishers)
        self.assertTrue(all(r.get('allow_ai') is False
                            for r in feed if r.get('source_group') in ('경영·학술 매체','국제기구·연구기관')))

    def test_law_firm_research_feeds_and_review_gate(self):
        feed=json.loads((ROOT/'scripts/feeds.json').read_text(encoding='utf-8'))
        law=[r for r in feed if r.get('source_group')=='법무법인']
        self.assertEqual(len(law),8)
        self.assertTrue(all(r['kind']=='research' and r['allow_ai'] is False and r['require_terms'] for r in law))
        names={r['publisher'] for r in law}
        self.assertTrue({'김·장 법률사무소','법무법인 광장','법무법인 태평양','법무법인 율촌','법무법인 세종','법무법인 화우','법무법인 지평','법무법인 바른'}<=names)

    def test_research_ui_and_broad_policy_filters(self):
        js=(ROOT/'assets/app.js').read_text(encoding='utf-8')
        self.assertIn("'인사이트·리서치'",js)
        self.assertIn("['editorial','경영·학술']",js)
        self.assertIn("['institutional','국제 연구·보고서']",js)
        self.assertIn("['legal','법무법인']",js)
        self.assertIn('id="legalFirm"',js)
        self.assertIn("['law','법률·규제']",js)
        self.assertIn("['announcement','정책·발표']",js)
        self.assertIn("['international','국제 합의·권고']",js)
        self.assertIn("filterOptions(searchable(),'publisher','전체 발행처')",js)
        self.assertIn('data-filter="publisher"',js)
        self.assertNotIn('id="publisherSearch"',js)
        self.assertIn('data-share-article',js)
        self.assertIn('data-share-day',js)
        self.assertIn("new URL('./brief/'+day+'/'",js)
        self.assertIn('researchType(r)===group',js)
        self.assertIn('data-consulting-sub',js)

if __name__ == '__main__': unittest.main()
