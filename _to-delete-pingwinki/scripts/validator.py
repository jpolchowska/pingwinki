"""Schema and referential integrity validator for Kokosanka data/events.json and data/places.json."""

from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path
from typing import Any

REQUIRED_ACCESSIBILITY_KEYS = {
    "wheelchair",
    "stepFreeEntrance",
    "elevator",
    "accessibleToilet",
    "audioDescription",
    "accessibilityNotes",
}

REQUIRED_EVENT_KEYS = {
    "id",
    "title",
    "description",
    "category",
    "startTime",
    "endTime",
    "venueId",
    "venue",
    "address",
    "latitude",
    "longitude",
    "pricePLN",
    "indoor",
    "accessibility",
    "sourceUrl",
    "accessibilitySourceUrl",
    "fetchedAt",
}

REQUIRED_PLACE_KEYS = {
    "id",
    "name",
    "description",
    "category",
    "address",
    "latitude",
    "longitude",
    "indoor",
    "accessibility",
    "sourceUrl",
    "accessibilitySourceUrl",
    "fetchedAt",
}


def _is_iso8601_with_offset(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        dt = datetime.fromisoformat(value)
        return dt.tzinfo is not None
    except ValueError:
        return False


def _validate_accessibility(acc: Any, ctx: str, errors: list[str]) -> None:
    if not isinstance(acc, dict):
        errors.append(f"{ctx}: accessibility must be an object")
        return
    missing = REQUIRED_ACCESSIBILITY_KEYS - set(acc.keys())
    if missing:
        errors.append(f"{ctx}: missing accessibility keys: {sorted(missing)}")
    for bool_key in REQUIRED_ACCESSIBILITY_KEYS - {"accessibilityNotes"}:
        val = acc.get(bool_key)
        if val is not None and not isinstance(val, bool):
            errors.append(f"{ctx}: accessibility.{bool_key} must be bool or null")
    notes = acc.get("accessibilityNotes")
    if notes is not None and not isinstance(notes, str):
        errors.append(f"{ctx}: accessibility.accessibilityNotes must be str or null")


def validate_dataset(places_path: Path, events_path: Path) -> list[str]:
    """Validate places.json and events.json, returning a list of error strings."""
    errors: list[str] = []

    places_doc = json.loads(places_path.read_text(encoding="utf-8"))
    events_doc = json.loads(events_path.read_text(encoding="utf-8"))

    if places_doc.get("schemaVersion") != 1 or not isinstance(places_doc.get("places"), list):
        errors.append("places.json must have schemaVersion=1 and places=[]")
        return errors

    if events_doc.get("schemaVersion") != 1 or not isinstance(events_doc.get("events"), list):
        errors.append("events.json must have schemaVersion=1 and events=[]")
        return errors

    place_ids: set[str] = set()
    for idx, place in enumerate(places_doc["places"]):
        ctx = f"places[{idx}] ({place.get('id')})"
        missing = REQUIRED_PLACE_KEYS - set(place.keys())
        if missing:
            errors.append(f"{ctx}: missing keys {sorted(missing)}")
        pid = place.get("id")
        if not isinstance(pid, str) or not pid:
            errors.append(f"{ctx}: id must be non-empty string")
        elif pid in place_ids:
            errors.append(f"{ctx}: duplicate place id '{pid}'")
        else:
            place_ids.add(pid)

        if not _is_iso8601_with_offset(place.get("fetchedAt")):
            errors.append(f"{ctx}: fetchedAt must be ISO 8601 with timezone offset")
        _validate_accessibility(place.get("accessibility"), ctx, errors)

    event_ids: set[str] = set()
    for idx, event in enumerate(events_doc["events"]):
        ctx = f"events[{idx}] ({event.get('id')})"
        missing = REQUIRED_EVENT_KEYS - set(event.keys())
        if missing:
            errors.append(f"{ctx}: missing keys {sorted(missing)}")
        eid = event.get("id")
        if not isinstance(eid, str) or not eid:
            errors.append(f"{ctx}: id must be non-empty string")
        elif eid in event_ids:
            errors.append(f"{ctx}: duplicate event id '{eid}'")
        else:
            event_ids.add(eid)

        for req_str in ("title", "sourceUrl"):
            if not isinstance(event.get(req_str), str) or not event[req_str].strip():
                errors.append(f"{ctx}: {req_str} must be non-empty string")

        if not _is_iso8601_with_offset(event.get("fetchedAt")):
            errors.append(f"{ctx}: fetchedAt must be ISO 8601 with timezone offset")

        for time_key in ("startTime", "endTime"):
            tval = event.get(time_key)
            if tval is not None and not _is_iso8601_with_offset(tval):
                errors.append(f"{ctx}: {time_key} must be ISO 8601 with timezone offset or null")

        venue_id = event.get("venueId")
        if venue_id is not None and venue_id not in place_ids:
            errors.append(f"{ctx}: venueId '{venue_id}' does not exist in places.json")

        lat, lon = event.get("latitude"), event.get("longitude")
        if (lat is None) != (lon is None):
            errors.append(f"{ctx}: latitude and longitude must both be numbers or both null")

        _validate_accessibility(event.get("accessibility"), ctx, errors)

    return errors


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    errs = validate_dataset(root / "data" / "places.json", root / "data" / "events.json")
    if errs:
        for err in errs:
            print(f"ERROR: {err}", file=sys.stderr)
        sys.exit(1)
    print("OK: data/places.json and data/events.json passed all schema and link checks.")
