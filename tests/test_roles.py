"""Smoke and behavior tests for on-device ESG job-role ranking."""
import json
import shutil
import subprocess
import unittest
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]

class RoleRankingTests(unittest.TestCase):
    def run_node(self,script):
        node=shutil.which('node')
        if not node:
            self.skipTest('Node is not available')
        res=subprocess.run([node,'-e',script],cwd=ROOT,capture_output=True,text=True,timeout=15)
        self.assertEqual(res.returncode,0,res.stdout+' '+res.stderr)

    def test_role_module_uses_reviewed_tags_and_keeps_all_articles(self):
        self.run_node(r"""
const assert=require('node:assert/strict');
const R=require('./assets/roles.js');
const entries=[
 {id:'a',date:'2026-12-29',esg_topics:['에너지']},
 {id:'b',date:'2026-12-29',esg_topics:['인권·노동']},
 {id:'c',date:'2026-12-29',esg_topics:['지역사회']},
 {id:'d',date:'2026-12-29',esg_topics:['핵심광물']},
 {id:'e',date:'2026-12-29',esg_topics:[]}
];
assert.equal(R.roles.length,10);
assert.deepEqual(R.rank(entries,'all'),entries);
assert.deepEqual(R.rank(entries,'people').map(x=>x.id),['b','c','a','d','e']);
assert.deepEqual(R.rank(entries,'procurement').map(x=>x.id),['d','b','a','c','e']);
assert.equal(R.count(entries,'people'),2);
assert.equal(R.match(entries[0],'people').matched,false);
assert.equal(R.roleId('not-a-role'),'all');
for(const role of R.roles){
 const ranked=R.rank(entries,role.id);
 assert.equal(ranked.length,entries.length);
 assert.deepEqual(new Set(ranked.map(r=>r.id)),new Set(entries.map(r=>r.id)));
}
""")

    def test_existing_december_29_stories_have_conservative_matching(self):
        self.run_node(r"""
const assert=require('node:assert/strict');
const fs=require('node:fs');
const R=require('./assets/roles.js');
const archive=JSON.parse(fs.readFileSync('data/archive/2026-12.json','utf-8')).articles
  .filter(r=>r.id.startsWith('manual-20261229'));
const tags=require('node:fs').readFileSync('scripts/taxonomy.py','utf-8');
assert.equal(archive.length,6);
const solar=archive.find(r=>r.id==='manual-20261229-nps-solar');
assert.ok(solar);
assert.match(tags,/manual-20261229-nps-solar/);
const annotated=archive.map(r=>{
 const m={
 'manual-20261229-in-rare-earth':['공급망','핵심광물'],
 'manual-20261229-in-battery':['배터리'],
 'manual-20261229-kr-circular':['자원순환','에너지'],
 'manual-20261229-kr-renewable-price':['에너지'],
 'manual-20261229-nps-solar':['에너지','지역사회'],
 'manual-20261229-uk-nhs-solar':['에너지']
 };
 return {...r,esg_topics:m[r.id]};
});
assert.equal(R.count(annotated,'people'),1);
assert.equal(R.rank(annotated,'people')[0].id,'manual-20261229-nps-solar');
assert.equal(R.rank(annotated,'procurement')[0].id,'manual-20261229-in-rare-earth');
""")

    def test_multi_role_union_preserves_articles(self):
        self.run_node(r"""
const assert=require('node:assert/strict');
const R=require('./assets/roles.js');
const rows=[
 {id:'E',esg_topics:['에너지']},
 {id:'S',esg_topics:['인권·노동']},
 {id:'G',esg_topics:['거버넌스']},
 {id:'X',esg_topics:[]}
];
assert.deepEqual(R.normalize(['people','operations','people','bogus']),['people','operations']);
assert.deepEqual(R.rank(rows,['people','operations']).map(x=>x.id),['E','S','G','X']); // stable order for tied relevance
assert.equal(R.count(rows,['people','operations']),2);
assert.deepEqual(R.rank(rows,[]),rows);
assert.equal(R.match(rows[0],['people','operations']).matched,true);
assert.equal(R.match(rows[2],['people','operations']).matched,false);
""")

    def test_role_persistence_and_card_marker_exist(self):
        script=(ROOT/'assets/app.js').read_text(encoding='utf-8')
        html=(ROOT/'index.html').read_text(encoding='utf-8')
        build=(ROOT/'scripts/build_site.py').read_text(encoding='utf-8')
        self.assertIn('kmba-esg-interest-role-v1',script)
        self.assertIn("localStorage.setItem(roleStoreKey,JSON.stringify(state.selectedRoles))",script)
        self.assertIn("window.ESGRole",script)
        self.assertIn("role-relevant",script)
        self.assertIn("roleControls(rows)",script)
        self.assertIn('data-interest-role',script)
        self.assertIn('news-calendar',script)
        self.assertIn('data-consulting-sub',script)
        self.assertNotIn('home-cover',script.split('function homePage(){')[1].split('function availableBriefDates(){')[0])
        self.assertIn('roles.js?v=7.0',html)
        self.assertLess(html.index('roles.js?v=7.0'),html.index('app.js?v=7.4'))
        self.assertIn("'roles.js'",build)
        self.assertNotIn('data-role-filter=',script)

if __name__=='__main__':
    unittest.main()
