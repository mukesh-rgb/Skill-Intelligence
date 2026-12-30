"""
Online course catalogue connectors (no API keys needed).

- Microsoft Learn Catalog API (official, public):
    https://learn.microsoft.com/api/catalog/?type=learningPaths&locale=en-us
- Coursera public Catalog API (read-only, no authentication):
    https://api.coursera.org/api/courses.v1

Each fetcher returns a list of normalised dicts:
  {source, external_id, title, provider, url, level, duration, cost, evidence, description}
Network errors are raised to the caller, which records them in the sync run.
"""

import json
import os
import re
import urllib.parse
import urllib.request

USER_AGENT = "SkillIntelligenceSystem/1.0 (student project; course catalogue sync)"
TIMEOUT = 60

LEVEL_MAP = {"beginner": "Beginner", "intermediate": "Intermediate", "advanced": "Advanced"}


def _get_json(url: str) -> dict:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=TIMEOUT) as response:
        return json.loads(response.read().decode("utf-8"))


def duration_bucket(hours) -> str:
    if hours is None:
        return "medium"
    if hours < 10:
        return "short"
    if hours <= 40:
        return "medium"
    return "long"


def _clean_url(url: str) -> str:
    """Drop tracking query parameters such as ?WT.mc_id=..."""
    parts = urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


# ---------------- Microsoft Learn ----------------
MS_LEARN_URL = "https://learn.microsoft.com/api/catalog/?type=learningPaths&locale=en-us"


def normalise_microsoft(item: dict) -> dict:
    levels = [LEVEL_MAP.get(l, "Beginner") for l in item.get("levels") or []]
    minutes = item.get("duration_in_minutes")
    tags = " ".join((item.get("products") or []) + (item.get("subjects") or []) + (item.get("roles") or []))
    return {
        "source": "microsoft_learn",
        "external_id": item["uid"],
        "title": item.get("title", "").strip(),
        "provider": "Microsoft Learn",
        "url": _clean_url(item.get("url", "")),
        "level": levels[0] if levels else "Beginner",
        "duration": duration_bucket(minutes / 60 if minutes else None),
        "cost": "free",
        "evidence": "official",
        "description": (item.get("summary") or "").strip() + (f" Topics: {tags.replace('-', ' ')}." if tags else ""),
    }


def fetch_microsoft_learn() -> list:
    data = _get_json(MS_LEARN_URL)
    return [normalise_microsoft(i) for i in data.get("learningPaths", []) if i.get("uid") and i.get("url")]


# ---------------- Coursera ----------------
COURSERA_URL = "https://api.coursera.org/api/courses.v1"
COURSERA_FIELDS = "name,slug,description,workload,domainTypes,certificates"


def _workload_hours(text: str):
    """'4-6 hours/week for 4 weeks' -> ~20 hours (rough estimate)."""
    if not text:
        return None
    nums = [float(n) for n in re.findall(r"\d+(?:\.\d+)?", text)]
    if not nums:
        return None
    per = max(nums[:2]) if len(nums) >= 2 else nums[0]
    weeks = re.search(r"(\d+)\s*weeks?", text)
    if "week" in text and weeks:
        return per * int(weeks.group(1))
    return per


def _infer_level(text: str) -> str:
    t = text.lower()
    if "advanced" in t:
        return "Advanced"
    if "intermediate" in t:
        return "Intermediate"
    return "Beginner"


def normalise_coursera(item: dict) -> dict:
    description = (item.get("description") or "").strip()
    domains = " ".join(d.get("subdomainId", "").replace("-", " ") for d in item.get("domainTypes") or [])
    return {
        "source": "coursera",
        "external_id": str(item.get("id") or item.get("slug")),
        "title": (item.get("name") or "").strip(),
        "provider": "Coursera",
        "url": f"https://www.coursera.org/learn/{item['slug']}",
        "level": _infer_level(f"{item.get('name', '')} {description[:300]}"),
        "duration": duration_bucket(_workload_hours(item.get("workload") or "")),
        "cost": "freemium",
        "evidence": "platform",
        "description": description[:2000] + (f" Topics: {domains}." if domains else ""),
    }


def fetch_coursera(max_pages: int = None, page_size: int = 100) -> list:
    max_pages = max_pages or int(os.getenv("COURSERA_MAX_PAGES", "40"))
    results, start = [], 0
    for _ in range(max_pages):
        query = urllib.parse.urlencode({"start": start, "limit": page_size, "fields": COURSERA_FIELDS})
        data = _get_json(f"{COURSERA_URL}?{query}")
        for item in data.get("elements", []):
            if item.get("slug") and item.get("name"):
                results.append(normalise_coursera(item))
        next_start = (data.get("paging") or {}).get("next")
        if not next_start:
            break
        start = int(next_start)
    return results


SOURCES = {
    "microsoft_learn": fetch_microsoft_learn,
    "coursera": fetch_coursera,
}
