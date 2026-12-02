"""Fetch current weather for Gdansk from Open-Meteo (free, no API key required)."""

from __future__ import annotations

import json
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

GDANSK_LAT = 54.3520
GDANSK_LON = 18.6466
OPEN_METEO_URL = (
    f"https://api.open-meteo.com/v1/forecast"
    f"?latitude={GDANSK_LAT}&longitude={GDANSK_LON}"
    f"&current=temperature_2m,precipitation,rain,snowfall,weather_code"
    f"&timezone=Europe%2FWarsaw"
)


def classify_weather(code: int, rain_mm: float, snowfall_cm: float, temp_c: float) -> dict[str, Any]:
    """Map WMO weather code + precipitation into Polish label, Plan B flag, and UI effect."""
    if snowfall_cm > 0 or code in (71, 73, 75, 77, 85, 86):
        condition = "snow"
        label = "Lekki śnieg" if snowfall_cm < 1.0 and code in (71, 77, 85) else "Pada śnieg"
        ui_effect = "light-snow"
        recommend_indoor = True
    elif rain_mm > 0 or code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99):
        condition = "rain"
        label = "Pada lekko" if rain_mm < 1.5 and code in (51, 53, 61, 80) else "Pada deszcz"
        ui_effect = "light-rain"
        recommend_indoor = True
    elif code in (0, 1):
        condition = "clear"
        label = "Pogodnie"
        ui_effect = "none"
        recommend_indoor = False
    elif code in (2, 3, 45, 48):
        condition = "cloudy"
        label = "Pochmurno" if code in (2, 3) else "Mgła"
        ui_effect = "none"
        recommend_indoor = False
    else:
        condition = "unknown"
        label = "Zmienna pogoda"
        ui_effect = "none"
        recommend_indoor = False

    temp_rounded = round(temp_c, 1)
    banner_text = f"{label} · {temp_rounded:g}°C"
    if recommend_indoor:
        banner_text += " (proponujemy miejsca pod dachem)"

    return {
        "condition": condition,
        "labelPl": label,
        "bannerText": banner_text,
        "recommendIndoor": recommend_indoor,
        "uiEffect": ui_effect,
    }


def fetch_gdansk_weather() -> dict[str, Any]:
    """Fetch live weather for Gdansk from Open-Meteo and normalize it."""
    req = urllib.request.Request(OPEN_METEO_URL, headers={"User-Agent": "KokosankaWeather/1.0"})
    with urllib.request.urlopen(req, timeout=10) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    current = payload.get("current", {})
    temp_c = float(current.get("temperature_2m", 0.0))
    precip_mm = float(current.get("precipitation", 0.0))
    rain_mm = float(current.get("rain", 0.0))
    snowfall_cm = float(current.get("snowfall", 0.0))
    code = int(current.get("weather_code", 0))

    summary = classify_weather(code, rain_mm, snowfall_cm, temp_c)
    return {
        "schemaVersion": 1,
        "city": "Gdańsk",
        "temperatureC": round(temp_c, 1),
        "precipitationMm": precip_mm,
        "rainMm": rain_mm,
        "snowfallCm": snowfall_cm,
        "weatherCode": code,
        **summary,
        "sourceUrl": "https://open-meteo.com/",
        "fetchedAt": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
    }


def update_weather_file(output_path: Path) -> dict[str, Any]:
    data = fetch_gdansk_weather()
    output_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return data


if __name__ == "__main__":
    out = Path(__file__).resolve().parent.parent / "data" / "weather.json"
    result = update_weather_file(out)
    print(f"Saved weather: {result['bannerText']} -> {out}")
