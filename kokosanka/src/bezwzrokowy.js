import { askAgent, records, resetAgent, today } from './backend.js';
import { connectLiveVoice } from './bezwzrokowy-na-zywo.js';
import { modeKey, savedMode } from './tryb.js';
import { kokosankaIdentity } from './tozsamosc-kokosanki.js';
import eventData from './data/events.json';
import placeData from './data/places.json';
import recreation from './data/recreation.json';

const get = id => document.getElementById(id);
const conversation = get('conversation');
const command = get('command');
const commandSubmit = get('command-submit');
const textEntry = get('text-entry');
const replay = get('live-replay');
const player = get('live-audio');
const mode = get('mode');
const catalogById = new Map([...eventData.events, ...placeData.places, ...recreation].map(item => [item.id, item]));
const decoder = document.createElement('textarea');
const openingMessage = /^(?:Dzień dobry! Jestem asystentem Gdańsk na dziś\.|Cześć! Pomogę Ci znaleźć coś ciekawego)/i;
const progressMessage = /^(?:już sprawdzam|sprawdzam|chwileczkę|chwila|moment)[.!…\s]*$/i;
const liveCommands = {
  read: 'Odczytaj mój aktualny plan. Jeśli jeszcze go nie ma, zaproponuj plan na podstawie ustaleń z rozmowy. Jeśli brakuje terminu lub informacji o dostępnym czasie, dopytaj.',
  change: 'Zapytaj mnie krótko, co chcę zmienić w obecnym planie. Poczekaj na moje polecenie przed zmianą.',
  alternative: 'Zaproponuj Plan B pod dachem. Zachowaj termin, budżet i potrzeby z rozmowy. Wybierz inne wydarzenia niż w planie.',
};

let live;
let audio;
let lastRecording;
let replayUrl;
let replaying = false;
let textGeneration = 0;
let textBusy = false;

function status(message, kind = 'polite') {
  const normal = get('status');
  const voice = get('voice-state');
  const alert = get('voice-error');
  const update = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  update(normal, kind === 'polite' ? message : '');
  update(voice, kind === 'polite' ? '' : message);
  if (kind === 'error') {
    voice.setAttribute('aria-hidden', 'true');
    // Kolejna taka sama awaria też wymaga ogłoszenia.
    alert.replaceChildren(document.createTextNode(message));
  } else {
    voice.removeAttribute('aria-hidden');
  }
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
  const events = [];
  const places = [];
  for (const record of records) {
    const item = catalogById.get(record.id);
    const details = {
      id: record.id,
      category: item?.category,
      address: readable(record.place),
      indoor: item?.indoor ?? null,
      accessibility: Object.values(record.access ?? {}).map(([label, description]) => [label, readable(description)]),
      source: item?.sourceUrl,
    };
    if (record.kind === 'event') {
      events.push({
        ...details,
        title: readable(record.title),
        date: record.date ?? null,
        start: record.start || null,
        price: record.priceText,
        ...(!record.date && item?.description ? { description: item.description } : {}),
      });
    } else if (record.kind === 'place') {
      places.push({ ...details, name: readable(record.title), description: item?.description });
    }
  }
  return [
    kokosankaIdentity,
    'Nazwa aplikacji to Kokosanka. Pomagasz planować czas w Gdańsku. Mów naturalnie, spokojnie i krótkimi zdaniami. Zwracaj się bezpośrednio do rozmówcy. Odczytuj datę, godzinę, adres i cenę. Unikaj technicznych etykiet, odsyłania do ekranu i czytania adresów URL. Korzystaj wyłącznie z poniższych danych o wydarzeniach i miejscach. Wydarzenia z date=null traktuj jako informacje bez potwierdzonego terminu. Plan B pod dachem może zawierać tylko pozycje z indoor=true. W razie braku danych powiedz to w języku rozmówcy.',
    JSON.stringify({ today, preferences: sharedPreferences(), events, places }),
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

function updateShortcuts() {
  for (const id of Object.keys(liveCommands)) {
    get(id).setAttribute('aria-disabled', String(Boolean(live?.pending)));
  }
}

function stopLive() {
  stopReplay();
  const previous = live;
  live = undefined;
  clearTimeout(previous?.timer);
  previous?.connection?.stop();
  conversation.textContent = 'Rozpocznij rozmowę z ElevenLabs';
  updateShortcuts();
}

function offerText(message, trigger) {
  textEntry.open = true;
  status(message, 'error');
  if (trigger && document.activeElement === trigger) textEntry.querySelector('summary').focus();
}

function setTextBusy(busy) {
  textBusy = busy;
  commandSubmit.textContent = busy ? 'Anuluj polecenie' : 'Wyślij polecenie';
  commandSubmit.formNoValidate = busy;
}

function cancelText() {
  if (!textBusy) return false;
  textGeneration++;
  setTextBusy(false);
  resetAgent();
  return true;
}

async function textReply(prompt) {
  if (textBusy) return;
  const current = ++textGeneration;
  setTextBusy(true);
  status('Kokosanka przygotowuje odpowiedź tekstową.');
  try {
    const answer = await askAgent(prompt, sharedPreferences());
    if (textGeneration !== current) return;
    status('Odpowiedź tekstowa jest gotowa.', 'quiet');
    present('Odpowiedź Kokosanki', answer.text || 'Brak odpowiedzi. Spróbuj ponownie.', true);
  } catch {
    if (textGeneration === current) status('Nie udało się uzyskać odpowiedzi. Spróbuj ponownie.', 'error');
  } finally {
    if (textGeneration === current) setTextBusy(false);
  }
}

function failLive(current, message) {
  if (live !== current) return;
  const prompt = current.pending?.prompt;
  stopLive();
  offerText(message, current.trigger);
  if (prompt) void textReply(prompt);
}

function startLive(prompt, trigger = conversation) {
  get('voice-error').textContent = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    offerText('Przeglądarka nie udostępnia mikrofonu tej stronie. Możesz wpisać polecenie.', trigger);
    if (prompt) void textReply(prompt);
    return;
  }
  cancelText();
  stopReplay();
  prepareSignal();
  const current = { pending: prompt ? { prompt, sent: false } : null, ready: false, trigger };
  live = current;
  updateShortcuts();
  conversation.textContent = 'Zakończ rozmowę';
  status('Łączę się z głosem ElevenLabs.');
  current.timer = setTimeout(() => failLive(current, 'ElevenLabs nie połączył się na czas. Spróbuj ponownie albo wpisz polecenie.'), 16000);
  current.connection = connectLiveVoice({
    context: liveContext(),
    greet: !prompt,
    onReady: () => {
      if (live !== current) return;
      clearTimeout(current.timer);
      current.ready = true;
      if (replaying) current.connection.pause(true);
      signal(660);
      if (current.pending) {
        sendPending(current);
      } else {
        status('Połączono. Mikrofon włączony. Kokosanka słucha.');
      }
    },
    onStatus: (message, phase) => {
      if (live !== current || replaying) return;
      if (phase === 'listening' && current.newAnswer) {
        current.newAnswer = false;
        status('Odpowiedź dostępna w sekcji Odpowiedź Kokosanki. Mikrofon włączony.');
      } else {
        status(message, phase === 'speaking' || phase === 'greeting' ? 'quiet' : 'polite');
      }
    },
    onMessage: (role, message, eventId) => {
      if (live !== current || !/[\p{L}\p{N}]/u.test(message)) return;
      if (role === 'user') {
        const heard = get('transcript');
        heard.textContent = 'Usłyszane polecenie: ' + message;
        heard.hidden = false;
        if (/^(zakończ|zakończ rozmowę|koniec rozmowy|stop)[.! ]*$/i.test(message)) {
          stopLive();
          signal(330);
          status('Rozmowa zakończona. Mikrofon wyłączony.');
        }
      } else {
        const substantive = !openingMessage.test(message) && !progressMessage.test(message);
        if (current.pending?.sent && eventId > current.pending.afterEventId && substantive) {
          clearTimeout(current.timer);
          current.pending = null;
          updateShortcuts();
        }
        present('Odpowiedź Kokosanki', message);
        if (substantive) current.newAnswer = true;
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

function sendPending(current) {
  const request = current.pending;
  request.sent = true;
  request.afterEventId = current.connection.latestEventId;
  stopReplay();
  status('Kokosanka przygotowuje odpowiedź głosową.');
  current.timer = setTimeout(() => failLive(current, 'ElevenLabs nie odpowiedział na czas.'), 30000);
  try {
    current.connection.send(request.prompt);
  } catch {
    failLive(current, 'Nie udało się wysłać polecenia głosowego.');
  }
}

function send(prompt, trigger) {
  if (!live) {
    startLive(prompt, trigger);
    return;
  }
  if (live.pending) {
    status('Poczekaj na odpowiedź na poprzednie polecenie.');
    return;
  }
  live.pending = { prompt, sent: false };
  updateShortcuts();
  live.trigger = trigger;
  if (!live.ready) {
    status('Łączę się z ElevenLabs. Polecenie zostanie wysłane po połączeniu.');
    return;
  }
  sendPending(live);
}

conversation.addEventListener('click', () => {
  if (live) {
    stopLive();
    signal(330);
    status('Rozmowa zakończona. Mikrofon wyłączony.');
  } else {
    startLive();
  }
});

for (const [id, prompt] of Object.entries(liveCommands)) {
  get(id).addEventListener('click', event => send(prompt, event.currentTarget));
}
get('command-form').addEventListener('submit', event => {
  event.preventDefault();
  if (cancelText()) {
    status('Polecenie anulowane.');
    return;
  }
  const words = command.value.trim();
  if (words && !textBusy) {
    command.value = '';
    get('voice-error').textContent = '';
    stopLive();
    void textReply(words);
  }
});

replay.addEventListener('click', () => {
  if (replaying) {
    stopReplay();
    status(live?.ready ? 'Odtwarzanie zatrzymane. Mikrofon włączony.' : 'Odtwarzanie zatrzymane.');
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
    if (replaying) status('Odtwarzam nagranie ElevenLabs. Mikrofon jest wstrzymany.', 'quiet');
  }).catch(() => {
    if (!replaying) return;
    stopReplay();
    status('Przeglądarka nie mogła odtworzyć nagrania ElevenLabs.', 'error');
  });
});
player.addEventListener('ended', () => {
  stopReplay();
  status(live?.ready ? 'Nagranie ElevenLabs odtworzone. Mikrofon włączony.' : 'Nagranie ElevenLabs odtworzone.');
});

mode.value = savedMode() ?? 'bezwzrokowy';
get('settings').addEventListener('submit', event => {
  event.preventDefault();
  try {
    localStorage.setItem(modeKey, mode.value);
    get('settings-status').textContent = 'Zapisano tryb na tym urządzeniu.';
  } catch {
    status('Przeglądarka zablokowała zapis. Preferencja nie została zapisana.', 'error');
  }
});
window.addEventListener('pagehide', () => {
  stopLive();
  if (replayUrl) URL.revokeObjectURL(replayUrl);
  if (!cancelText()) resetAgent();
});
