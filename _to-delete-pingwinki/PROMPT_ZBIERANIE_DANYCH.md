# Prompt do zbierania i weryfikacji wydarzeń (Kokosanka)

Skopiuj poniższy tekst do ChatGPT (z wyszukiwaniem) lub Claude (z wyszukiwaniem), podstawiając **jedno źródło naraz**, a następnie kliknij każdy wygenerowany link `sourceUrl`, aby potwierdzić prawdziwość danych.

```text
Pomagasz mi przygotować bazę PRAWDZIWYCH wydarzeń w Gdańsku do aplikacji na hackathon.

Przeszukaj WYŁĄCZNIE podane źródło: [WKLEJ LINK DO JEDNEJ STRONY, NP. https://jestemzgdanska.pl/pl/wydarzenia?iTag=seniorzy]
Znajdź około 10 aktualnych / nadchodzących wydarzeń w Gdańsku i zwróć wynik wyłącznie jako poprawny JSON (tablica obiektów).

ZASADY KRYTYCZNE (ZERO HALUCYNACJI):
1. Nie wymyślaj żadnych wydarzeń, godzin, cen ani udogodnień.
2. Jeśli jakiejś informacji nie ma wprost na stronie wydarzenia, wpisz null (nie zgaduj!).
3. Pola latitude i longitude ZAWSZE ustaw na null (współrzędne uzupełnimy później z mapy/bazy miejsc).
4. pricePLN: wpisz 0 tylko jeśli na stronie jest wyraźnie „wstęp wolny / bezpłatne”, konkretną liczbę jeśli jest jedna cena, albo null jeśli brak informacji / jest wiele progów cenowych.
5. accessibility: wpisz true tylko jeśli strona wprost potwierdza udogodnienie, false tylko jeśli wprost potwierdza jego brak, w pozostałych przypadkach null.
6. Daty w formacie ISO 8601 z przesunięciem strefy dla Polski (np. "2026-12-05T18:00:00+01:00"). Jeśli podano tylko dzień bez godziny, w endTime wpisz null, a w startTime "YYYY-MM-DDT00:00:00+01:00" i dopisz informację w opisie.
7. Każdy rekord musi mieć dokładny, klikalny link do konkretnego wydarzenia w polu sourceUrl.

Dozwolone wartości pola category (wybierz jedną najlepiej pasującą):
"seniorzy", "tech_ai", "networking", "psychologia_rozwoj", "sport", "muzyka", "warsztaty", "rodzina", "kultura", "zwierzeta".

Zwróć dokładnie taką strukturę JSON dla każdego wydarzenia:
{
  "id": "prefiks-zrodla:unikalny-slug",
  "title": "Tytuł wydarzenia",
  "description": "Krótki opis ze strony lub null",
  "category": "kultura",
  "startTime": "2026-12-05T18:00:00+01:00",
  "endTime": null,
  "venueId": null,
  "venue": "Nazwa miejsca ze strony lub null",
  "address": "Dokładny adres w Gdańsku lub null",
  "latitude": null,
  "longitude": null,
  "pricePLN": null,
  "indoor": true,
  "accessibility": {
    "wheelchair": null,
    "stepFreeEntrance": null,
    "elevator": null,
    "accessibleToilet": null,
    "audioDescription": null,
    "accessibilityNotes": null
  },
  "sourceUrl": "https://...",
  "accessibilitySourceUrl": null,
  "fetchedAt": "2026-12-01T12:30:00+00:00"
}
```
