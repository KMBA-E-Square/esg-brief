"""Publication gate for E-SQUARE: discovery does not imply editorial approval.

Raw discoveries remain in the GitHub archive for curator review, but NEVER become
public news, daily briefings, searchable records, or OG share cards until reviewed.
"""
from __future__ import annotations
from collections import Counter

def publishable(r: dict) -> bool:
    if r.get("review_status") in ("pending", "rejected"):
        return False
    # Historically hand-reviewed seed/manual entries remain visible, never discarded.
    editor_signed_off = r.get("curated") is True or (
        r.get("review_status") == "approved" and r.get("source_checked") is True
    )
    return bool(editor_signed_off
                and str(r.get("title_ko") or "").strip()
                and str(r.get("summary") or "").strip()
                and str(r.get("verified_at") or "").strip()
                and str(r.get("url") or "").startswith("https://"))

def daily_publishable(r: dict) -> bool:
    # Explicit inclusion is essential: category/undated reference items must NOT
    # silently become a dated briefing because they have a publishable summary.
    return publishable(r) and r.get("daily_brief") is True

def select_public(records):
    public = [r for r in records if publishable(r)]
    counts = Counter("public" if publishable(r) else "pending_review" for r in records)
    return public, {"public_count":len(public),
                    "pending_review_count":counts["pending_review"],
                    "raw_count":len(records)}
