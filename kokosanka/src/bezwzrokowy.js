import { askAgent, records, resetAgent, today } from './backend.js';
import { connectLiveVoice } from './bezwzrokowy-na-zywo.js';
import eventData from './data/events.json';

const get = id => document.getElementById(id);
const conversation = get('conversation');
const command = get('command');
const textEntry = get('text-entry');
const replay = get('live-replay');
const player = get('live-audio');
const mode = get('mode');
const modeKey = 'gdansk-app-mode';
const indoorById = new Map(eventData.events.map(event => [event.id, event.indoor === true]));
const decoder = document.createElement('textarea');
const liveCommands = {
  read: 'Odczytaj mój aktualny plan dnia. Jeżeli nie ma planu w tej rozmowie, zaproponuj krótki plan na dziś w Gdańsku.',
  change: 'Zapytaj mnie krótko, co chcę zmienić w obecnym planie dnia. Poczekaj na moje polecenie przed zmianą.',
  alternative: 'Zaproponuj Plan B pod dachem. Zachowaj termin, budżet i potrzeby z rozmowy. Wybierz inne wydarzenia niż w planie.',
};

let live;
let audio;
let lastRecording;
let replayUrl;
let replaying = false;
let textGeneration = 0;
let textBusy = false;

function status(message) {
  get('status').textContent = message;
}

function present(title, text, announce = false) {
  get('answer').hidden = false;
  get('answer-title').textContent = title;
  get('answer-text').textContent = text;
  get('answer-announcement').textContent = announce ? text : '';
}

function readable(value) {
  decoder.innerHTML = value;
  return decoder.value;
}

function sharedPreferences() {
  let settings;
  try { settings = JSON.parse(localStorage.getItem('gdansk-app')); } catch { /* Użyj wartości domyślnych. */ }
  return {
    simple: false,
    free: settings?.free === true,
    until: typeof settings?.until === 'string' ? settings.until : 'late',
    needs: Array.isArray(settings?.needs) ? settings.needs : [],
  };
}

function liveContext() {
  const events = records.filter(record => record.kind === 'event' && record.date).map(record => ({
    title: readable(record.title),
    date: record.date,
    start: record.start || null,
    place: readable(record.place),
    price: record.priceText,
    indoor: indoorById.get(record.id),
    accessibility: Object.values(record.access ?? {}).map(([label, details]) => [label, readable(details)]),
    source: record.sources?.[0]?.[1],
  }));
  return [
    'Jesteś Kokosanką w aplikacji Gdańsk na dziś. Mów naturalnie po polsku, spokojnie i krótkimi zdaniami. Zwracaj się bezpośrednio do rozmówcy. Odczytuj datę, godzinę, adres i cenę. Unikaj technicznych etykiet, odsyłania do ekranu i czytania adresów URL. Polecaj wyłącznie wydarzenia z poniższych danych, nie zgaduj. Plan B pod dachem może zawierać tylko pozycje z indoor=true. Przy brakach powiedz „brak danych”.',
    JSON.stringify({ today, preferences: sharedPreferences(), events }),
  ].join('\n');
}

function prepareSignal() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  try {
    audio ??= new Audio();
    void audio.resume().catch(() => {});
  } catch {
    // Komunikat czytnika pozostaje dostępny.
  }
}

function signal(frequency) {
  if (audio?.state !== 'running') return;
  const sound = audio.createOscillator();
  const volume = audio.createGain();
  const time = audio.currentTime;
  sound.frequency.value = frequency;
  volume.gain.setValueAtTime(.12, time);
  volume.gain.exponentialRampToValueAtTime(.001, time + .12);
  sound.connect(volume).connect(audio.destination);
  sound.start(time);
  sound.stop(time + .12);
}

function stopReplay() {
  if (!replaying) return;
  replaying = false;
  player.pause();
  live?.connection.pause(false);
  replay.textContent = 'Odtwórz ostatnią wypowiedź ElevenLabs';
}

function stopLive() {
  stopReplay();
  const previous = live;
  live = undefined;
  clearTimeout(previous?.timer);
  previous?.connection?.stop();
  conversation.textContent = 'Rozpocznij rozmowę z ElevenLabs';
}

function offerText(message) {
  textEntry.open = true;
  status(message);
}

async function textReply(prompt) {
  if (textBusy) return;
  const current = ++textGeneration;
  textBusy = true;
  status('Kokosanka przygotowuje odpowiedź tekstową.');
  try {
    const answer = await askAgent(prompt, sharedPreferences());
    if (textGeneration !== current) return;
    status('Odpowiedź tekstowa jest gotowa.');
    present('Odpowiedź Kokosanki', answer.text || 'Brak odpowiedzi. Spróbuj ponownie.', true);
  } catch {
    if (textGeneration === current) status('Nie udało się uzyskać odpowiedzi. Spróbuj ponownie.');
  } finally {
    if (textGeneration === current) textBusy = false;
  }
}

function failLive(current, message) {
  if (live !== current) return;
  const pending = current.pending;
  stopLive();
  offerText(message);
  if (pending) void textReply(pending);
}

function startLive(pending = '') {
  if (!navigator.mediaDevices?.getUserMedia) {
    offerText('Przeglądarka nie udostępnia mikrofonu tej stronie. Możesz wpisać polecenie.');
    if (pending) void textReply(pending);
    return;
  }
  if (textBusy) {
    textGeneration++;
    textBusy = false;
    resetAgent();
  }
  stopReplay();
  prepareSignal();
  const current = { pending, ready: false };
  live = current;
  conversation.textContent = 'Zakończ rozmowę';
  status('Łączę się z głosem ElevenLabs.');
  current.timer = setTimeout(() => failLive(current, 'ElevenLabs nie połączył się na czas. Spróbuj ponownie albo wpisz polecenie.'), 16000);
  current.connection = connectLiveVoice({
    context: liveContext(),
    onReady: () => {
      if (live !== current) return;
      clearTimeout(current.timer);
      current.ready = true;
      if (replaying) current.connection.pause(true);
      signal(660);
      if (current.pending) {
        const request = current.pending;
        current.pending = '';
        send(request);
      } else {
        status('Połączono. Poczekaj na powitanie ElevenLabs, a potem powiedz polecenie.');
      }
    },
    onStatus: message => { if (live === current && !replaying) status(message); },
    onMessage: (role, message) => {
      if (live !== current || !/[\p{L}\p{N}]/u.test(message)) return;
      if (role === 'user') {
        const heard = get('transcript');
        heard.textContent = 'Usłyszane polecenie: ' + message;
        heard.hidden = false;
        if (/^(zakończ|zakończ rozmowę|koniec rozmowy|stop)[.! ]*$/i.test(message)) {
          stopLive();
          signal(330);
          status('Rozmowa zakończona.');
        }
      } else {
        present('Odpowiedź Kokosanki', message);
      }
    },
    onRecording: recording => {
      if (live !== current) return;
      lastRecording = recording;
      replay.hidden = false;
    },
    onError: message => failLive(current, message),
  });
}

function send(prompt) {
  if (!live) {
    startLive(prompt);
    return;
  }
  if (!live.ready) {
    live.pending = prompt;
    status('Łączę się z ElevenLabs. Polecenie zostanie wysłane po połączeniu.');
    return;
  }
  stopReplay();
  try {
    live.connection.send(prompt);
    status('Kokosanka przygotowuje odpowiedź głosową.');
  } catch {
    stopLive();
    void textReply(prompt);
  }
}

conversation.addEventListener('click', () => {
  if (live) {
    stopLive();
    signal(330);
    status('Rozmowa zakończona.');
  } else {
    startLive();
  }
});

for (const [id, prompt] of Object.entries(liveCommands)) {
  get(id).addEventListener('click', () => send(prompt));
}
get('command-form').addEventListener('submit', event => {
  event.preventDefault();
  const words = command.value.trim();
  if (words && !textBusy) {
    command.value = '';
    send(words);
  }
});

replay.addEventListener('click', () => {
  if (replaying) {
    stopReplay();
    status('Odtwarzanie zatrzymane.');
    return;
  }
  if (!lastRecording) return;
  if (replayUrl) URL.revokeObjectURL(replayUrl);
  replayUrl = URL.createObjectURL(lastRecording);
  player.src = replayUrl;
  live?.connection.pause(true);
  replaying = true;
  replay.textContent = 'Zatrzymaj odtwarzanie';
  void player.play().then(() => {
    if (replaying) status('Odtwarzam nagranie ElevenLabs.');
  }).catch(() => {
    if (!replaying) return;
    stopReplay();
    status('Przeglądarka nie mogła odtworzyć nagrania ElevenLabs.');
  });
});
player.addEventListener('ended', () => {
  stopReplay();
  status('Nagranie ElevenLabs odtworzone.');
});

try {
  mode.value = localStorage.getItem(modeKey) === 'standardowy' ? 'standardowy' : 'bezwzrokowy';
} catch { mode.value = 'bezwzrokowy'; }
get('settings').addEventListener('submit', event => {
  event.preventDefault();
  try {
    localStorage.setItem(modeKey, mode.value);
    get('settings-status').textContent = 'Zapisano tryb na tym urządzeniu.';
  } catch {
    get('settings-status').textContent = 'Przeglądarka zablokowała zapis. Preferencja nie została zapisana.';
  }
});
window.addEventListener('pagehide', () => {
  stopLive();
  if (replayUrl) URL.revokeObjectURL(replayUrl);
  resetAgent();
});
