"""Guard critical v6.3 UI/search integration against accidental regressions.

These are source-contract checks; they do not replace mobile browser testing.
"""
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[1]

class FrontendContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = (ROOT/'assets'/'app.js').read_text(encoding='utf-8')
        cls.html = (ROOT/'index.html').read_text(encoding='utf-8')

    def test_javascript_parses(self):
        node = shutil.which('node')
        if not node:
            self.skipTest('Node.js is not installed')
        result = subprocess.run([node, '--check', str(ROOT/'assets'/'app.js')],
                                capture_output=True, text=True, timeout=20)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_unified_search_includes_verified_regulation_tracker(self):
        self.assertIn('...state.regs.map(r=>({', self.app)
        self.assertIn('r.isRule?ruleCard(r):articleCard(r,i)', self.app)
        self.assertIn("tokens.every(t=>text.includes(t))", self.app)

    def test_bookmarks_include_regulations(self):
        self.assertIn("state.saved.has('rule:'+r.id)", self.app)
        self.assertIn('data-bookmark-rule', self.app)
        self.assertIn("'rule:'+b.dataset.bookmarkRule", self.app)

    def test_latest_briefing_not_yesterday_only(self):
        self.assertIn('const lastDay=eligible.length?', self.app)
        self.assertIn('recordDay(r)<=latestAllowed', self.app)

    def test_search_url_and_back_position_support(self):
        self.assertIn('syncSearchHash()', self.app)
        self.assertIn('state.positions[source]=window.scrollY', self.app)
        self.assertIn('history.scrollRestoration', self.app)

    def test_news_calendar_has_one_control_and_2026_floor(self):
        self.assertEqual(self.app.count("id=\"newsDatePicker\""), 1)
        self.assertEqual(self.app.count('class="news-calendar"'), 1)
        self.assertIn("const firstDay='2026-12-29'", self.app)

    def test_insights_year_and_consultancy_firm_filter(self):
        self.assertIn('id="consultingFirm"', self.app)
        self.assertIn('id="reportYear"', self.app)
        self.assertIn("consultingFirm:'all', reportYear:'2026'", self.app)

    def test_mobile_uses_versioned_assets(self):
        self.assertIn('style.css?v=7.0', self.html)
        self.assertIn('app.js?v=7.0', self.html)

if __name__ == '__main__':
    unittest.main()
