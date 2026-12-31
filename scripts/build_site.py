#!/usr/bin/env python3
"""Static Pages build. All archived records are indexed; no hidden 700-item cap."""
import argparse
import json
import shutil
import sys
from pathlib import Path
from collections import Counter
from datetime import datetime, timezone
from taxonomy import enrich_records
from publication import select_public
from social_preview import build_social
ROOT=Path(__file__).resolve().parents[1]


def load_all(root=ROOT):
    archives=sorted((root/'data'/'archive').glob('*.json'))
    if archives:
        data=[]
        for path in archives: data+=json.loads(path.read_text(encoding='utf-8')).get('articles',[])
    else:
        data=json.loads((root/'data'/'articles.json').read_text(encoding='utf-8')).get('articles',[])
    by_id={r['id']:r for r in data if r.get('id')}
    records=sorted(by_id.values(),key=lambda x:(x.get('date_kst') or x.get('date') or '',x.get('published_at','')),reverse=True)
    return records


def build(out=None, demo=False, root=ROOT):
    out=out or root/'_site'
    out.mkdir(exist_ok=True,parents=True)
    (out/'assets').mkdir(exist_ok=True)
    (out/'data').mkdir(exist_ok=True)
    raw_records=enrich_records(load_all(root))
    records,review_stats=select_public(raw_records)
    # Only human-approved Korean summaries reach the deployed searchable catalog.
    # Never remove rejected/unreviewed raw records from source archives.
    print(f"Publication gate: {review_stats['public_count']} published; "
          f"{review_stats['pending_review_count']} pending editorial review.")
    status_path=root/'data'/'collection_status.json'
    status=(json.loads(status_path.read_text(encoding='utf-8')) if status_path.exists() else {
      'updated_at':'','target_date_kst':'','collection_state':'초기 참고 데이터 · 실제 수집 미실행',
      'feed_success':0,'feed_total':0,'new_records':0,'total_records':len(records),'ai_enabled':False,'errors':[]
    })
    # Keep raw discovery counts separate from visible, editorially verified articles.
    public_meta=dict(status)
    public_meta.update(review_stats)
    public_meta['total_records']=len(records)
    # RSS discovery never implies approval: distinguish visible and pending per 06:00 date.
    target=status.get('target_date_kst') or ''
    accepted_ids={str(r.get('id')) for r in records}
    public_meta['daily_verified_count_for_target']=sum(
      r.get('kind')=='news' and r.get('daily_brief') is True
      and (r.get('date_kst') or r.get('date'))==target for r in records
    )
    public_meta['daily_unreviewed_count_for_target']=sum(
      r.get('kind')=='news' and (r.get('date_kst') or r.get('date'))==target
      and str(r.get('id')) not in accepted_ids for r in raw_records
    )
    payload={'meta':public_meta,'articles':records}
    (out/'data'/'catalog.json').write_text(json.dumps(payload,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
    shutil.copyfile(root/'data'/'regulations.json',out/'data'/'regulations.json')
    for f in ['style.css','crimson.css','app.js','roles.js']:
        shutil.copyfile(root/'assets'/f,out/'assets'/f)
    site_info=build_social(out,(root/'index.html').read_text(encoding='utf-8'),records,
        json.loads((root/'data'/'regulations.json').read_text(encoding='utf-8')).get('regulations',[]))
    print(f"Share previews: {site_info['days']} dated pages; latest: {site_info['latest_day']}; {site_info['items']} item pages")
    (out/'.nojekyll').write_text('',encoding='utf-8')
    # Self-contained, local file:// compatible standalone demo with realistic archived content.
    if demo:
        html=(root/'index.html').read_text(encoding='utf-8')
        css=(root/'assets'/'style.css').read_text(encoding='utf-8')
        crimson=(root/'assets'/'crimson.css').read_text(encoding='utf-8')
        js=(root/'assets'/'app.js').read_text(encoding='utf-8')
        regs=json.loads((root/'data'/'regulations.json').read_text(encoding='utf-8'))
        html=html.replace('<link rel="stylesheet" href="./assets/style.css" />',f'<style>\n{css}\n</style>')
        html=html.replace('<link rel="stylesheet" href="./assets/crimson.css" />',f'<style>\n{crimson}\n</style>')
        safe_catalog=json.dumps(payload,ensure_ascii=False).replace('</','<\\/')
        safe_regs=json.dumps(regs,ensure_ascii=False).replace('</','<\\/')
        html=html.replace('<script defer src="./assets/app.js"></script>',f'<script>window.__ESG_DEMO_CATALOG__={safe_catalog};window.__ESG_DEMO_REGULATIONS__={safe_regs};</script>\n<script>\n{js}\n</script>')
        (root.parent/'KMBA_ESG_Issue_Brief_v4_preview.html').write_text(html,encoding='utf-8')
    print(f'Built {len(records)} archived items in {out}')
    return payload


if __name__=='__main__':
    arg=argparse.ArgumentParser()
    arg.add_argument('--demo',action='store_true')
    a=arg.parse_args()
    build(demo=a.demo)
