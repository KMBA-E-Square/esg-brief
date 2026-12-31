"""Static Open Graph pages and PNG social cards for KakaoTalk and other messengers.

This file runs only during GitHub Actions build. It does not start a server and
does not dynamically request third-party content. Pages for individual dates
have crawler-readable OG tags and use client-side redirect for human visitors.
"""
from __future__ import annotations

import html
import json
import os
import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from PIL import Image, ImageDraw, ImageFont

TITLE = "KMBA E-SQUARE ESG Issue Brief"
INTRO = "고려대 KMBA ESG 동아리 E-SQUARE가 매일 아침 전하는 ESG 브리핑"
CRIMSON = "#8B1538"
INK = "#2B2730"
MUTED = "#8C8187"
CANVAS = "#FDFBFA"
BORDER = "#EEE8EA"
PILLARS = {"E":"E", "S":"S", "G":"G", "ESG":"ESG"}


def site_url():
    explicit = os.environ.get("ESG_SITE_URL", "").strip()
    if explicit:
        return explicit.rstrip("/") + "/"
    repo = os.environ.get("GITHUB_REPOSITORY", "chltngur77/kmba-esg-brief")
    owner, name = repo.split("/", 1)
    host = f"{owner.lower()}.github.io"
    # A repository named <owner>.github.io is served from the domain root.
    return f"https://{host}/" if name.lower() == host else f"https://{host}/{name}/"


def brief_day(row):
    return row.get("date_kst") or row.get("date") or ""


def korean_day(day):
    """2026-12-31 -> 12월 31일 (목)"""
    d = datetime.strptime(day, "%Y-%m-%d")
    return f"{d.month}월 {d.day}일 ({'월화수목금토일'[d.weekday()]})"


def briefing_date(now=None):
    """Latest visible briefing day; mirrors briefingDate() in assets/app.js.

    Today's briefing opens at 06:00 KST. Before that, yesterday is the latest.
    """
    kst = (now or datetime.now(timezone.utc)).astimezone(ZoneInfo("Asia/Seoul"))
    day = kst.date() if kst.hour >= 6 else kst.date() - timedelta(days=1)
    return day.isoformat()


def latest_briefs(records, now=None, include_upcoming=False):
    """Exclude archived seed examples, and use the same date policy as the SPA."""
    latest_visible = "9999-12-31" if include_upcoming else briefing_date(now)
    grouped = defaultdict(list)
    for row in records:
        day = brief_day(row)
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            continue
        if day > latest_visible or row.get("daily_brief") is not True:
            continue
        grouped[day].append(row)
    for day in grouped:
        grouped[day].sort(
            key=lambda r: (brief_day(r), r.get("published_at") or ""),
            reverse=True
        )
    return dict(sorted(grouped.items(), reverse=True))


def font(size, bold=False):
    choices = [
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc" if bold else "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/noto/NotoSansCJK-Bold.ttc" if bold else "/usr/share/fonts/truetype/noto/NotoSansCJK-Regular.ttc",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf" if bold else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ]
    for item in choices:
        if Path(item).exists():
            return ImageFont.truetype(item, size=size)
    return ImageFont.load_default()


def fit(draw, text, text_font, max_width):
    text = str(text or "").strip()
    if draw.textlength(text, font=text_font) <= max_width:
        return text
    while text and draw.textlength(text + "…", font=text_font) > max_width:
        text = text[:-1]
    return text.rstrip() + "…"


def create_card(target, day, rows):
    """Produce a 1200×630 PNG; dates and rows are source data, never invented."""
    im = Image.new("RGB", (1200, 630), CANVAS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 367, 630), fill=CRIMSON)
    d.rectangle((366, 0, 368, 630), fill="#72203A")

    d.text((46, 60), "KOREA UNIVERSITY MBA", fill="#F2C9D5", font=font(23, True))
    d.line([(46, 114), (308, 114)], fill="#D6A0B2", width=2)
    d.text((46, 155), "E-SQUARE", fill="#FFFFFF", font=font(53, True))
    d.text((46, 221), "ISSUE BRIEF", fill="#FFFFFF", font=font(41, True))
    d.text((46, 374), "DAILY ESG", fill="#F3CFD9", font=font(26, True))
    d.text((46, 421), day.replace("-", "."), fill="#FFFFFF", font=font(40, True))
    d.text((46, 550), f"{len(rows)} ISSUES", fill="#EED2DB", font=font(24, True))

    d.text((409, 35), "TODAY'S ESG BRIEF", fill=CRIMSON, font=font(27, True))
    d.text((1124, 43), "KMBA", fill="#B6A6AD", font=font(20, True))
    d.line([(408, 84), (1156, 84)], fill=BORDER, width=2)
    for i, row in enumerate(rows[:6]):
        y = 101 + i * 82
        d.text((409, y + 6), f"{i+1:02d}", fill=CRIMSON, font=font(29, True))
        pillar = "/".join(row.get("esg_pillars") or ["ESG"])
        topic = " · ".join((row.get("esg_topics") or [])[:2])
        d.text((471, y), fit(d, f"{pillar}  {topic}", font(17, True), 670), fill="#896974", font=font(17, True))
        label = row.get("title_ko") or row.get("title") or "발행 제목 미확인"
        d.text((470, y + 29), fit(d, label, font(24, True), 676), fill=INK, font=font(24, True))
        if i < min(6, len(rows))-1:
            d.line([(408, y+71), (1156, y+71)], fill=BORDER, width=1)

    target.parent.mkdir(parents=True, exist_ok=True)
    im.save(target, format="PNG", optimize=True)


def wrap(draw, text, text_font, max_width, max_lines):
    """Break at spaces where possible; Korean titles may have very long words."""
    lines, line = [], ""
    for word in str(text or "").split():
        trial = f"{line} {word}".strip()
        if draw.textlength(trial, font=text_font) <= max_width:
            line = trial
            continue
        if line:
            lines.append(line)
        line = word
        while draw.textlength(line, font=text_font) > max_width:
            cut = len(line)
            while draw.textlength(line[:cut], font=text_font) > max_width:
                cut -= 1
            lines.append(line[:cut])
            line = line[cut:]
    if line:
        lines.append(line)
    if len(lines) > max_lines:
        lines = lines[:max_lines-1] + [fit(draw, " ".join(lines[max_lines-1:]), text_font, max_width)]
    return lines


KIND_LABELS = {"news": "뉴스", "regulation": "정책", "research": "인사이트"}


def create_item_card(target, item):
    """Card for one article or policy, so a shared link shows its own title."""
    im = Image.new("RGB", (1200, 630), CANVAS)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 0, 367, 630), fill=CRIMSON)
    d.rectangle((366, 0, 368, 630), fill="#72203A")
    d.text((46, 60), "KOREA UNIVERSITY MBA", fill="#F2C9D5", font=font(23, True))
    d.line([(46, 114), (308, 114)], fill="#D6A0B2", width=2)
    d.text((46, 155), "E-SQUARE", fill="#FFFFFF", font=font(53, True))
    d.text((46, 221), "ISSUE BRIEF", fill="#FFFFFF", font=font(41, True))
    d.text((46, 535), KIND_LABELS.get(item["kind"], "자료"), fill="#FFFFFF", font=font(34, True))
    tags = " · ".join(["/".join(item.get("esg_pillars") or ["ESG"]), *(item.get("esg_topics") or [])[:2]])
    d.text((420, 62), fit(d, tags, font(25, True), 730), fill="#896974", font=font(25, True))
    for i, line in enumerate(wrap(d, item["title"], font(47, True), 730, 5)):
        d.text((420, 122 + i * 72), line, fill=INK, font=font(47, True))
    d.line([(420, 518), (1156, 518)], fill=BORDER, width=2)
    d.text((420, 541), fit(d, item["source"], font(26, True), 730), fill="#6D6068", font=font(26, True))
    target.parent.mkdir(parents=True, exist_ok=True)
    im.save(target, format="PNG", optimize=True)


def shareable_items(records, regulations):
    for r in records:
        day = brief_day(r)
        yield {"path": f"article/{r['id']}", "route": f"#/article/{r['id']}", "kind": r.get("kind"),
               "title": r.get("title_ko") or r.get("title") or "", "summary": r.get("summary") or "",
               "source": " · ".join(x for x in (r.get("publisher"), day.replace("-", ".")) if x),
               "esg_pillars": r.get("esg_pillars"), "esg_topics": r.get("esg_topics")}
    for r in regulations:
        yield {"path": f"policy/{r['id']}", "route": f"#/rule/{r['id']}", "kind": "regulation",
               "title": r.get("name") or "", "summary": r.get("changes") or "",
               "source": " · ".join(x for x in (
                   " ".join(y for y in (r.get("jurisdiction"), r.get("jurisdiction_level")) if y), r.get("status")) if x),
               "esg_pillars": r.get("esg_pillars"), "esg_topics": r.get("esg_topics")}


def redirect_page(title, description, page_url, image_url, redirect, label):
    # Scrapers read these static tags. Human visitors follow an in-page JS redirect.
    return (
        '<!doctype html><html lang="ko"><head><meta charset="utf-8">'
        '<meta name="viewport" content="width=device-width,initial-scale=1">'
        '<meta name="robots" content="index,follow">'
        '<meta name="theme-color" content="#8B1538">'
        '<meta name="description" content="'+html.escape(description,quote=True)+'">'
        '<title>'+html.escape(title)+'</title>'
        + meta(title,description,page_url,image_url)
        + '</head><body style="font-family:sans-serif;padding:24px">'
        + '<h1>'+html.escape(title)+'</h1>'
        + '<p>'+html.escape(description)+'</p>'
        + '<p><a href="'+html.escape(redirect,quote=True)+'">'+label+'</a></p>'
        + '<script>window.location.replace('+json.dumps(redirect,ensure_ascii=False).replace("<","\\u003c")+')</script>'
        + '</body></html>'
    )


def build_item_pages(out, base, records, regulations):
    count = 0
    for item in shareable_items(records, regulations):
        if not re.fullmatch(r"(article|policy)/[A-Za-z0-9_-][A-Za-z0-9._-]*", item["path"]):
            continue  # ids become folder names; never let one escape the site folder
        image = f"share/{item['path']}.png"
        create_item_card(out / image, item)
        text = " ".join(item["summary"].split())
        description = text if len(text) <= 110 else text[:109].rstrip() + "…"
        page = out / item["path"] / "index.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(redirect_page(item["title"], description, f"{base}{item['path']}/", base + image,
                                      base + item["route"], "자료 바로 보기"), encoding="utf-8")
        count += 1
    return count


def meta(title, description, url, image):
    # Absolute URLs are required for robust link unfurling.
    escape = lambda s: html.escape(str(s), quote=True)
    return "\n".join([
        f'<meta property="og:type" content="website">',
        f'<meta property="og:site_name" content="{escape(TITLE)}">',
        f'<meta property="og:locale" content="ko_KR">',
        f'<meta property="og:title" content="{escape(title)}">',
        f'<meta property="og:description" content="{escape(description)}">',
        f'<meta property="og:url" content="{escape(url)}">',
        f'<meta property="og:image" content="{escape(image)}">',
        f'<meta property="og:image:width" content="1200">',
        f'<meta property="og:image:height" content="630">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{escape(title)}">',
        f'<meta name="twitter:description" content="{escape(description)}">',
        f'<meta name="twitter:image" content="{escape(image)}">',
        f'<link rel="canonical" href="{escape(url)}">'
    ])


def add_meta(source_html, title, description, url, image):
    doc = re.sub(r"<title>[^<]*</title>", "<title>"+html.escape(TITLE)+"</title>", source_html, count=1)
    doc = doc.replace("</head>", meta(title,description,url,image)+"\n</head>", 1)
    return doc


def build_social(out: Path, source_html: str, records: list[dict], regulations=()) -> dict:
    base = site_url()
    items = build_item_pages(out, base, records, regulations)
    groups = latest_briefs(records)
    # Dated pages are built ahead so the share button works from 06:00 KST even
    # when no rebuild has happened since; only the root preview waits for 06:00.
    dated = latest_briefs(records, include_upcoming=True)
    for day, rows in dated.items():
        image_url = base + "share/" + day + ".png"
        page_url = base + "brief/" + day + "/"
        create_card(out / "share" / (day + ".png"), day, rows)
        title = f"{TITLE} · {korean_day(day)}"
        description = f"{INTRO} · 주요 이슈 {len(rows)}건"
        target = out / "brief" / day / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        source = redirect_page(title, description, page_url, image_url, base + "#/daily/" + day, "브리핑 바로 보기")
        target.write_text(source, encoding="utf-8")

    latest_day = next(iter(groups), None)
    if latest_day:
        rows = groups[latest_day]
        title = f"{TITLE} · {korean_day(latest_day)}"
        description = f"{INTRO} · 주요 이슈 {len(rows)}건"
        image_url = base + "share/" + latest_day + ".png"
    else:
        title = TITLE
        description = INTRO
        # Build a generic date-free card when no genuine daily briefing exists.
        generic = out / "share" / "default.png"
        create_card(generic,"—",[])
        image_url = base + "share/default.png"
    (out/"index.html").write_text(
        add_meta(source_html,title,description,base,image_url),encoding="utf-8"
    )
    return {"latest_day":latest_day, "days":len(groups), "items":items, "base":base}
