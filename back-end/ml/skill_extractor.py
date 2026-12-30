"""
NLP-based technical skill extraction.

How it works
1. A skill taxonomy (datasets/skills_taxonomy.json) lists each skill,
   its category and the different ways people write it
   (e.g. "Power BI", "PowerBI", "power-bi").
2. spaCy tokenizes the resume text and a PhraseMatcher finds every
   alias as a whole token sequence (so "java" does not match inside
   "javascript").
   - most aliases match case-insensitively
   - short/ambiguous ones ("C", "R", "Excel") match case-sensitively
3. Matches are normalised to one canonical skill name, counted, and
   returned grouped by category.

Skills found here are SELF-REPORTED: they show what the resume claims,
not verified proficiency.

Anything listed in the resume's Skills section that the taxonomy does
not know is still returned under "Other (not in taxonomy)", so no skill
is silently dropped. Those items show where the taxonomy should grow.

4. Semantic step: unrecognised Skills-section items are compared with every
   taxonomy alias using Sentence Transformers (TF-IDF fallback). Confident
   matches ("Postgre SQL" -> PostgreSQL) are added with source
   "semantic match (score)".
"""

import json
import re
from functools import lru_cache
from pathlib import Path

import spacy
from spacy.matcher import PhraseMatcher
from spacy.tokens import Span
from spacy.util import filter_spans

# back-end/ml/skill_extractor.py -> project root -> datasets/
TAXONOMY_PATH = (
    Path(__file__).resolve().parent.parent.parent / "datasets" / "skills_taxonomy.json"
)


@lru_cache(maxsize=1)
def _load_pipeline():
    """Builds the spaCy matchers once and caches them."""
    with open(TAXONOMY_PATH, encoding="utf-8") as f:
        taxonomy = json.load(f)

    # A blank English pipeline is enough for tokenization (no model download)
    nlp = spacy.blank("en")

    lower_matcher = PhraseMatcher(nlp.vocab, attr="LOWER")
    exact_matcher = PhraseMatcher(nlp.vocab, attr="ORTH")

    skills = {}

    for skill in taxonomy["skills"]:
        name = skill["name"]
        skills[name] = skill["category"]

        aliases = skill.get("aliases", [])
        if aliases:
            lower_matcher.add(name, [nlp.make_doc(a) for a in aliases])

        exact = skill.get("case_sensitive_aliases", [])
        if exact:
            exact_matcher.add(name, [nlp.make_doc(a) for a in exact])

    return nlp, lower_matcher, exact_matcher, skills, taxonomy.get("version", "")


def _prepare(text: str) -> str:
    # "Python,SQL|Excel" -> "Python, SQL | Excel" so tokens split cleanly
    text = re.sub(r"[|•●▪■◦·]", " | ", text)
    text = re.sub(r",(?=\S)", ", ", text)
    return text


# ---------------------------------------------------------
# Safety net: read the resume's Skills section directly so
# skills that are NOT in the taxonomy are still shown.
# ---------------------------------------------------------
SKILL_HEADERS = re.compile(
    r"^\s*(technical\s+skills|key\s+skills|core\s+skills|skills(\s*(&|and)\s*\w+)?|"
    r"core\s+competencies|competencies|technologies|tech\s+stack|tools(\s*(&|and)\s*technologies)?|"
    r"areas\s+of\s+expertise|expertise|programming\s+languages|software\s+skills|it\s+skills)\s*:?\s*$",
    re.IGNORECASE,
)

OTHER_HEADERS = re.compile(
    r"^\s*(education|academic|experience|work\s+experience|internships?|projects?|academic\s+projects|"
    r"certifications?|courses|achievements|awards|activities|extra[- ]?curricular|hobbies|interests|"
    r"languages\s+known|personal\s+(details|information)|declaration|summary|profile|objective|"
    r"career\s+objective|contact|references|publications|soft\s+skills)\s*:?\s*$",
    re.IGNORECASE,
)

SPLIT_ITEMS = re.compile(r"[,|;•●▪■◦·]|\s/\s|/(?=[A-Za-z])|\band\b|\s&\s")


def _skills_section_lines(text: str) -> list:
    lines, inside = [], False
    for raw in text.split("\n"):
        line = raw.strip()
        if not line:
            continue
        if SKILL_HEADERS.match(line):
            inside = True
            continue
        if OTHER_HEADERS.match(line):
            inside = False
            continue
        if inside:
            lines.append(line)
    return lines


def _clean_item(item: str) -> str:
    item = re.sub(r"\(.*?\)", "", item)                 # drop "(basic)"
    item = item.strip(" .:-–—*\t()[]")
    return re.sub(r"\s+", " ", item)


def extract_unrecognized_skills(text: str, known_names: set) -> list:
    nlp, lower_matcher, exact_matcher, _, _ = _load_pipeline()
    found = {}

    for line in _skills_section_lines(text):
        # "Languages: Python, SQL" -> drop the "Languages:" label
        if ":" in line:
            line = line.split(":", 1)[1]

        for part in SPLIT_ITEMS.split(line):
            item = _clean_item(part)
            if not (2 <= len(item) <= 40):
                continue
            if len(item.split()) > 4 or not re.search(r"[A-Za-z]", item):
                continue
            if "@" in item or item.lower().startswith("http"):
                continue

            # Skip if the taxonomy already recognises it
            doc = nlp.make_doc(item)
            if lower_matcher(doc) or exact_matcher(doc):
                continue

            key = item.lower()
            if key not in found and item not in known_names:
                found[key] = {
                    "name": item,
                    "category": "Other (not in taxonomy)",
                    "mentions": 1,
                    "matched_as": [item],
                    "source": "resume skills section (unrecognized)",
                }

    return list(found.values())


@lru_cache(maxsize=1)
def _alias_index():
    """(text, canonical skill) pairs used for semantic matching."""
    with open(TAXONOMY_PATH, encoding="utf-8") as f:
        taxonomy = json.load(f)
    pairs = []
    for skill in taxonomy["skills"]:
        for alias in {skill["name"], *skill.get("aliases", []), *skill.get("case_sensitive_aliases", [])}:
            if len(alias) >= 3:
                pairs.append((alias, skill["name"]))
    return pairs


def semantic_match(items: list) -> dict:
    """
    Maps unrecognised Skills-section items to taxonomy skills by MEANING
    (Sentence Transformers, or TF-IDF fallback), e.g. "Postgre SQL" -> PostgreSQL,
    "statistical analysis techniques" -> Statistics.
    Returns {item: (skill, similarity)} for confident matches only.
    """
    if not items:
        return {}
    from ml.embeddings import similarity_matrix, thresholds

    pairs = _alias_index()
    sims = similarity_matrix(items, [a for a, _ in pairs])
    limit = thresholds()["skill_alias"]
    matches = {}
    for i, item in enumerate(items):
        j = int(sims[i].argmax())
        score = float(sims[i][j])
        if score >= limit:
            matches[item] = (pairs[j][1], round(score, 3))
    return matches


def extract_skills(text: str) -> dict:
    nlp, lower_matcher, exact_matcher, skills, version = _load_pipeline()

    doc = nlp(_prepare(text))

    # Collect matches from both matchers, then keep only the longest
    # non-overlapping ones ("MS Excel" wins over "Excel" inside it)
    spans = []
    for matcher in (lower_matcher, exact_matcher):
        for match_id, start, end in matcher(doc):
            spans.append(Span(doc, start, end, label=match_id))
    spans = filter_spans(spans)

    found = {}
    for span in spans:
        name = span.label_
        entry = found.setdefault(
            name,
            {
                "name": name,
                "category": skills[name],
                "mentions": 0,
                "matched_as": set(),
            },
        )
        entry["mentions"] += 1
        entry["matched_as"].add(span.text)

    results = []
    for entry in found.values():
        entry["matched_as"] = sorted(entry["matched_as"])
        entry["source"] = "resume (self-reported)"
        results.append(entry)

    # Most-mentioned first, then alphabetical
    results.sort(key=lambda s: (-s["mentions"], s["name"]))

    # Add anything listed in the Skills section that the taxonomy missed
    unrecognized = extract_unrecognized_skills(
        text, {r["name"] for r in results}
    )

    # Semantic step: map unrecognised items to known skills by meaning
    try:
        from ml.embeddings import backend_name
        matches = semantic_match([u["name"] for u in unrecognized])
        semantic_backend = backend_name()
    except Exception:
        matches, semantic_backend = {}, None

    by_name = {r["name"]: r for r in results}
    still_unrecognized = []
    for item in unrecognized:
        if item["name"] not in matches:
            still_unrecognized.append(item)
            continue
        skill, score = matches[item["name"]]
        if skill in by_name:
            entry = by_name[skill]
            entry["matched_as"] = sorted(set(entry["matched_as"]) | {item["name"]})
            continue
        entry = {
            "name": skill, "category": skills[skill], "mentions": 1,
            "matched_as": [item["name"]], "source": f"semantic match ({score})",
        }
        by_name[skill] = entry
        results.append(entry)
    unrecognized = still_unrecognized
    results.sort(key=lambda s: (-s["mentions"], s["name"]))

    by_category = {}
    for s in results + unrecognized:
        by_category.setdefault(s["category"], []).append(s["name"])

    return {
        "method": "spaCy PhraseMatcher + skill taxonomy"
                  + (f" + semantic matching ({semantic_backend})" if semantic_backend else ""),
        "taxonomy_version": version,
        "total_skills": len(results) + len(unrecognized),
        "recognized_count": len(results),
        "unrecognized_count": len(unrecognized),
        "skills": results + unrecognized,
        "by_category": by_category,
    }
