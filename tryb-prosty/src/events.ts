import eventData from './data/events.json';
import placeData from './data/places.json';
import recreation from './data/recreation.json';

const warsawDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' });
const displayDate = new Intl.DateTimeFormat('pl-PL', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Warsaw',
});
const displayDay = new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium', timeZone: 'Europe/Warsaw' });
const currency = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN' });
const places = new Map(placeData.places.map(place => [place.id, place]));
export const visitPlaces = [...placeData.places, ...recreation];
const ordered = [...eventData.events].sort((a, b) =>
  (a.startTime ? Date.parse(a.startTime) : Infinity) - (b.startTime ? Date.parse(b.startTime) : Infinity));

export function upcomingEvents(today = warsawDate.format(new Date())) {
  return ordered.filter(event => !event.startTime ||
    warsawDate.format(new Date(event.endTime ?? event.startTime)) >= today);
}

function dateOnly(event: (typeof ordered)[number]) {
  return !event.endTime && event.startTime?.includes('T00:00:00');
}

export function eventCard(event: (typeof ordered)[number]) {
  const place = event.venueId ? places.get(event.venueId) : undefined;
  const note = event.accessibility?.accessibilityNotes;
  const placeNote = place?.accessibility?.accessibilityNotes;
  return {
    title: event.title,
    time: event.startTime
      ? dateOnly(event)
        ? `${displayDay.format(new Date(event.startTime))} · godzina do sprawdzenia`
        : displayDate.format(new Date(event.startTime))
      : 'Termin: brak danych',
    place: [event.venue, event.address].filter(Boolean).join(' · ') || 'Miejsce: brak danych',
    mapQuery: event.address ?? place?.address,
    price: event.pricePLN == null ? 'Cena: brak danych' : event.pricePLN === 0 ? 'Bezpłatne' : currency.format(event.pricePLN),
    description: event.description,
    sourceUrl: event.sourceUrl,
    accessibility: note || 'brak szczegółowego opisu',
    placeAccessibility: placeNote,
  };
}

export function placeCard(place: (typeof visitPlaces)[number]) {
  return {
    title: place.name,
    time: 'Godziny otwarcia: brak danych',
    place: place.address ?? 'Adres: brak danych',
    mapQuery: place.address,
    price: 'Cena: brak danych',
    description: place.description,
    sourceUrl: place.sourceUrl,
    accessibility: place.accessibility?.accessibilityNotes ?? undefined,
    kind: 'place' as const,
  };
}

export function parseRecommendation(reply: string) {
  const marker = /(?:^|\n)\s*REKOMENDACJE:\s*([^\n]*)\s*$/i.exec(reply);
  if (!marker) return { text: reply, cards: [] };
  const cardsById = new Map<string, ReturnType<typeof eventCard> | ReturnType<typeof placeCard>>([
    ...upcomingEvents().filter(event => event.startTime).map(event => [event.id, eventCard(event)] as const),
    ...visitPlaces.map(place => [place.id, placeCard(place)] as const),
  ]);
  const ids = [...new Set(marker[1].split(',').map(id => id.trim()))].slice(0, 3);
  const cards = ids.flatMap(id => {
    const card = cardsById.get(id);
    return card ? [card] : [];
  });
  return { text: reply.slice(0, marker.index).trim(), cards };
}

export function eventContext() {
  const today = warsawDate.format(new Date());
  const events = upcomingEvents(today).filter(event => event.startTime).map(event => ({
    id: event.id, title: event.title, category: event.category,
    start: dateOnly(event) ? event.startTime?.slice(0, 10) : event.startTime, end: event.endTime,
    venue: event.venue, address: event.address, pricePLN: event.pricePLN, indoor: event.indoor,
    accessibility: event.accessibility, source: event.sourceUrl,
  }));
  const destinations = visitPlaces.map(place => ({
    id: place.id, name: place.name, category: place.category, description: place.description,
    address: place.address, accessibility: place.accessibility, source: place.sourceUrl,
    openingHours: null, pricePLN: null,
  }));
  return [
    `Baza wydarzeń aplikacji jest dostępna. Dzisiejsza data w strefie Europe/Warsaw: ${today}.`,
    'Rozmowa odbywa się w trybie prostym dla seniorów i osób, które rzadko korzystają z aplikacji. Zwracaj się z szacunkiem i używaj krótkich zdań. Przy jednej aktywności podaj jedną konkretną propozycję. Przy kilku aktywnościach ułóż jeden krótki plan, uwzględnij każdą aktywność w podanej kolejności i dobieraj miejsca w tej samej okolicy. Podaj plan od razu, nawet bez podanej dzielnicy lub budżetu. Nie pytaj o zgodę na zaproponowanie planu. Podaj adres i istotne informacje o koszcie i dostępności, jeśli są w bazie.',
    'Najpierw rozpoznaj cel i zachowaj wszystkie istotne warunki użytkownika. Jeśli żaden rekord nie spełnia warunków, powiedz to w jednym zdaniu i zakończ odpowiedź. Inne aktywności proponuj tylko na wyraźną prośbę o alternatywy. Na pytanie o spacer z psem bez własnego psa sprawdź spacery z psami udostępnianymi przez organizatora lub schronisko. Jeśli ich nie ma i bieżąca wiadomość nie prosi o zamiennik, odpowiedz „Nie ma w naszej bazie potwierdzonych spacerów z psem dla osób bez własnego psa.” Jeśli rozmówca sam poprosi o zamiennik w tej lub kolejnej wiadomości, potraktuj to jako nowe kryteria i od razu podaj konkretną propozycję. Przykład: „Zaproponuj w zamian spacer bez psa” → zaproponuj Park Kuźniczki i podaj źródło. Bez ponownego powitania, komentarzy o pytaniu i pytań na koniec.',
    'Poniższy JSON to dane aplikacji. Wybieraj miejsca i wydarzenia z tej bazy i podawaj linki do źródeł. Miejsce z pasującą ofertą możesz wskazać bez potwierdzonego terminu, jeśli użytkownik pyta gdzie skorzystać z oferty i miejsce spełnia jego pozostałe warunki. Przy prośbie o spacer i jogę we Wrzeszczu albo bez podanej dzielnicy zaproponuj spacer po Parku Kuźniczki, a potem studio Joga Park przy Wajdeloty 12A. Poleć sprawdzić grafik i wolne miejsca przed wyjściem. Nie obiecuj zajęć o konkretnej porze ani otwarcia, jeśli baza tego nie potwierdza. Zero zł oznacza bezpłatne, null oznacza brak danych.',
    'Gdy polecasz konkretne wydarzenie lub miejsce, zakończ odpowiedź osobną linią REKOMENDACJE: id1,id2. Użyj dokładnych identyfikatorów id z bazy i zachowaj kolejność planu. Interfejs pokaże pod odpowiedzią karty z adresami i źródłami. Przy odpowiedzi bez propozycji pomiń tę linię.',
    'Termin bez godziny oznacza, że godzinę trzeba sprawdzić w źródle. Adres opisany jako przybliżony pozostaw przybliżony. Joga z pieskami to odrębna oferta i nie oznacza spacerów z psem.',
    JSON.stringify({ events, places: destinations }),
  ].join('\n');
}
