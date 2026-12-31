import os, sys, unittest, tempfile
from unittest import mock
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from social_preview import latest_briefs, build_social, site_url

class SocialPreviewTests(unittest.TestCase):
    def test_site_address_follows_the_repository(self):
        for repo,url in (("KMBA-E-Square/kmba-esg-brief","https://kmba-e-square.github.io/kmba-esg-brief/"),
                         ("KMBA-E-Square/kmba-e-square.github.io","https://kmba-e-square.github.io/")):
            with mock.patch.dict(os.environ,{"GITHUB_REPOSITORY":repo,"ESG_SITE_URL":""}):
                self.assertEqual(site_url(),url)
    def test_legacy_examples_are_not_dated_briefings(self):
        items=[{"id":"old","date":"2026-12-28","curated":True,"title":"Example"}]
        self.assertEqual(latest_briefs(items),{})
    def test_valid_daily_group(self):
        items=[{"id":"one","date":"2026-12-29","daily_brief":True,
                "curated":True,"title":"Renewable electricity","esg_pillars":["E"],"esg_topics":["에너지"]}]
        self.assertIn("2026-12-29",latest_briefs(items))
    def test_todays_briefing_opens_at_six_kst_like_the_home_page(self):
        rows=[{"id":d,"date":d,"daily_brief":True} for d in ("2026-12-30","2026-12-31","2027-01-01")]
        at=lambda h,m=0: datetime(2026,12,31,h,m,tzinfo=ZoneInfo("Asia/Seoul"))
        self.assertEqual(next(iter(latest_briefs(rows,at(5,59)))),"2026-12-30")
        self.assertEqual(next(iter(latest_briefs(rows,at(6)))),"2026-12-31")
        # 23:30 KST is still the previous UTC day's afternoon; no future briefing leaks.
        self.assertEqual(next(iter(latest_briefs(rows,at(23,30)))),"2026-12-31")
    def test_dated_page_exists_before_the_briefing_opens(self):
        rows=[{"id":"n","date":"2099-01-01","daily_brief":True,"title_ko":"예정 브리핑"}]
        with tempfile.TemporaryDirectory() as d:
            result=build_social(Path(d),"<html><head><title>x</title></head></html>",rows)
            self.assertIsNone(result["latest_day"])
            self.assertTrue((Path(d)/"brief/2099-01-01/index.html").exists())
    def test_each_item_gets_its_own_preview_page(self):
        rows=[{"id":"one","date":"2026-12-29","kind":"news","title_ko":"태양광 <사업> 확대","summary":"요약","publisher":"기관"},
              {"id":"../evil","date":"2026-12-29","kind":"news","title_ko":"x"}]
        rules=[{"id":"law-1","name":"배터리 규정","changes":"변경","jurisdiction":"EU","status":"발효"}]
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)/"site";out.mkdir()
            result=build_social(out,"<html><head><title>x</title></head></html>",rows,rules)
            self.assertEqual(result["items"],2)
            page=(out/"article/one/index.html").read_text(encoding="utf-8")
            self.assertIn('og:title" content="태양광 &lt;사업&gt; 확대"',page)
            self.assertIn("#/article/one",page)
            self.assertTrue((out/"share/article/one.png").exists())
            self.assertIn("#/rule/law-1",(out/"policy/law-1/index.html").read_text(encoding="utf-8"))
            self.assertFalse((Path(d)/"evil").exists())
    def test_dated_page_has_absolute_og_tags_and_png(self):
        rows=[{"id":"one","date":"2026-12-29","daily_brief":True,
                "curated":True,"title_ko":"태양광 사업","esg_pillars":["E"],"esg_topics":["에너지"]}]
        with tempfile.TemporaryDirectory() as d:
            out=Path(d)
            result=build_social(out,"<html><head><title>Old</title></head><body></body></html>",rows)
            self.assertEqual(result["latest_day"],"2026-12-29")
            page=(out/"brief/2026-12-29/index.html").read_text(encoding="utf-8")
            self.assertIn('og:title" content="KMBA E-SQUARE ESG Issue Brief · 12월 29일 (화)"',page)
            self.assertIn('og:image" content="https://',page)
            self.assertTrue((out/"share/2026-12-29.png").exists())
            root=(out/"index.html").read_text(encoding="utf-8")
            self.assertIn("12월 29일 (화)",root)
if __name__=="__main__": unittest.main()
