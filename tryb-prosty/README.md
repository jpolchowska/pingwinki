# Gdańsk na dziś — prototyp trybu prostego

## Przeglądarka

Uruchom w katalogu projektu:

```powershell
npm.cmd ci
npm.cmd run web
```

Wersja webowa działa w przeglądarce telefonu i komputera. Lokalną wersję produkcyjną można sprawdzić przez `npm.cmd run build` i `npm.cmd run preview`.

## Vercel

W Vercel zaimportuj repozytorium i jako **Root Directory** wybierz katalog zawierający ten plik i `vercel.json`. Jeśli kod aplikacji jest w katalogu głównym repozytorium, zostaw ustawienie domyślne. Konfiguracja uruchamia `npm run build` i publikuje katalog `dist`. Ścieżki `/czat` i `/wydarzenia` mają osobne strony, więc można je otworzyć bezpośrednio i odświeżyć.

Webowy czat łączy się tekstowo z agentem ElevenLabs „Gdańsk na dziś”. Zmienna `EXPO_PUBLIC_ELEVENLABS_AGENT_ID` pozwala wskazać innego publicznego agenta przed budowaniem. Klucz API do agenta z uwierzytelnianiem należy przechowywać po stronie serwera.

Lista i czat korzystają z lokalnych kopii `events.json` i `places.json` z gałęzi `main` repozytorium Pingwinki oraz z dodatkowych miejsc w `recreation.json`. W widoku „Wydarzenia” znajduje się także sekcja „Miejsca do odwiedzenia”. Czat trybu prostego podaje jedną propozycję lub krótki plan, gdy rozmówca łączy kilka aktywności. Wpisy bez terminu są widoczne na liście z oznaczeniem braku danych, ale czat nie rekomenduje ich jako wydarzeń. Aby odświeżyć dane z repozytorium, skopiuj `events.json` i `places.json` z katalogu `pingwinki/data` do `src/data` i przebuduj aplikację.

## Uruchomienie w Expo Go

Wymagania obejmują Node.js 22.13+ i Expo Go zgodne z Expo SDK 58. Przejdź do katalogu projektu i uruchom:

```powershell
npm.cmd ci
npm.cmd start
```

Otwórz projekt w Expo Go z kodu QR wyświetlonego w terminalu. Telefon i komputer powinny być w tej samej sieci. Mając uruchomiony emulator Androida, naciśnij `a` w terminalu.

## Test na telefonie

1. Wybierz „Jestem seniorem lub seniorką” albo „Chcę prostszy widok”. Powinien od razu otworzyć się czat.
2. Dotknij pola wiadomości, wpisz pytanie i naciśnij „Wyślij”. Sprawdź, czy przycisk jest dostępny przy otwartej klawiaturze oraz czy w odpowiedzi widać przykładową kartę z godziną i ceną.
3. Przejdź do „Wydarzeń”, otwórz szczegóły karty i sprawdź odnośnik do mapy. Po powrocie do czatu poprzednia rozmowa powinna pozostać widoczna.
4. Powtórz ścieżkę z większym tekstem i włączonym TalkBack lub VoiceOver.

Wersja Expo Go odpowiada przykładową kartą z lokalnych danych. Przycisk „Mów” informuje o planowanej integracji głosowej.
