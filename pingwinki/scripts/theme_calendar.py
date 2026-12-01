"""Calendar-driven seasonal, holiday, and birthday theme resolver for Kokosanka UI."""

from __future__ import annotations

import json
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Optional


def easter_sunday(year: int) -> date:
    """Compute Gregorian Easter Sunday using Meeus/Jones/Butcher algorithm."""
    a = year % 19
    b = year // 100
    c = year % 100
    d = b // 4
    e = b % 4
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i = c // 4
    k = c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = ((h + l - 7 * m + 114) % 31) + 1
    return date(year, month, day)


def resolve_theme(today: Optional[date] = None, user_birthday_mm_dd: Optional[str] = None) -> dict[str, Any]:
    """Return active UI theme metadata for the given date and optional user birthday ('MM-DD')."""
    d = today or date.today()
    easter = easter_sunday(d.year)
    easter_start = easter - timedelta(days=3)
    easter_end = easter + timedelta(days=2)

    is_birthday = bool(user_birthday_mm_dd and d.strftime("%m-%d") == user_birthday_mm_dd.strip())

    # Seasonal / holiday theme
    if date(d.year, 12, 6) <= d <= date(d.year, 12, 31):
        theme_id = "christmas"
        label = "Motyw świąteczny"
        mascot = "pingwin-mikolaj"
        decorations = ["choinka", "lampki", "platki-sniegu"]
    elif easter_start <= d <= easter_end:
        theme_id = "easter_bunnies"
        label = "Motyw wielkanocny z króliczkami"
        mascot = "pingwin-i-kroliczka"
        decorations = ["kroliczki", "pisanki", "bazie"]
    elif date(d.year, 6, 25) <= d <= date(d.year, 8, 31):
        theme_id = "summer_vacation"
        label = "Motyw wakacyjny"
        mascot = "pingwin-na-plazy"
        decorations = ["slonce", "fale", "palmy"]
    elif d.month in (1, 2) or d.month == 12:
        theme_id = "winter"
        label = "Motyw zimowy"
        mascot = "pingwin-szalik"
        decorations = ["sniezynki"]
    elif d.month in (3, 4, 5):
        theme_id = "spring"
        label = "Motyw wiosenny"
        mascot = "pingwin-wiosna"
        decorations = ["kwiaty", "liscie"]
    else:
        theme_id = "autumn"
        label = "Motyw jesienny"
        mascot = "pingwin-jesien"
        decorations = ["liscie"]

    birthday_overlay = None
    if is_birthday:
        birthday_overlay = {
            "enabled": True,
            "mascot": "pingwiny-urodzinowe",
            "badgeText": "Wszystkiego najlepszego! Świętuj z pingwinami w Gdańsku!",
            "decorations": ["pingwiny-urodzinowe", "konfetti", "tort"],
        }

    return {
        "schemaVersion": 1,
        "date": d.isoformat(),
        "themeId": theme_id,
        "labelPl": label,
        "mascot": mascot,
        "decorations": decorations,
        "birthdayOverlay": birthday_overlay,
        "rules": {
            "christmas": "12-06 .. 12-31",
            "easter_bunnies": f"{easter_start.isoformat()} .. {easter_end.isoformat()}",
            "summer_vacation": "06-25 .. 08-31",
            "birthday": "Gdy MM-DD użytkownika == bieżąca data, włącz pingwiny urodzinowe",
        },
    }


if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "data" / "theme.json"
    theme = resolve_theme()
    out.write_text(json.dumps(theme, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Saved theme: {theme['themeId']} ({theme['labelPl']}) -> {out}")
