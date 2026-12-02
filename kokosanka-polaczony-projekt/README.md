# Kokosanka — połączony widok Gdańsk na dziś

Interfejs pochodzi z pliku Jagody. Lista, szczegóły i odpowiedzi czatu korzystają z danych Pingwinki z gałęzi `main`, zatwierdzenie `6f20323`, oraz dodatkowych miejsc z `src/data/recreation.json`.

## Uruchomienie lokalne

Wymagany Node.js 22.12 lub nowszy. W katalogu projektu uruchom:

```powershell
npm.cmd ci
npm.cmd run dev
```

Wersję produkcyjną zbudujesz poleceniem `npm.cmd run build`. Vercel publikuje zawartość `dist` według dołączonej konfiguracji.

Przy pierwszym wejściu aplikacja prosi o wybór interfejsu. W widoku standardowym można go zmienić w **Dopasuj → Preferowany interfejs**, a w widoku bezwzrokowym w **Ustawienia**. Wybór, preferencje i bieżący plan są zapisywane lokalnie dla adresu aplikacji. Plan można przywołać poleceniem „Pokaż plan dnia” w czacie albo przyciskiem **Plan** w trybie bezwzrokowym.

## Dane i rozmowa

Podmień pliki `src/data/events.json` i `src/data/places.json` wersjami z katalogu `pingwinki/data` w repozytorium i przebuduj aplikację, aby odświeżyć dane. Widok pokazuje dostępność z rekordu wydarzenia i powiązanego obiektu, rozróżniając potwierdzone udogodnienia, ich brak i brak danych. Lokalne mapy szkicu obejmują wybrane obszary. Dla pozostałych miejsc przycisk „Wyznacz trasę” otwiera mapę zewnętrzną.

Czat i rozmowa głosowa w obu interfejsach korzystają z jednego backendu aplikacji i publicznego agenta ElevenLabs. Opcjonalne `VITE_ELEVENLABS_AGENT_ID` wskazuje innego publicznego agenta. W widoku standardowym dostępny jest także zapasowy mechanizm rozpoznawania mowy przeglądarki. Zapisane preferencje i aktualny plan są przekazywane w kontekście rozmowy.

Przy pytaniu o pogodę aplikacja pobiera prognozę dla Gdańska z [Open-Meteo](https://open-meteo.com/) i przekazuje dane agentowi. W razie braku aktualnej odpowiedzi z API czat zgłasza brak prognozy. Ogólne pytania o imprezy zawężają propozycje do datowanych wydarzeń muzycznych, klubowych i tanecznych.
