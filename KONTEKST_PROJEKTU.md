# Pingwinki – Gdańsk na dziś: kontekst projektu

> Plik roboczy zespołu **Pingwinki** na V Edycję Best Coding Marathon (SmartApp: „Gdańsk na dziś”).
> Wklejajcie go jako kontekst do ChatGPT / Claude / Copilot, żeby AI od razu wiedziało, co budujemy i jakich zasad pilnować.
> Miejsca oznaczone **[DO UZUPEŁNIENIA]** wypełniamy w trakcie hackathonu.

---

## 0. Zasady dla AI (czytaj najpierw)

1. **Nigdy nie wymyślaj wydarzeń, miejsc, cen, godzin ani udogodnień.** Wszystko pochodzi z zebranych danych i ma link do źródła. Jeśli źródło czegoś nie podaje → pokazujemy **„brak danych”**. Za zmyślone wydarzenia jury daje 0 pkt.
2. Model językowy w aplikacji służy tylko do: rozumienia pytania użytkownika, wybierania i układania propozycji **z naszej bazy**, mówienia prostym językiem.
3. Projektujemy dla **każdego**: osób starszych, z niepełnosprawnościami, rodzin z wózkiem, osób słabo znających polski, studentów bez budżetu.
4. Pierwsza propozycja musi być dostępna **w kilku krokach, bez instrukcji**.
5. Kod i odpowiedzi po polsku. Klucze tylko w `.env` (w `.gitignore`), w repo `.env.example` bez wartości.

---

## 1. Kim jesteśmy i co robimy

- **Zespół:** Pingwinki
- **Nazwa projektu:** [DO UZUPEŁNIENIA]
- **Repozytorium:** `Pingwinki - [NAZWA PROJEKTU]` (publiczne, na GitHubie)
- **Jednym zdaniem:** asystent, który odpowiada na pytanie *„Mam trochę wolnego czasu. Co ciekawego mogę dziś zrobić w Gdańsku?”* i układa plan dnia dopasowany do czasu, miejsca startu, budżetu, zainteresowań **i realnych potrzeb ciała** (toaleta, ławka, winda, cisza).

### Czym się wyróżniamy (nasza teza)
Inne zespoły zrobią „listę wydarzeń z filtrem”. My robimy **plan, który da się naprawdę przejść**:

- **Prawdziwa dostępność, a nie tylko ikonka wózka.** Liczy się poziom bodźców, PJM, audiodeskrypcja, pętla indukcyjna, nawierzchnia, schody i winda na przystanku.
- **Infrastruktura dnia:** w planie są przerwy przy toalecie i ławce, a dojazd jest bez przesiadek, jeśli ktoś tak chce.
- **Wydarzenia, których nie ma w zwykłych kalendarzach:** schronisko, wolontariat, akcje eko, festiwale integracyjne.
- **Kilka dróg wejścia:** aplikacja, tryb prosty i rozmowa głosowa (ElevenLabs). Docelowo także telefon dla osób bez smartfona.

---

## 2. Zadanie i punktacja – skąd bierzemy punkty

| Wymaganie | Pkt | Jak to realizujemy |
|---|---|---|
| A. Prawdziwe dane, link przy każdym wydarzeniu, „brak danych” | warunek | Wspólny format + pole `source_url` obowiązkowe |
| B1 Dane z ≥3 źródeł we wspólnym formacie | 3 | Patrz sekcja 7 – źródła |
| B2 Propozycje na dziś (czas, start, budżet, zainteresowania) | 3 | Formularz 4 pytań / rozmowa |
| B3 Czytelna prezentacja (kiedy, gdzie, ile, jak daleko, link) | 3 | Karta wydarzenia + mapa |
| C1 Plan całego dnia (do 9 pkt: godziny → dojazd i przerwy → zmiana poleceniem „coś bliżej”, „bez wieczoru”) | 0–9 | Harmonogram + ZTM + przerwy przy toalecie/ławce |
| C2 Asystent głosowy ElevenLabs (do 9 pkt: rozmowa PL + nasze narzędzia → dopytuje, zmienia plan, można przerwać → głos + mapa, dopasowany głos) | 0–9 | Agent z narzędziami `szukaj`, `plan_dnia`, `dojazd` |
| C3 Dostępność (tryb prosty / duży tekst, info o barierach) | 3 | Profile potrzeb (sekcja 5) + filtry „Prawdziwej Dostępności” |
| C4 Plan B (deszcz → pod dachem, odwołane → zamiennik) | 3 | Pogoda + flaga `pod_dachem` |

Kryteria jury (67 pkt): UX 14, Trafność 14, **Kreatywność 14**, **Dostępność i inkluzywność 9**, Jakość techniczna 8, Prezentacja 8. Nasz pomysł celuje szczególnie w Kreatywność i Dostępność.

---

## 3. Nasi użytkownicy

Użytkownicy są w różnym wieku i mają różne potrzeby. **Nie dzielimy ludzi według wieku, tylko według potrzeb.** Senior może świetnie obsługiwać telefon, a 30-latek może być po operacji kolana.

### Persony z regulaminu
| Persona | Kluczowe potrzeby |
|---|---|
| **Pani Krystyna, 68 l.**, Orunia, zwykły telefon, laska, nie lubi przesiadek | blisko domu, bez przesiadek, ławki po drodze, toaleta, kontakt z ludźmi, **głos / telefon zamiast aplikacji** |
| **Kuba, 21 l.**, akademik Wrzeszcz, budżet 0 zł, wolne od 18 | tylko bezpłatne, wieczór, szybko |
| **Rodzina Nowaków**, Morena, dzieci 4 i 9 lat, wózek, sobota, deszcz | pod dachem, dla dzieci, bez schodów, przewijak, toaleta |
| **Olena, 34 l.**, Przymorze, UA/EN lepiej niż PL | język UA/EN, poznać ludzi, wydarzenia integracyjne, cały tydzień |

### Nasze dodatkowe persony [rozbudujcie]
| Persona | Kluczowe potrzeby |
|---|---|
| Osoba na wózku | brak schodów, winda, dostępna toaleta, niskopodłogowy tramwaj/autobus, utwardzona nawierzchnia |
| Osoba niewidoma / słabowidząca | audiodeskrypcja, spacery sensoryczne, obsługa czytnikiem ekranu, głos |
| Osoba głucha / słabosłysząca | tłumacz PJM, napisy, pętla indukcyjna, **żadnych informacji tylko w formie audio** |
| Osoba w spektrum autyzmu / wrażliwa na bodźce | mało ludzi, cicho, „godziny ciszy”, przewidywalny plan |
| Osoba z niepełnosprawnością intelektualną | tekst łatwy do czytania (ETR), piktogramy, jedna rzecz na raz |
| Opiekun / asystent | plan dla dwóch osób, ulgi dla opiekuna (jeśli źródło podaje) |

### „Infrastruktura dnia” – rzeczy, które dla wielu osób decydują, czy w ogóle wyjdą z domu

- **Toalety** (w tym dostępne dla osób z niepełnosprawnościami, przewijaki)
- **Ławki / miejsca do odpoczynku** co X minut marszu
- **Windy** na przystankach i w budynkach, rampy
- **Schody** – ile i gdzie
- **Pojazdy niskopodłogowe**, brak przesiadek
- **Miejsca pod dachem / ogrzewane** (zimą i w deszczu)
- **Woda pitna**, miejsca, gdzie można usiąść i coś zjeść tanio
- **Strefy ciszy**
- [DO UZUPEŁNIENIA – co jeszcze?]

---

## 4. Nasze pomysły (stan na dziś)

### 4.1 Wydarzenia, których szukamy poza zwykłymi kalendarzami

**Dla osób z niepełnosprawnościami (i otwarte dla wszystkich)**

- **Zielone Światła (Park Reagana)** – dzień otwarty z rajdami na przystawkach do wózków (PAWS Tour). ⚠️ *Nie udało się tego jeszcze potwierdzić w internecie. Trzeba znaleźć oficjalną stronę na gdansk.pl, inaczej nie wolno tego pokazać.*
- **Kultura bez barier.** Opera Bałtycka dostała środki z projektu „Kultura bez barier” na m.in. audiodeskrypcję i spacery sensoryczne. Pętle indukcyjne wypożycza się tam po wcześniejszej rezerwacji. Teatr Wybrzeże zapowiedział tłumaczenia na PJM jako stały element repertuaru. Teatr Miniatura ma spektakle z audiodeskrypcją, a PJM, audiodeskrypcję i słuchawki wyciszające trzeba tam wcześniej zgłosić. Gdański Teatr Szekspirowski: [DO SPRAWDZENIA – jego strona dostępności].
- **Festiwal POZAPOZY** – Festiwal Integracji Artystycznej, największe takie wydarzenie na Pomorzu, prezentujące twórczość artystów z niepełnosprawnościami.
- **„Świat Mało Znany” (PSONI Koło w Gdańsku)** – spotkania z twórczością osób z niepełnosprawnością intelektualną, odbywają się co 2 lata od 1993 roku. Wspólne warsztaty i koncerty z osobami pełnosprawnymi. ⚠️ Termin zależy od edycji, sprawdźcie, kiedy jest najbliższa.

**Ekologia, wolontariat, zwierzęta**

- **Sprzątanie plaż.** Fundacja MARE organizowała w ramach World Cleanup Day akcję „Sprzątamy Bałtyk” przy molo w Brzeźnie. Fundacja Bałtyk 2.0 sprząta plaże, np. w Gdyni.
- **Warsztaty i spacery przyrodnicze** – Hevelianum („Z energią”), spacery dendrologiczne w Parku Oliwskim [DO SPRAWDZENIA – aktualne terminy].
- **Schronisko Promyk** – organizuje otwarte wydarzenia, np. piknik „Vintage psy” i wyjazd psów nad Jezioro Otomińskie (wspólnie z GAiT). Podaje też dojazd: autobusy 126 i 157 z Wrzeszcza oraz 167 z Dworca Głównego. 💡 *Spacer z psem jako zwykły wolontariat wymaga zwykle szkolenia i zapisów. Lepiej pokazywać **konkretne wydarzenia** schroniska, a wolontariat jako „stałą możliwość” z linkiem i „brak danych” przy godzinach.*

> ⚠️ **Sezonowość:** dziś jest 1 grudnia. Sprzątanie plaż, pikniki i festiwale plenerowe to głównie wiosna i lato. Na demo na żywo potrzebujemy też źródeł, które mają wydarzenia **teraz** (patrz sekcja 7). Nasze „wyjątkowe” kategorie traktujmy jako warstwę tagów nałożoną na wszystkie dane.

### 4.2 Filtry „Prawdziwej Dostępności” (nie tylko ikonka wózka)

- **Poziom bodźców:** strefa ciszy, wydarzenie przyjazne osobom w spektrum autyzmu.
- **Komunikacja:** tłumacz PJM, audiodeskrypcja, pętla indukcyjna, napisy, tekst łatwy do czytania.
- **Nawierzchnia i dojazd:** czy trasa (np. spaceru lub sprzątania plaży) ma utwardzone zejście lub kładki dla wózków.
- **Każdy filtr ma 3 stany: ✅ tak / ❌ nie / ❔ brak danych.** Nie wolno zgadywać.

### 4.3 „Eko-Buddy” / Asystent Wydarzenia
Łączenie wolontariuszy w pary z osobami z niepełnosprawnościami, które chcą pójść na wydarzenie (warsztaty zero waste, koncert, schronisko), ale potrzebują pomocy w dotarciu albo asysty.
💡 *Na hackathon: pełne dopasowywanie wolontariuszy to za dużo. Realistyczna wersja na demo: przycisk **„Potrzebuję asysty”**, który pokazuje kontakt do koordynatora dostępności danej instytucji (jeśli źródło go podaje). System parowania pokazujemy na slajdzie jako wizję.*

### 4.4 Eko-dojazd i „Zielony Ślad” wydarzenia

- Najwygodniejszy transport publiczny (ZTM Gdańsk / SKM), **niskopodłogowy**, bez przesiadek, z informacją o windach na przystankach.
- **Grywalizacja:** punkty i odznaki za akcje eko i wolontariat, wymieniane na lokalne benefity (np. wejściówki). 💡 *Benefity to na razie koncepcja. W demo nie pokazujemy ich jako prawdziwej oferty instytucji.*

---

## 5. Jak podzielić widok aplikacji dla różnych osób

### Zasada: profil potrzeb, a nie wiek
Nie pytamy „ile masz lat”. Na starcie zadajemy **jedno pytanie z dużymi kafelkami**: *„Czy coś ułatwi Ci wyjście z domu?”* Można zaznaczyć kilka odpowiedzi albo pominąć. Każda odpowiedź włącza **nakładkę**, a nakładki łączą się ze sobą (osoba starsza na wózku, słabo widząca, dostaje dwie).

### Dwa tryby interfejsu + nakładki

**Tryb PROSTY** (dla osób mniej obeznanych z cyfrowymi narzędziami; przełącznik zawsze widoczny w rogu)

- Jedno pytanie na ekran i **jedna propozycja na raz** z przyciskami „Pasuje” / „Pokaż inną”.
- Duży tekst (min. 20 px), duże przyciski (min. 48×48 px), wysoki kontrast.
- Bez mapy na start: zamiast niej słowa („15 minut tramwajem nr 8, bez przesiadek”).
- Duży przycisk **„Porozmawiaj ze mną”** uruchamia asystenta głosowego.
- Przycisk **„Wydrukuj / wyślij plan”**: duża czcionka, do kieszeni albo do wysłania SMS-em wnukowi.

**Tryb STANDARDOWY**

- Lista + mapa, filtry, plan dnia na osi czasu, zmiana planu poleceniem („coś bliżej”, „bez wieczoru”).

**Nakładki potrzeb (włączane niezależnie)**

| Nakładka | Co się zmienia w aplikacji | Co się zmienia w propozycjach |
|---|---|---|
| 🦽 **Ruch** (wózek, laska, kule, wózek dziecięcy) | – | bez schodów, windy, krótkie dojścia, **ławki i toalety w planie**, niskopodłogowe pojazdy, max 0–1 przesiadka |
| 👁️ **Wzrok** | duży tekst, wysoki kontrast, zgodność z czytnikiem ekranu, czytanie na głos | audiodeskrypcja, spacery sensoryczne, dotykowe zwiedzanie |
| 👂 **Słuch** | wszystko tekstem, asystent głosowy ma transkrypcję na ekranie | PJM, napisy, pętla indukcyjna |
| 🧠 **Bodźce / spokój** | mniej animacji, stonowane kolory, przewidywalny układ | ciche miejsca, mało ludzi, godziny ciszy |
| 📖 **Prosty język** | tekst łatwy do czytania, piktogramy, krótkie zdania | wydarzenia z ETR / dla osób z niepełnosprawnością intelektualną |
| 🌍 **Język** | PL / UA / EN (interfejs + streszczenia) | wydarzenia międzynarodowe, bez barier językowych (np. koncert, warsztaty manualne) |
| 👶 **Z dziećmi** | – | przewijak, wózek, krótszy plan, wcześniej do domu |

### Przykład dopasowania
| Persona | Tryb | Nakładki |
|---|---|---|
| Pani Krystyna | Prosty + głos | Ruch |
| Kuba | Standardowy | – (filtr budżetu 0 zł) |
| Nowakowie | Standardowy | Ruch (wózek) + Z dziećmi |
| Olena | Standardowy | Język (UA) |

### Zasady projektowe (WCAG 2.2 AA w praktyce)

- Kontrast tekstu min. 4.5:1, nic nie jest przekazywane wyłącznie kolorem.
- Wszystko obsługiwalne klawiaturą i czytnikiem ekranu (etykiety `aria`).
- Każda informacja dźwiękowa ma wersję tekstową i odwrotnie.
- Brak limitów czasu i rzeczy, które same znikają.
- Ikony zawsze z podpisem.

---

## 6. Dodatkowe pomysły do rozważenia (do dyskusji w zespole)

1. **📞 „Zadzwoń do Gdańska na dziś”** – numer telefonu z asystentem głosowym dla osób bez smartfona (jak pani Krystyna). Agenci ElevenLabs obsługują połączenia przychodzące przez zakupiony numer Twilio. Mocny argument w kryterium Dostępność i Kreatywność. Koszt: płatne konto Twilio.
2. **🪑 „Plan z przystankami na odpoczynek”** – użytkownik podaje, ile może iść bez przerwy (np. 10 min), a plan sam dodaje ławki i toalety po drodze.
3. **🫂 „Nie chcę iść sam/a”** – filtr na wydarzenia, gdzie łatwo poznać ludzi (kluby sąsiedzkie, warsztaty grupowe, wolontariat). Odpowiedź na pytanie Krystyny i Oleny.
4. **🌧️ Plan B jednym przyciskiem** – „pada? zamień na pod dachem” z zachowaniem godzin i budżetu.
5. **❄️ Tryb zimowy / świąteczny** – grudzień: miejsca ogrzewane, wydarzenia świąteczne, wcześniejszy zmrok (bezpieczny powrót).
6. **🧾 „Ile naprawdę kosztuje wyjście”** – bilet + przejazd + ewentualne jedzenie, z „brak danych” tam, gdzie źródło nie podaje ceny.
7. **🔔 Wydarzenia odwołane → zamiennik** – podobne wydarzenie w podobnym czasie i miejscu (C4).
8. [DO UZUPEŁNIENIA]

---

## 7. Dane i źródła

### Wspólny format wydarzenia (B1)
```json
{
  "id": "string",
  "title": "string",
  "category": "muzyka | sport | warsztaty | rodzina | eko | wolontariat | zwierzęta | kultura_dostępna | ...",
  "start": "ISO-8601 lub null",
  "end": "ISO-8601 lub null",
  "venue_name": "string",
  "address": "string",
  "lat": 0.0, "lon": 0.0,
  "price_min": "number | null (null = brak danych)",
  "price_text": "np. 'wstęp wolny' | 'brak danych'",
  "indoor": "true | false | null",
  "accessibility": {
    "wheelchair": "yes | no | unknown",
    "toilet_accessible": "yes | no | unknown",
    "elevator": "yes | no | unknown",
    "pjm": "yes | no | unknown",
    "audio_description": "yes | no | unknown",
    "induction_loop": "yes | no | unknown",
    "quiet_friendly": "yes | no | unknown",
    "notes": "tekst skopiowany ze źródła"
  },
  "languages": ["pl"],
  "source_name": "string",
  "source_url": "string (OBOWIĄZKOWE)",
  "fetched_at": "ISO-8601"
}
```

### Źródła wydarzeń (z listy organizatorów + nasze)
| Źródło | Co daje | Status |
|---|---|---|
| Trójmiasto.pl – Kultura / Imprezy | dużo wydarzeń, ceny, „wstęp wolny” | [sprawdzić regulamin] |
| Gdański Archipelag Kultury | domy kultury, zajęcia | [ ] |
| Wojewódzka Biblioteka Publiczna w Gdańsku | spotkania, bezpłatne | [ ] |
| Jestem z Gdańska – Wydarzenia | wydarzenia miejskie | [ ] |
| Kluby i domy sąsiedzkie | lokalne, dla seniorów | [ ] |
| Kluby sportowe | ruch | [ ] |
| Uniwersytet Gdański / Politechnika Gdańska | wykłady, wydarzenia | [ ] |
| Otwarty IKM, Nadbałtyckie Centrum Kultury, gr3miasto.pl | kultura | [ ] |
| Opera Bałtycka, Teatr Wybrzeże, Teatr Miniatura, Teatr Szekspirowski | wydarzenia z dostępnością | [ ] |
| Schronisko Promyk, Fundacja MARE, Bałtyk 2.0, PSONI, POZAPOZY | nasze „wyjątkowe” kategorie | [ ] |

### Źródła infrastruktury i transportu
| Źródło | Co daje | Uwagi |
|---|---|---|
| **Otwarty Gdańsk** (portal otwartych danych na CKAN, `ckan.multimediagdansk.pl`) | zbiory danych miasta przez API, bez logowania | szukać zbiorów: toalety, ławki, obiekty |
| **ZTM Gdańsk** – otwarte dane (GTFS + GTFS Realtime, licencja CC-BY-4.0) | rozkłady, przystanki, pozycje pojazdów | do planu dnia i dojazdu |
| ZTM – baza pojazdów (`baza-pojazdow.json`) | dane o pojazdach | sprawdzić, czy ma pole niskopodłogowości |
| **Toalety publiczne** | Gdańsk pokazuje mapę toalet (całorocznych, sezonowych, w instytucjach kultury) w aplikacjach Jestem z Gdańska i Karta Turysty | znaleźć surowe dane (Otwarty Gdańsk / OSM) |
| OpenStreetMap (Overpass API) | `amenity=toilets`, `amenity=bench`, `wheelchair=*`, `highway=elevator` | uzupełnienie, dane społeczności |
| Pogoda (np. Open-Meteo / IMGW) [DO WYBORU] | deszcz → Plan B | |

---

## 8. Technologia [DO UZUPEŁNIENIA]

| Warstwa | Wybór | Kto |
|---|---|---|
| Frontend | [np. React / Next.js + Leaflet (mapa)] | |
| Backend / API | [np. Python FastAPI / Node] | |
| Zbieranie danych | [scrapery / API per źródło → wspólny format JSON] | |
| Baza | [np. SQLite / Postgres / pliki JSON] | |
| Planowanie trasy | [GTFS ZTM + własny algorytm / OpenTripPlanner] | |
| LLM | [model] – **tylko** do rozumienia pytania i wyboru z bazy | |
| Głos | ElevenLabs Agents + narzędzia: `szukaj_wydarzen`, `plan_dnia`, `dojazd`, `zmien_plan` | |
| Telefon (opcjonalnie) | Twilio + ElevenLabs | |
| Hosting demo | [ ] | |

**Narzędzia agenta głosowego (C2):**

- `szukaj_wydarzen(czas_od, czas_do, start, budzet, zainteresowania, potrzeby)`
- `plan_dnia(...)` → harmonogram bez nakładania się, z przerwami
- `dojazd(z, do, niskopodlogowy, max_przesiadek)`
- `zmien_plan(polecenie)` – „coś bliżej”, „bez wieczoru”, „pada”

Agent ma: dopytywać o brakujące informacje, dawać sobie przerwać, mówić krótko, pokazywać plan na mapie w trakcie rozmowy i dopasowywać tempo mówienia (wolniej i prościej w trybie prostym).

---

## 9. Otwarte pytania / TODO

- [ ] Potwierdzić „Zielone Światła” (oficjalny link) albo usunąć.
- [ ] Wybrać min. 3 źródła wydarzeń, które **teraz (grudzień)** mają aktualne dane, i sprawdzić ich regulaminy.
- [ ] Znaleźć zbiór danych z toaletami i ławkami (Otwarty Gdańsk / OSM).
- [ ] Sprawdzić, czy dane ZTM mówią o niskopodłogowości i windach na przystankach.
- [ ] Zdecydować: robimy linię telefoniczną (Twilio) czy tylko głos w aplikacji?
- [ ] Nazwa projektu.
- [ ] Podział pracy w zespole.
- [ ] README: uruchomienie, opis, nasze funkcje (problem + dla kogo), źródła danych.
- [ ] `.env.example`, klucze dla jury na Discordzie.
- [ ] Prezentacja → oliwia.pawledzio@best.gdansk.pl
