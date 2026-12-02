"""ETL pipeline for fetching, normalizing, and validating Gdańsk events into data/events.json.

Uses only Python 3 standard library modules so it can run in any environment without pip install.
"""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from typing import Any, Optional

from categorizer import infer_category, infer_indoor, parse_price_pln
from theme_calendar import resolve_theme
from validator import validate_dataset
from weather import update_weather_file

USER_AGENT = "KokosankaDataBot/1.0 (+https://github.com/jpolchowska/pingwinki)"
TIMEOUT_SEC = 15

# Known Gdańsk venue lookup to link scraped events to verified places.json entries.
VENUE_ALIAS_MAP: dict[str, str] = {
    "instytut kultury miejskiej": "place:ikm-kunszt-wodny",
    "ikm": "place:ikm-kunszt-wodny",
    "kunszt wodny": "place:ikm-kunszt-wodny",
    "europejskie centrum solidarności": "place:ecs",
    "ecs": "place:ecs",
    "dom uphagena": "place:dom-uphagena",
    "muzeum bursztynu": "place:muzeum-bursztynu",
    "wielki młyn": "place:muzeum-bursztynu",
    "hevelianum": "place:hevelianum",
    "b90": "place:b90",
    "polsat plus arena": "place:polsat-plus-arena",
    "amberexpo": "place:amberexpo",
    "teatr szekspirowski": "place:gts",
    "teatr wybrzeże": "place:teatr-wybrzeze",
    "kwadratowa": "place:ak-kwadrat",
    "drizzly grizzly": "place:drizzly-grizzly",
    "kino kameralne": "place:kino-kameralne-cafe",
    "klub żak": "place:kino-zak",
    "kino żak": "place:kino-zak",
    "wielka zbrojownia": "place:wielka-zbrojownia",
}


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept-Language": "pl-PL,pl;q=0.9"})
    with urllib.request.urlopen(req, timeout=TIMEOUT_SEC) as resp:
        charset = resp.headers.get_content_charset() or "utf-8"
        return resp.read().decode(charset, errors="replace")


def strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw)
    return re.sub(r"\s+", " ", unescape(text)).strip()


def default_accessibility() -> dict[str, Any]:
    return {
        "wheelchair": None,
        "stepFreeEntrance": None,
        "elevator": None,
        "accessibleToilet": None,
        "audioDescription": None,
        "accessibilityNotes": None,
    }


def make_event(
    *,
    event_id: str,
    title: str,
    source_url: str,
    description: Optional[str] = None,
    category: Optional[str] = None,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
    venue: Optional[str] = None,
    address: Optional[str] = None,
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    price_pln: Optional[float] = None,
    indoor: Optional[bool] = None,
    accessibility: Optional[dict[str, Any]] = None,
    accessibility_source_url: Optional[str] = None,
    places_by_id: Optional[dict[str, dict[str, Any]]] = None,
    fetched_at: Optional[str] = None,
    source_hint: Optional[str] = None,
) -> dict[str, Any]:
    venue_id: Optional[str] = None
    if venue and places_by_id:
        v_lower = venue.lower()
        for alias, pid in VENUE_ALIAS_MAP.items():
            if alias in v_lower and pid in places_by_id:
                venue_id = pid
                place = places_by_id[pid]
                address = address or place.get("address")
                if latitude is None and longitude is None:
                    latitude = place.get("latitude")
                    longitude = place.get("longitude")
                if indoor is None:
                    indoor = place.get("indoor")
                break

    return {
        "id": event_id,
        "title": title.strip(),
        "description": description.strip() if description else None,
        "category": category or infer_category(title, description, source_hint),
        "startTime": start_time,
        "endTime": end_time,
        "venueId": venue_id,
        "venue": venue.strip() if venue else None,
        "address": address.strip() if address else None,
        "latitude": latitude,
        "longitude": longitude,
        "pricePLN": price_pln,
        "indoor": indoor if indoor is not None else infer_indoor(title, description, venue),
        "accessibility": accessibility or default_accessibility(),
        "sourceUrl": source_url,
        "accessibilitySourceUrl": accessibility_source_url,
        "fetchedAt": fetched_at or utc_now_iso(),
    }


def extract_json_ld_events(html: str, source_prefix: str, fallback_url: str, places_by_id: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Extract schema.org Event objects from JSON-LD blocks embedded in HTML pages."""
    events: list[dict[str, Any]] = []
    scripts = re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html, flags=re.DOTALL | re.IGNORECASE)
    for raw_json in scripts:
        try:
            payload = json.loads(raw_json.strip())
        except json.JSONDecodeError:
            continue
        items = payload if isinstance(payload, list) else [payload]
        for item in items:
            if not isinstance(item, dict):
                continue
            graph = item.get("@graph")
            candidates = graph if isinstance(graph, list) else [item]
            for node in candidates:
                if not isinstance(node, dict) or node.get("@type") != "Event":
                    continue
                name = node.get("name")
                url = node.get("url") or fallback_url
                if not name:
                    continue
                slug = re.sub(r"[^a-z0-9]+", "-", url.lower()).strip("-")[-48:]
                loc = node.get("location") if isinstance(node.get("location"), dict) else {}
                addr = loc.get("address")
                if isinstance(addr, dict):
                    addr = ", ".join(str(v) for v in (addr.get("streetAddress"), addr.get("addressLocality")) if v)
                if isinstance(addr, str) and addr:
                    # Deduplicate repeated comma-separated segments (common in trojmiasto.pl JSON-LD)
                    parts = [p.strip() for p in addr.split(",") if p.strip()]
                    deduped = list(dict.fromkeys(parts))
                    addr = ", ".join(deduped)

                title_clean = strip_html(str(name))
                start_raw = node.get("startDate")
                if isinstance(start_raw, str) and "T00:00:00" in start_raw:
                    time_match = re.search(r"godz\.\s*(\d{1,2}):(\d{2})", title_clean, re.IGNORECASE)
                    if time_match:
                        hh, mm = int(time_match.group(1)), int(time_match.group(2))
                        start_raw = re.sub(r"T00:00:00", f"T{hh:02d}:{mm:02d}:00", start_raw)

                offers = node.get("offers")
                price: Optional[float] = None
                if isinstance(offers, dict) and offers.get("price") is not None:
                    try:
                        price = float(offers["price"])
                        if price.is_integer():
                            price = int(price)
                    except (TypeError, ValueError):
                        price = None

                events.append(
                    make_event(
                        event_id=f"{source_prefix}:{slug}",
                        title=title_clean,
                        description=strip_html(str(node["description"])) if node.get("description") else None,
                        start_time=start_raw,
                        end_time=node.get("endDate"),
                        venue=loc.get("name"),
                        address=addr if isinstance(addr, str) else None,
                        price_pln=price,
                        source_url=url,
                        places_by_id=places_by_id,
                    )
                )
    return events


def fetch_wp_events(
    base_url: str,
    source_prefix: str,
    places_by_id: dict[str, dict[str, Any]],
    limit: int = 10,
    keyword_filter: Optional[tuple[str, ...]] = None,
) -> list[dict[str, Any]]:
    """Fetch events from WordPress REST API (/wp-json/wp/v2/posts or custom post types) if exposed."""
    for endpoint in ("/wp-json/wp/v2/music_event", "/wp-json/wp/v2/wydarzenie", "/wp-json/wp/v2/posts"):
        api_url = f"{base_url.rstrip('/')}{endpoint}?per_page={limit}"
        try:
            raw = fetch_text(api_url)
            posts = json.loads(raw)
        except Exception:
            continue
        if not isinstance(posts, list):
            continue
        results: list[dict[str, Any]] = []
        for post in posts:
            title = strip_html(post.get("title", {}).get("rendered", ""))
            link = post.get("link")
            if not title or not link:
                continue
            desc = strip_html(post.get("excerpt", {}).get("rendered", "")) or None
            if keyword_filter:
                haystack = f"{title} {desc or ''}".lower()
                if not any(kw in haystack for kw in keyword_filter):
                    continue
            results.append(
                make_event(
                    event_id=f"{source_prefix}:{post.get('id')}",
                    title=title,
                    description=desc,
                    price_pln=parse_price_pln(desc),
                    source_url=link,
                    places_by_id=places_by_id,
                    source_hint=source_prefix,
                )
            )
        if results:
            return results
    return []


def load_meetup_export(export_path: Path, places_by_id: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    """Load optional locally-exported Meetup events (e.g. from Playwright script) into canonical schema."""
    if not export_path.exists():
        return []
    raw_items = json.loads(export_path.read_text(encoding="utf-8"))
    results: list[dict[str, Any]] = []
    for item in raw_items:
        url = item.get("sourceUrl") or item.get("url")
        title = item.get("title")
        if not url or not title:
            continue
        slug = re.sub(r"[^a-z0-9]+", "-", url.lower()).strip("-")[-48:]
        results.append(
            make_event(
                event_id=f"meetup:{slug}",
                title=title,
                description=item.get("description"),
                start_time=item.get("startTime"),
                end_time=item.get("endTime"),
                venue=item.get("venue"),
                address=item.get("address"),
                price_pln=item.get("pricePLN"),
                source_url=url,
                places_by_id=places_by_id,
                source_hint="meetup networking ai",
            )
        )
    return results


def run_pipeline(root: Path) -> None:
    places_path = root / "data" / "places.json"
    events_path = root / "data" / "events.json"

    places_doc = json.loads(places_path.read_text(encoding="utf-8"))
    places_by_id = {p["id"]: p for p in places_doc["places"]}

    collected: list[dict[str, Any]] = []

    html_sources = [
        ("ikm", "https://ikm.gda.pl/kalendarium/"),
        ("arena", "https://polsatplusarenagdansk.pl/kalendarz-wydarzen/"),
        ("amberexpo", "https://amberexpo.pl/kalendarz-eventow/"),
        ("whatdahack", "https://whatdahack.pl/hackathony/gdansk"),
        ("crossweb", "https://crossweb.pl/wydarzenia/trojmiasto/"),
        ("trojmiasto", "https://www.trojmiasto.pl/imprezy/"),
        ("trojmiasto_dzis", "https://www.trojmiasto.pl/imprezy/dzis/"),
        ("trojmiasto_jutro", "https://www.trojmiasto.pl/imprezy/jutro/"),
        ("trojmiasto_kultura", "https://www.trojmiasto.pl/imprezy/kultura/"),
        ("trojmiasto_sport", "https://www.trojmiasto.pl/imprezy/sport/"),
        ("trojmiasto_koncerty", "https://www.trojmiasto.pl/imprezy/koncerty/"),
        ("trojmiasto_teatr", "https://www.trojmiasto.pl/imprezy/teatr/"),
        ("trojmiasto_dzieci", "https://www.trojmiasto.pl/imprezy/dla-dzieci/"),
        ("trojmiasto_warsztaty", "https://www.trojmiasto.pl/imprezy/warsztaty/"),
        ("evenea", "https://evenea.pl/wydarzenia/gdansk"),
        ("wbpg", "https://wbpg.org.pl/nadchodzace-wydarzenia/"),
        ("eventbrite", "https://www.eventbrite.com/d/poland--gda%C5%84sk/events/"),
        ("teatrwybrzeze", "https://teatrwybrzeze.pl/repertuar"),
        ("teatrszekspirowski", "https://teatrszekspirowski.pl/"),
        ("kwadratowa", "https://kwadratowa.pl/"),
        ("drizzly", "https://drizzlygrizzly.pl/"),
        ("kino_trojmiasto", "https://www.trojmiasto.pl/kino/"),
    ]
    for prefix, url in html_sources:
        try:
            html = fetch_text(url)
            extracted = extract_json_ld_events(html, prefix, url, places_by_id)
            if prefix.startswith("trojmiasto"):
                # Keep Gdansk & ERGO Arena events; skip Gdynia/Sopot-only listings
                filtered = []
                for ev in extracted:
                    hay = f"{ev.get('title', '')} {ev.get('address', '')} {ev.get('venue', '')}".lower()
                    if "gdańsk" in hay or "gdansk" in hay or "ergo arena" in hay:
                        # Normalize id prefix to trojmiasto: so duplicates across category pages merge cleanly
                        ev["id"] = "trojmiasto:" + ev["id"].split(":", 1)[1]
                        filtered.append(ev)
                collected.extend(filtered)
            else:
                collected.extend(extracted)
        except Exception as exc:
            print(f"[WARN] Could not fetch {url}: {exc}")

    # gdansk.pl detail pages embed JSON-LD Event blocks
    try:
        gdansk_index = fetch_text("https://www.gdansk.pl/wydarzenia")
        detail_urls = list(dict.fromkeys(re.findall(r'https://www\.gdansk\.pl/wydarzenia/[^"\'\s<>]+?,w,\d+', gdansk_index)))[:20]
        for detail_url in detail_urls:
            try:
                detail_html = fetch_text(detail_url)
                collected.extend(extract_json_ld_events(detail_html, "gdansk", detail_url, places_by_id))
            except Exception:
                continue
    except Exception as exc:
        print(f"[WARN] Could not fetch gdansk.pl detail pages: {exc}")

    # jestemzgdanska.pl multiple tags (seniorzy, warsztaty, sport, kultura)
    for tag, default_cat in (("seniorzy", "seniorzy"), ("warsztaty", "warsztaty"), ("sport", "sport"), ("kultura", "kultura")):
        try:
            jzg_url = f"https://jestemzgdanska.pl/pl/wydarzenia?iTag={tag}"
            jzg_html = fetch_text(jzg_url)
            jzg_links = list(dict.fromkeys(re.findall(r'href=["\'](/pl/wydarzenia/[^"\']+-\d+(?:\?[^"\']*)?)["\']', jzg_html)))[:10]
            for rel in jzg_links:
                full_url = f"https://jestemzgdanska.pl{rel}"
                slug_part = rel.split("/pl/wydarzenia/")[-1].split("?")[0]
                date_match = re.search(r"dataFiltra=(\d{4}-\d{2}-\d{2})", rel)
                start_iso = f"{date_match.group(1)}T00:00:00+01:00" if date_match else None
                raw_title = re.sub(r"-\d+$", "", slug_part).replace("-", " ").strip().capitalize()
                try:
                    d_html = fetch_text(full_url)
                    t_match = re.search(r"<title[^>]*>(.*?)</title>", d_html, flags=re.DOTALL | re.IGNORECASE)
                    if t_match:
                        candidate = strip_html(t_match.group(1)).split("|")[0].strip()
                        if candidate and "jestem z gdańska" not in candidate.lower():
                            raw_title = candidate
                except Exception:
                    pass
                eid_num = re.search(r"-(\d+)(?:\?|$)", rel)
                eid = eid_num.group(1) if eid_num else slug_part[:32]
                collected.append(
                    make_event(
                        event_id=f"jestemzgdanska:{eid}",
                        title=raw_title,
                        description=f"Wydarzenie z portalu Jestem z Gdańska (tag: {tag}). Szczegóły na stronie źródłowej.",
                        category=default_cat,
                        start_time=start_iso,
                        price_pln=parse_price_pln(raw_title),
                        source_url=full_url,
                        places_by_id=places_by_id,
                        source_hint=default_cat,
                    )
                )
        except Exception as exc:
            print(f"[WARN] Could not fetch jestemzgdanska.pl ({tag}): {exc}")

    collected.extend(fetch_wp_events("http://b90.pl", "b90", places_by_id))
    for ev in collected:
        if ev["id"].startswith("b90:") and not ev.get("venue"):
            ev["venue"] = "Klub B90"
            ev["venueId"] = "place:b90"
            ev["address"] = places_by_id["place:b90"]["address"]
            ev["latitude"] = places_by_id["place:b90"]["latitude"]
            ev["longitude"] = places_by_id["place:b90"]["longitude"]
            ev["indoor"] = True

    collected.extend(
        fetch_wp_events(
            "https://gak.gda.pl",
            "gak",
            places_by_id,
            limit=20,
            keyword_filter=("warsztat", "koncert", "spektakl", "spotkan", "wystaw", "zajęci", "senior", "mikołajk"),
        )
    )
    collected.extend(
        fetch_wp_events(
            "https://ikm.gda.pl",
            "ikm_wp",
            places_by_id,
            limit=15,
            keyword_filter=("warsztat", "koncert", "kino", "spotkan", "wystaw", "spacer", "debata", "festiwal"),
        )
    )
    collected.extend(
        fetch_wp_events(
            "https://wbpg.org.pl",
            "wbpg",
            places_by_id,
            limit=12,
            keyword_filter=("spotkan", "warsztat", "wystaw", "wykład", "koncert", "dyskusj", "klub", "senior"),
        )
    )
    collected.extend(
        fetch_wp_events(
            "https://schroniskopromyk.pl",
            "promyk",
            places_by_id,
            limit=15,
            keyword_filter=("dzień otwarty", "kiermasz", "zbiórk", "wydarzeni", "piknik"),
        )
    )
    collected.extend(load_meetup_export(root / "data" / "meetup_raw.json", places_by_id))

    # Rebuild cleanly from verified seeds (ikm:*, sport:*, manual:*) + fresh collected events
    existing_events: list[dict[str, Any]] = []
    if events_path.exists():
        existing_events = [
            e for e in json.loads(events_path.read_text(encoding="utf-8")).get("events", [])
            if e.get("id", "").startswith(("ikm:", "sport:", "manual:", "teatr:", "kwadratowa:", "spoleczne:", "kosciol:"))
        ]

    merged_by_id: dict[str, dict[str, Any]] = {e["id"]: e for e in existing_events}
    for ev in collected:
        merged_by_id[ev["id"]] = ev

    all_events = list(merged_by_id.values())
    output = {"schemaVersion": 1, "events": all_events}
    events_path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Also write a human-friendly grouped view by category in one place
    by_category: dict[str, list[dict[str, Any]]] = {}
    for ev in all_events:
        cat = ev.get("category") or "inne"
        by_category.setdefault(cat, []).append(ev)
    grouped_output = {
        "schemaVersion": 1,
        "totalEvents": len(all_events),
        "countsByCategory": {k: len(v) for k, v in sorted(by_category.items())},
        "byCategory": dict(sorted(by_category.items())),
    }
    grouped_path = root / "data" / "events_by_category.json"
    grouped_path.write_text(json.dumps(grouped_output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Write summary counters for UI badges ("X wydarzeń, Y miejsc, Z bezpłatnych")
    counts_by_source: dict[str, int] = {}
    for ev in all_events:
        src = ev["id"].split(":", 1)[0]
        counts_by_source[src] = counts_by_source.get(src, 0) + 1

    stats_output = {
        "schemaVersion": 1,
        "totalEvents": len(all_events),
        "totalPlaces": len(places_doc["places"]),
        "totalCategories": len(by_category),
        "freeEventsCount": sum(1 for ev in all_events if ev.get("pricePLN") == 0),
        "wheelchairAccessiblePlacesCount": sum(
            1 for p in places_doc["places"] if p.get("accessibility", {}).get("wheelchair") is True
        ),
        "countsByCategory": grouped_output["countsByCategory"],
        "countsBySource": dict(sorted(counts_by_source.items())),
        "updatedAt": utc_now_iso(),
    }
    stats_path = root / "data" / "stats.json"
    stats_path.write_text(json.dumps(stats_output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    errors = validate_dataset(places_path, events_path)
    if errors:
        raise RuntimeError("Validation failed:\n" + "\n".join(errors))
    print(f"Saved {len(all_events)} events to {events_path} and grouped view to {grouped_path}")

    try:
        w = update_weather_file(root / "data" / "weather.json")
        print(f"Updated weather: {w['bannerText']}")
    except Exception as exc:
        print(f"[WARN] Could not update weather.json: {exc}")

    theme = resolve_theme()
    (root / "data" / "theme.json").write_text(
        json.dumps(theme, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(f"Updated theme: {theme['themeId']}")


if __name__ == "__main__":
    run_pipeline(Path(__file__).resolve().parent.parent)
