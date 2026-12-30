"""ESG topic tagging for archive display and search.

Curated mappings are reserved for manually reviewed initial records. Newly discovered
headlines get conservative automatic tags; the tags are navigational, not verified claims.
"""
from __future__ import annotations

MANUAL_TAGS = {
    "manual-20261229-in-rare-earth": (["E"], ["공급망", "핵심광물"]),
    "manual-20261229-in-battery": (["E"], ["배터리"]),
    "manual-20261229-kr-circular": (["E"], ["자원순환", "에너지"]),
    "manual-20261229-kr-renewable-price": (["E"], ["에너지"]),
    "manual-20261229-nps-solar": (["E", "S"], ["에너지", "지역사회"]),
    "manual-20261229-uk-nhs-solar": (["E"], ["에너지"]),
    "seed-news-eu-forest-20261214": (["E"], ["생물다양성", "공급망"]),
    "seed-news-esgweek-20261228": (["ESG"], ["주요 동향"]),
    "seed-kpmg-20261208": (["ESG"], ["공시·기준"]),
    "seed-esrs-20260921": (["ESG"], ["공시·기준"]),
    "seed-efrag-20251203": (["ESG"], ["공시·기준"]),
    "seed-fsc-20260708": (["ESG"], ["공시·기준"]),
    "seed-eu-20260703": (["ESG"], ["공시·기준"]),
    "seed-deloitte-2026": (["ESG"], ["지속가능경영"]),
    "seed-bcg-2026": (["E"], ["에너지", "AI"]),
    "seed-mckinsey-2026": (["G"], ["거버넌스"]),
}

# Priority matters: specific subject before generic climate or reporting wording.
RULES = (
    ("E", "생물다양성", ("deforestation", "biodiversity", "forest loss", "산림전용", "생물다양성")),
    ("S", "인권·노동", ("human rights", "forced labor", "forced labour", "labor rights", "worker rights", "노동권", "인권", "강제노동")),
    ("S", "안전·보건", ("occupational safety", "workplace safety", "worker safety", "산업안전", "산업재해", "산업보건")),
    ("E", "자원순환", ("circular economy", "recycling", "recycled materials", "자원순환", "순환경제", "재활용")),
    ("E", "배터리", ("battery", "batteries", "배터리", "이차전지")),
    ("E", "핵심광물", ("rare earth", "critical mineral", "critical raw material", "희토류", "핵심광물")),
    ("E", "에너지", ("renewable energy", "solar power", "wind power", "clean energy", "energy transition", "태양광", "풍력", "재생에너지", "전력망")),
    ("E", "기후·탄소", ("emissions", "decarbonization", "decarbonisation", "net zero", "carbon", "climate", "온실가스", "탄소", "기후위기")),
    ("G", "윤리·준법", ("anti-bribery", "corruption", "business ethics", "ethics compliance", "반부패", "윤리경영", "준법")),
    ("G", "거버넌스", ("board oversight", "board governance", "corporate governance", "이사회", "지배구조")),
    ("ESG", "공시·기준", ("esrs", "csrd", "issb", "sustainability reporting", "sustainability disclosure", "지속가능성 공시", "지속가능성공시", "공시기준")),
)

def classify(record: dict) -> tuple[list[str], list[str], str]:
    pillars = record.get("esg_pillars")
    topics = record.get("esg_topics")
    if pillars and topics:
        return list(dict.fromkeys(pillars)), list(dict.fromkeys(topics)), record.get("taxonomy_status", "reviewed")
    item_id = record.get("id", "")
    if item_id in MANUAL_TAGS:
        pillars, topics = MANUAL_TAGS[item_id]
        return list(pillars), list(topics), "reviewed"

    title = " ".join(str(record.get(k) or "") for k in ("title_ko", "title")).lower()
    for pillar, topic, terms in RULES:
        if any(term in title for term in terms):
            return [pillar], [topic], "auto"
    old = str(record.get("topic") or "").strip()
    if old == "공시":
        return ["ESG"], ["공시·기준"], "auto"
    if old == "사회":
        return ["S"], ["사회 일반"], "auto"
    if old == "지배구조":
        return ["G"], ["거버넌스"], "auto"
    if old == "환경":
        return ["E"], ["환경 일반"], "auto"
    if old == "공급망":
        # A supply-chain headline alone does not prove an E or S impact.
        return ["ESG"], ["공급망"], "auto"
    if old == "AX":
        return ["ESG"], ["AI"], "auto"
    return ["ESG"], ["주요 동향"], "auto"


def enrich_records(records: list[dict]) -> list[dict]:
    tagged = []
    for row in records:
        item = dict(row)
        pillars, topics, status = classify(item)
        item["esg_pillars"] = pillars
        item["esg_topics"] = topics
        item["taxonomy_status"] = status
        tagged.append(item)
    return tagged
