# Gdańsk z Kokosanką

Mobilna aplikacja webowa z asystentką głosową **Kokosanką**. Pomaga znaleźć, co dziś dzieje się w Gdańsku: wydarzenia, miejsca, msze i rzeczy w pobliżu, z informacjami o cenie i dostępności.

Projekt zespołu **Pingwinki** na hackathon Best Coding Marathon V – SmartApp: „Gdańsk na dziś”.

## Najważniejsze zasady danych

- **Tylko prawdziwe dane.** Każda informacja pochodzi z oficjalnej strony albo z OpenStreetMap. Nic nie jest wymyślane przez AI.
- **„Brak danych” zamiast zgadywania.** Gdy źródło nie podaje ceny, godziny albo dostępności, aplikacja pisze „brak danych”.
- **Link do źródła przy każdej pozycji.**
- **Ponad 3 źródła danych**: 5 oficjalnych kalendarzy, rozkłady mszy z parafii i OpenStreetMap.

## Funkcje

- **Czat i rozmowa głosowa z Kokosanką** (agent ElevenLabs). Kokosanka szuka wydarzeń, mszy, miejsc w pobliżu (kawiarnie, toalety, apteki…), układa plan dnia i sprawdza pogodę.
- **Lista i mapa wydarzeń** (OpenStreetMap), z filtrem „Za darmo”.
- **Szczegóły wydarzenia**: cena, dostępność, toalety i ławki w pobliżu, trasa komunikacją miejską w Google Maps.
- **Dostępność**: duże litery (przycisk „Aa”), potrzeby użytkownika (np. „bez schodów”), przy których aplikacja pokazuje, czego źródło nie potwierdza.
- **Tryb bezwzrokowy** (`/bezwzrokowy`): duży przycisk rozmowy głosowej z Kokosanką, pole na pytanie i odpowiedź czytana przez czytnik ekranu. Na stronie głównej prowadzi do niego niewidoczny link, który czytnik ekranu czyta jako pierwszy. Aplikacja zapamiętuje ten wybór.

Na komputerze aplikacja wyświetla się w ramce telefonu.

## Uruchomienie lokalnie

Wymagany Node.js 24 lub nowszy.

```bash
npm install
cp .env.example .env   # wpisz ID agentki (patrz niżej)
npm run dev            # http://localhost:3000
```

### Zmienne środowiskowe

| Zmienna | Wymagana | Co to jest |
|---|---|---|
| `NEXT_PUBLIC_ELEVENLABS_AGENT_ID` | tak | ID publicznego agenta ElevenLabs (Agent ID, **nie** klucz API) |

Zmienne `NEXT_PUBLIC_` widać w przeglądarce. **Nigdy nie wpisuj tam klucza API.** Plik `.env` nie trafia do repozytorium.

Bez tej zmiennej aplikacja działa (lista, mapa, szczegóły), ale pokazuje komunikat „Asystentka nie jest jeszcze skonfigurowana”.

## Wdrożenie na Vercel

1. Na [vercel.com](https://vercel.com) wybierz **Add New → Project** i zaimportuj to repozytorium. Vercel sam rozpozna Next.js, nie trzeba nic ustawiać.
2. W **Settings → Environment Variables** dodaj `NEXT_PUBLIC_ELEVENLABS_AGENT_ID` (dla Production i Preview).
3. Kliknij **Deploy**. Po zmianie zmiennej trzeba zrobić **Redeploy**, bo zmienne `NEXT_PUBLIC_` są wpisywane w czasie budowania.

Każdy push na `main` wdraża nową wersję. Dotyczy to też commitów z comiesięczną aktualizacją danych.

Agent w ElevenLabs musi być publiczny (bez logowania). Jeśli w ustawieniach agenta jest włączona lista dozwolonych domen, dodaj do niej adres z Vercela.

Mikrofon działa tylko na `https://` (Vercel) albo na `localhost`. Na telefonie otwieraj adres z Vercela, nie adres komputera w sieci lokalnej.

## Dane

### Źródła

| Źródło | Co z niego bierzemy |
|---|---|
| [Nadbałtyckie Centrum Kultury](https://nck.org.pl/pl/kalendarium) | wydarzenia |
| [Gdański Archipelag Kultury](https://gak.gda.pl/kalendarz-wydarzen/) | wydarzenia i 7 scen GAK |
| [gdansk.pl](https://www.gdansk.pl/wydarzenia) | wydarzenia miejskie |
| [Instytut Kultury Miejskiej](https://ikm.gda.pl/kalendarium/) | wydarzenia |
| [Wojewódzka i Miejska Biblioteka Publiczna](https://wbpg.org.pl/nadchodzace-wydarzenia/) | wydarzenia i 32 filie (adresy, godziny otwarcia) |
| Strony parafii | rozkłady mszy w 11 kościołach, sprawdzone ręcznie przez zespół |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) | mapa, współrzędne, miejsca w pobliżu, toalety i ławki |
| [Open-Meteo](https://open-meteo.com/) | prognoza pogody (na żywo, w asystentce) |

Przy każdym źródle w [data/sources.json](data/sources.json) zapisaliśmy, co sprawdziliśmy w jego zasadach korzystania. Przechowujemy tylko fakty (tytuł, data, miejsce, cena, dostępność) i link, bez opisów i zdjęć.

### Gdzie są dane

```
data/
  sources.json                 lista źródeł
  places/*.json                miejsca (kultura, filie biblioteki, sceny GAK)
  manual/recurring-masses.json rozkłady mszy (wpisywane ręcznie przez zespół)
  events/YYYY-MM.json          wydarzenia na bieżący miesiąc (baza)
  exports/*.csv                to samo w CSV do przeglądania (Excel, separator ;)
src/assistant/data/            dane w formacie, który czyta asystentka
```

Pliki CSV w `data/exports/` są do sprawdzania danych przez człowieka. `rejected.csv` pokazuje, co zostało odrzucone i dlaczego, a `coverage.csv` pokazuje, ilu informacji brakuje.

### Odświeżanie

```bash
npm run data:places   # miejsca: filie biblioteki i sceny GAK
npm run data:update   # wydarzenia od dziś do końca miesiąca + dane dla asystentki
npm run data:clean    # usuwa pliki z miesięcy, które się skończyły
```

Jeśli jakieś źródło nie odpowie, zostają jego ostatnie dobre dane, a skrypt kończy się błędem.

**Automatycznie:** GitHub Actions ([.github/workflows/update-data.yml](.github/workflows/update-data.yml)) uruchamia te trzy kroki 1. dnia miesiąca o 1:00 (latem o 2:00). Potem uruchamia testy i build, a jeśli wszystko przejdzie, wysyła nowe dane na `main`. Można to też uruchomić ręcznie: **Actions → Monthly data update → Run workflow**.

## Asystentka Kokosanka

Kod asystentki jest w [src/assistant/](src/assistant/). Tworzy go zespół (backend, narzędzia agenta, rekomendacje, pogoda, msze). Test [tests/assistant-integrity.test.ts](tests/assistant-integrity.test.ts) pilnuje, żeby te pliki nie zmieniły się bez uzgodnienia.

Głos, język i zachowanie agenta są ustawione w panelu ElevenLabs. Aplikacja daje agentowi narzędzia, które działają w przeglądarce, m.in.:
- `szukaj_wydarzen`: wydarzenia i msze z naszej bazy;
- `szukaj_w_poblizu`: kawiarnie, jedzenie, toalety, apteki i inne miejsca z OpenStreetMap, na żywo;
- `ustaw_start`: punkt startu (lokalizacja telefonu, dzielnica albo adres);
- `uloz_plan_dnia` i `zmien_plan`: plan dnia z godzinami, dojazdem i planem B na deszcz;
- `sprawdz_pogode`: prognoza z Open-Meteo.

Nazwy narzędzi muszą być takie same jak w panelu ElevenLabs.

## Struktura projektu

```
src/
  app/          ekrany (Next.js App Router)
  components/   komponenty ekranów (czat, rozmowa, wydarzenia, mapa…)
  providers/    wspólny stan: asystentka, preferencje, rozmowa
  hooks/        logika rozmowy (czat i głos)
  lib/          funkcje pomocnicze i schemat danych (Zod)
  assistant/    asystentka Kokosanka
scripts/data/   pobieranie i sprawdzanie danych (jeden plik na źródło w sources/)
tests/          testy
```

Technologie: Next.js 16, React 19, TypeScript, Leaflet z mapą OpenStreetMap, ElevenLabs, Zod i cheerio (pobieranie danych).

## Polecenia

| Polecenie | Co robi |
|---|---|
| `npm run dev` | aplikacja lokalnie |
| `npm run build` | build produkcyjny |
| `npm test` | testy |
| `npm run typecheck` | sprawdzenie typów TypeScript |
| `npm run data:update` | pobranie wydarzeń |
| `npm run data:places` | pobranie miejsc |
| `npm run data:clean` | usunięcie starych miesięcy |
| `npm run data:export` | ponowne przygotowanie danych dla asystentki z bazy |

## Podziękowania

Mapa i miejsca: © autorzy [OpenStreetMap](https://www.openstreetmap.org/copyright) (licencja ODbL). Pogoda: [Open-Meteo](https://open-meteo.com/).
