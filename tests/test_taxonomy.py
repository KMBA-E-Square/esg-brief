import sys, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from taxonomy import classify, enrich_records

class TaxonomyTests(unittest.TestCase):
    def test_existing_renewable_energy(self):
        self.assertEqual(classify({'id':'manual-20261229-kr-renewable-price'})[:2], (['E'],['에너지']))
    def test_esrs_crosscutting(self):
        self.assertEqual(classify({'id':'seed-esrs-20260921'})[:2], (['ESG'],['공시·기준']))
    def test_community_dual_pillar(self):
        self.assertEqual(classify({'id':'manual-20261229-nps-solar'})[:2], (['E','S'],['에너지','지역사회']))
    def test_new_human_rights_story(self):
        self.assertEqual(classify({'title':'Supply chain human rights due diligence'})[:2], (['S'],['인권·노동']))
    def test_ambiguous_supply_chain_is_not_falsely_classified(self):
        self.assertEqual(classify({'title':'New supply chain update','topic':'공급망'})[:2], (['ESG'],['공급망']))
    def test_does_not_mutate_archive(self):
        source={'id':'seed-esrs-20260921'}
        item=enrich_records([source])[0]
        self.assertNotIn('esg_topics',source)
        self.assertIn('esg_topics',item)
    def test_topic_exposed_for_search(self):
        item=enrich_records([{'id':'seed-news-eu-forest-20261214'}])[0]
        self.assertIn('공급망',item['esg_topics'])
if __name__=='__main__':unittest.main()
