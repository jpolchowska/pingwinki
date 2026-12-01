"""Category, indoor, and price normalization helpers for Kokosanka event records."""

from __future__ import annotations

import re
from typing import Optional

CATEGORY_RULES: list[tuple[str, tuple[str, ...]]] = [
    (
        "seniorzy",
        (
            "senior",
            "seniorzy",
            "seniorów",
            "60+",
            "uniwersytet trzeciego wieku",
            "klub seniora",
        ),
    ),
    (
        "tech_ai",
        (
            "ai",
            "sztuczna inteligencja",
            "machine learning",
            "llm",
            "hackathon",
            "programowan",
            "python",
            "javascript",
            "devops",
            "cloud",
            "data science",
            "it ",
            "tech",
        ),
    ),
    (
        "networking",
        (
            "networking",
            "meetup",
            "meet-up",
            "spotkanie branżowe",
            "biznes",
            "startup",
            "konferencja",
            "targi",
        ),
    ),
    (
        "psychologia_rozwoj",
        (
            "psycholog",
            "dobrostan",
            "mindfulness",
            "medytacj",
            "terapi",
            "emocj",
            "stres",
            "zdrowie psychiczne",
            "rozwój osobisty",
            "wsparcie",
            "relacj",
        ),
    ),
    (
        "sport",
        (
            "sport",
            "mecz",
            "bieg",
            "nordic walking",
            "joga",
            "gimnastyk",
            "ruch",
            "fitness",
            "piłka",
            "basen",
            "rower",
            "turniej",
        ),
    ),
    (
        "muzyka",
        (
            "koncert",
            "muzyk",
            "dj",
            "jazz",
            "rock",
            "filharmoni",
            "opera",
            "recital",
            "festiwal muzyczny",
            "b90",
        ),
    ),
    (
        "warsztaty",
        (
            "warsztat",
            "rękodzieł",
            "ceramik",
            "malarstw",
            "kurs",
            "szkolenie",
            "zajęcia praktyczne",
        ),
    ),
    (
        "rodzina",
        (
            "dzieci",
            "rodzin",
            "bajk",
            "dla najmłodszych",
            "familijn",
        ),
    ),
    (
        "kino",
        (
            "kino",
            "film",
            "seans",
            "dkf",
        ),
    ),
    (
        "teatr",
        (
            "teatr",
            "spektakl",
            "opera",
            "przedstawienie",
        ),
    ),
    (
        "imprezy",
        (
            "kwadratowa",
            "melanż",
            "mocny piątek",
            "impreza klubowa",
            "afterparty",
            "dyskoteka",
        ),
    ),
    (
        "spoleczne",
        (
            "wigilia dla",
            "samotnych",
            "potrzebujących",
            "caritas",
            "pomoc społeczna",
            "wolontariat",
        ),
    ),
    (
        "kosciol",
        (
            "msza",
            "roraty",
            "bazylika",
            "katedra",
            "kościół",
            "spowiedź",
            "adoracja",
            "nabożeństwo",
        ),
    ),
    (
        "kultura",
        (
            "wystawa",
            "muzeum",
            "książk",
            "literat",
            "bibliotek",
            "debata",
            "spacer",
            "wykład",
            "kultura",
        ),
    ),
    (
        "zwierzeta",
        (
            "schronisk",
            "promyk",
            "adopcj",
            "pies",
            "psy",
            "kot",
            "koty",
            "zwierz",
        ),
    ),
    (
        "kawiarnia",
        (
            "kawiarni",
            "kawa",
            "speciality",
            "cafe",
        ),
    ),
]


def infer_category(title: str, description: Optional[str] = None, source_hint: Optional[str] = None) -> str:
    """Infer a single canonical category from title, description, and optional source hint."""
    # Prioritize title + source_hint first to avoid noisy description words misclassifying concerts/exhibitions.
    primary = " ".join(part for part in (title, source_hint or "") if part).lower()
    for category, keywords in CATEGORY_RULES:
        for kw in keywords:
            if re.search(rf"(?<!\w){re.escape(kw)}", primary):
                return category

    secondary = (description or "").lower()
    for category, keywords in CATEGORY_RULES:
        for kw in keywords:
            if re.search(rf"(?<!\w){re.escape(kw)}", secondary):
                return category
    return "kultura"


def infer_indoor(title: str, description: Optional[str] = None, venue: Optional[str] = None) -> Optional[bool]:
    """Infer whether an event is indoor (True), outdoor (False), or unknown (None)."""
    haystack = " ".join(part for part in (title, description or "", venue or "") if part).lower()
    outdoor_terms = ("spacer", "plener", "park ", "plaża", "na świeżym powietrzu", "nordic walking", "jarmark")
    indoor_terms = ("kino", "muzeum", "teatr", "sala", "klub", "galeria", "biblioteka", "kunszt wodny", "b90", "amberexpo")

    if any(term in haystack for term in outdoor_terms):
        return False
    if any(term in haystack for term in indoor_terms):
        return True
    return None


def parse_price_pln(text: Optional[str]) -> Optional[float]:
    """Parse confirmed price in PLN: 0 for confirmed free entry, number for single price, None if unknown."""
    if not text:
        return None
    normalized = text.lower()
    free_markers = ("wstęp wolny", "bezpłatn", "za darmo", "darmow", "0 zł", "0 pln", "free")
    if any(marker in normalized for marker in free_markers):
        return 0

    matches = re.findall(r"(\d+(?:[.,]\d{1,2})?)\s*(?:zł|pln)", normalized)
    if len(matches) == 1:
        value = float(matches[0].replace(",", "."))
        return int(value) if value.is_integer() else value
    return None
