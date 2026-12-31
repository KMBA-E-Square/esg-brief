import sys,unittest
from pathlib import Path
from datetime import datetime,timezone
from unittest.mock import Mock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import collect
import build_site

class FeedTests(unittest.TestCase):
 def test_dates_kst_day_rollover(self):
  dt,kst,orig=collect.parse_pubdate('Mon, 28 Dec 2026 20:30:00 GMT')
  self.assertEqual(kst,'2026-12-29')
  self.assertTrue(dt.startswith('2026-12-28T20:30'))
 def test_morning_cutoff_kst(self):
  self.assertEqual(collect.morning_cutoff(datetime(2026,12,31,6,5,tzinfo=collect.KST)).isoformat(),'2026-12-31T06:00:00+09:00')
  self.assertEqual(collect.morning_cutoff(datetime(2026,12,31,5,59,tzinfo=collect.KST)).isoformat(),'2026-12-30T06:00:00+09:00')
 def test_unknown_rss_pubdate_is_not_assigned_to_morning_edition(self):
  rss=b'<rss><channel><item><title>Climate update</title><link>https://example.org/news</link></item></channel></rss>'
  resp=Mock(status_code=200,content=rss);resp.raise_for_status=Mock()
  session=Mock();session.get.return_value=resp
  feed={'query':'ESG','publisher':'example','kind':'news'}
  self.assertEqual(collect.discover(feed,session,datetime(2026,12,31,6,tzinfo=collect.KST)),[])
 def test_url_safe(self):
  self.assertEqual(collect.safe_url('javascript:alert(1)'),'')
  self.assertEqual(collect.safe_url('https://a.test/x?utm_source=x&y=2'),'https://a.test/x?y=2')
 def test_merge_retains_existing_summary_and_no_max(self):
  old={'one':{'id':'one','kind':'research','publisher':'BCG','title':'The ESG Memo','summary':'verified','curated':True}}
  found=[{'id':'auto-new','kind':'research','publisher':'BCG','title':'The ESG Memo','summary':''}]
  merged,n=collect.merge_records(old,found)
  self.assertEqual(n,0)
  self.assertEqual(merged['one']['summary'],'verified')
 def test_single_day_target_kst(self):
  date=collect.parse_pubdate('Mon, 28 Dec 2026 11:00:00 GMT')[1]
  self.assertEqual(date,'2026-12-28')
 def test_source_unsupported_no_summary(self):
  self.assertIsNone(collect.ai_summarize('X','Y',Mock(),'excerpt')) if not __import__('os').environ.get('GEMINI_API_KEY') else None
 def test_classify(self):
  self.assertEqual(collect.topic_of('Simplified ESRS reporting'),'공시')
 def test_archive_preserved_without_cap(self):
  records=build_site.load_all()
  self.assertGreaterEqual(len(records),1)
 def test_feed_article_url_date(self):
  rss=b'<rss><channel><item><title>ESRS reporting - Global Press</title><source>Global Press</source><link>https://news.google.com/rss/articles/ABC</link><pubDate>Mon, 28 Dec 2026 20:00:00 GMT</pubDate></item></channel></rss>'
  resp=Mock(status_code=200,content=rss);resp.raise_for_status=Mock()
  session=Mock();session.get.return_value=resp
  feed={'query':'ESRS','publisher':'demo','kind':'regulation','limit':10}
  result=collect.discover(feed,session,datetime(2026,12,29,5,tzinfo=collect.KST))
  self.assertEqual(result[0]['date_kst'],'2026-12-29')
  self.assertEqual(result[0]['summary_type'],'none')
  outside=collect.discover(feed,session,datetime(2026,12,29,7,tzinfo=collect.KST),cutoff=datetime(2026,12,29,4,tzinfo=collect.KST))
  self.assertEqual(outside,[])

if __name__=='__main__':unittest.main()
