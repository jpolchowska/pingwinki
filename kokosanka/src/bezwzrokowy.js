import { askAgent, records, resetAgent, today } from './backend.js';
import { ElevenLabsRecognition } from './bezwzrokowy-dyktowanie.js';
import { connectLiveVoice } from './bezwzrokowy-na-zywo.js';
import eventData from './data/events.json';

const get = id => document.getElementById(id);
const conversation = get('conversation');
const listenButton = get('listen');
const command = get('command');
const textEntry = get('text-entry');
const liveButton = get('live-conversation');
const liveReplay = get('live-replay');
const liveAudio = get('live-audio');
const mode = get('mode');
const recognitionClass = window.SpeechRecognition || window.webkitSpeechRecognition;
const canUseAgentAudio = Boolean(navigator.mediaDevices?.getUserMedia);
const canListen = Boolean(recognitionClass || canUseAgentAudio);
const modeKey = 'gdansk-app-mode';
const recordsById = new Map(records.map(record => [record.id, record]));
const decoder = document.createElement('textarea');
const speakOnly = 'Odpowiedz krótko po polsku, pełnymi zdaniami. Podaj wszystkie potrzebne informacje słownie. Bez odsyłania do ekranu lub mapy. Przy każdej propozycji użyj wydarzeń z terminem. Ostatni wiersz odpowiedzi ma format REKOMENDACJE: id1,id2. Wpisz dokładne ID wydarzeń z bazy.';

let active = false;
let busy = false;
let generation = 0;
let recognition;
let listeningTimer;
let playbackTimer;
let playback = 0;
let audio;
let live;
let liveRecording;
let nextIntent;
let plan;
let previousRequest = '';

function status(message) {
  get('status').textContent = message;
}

function updateControls() {
  conversation.textContent = active ? 'Zakończ rozmowę' : 'Rozpocznij rozmowę';
  listenButton.hidden = !active;
  listenButton.setAttribute('aria-disabled', String(Boolean(recognition) || busy));
  for (const id of ['read', 'change', 'alternative']) {
    get(id).setAttribute('aria-disabled', String(busy));
  }
}

function prepareAudio() {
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

function stopListening() {
  clearTimeout(listeningTimer);
  const previous = recognition;
  recognition = undefined;
  previous?.abort();
  updateControls();
}

function cancelSpeech() {
  playback++;
  clearTimeout(playbackTimer);
  window.speechSynthesis?.cancel();
}

function stopConversation() {
  generation++;
  active = false;
  busy = false;
  nextIntent = undefined;
  stopListening();
  cancelSpeech();
  resetAgent();
  signal(330);
  status('Rozmowa zakończona.');
}

function stopLive() {
  const previous = live;
  live = undefined;
  clearTimeout(previous?.timer);
  previous?.disconnect();
  liveButton.textContent = 'Rozmowa na żywo z ElevenLabs';
  liveAudio.pause();
}

function liveContext() {
  const indoorById = new Map(eventData.events.map(event => [event.id, event.indoor === true]));
  const events = records.filter(record => record.kind === 'event' && record.date).map(record => ({
    title: readable(record.title),
    date: record.date,
    start: record.start || null,
    place: readable(record.place),
    price: record.priceText,
    indoor: indoorById.get(record.id),
    accessibility: Object.values(record.access).map(([label, details]) => [label, readable(details)]),
    source: record.sources[0]?.[1],
  }));
  return [
    'Jesteś w aplikacji Gdańsk na dziś. Odpowiadaj krótko po polsku, odczytuj godzinę, adres i cenę. Dane wydarzeń są poniżej. Polecaj wyłącznie potwierdzone pozycje z tych danych. Plan B pod dachem może zawierać tylko pozycje z indoor=true. Przy brakach powiedz „brak danych”.',
    JSON.stringify({ today, preferences: sharedPreferences(), events }),
  ].join('\n');
}

function startLive() {
  if (!canUseAgentAudio) {
    offerText('Przeglądarka nie udostępnia mikrofonu tej stronie. Możesz wpisać polecenie.');
    return;
  }
  if (active || busy) stopConversation();
  cancelSpeech();
  liveAudio.pause();
  prepareAudio();
  const current = {};
  live = current;
  liveButton.textContent = 'Zakończ rozmowę na żywo';
  status('Łączę się z głosem ElevenLabs.');
  current.timer = setTimeout(() => {
    if (live !== current) return;
    stopLive();
    offerText('ElevenLabs nie połączył się na czas. Spróbuj ponownie albo wpisz polecenie.');
  }, 16000);
  current.disconnect = connectLiveVoice({
    context: liveContext(),
    onReady: () => {
      if (live !== current) return;
      clearTimeout(current.timer);
      status('Połączono. Poczekaj na powitanie ElevenLabs, a potem powiedz polecenie.');
    },
    onStatus: message => { if (live === current) status(message); },
    onMessage: (role, message) => {
      if (live !== current || !/[\p{L}\p{N}]/u.test(message)) return;
      if (role === 'user') {
        const heard = get('transcript');
        heard.textContent = 'Usłyszane polecenie: ' + message;
        heard.hidden = false;
      } else {
        get('answer').hidden = false;
        get('answer-title').textContent = 'Rozmowa na żywo z ElevenLabs';
        get('answer-text').textContent = message;
      }
    },
    onRecording: recording => {
      if (live !== current) return;
      if (liveRecording) URL.revokeObjectURL(liveRecording);
      liveRecording = URL.createObjectURL(recording);
      liveAudio.src = liveRecording;
      liveReplay.hidden = false;
    },
    onError: message => {
      if (live !== current) return;
      stopLive();
      offerText(message);
    },
  });
}

function offerText(message) {
  textEntry.open = true;
  status(message);
}

function startListening({ first = false, change = false, agentAudio = canUseAgentAudio } = {}) {
  if (busy) return;
  if (!canListen) {
    offerText('Rozpoznawanie mowy jest niedostępne w tej przeglądarce. Możesz wpisać polecenie.');
    return;
  }
  if (recognition) return;
  prepareAudio();
  cancelSpeech();
  const input = agentAudio ? new ElevenLabsRecognition() : new recognitionClass();
  let transcript = '';
  recognition = input;
  input.lang = 'pl-PL';
  input.onstart = () => {
    if (recognition !== input) return;
    if (first) signal(660);
    status(change ? 'Powiedz, co chcesz zmienić w planie.' : 'Mikrofon gotowy. Słucham.');
    clearTimeout(listeningTimer);
    listeningTimer = setTimeout(() => finish('no-speech'), 18000);
  };
  input.onresult = event => {
    if (recognition !== input) return;
    transcript = Array.from(event.results)
      .filter(result => result.isFinal)
      .map(result => result[0].transcript).join(' ').trim();
    if (/[\p{L}\p{N}]/u.test(transcript)) finish();
  };
  input.onerror = event => finish(event.error);
  input.onend = () => finish();
  function finish(failure) {
    if (recognition !== input) return;
    stopListening();
    if (/[\p{L}\p{N}]/u.test(transcript)) {
      const heard = get('transcript');
      heard.textContent = 'Usłyszane polecenie: ' + transcript;
      heard.hidden = false;
      void respond(transcript);
      return;
    }
    if (failure === 'agent-unavailable' && agentAudio && recognitionClass && !navigator.brave) {
      startListening({ first, change, agentAudio: false });
      return;
    }
    if (failure && !['no-speech', 'aborted'].includes(failure)) {
      active = false;
      nextIntent = undefined;
      resetAgent();
      updateControls();
      const messages = {
        'not-allowed': 'Brak dostępu do mikrofonu. Sprawdź zgodę w przeglądarce lub wpisz polecenie.',
        'audio-capture': 'Nie udało się użyć mikrofonu. Sprawdź wybrane urządzenie lub wpisz polecenie.',
        'agent-unavailable': 'Nie udało się połączyć z rozpoznawaniem mowy ElevenLabs. Spróbuj ponownie lub wpisz polecenie.',
      };
      offerText(messages[failure] ?? 'Rozpoznawanie mowy jest niedostępne. Możesz wpisać polecenie.');
    } else {
      offerText('Nie rozpoznałam polecenia. Włącz mikrofon ponownie albo wpisz polecenie.');
    }
  }
  try {
    status(agentAudio ? 'Łączę mikrofon z ElevenLabs.' : 'Włączam mikrofon przeglądarki.');
    listeningTimer = setTimeout(() => finish('agent-unavailable'), 16000);
    input.start();
    updateControls();
  } catch {
    finish('audio-capture');
  }
}

function beginConversation(options = {}) {
  active = canListen;
  updateControls();
  startListening({ ...options, first: true });
}

function present(title, text, { resume = false, spoken = true } = {}) {
  get('answer').hidden = false;
  get('answer-title').textContent = title;
  get('answer-text').textContent = text;
  const announcement = get('answer-announcement');
  announcement.textContent = '';
  cancelSpeech();
  const current = playback;
  const finish = failed => {
    if (current !== playback) return;
    cancelSpeech();
    if (failed || !spoken) {
      announcement.textContent = text;
      if (failed && spoken) status('Odpowiedź jest gotowa. Głos nie uruchomił się. Możesz użyć czytnika ekranu.');
      else if (active) status('Wybierz „Włącz mikrofon ponownie”, aby mówić dalej.');
    } else if (active && resume) {
      startListening();
    }
  };
  if (spoken && window.speechSynthesis && window.SpeechSynthesisUtterance) {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'pl-PL';
    const voices = window.speechSynthesis.getVoices?.() ?? [];
    const polish = voices.find(voice => voice.localService && /^pl(?:-|$)/i.test(voice.lang))
      ?? voices.find(voice => /^pl(?:-|$)/i.test(voice.lang));
    if (polish) utterance.voice = polish;
    utterance.onstart = () => {
      if (current !== playback) return;
      status('Odtwarzam odpowiedź.');
      clearTimeout(playbackTimer);
      playbackTimer = setTimeout(() => finish(true), Math.max(10000, text.length * 130));
    };
    utterance.onend = () => finish(false);
    utterance.onerror = event => {
      if (!['canceled', 'interrupted'].includes(event.error)) finish(true);
    };
    playbackTimer = setTimeout(() => finish(true), 2500);
    try { window.speechSynthesis.speak(utterance); } catch { finish(true); }
  } else {
    finish(true);
  }
}

function readable(value) {
  decoder.innerHTML = value;
  return decoder.value;
}

function planText(entries) {
  return entries.map((entry, index) => {
    const time = entry.dayLabel
      ? [entry.dayLabel, entry.start ? 'godzina ' + entry.start : 'godzina: brak danych'].join(', ')
      : 'Termin: brak danych';
    return [`${index + 1}. ${readable(entry.title)}`, time, readable(entry.place), entry.priceText].join('. ') + '.';
  }).join('\n');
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

async function respond(words, { intent = nextIntent, spoken = true } = {}) {
  if (busy) return;
  stopLive();
  const lowered = words.toLocaleLowerCase('pl-PL');
  if (/^(zakończ|zakończ rozmowę|koniec rozmowy|stop)[.! ]*$/.test(lowered)) {
    stopConversation();
    return;
  }
  nextIntent = undefined;
  stopListening();
  cancelSpeech();
  const action = intent ?? (/plan b|pod dachem zamiast/.test(lowered) ? 'alternative' :
    /odsłuchaj|odczytaj.*plan|powtórz.*plan|przeczytaj.*plan/.test(lowered) ? 'read' :
    /zmień|zamień|coś bliżej|bez wieczoru/.test(lowered) ? 'change' :
    plan && !/plan|zaplanuj/.test(lowered) ? 'question' : 'plan');
  if (action === 'read' && plan) {
    status('Plan gotowy.');
    present('Plan dnia', plan.text, { resume: spoken, spoken });
    return;
  }
  if (action === 'change' && !words) {
    nextIntent = 'change';
    if (canListen) {
      if (active) startListening({ change: true });
      else beginConversation({ change: true });
    } else {
      offerText('Wpisz, co chcesz zmienić w planie.');
      command.focus();
    }
    return;
  }
  const task = {
    alternative: 'Zaproponuj Plan B pod dachem. Zachowaj termin, budżet i potrzeby. Wybierz inne wydarzenia niż w planie.',
    change: 'Zmień plan zgodnie z poleceniem i zachowaj ograniczenia, których użytkownik nie zmienia.',
    read: 'Zaproponuj krótki plan dnia na dziś w Gdańsku.',
    plan: 'Zaproponuj krótki plan dnia na podstawie polecenia.',
    question: 'Odpowiedz na pytanie.',
  }[action];
  const prompt = [
    task, words, speakOnly,
    ['alternative', 'change'].includes(action) && previousRequest ? 'Wcześniejsza prośba: ' + previousRequest : '',
    ['alternative', 'change'].includes(action) && plan ? 'Wydarzenia w obecnym planie: ' + plan.ids.join(', ') : '',
  ].filter(Boolean).join('\n');
  const current = ++generation;
  busy = true;
  updateControls();
  status('Kokosanka przygotowuje odpowiedź.');
  const reminder = setTimeout(() => {
    if (current === generation) status('Polecenie dotarło. Nadal czekam na odpowiedź Kokosanki.');
  }, 6500);
  let answer;
  try {
    answer = await askAgent(prompt, sharedPreferences());
  } catch {
    answer = { text: 'Nie udało się uzyskać odpowiedzi. Spróbuj ponownie.' };
  } finally {
    clearTimeout(reminder);
  }
  if (current !== generation) return;
  busy = false;
  updateControls();
  const entries = (answer.ids ?? []).map(id => recordsById.get(id))
    .filter(entry => entry?.kind === 'event' && entry.date && (action !== 'alternative' || !plan?.ids.includes(entry.id)))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
  let text = answer.text || 'Brak odpowiedzi. Spróbuj ponownie.';
  let title = 'Odpowiedź Kokosanki';
  if (action !== 'question' && entries.length) {
    text = planText(entries);
    title = action === 'alternative' ? 'Plan B' : 'Plan dnia';
    if (action === 'change') text = 'Plan został zmieniony.\n' + text;
    if (action !== 'alternative') {
      plan = { ids: entries.map(entry => entry.id), text: planText(entries) };
      previousRequest = [words, action === 'change' && previousRequest].filter(Boolean).join('\n').slice(0, 500)
        || 'Termin: ' + entries[0].date;
    }
  } else if (action === 'alternative') {
    title = 'Plan B';
    text = 'Nie udało się znaleźć innego potwierdzonego wydarzenia pod dachem.';
  } else if (action !== 'question') {
    text = 'Nie udało się ułożyć planu z potwierdzonych wydarzeń. Podaj inny termin albo zmień warunki.';
  }
  status('Odpowiedź gotowa.');
  present(title, text, { resume: spoken, spoken });
}

conversation.addEventListener('click', () => {
  stopLive();
  if (active) stopConversation();
  else beginConversation();
});
liveButton.addEventListener('click', () => {
  if (live) {
    stopLive();
    status('Rozmowa na żywo zakończona.');
  } else {
    startLive();
  }
});
liveReplay.addEventListener('click', () => {
  if (!liveRecording) return;
  stopLive();
  stopListening();
  cancelSpeech();
  liveAudio.currentTime = 0;
  void liveAudio.play().then(() => status('Odtwarzam nagranie ElevenLabs.')).catch(() => {
    status('Przeglądarka nie mogła odtworzyć nagrania ElevenLabs.');
  });
});
liveAudio.addEventListener('ended', () => status('Nagranie ElevenLabs odtworzone.'));
listenButton.addEventListener('click', () => startListening());
get('read').addEventListener('click', () => { void respond('', { intent: 'read' }); });
get('change').addEventListener('click', () => { void respond('', { intent: 'change' }); });
get('alternative').addEventListener('click', () => { void respond('', { intent: 'alternative' }); });
get('command-form').addEventListener('submit', event => {
  event.preventDefault();
  if (busy || !command.value.trim()) return;
  const words = command.value.trim();
  command.value = '';
  void respond(words, { spoken: false });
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
  if (liveRecording) URL.revokeObjectURL(liveRecording);
  if (active || busy) stopConversation();
  else {
    cancelSpeech();
    resetAgent();
  }
});
