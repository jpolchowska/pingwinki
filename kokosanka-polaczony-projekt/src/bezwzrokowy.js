import { askAgent, records, resetAgent, today } from './backend.js';
import { copy, preferredLanguage, saveLanguage } from './bezwzrokowy-jezyk.js';
import { connectLiveVoice } from './bezwzrokowy-na-zywo.js';
import { changeMode } from './tryb.js';
import { readPlan } from './plan-dnia.js';
import { readPreferences } from './preferences.js';
import { kokosankaIdentity, kokosankaOpening, kokosankaProgress } from './tozsamosc-kokosanki.js';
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
const languageSelect = get('language');
const languageLabel = get('language-label');
const englishLanguageLabel = languageLabel.querySelector('[lang="en"]');
const catalogById = new Map([...eventData.events, ...placeData.places, ...recreation].map(item => [item.id, item]));
const decoder = document.createElement('textarea');
const endRequest = /^(?:zakończ|zakończ rozmowę|koniec rozmowy|stop|(?:end|finish|stop)(?: the| this)? (?:conversation|call))[.! ]*$/i;

let language = preferredLanguage();
let words = copy[language];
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

function present(text, announce = false) {
  get('answer').hidden = false;
  get('answer-text').textContent = text;
  get('answer-announcement').textContent = announce ? text : '';
}

function readable(value) {
  decoder.innerHTML = value;
  return decoder.value;
}

function sharedPreferences() {
  const settings = readPreferences();
  return {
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
    words.agentInstruction,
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
  replay.textContent = words.replay;
}

function updateShortcuts() {
  for (const id of Object.keys(words.shortcuts)) {
    get(id).setAttribute('aria-disabled', String(Boolean(live?.pending)));
  }
}

function stopLive() {
  stopReplay();
  const previous = live;
  live = undefined;
  clearTimeout(previous?.timer);
  const closing = previous?.connection?.stop();
  conversation.textContent = words.start;
  updateShortcuts();
  return closing;
}

function offerText(message, trigger) {
  textEntry.open = true;
  status(message, 'error');
  if (trigger && document.activeElement === trigger) textEntry.querySelector('summary').focus();
}

function setTextBusy(busy) {
  textBusy = busy;
  commandSubmit.textContent = busy ? words.cancel : words.submit;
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
  status(words.textWait);
  try {
    const answer = await askAgent(prompt, sharedPreferences(), language);
    if (textGeneration !== current) return;
    status(words.textReady, 'quiet');
    present(answer.text || words.noAnswer, true);
  } catch {
    if (textGeneration === current) status(words.textError, 'error');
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
    offerText(words.noMic, trigger);
    if (prompt) void textReply(prompt);
    return;
  }
  if (!cancelText()) resetAgent();
  stopReplay();
  prepareSignal();
  const current = { pending: prompt ? { prompt, sent: false } : null, ready: false, trigger };
  live = current;
  updateShortcuts();
  conversation.textContent = words.end;
  status(words.connecting);
  current.timer = setTimeout(() => failLive(current, words.connectTimeout), language === 'en' ? 25000 : 16000);
  current.connection = connectLiveVoice({
    context: liveContext(),
    greet: !prompt,
    language,
    onReady: () => {
      if (live !== current) return;
      clearTimeout(current.timer);
      current.ready = true;
      if (replaying) current.connection.pause(true);
      signal(660);
      if (current.pending) {
        sendPending(current);
      } else {
        status(words.connected);
      }
    },
    onStatus: phase => {
      if (live !== current || replaying) return;
      if (phase === 'listening' && current.newAnswer) {
        current.newAnswer = false;
        status(words.voiceReady);
      } else {
        status(words[phase], phase === 'speaking' || phase === 'greeting' ? 'quiet' : 'polite');
      }
    },
    onMessage: (role, message, eventId) => {
      if (live !== current || !/[\p{L}\p{N}]/u.test(message)) return;
      if (role === 'user') {
        const heard = get('transcript');
        heard.textContent = words.transcript + message;
        heard.hidden = false;
        if (endRequest.test(message)) {
          stopLive();
          signal(330);
          status(words.ended);
        }
      } else {
        const substantive = !kokosankaOpening.test(message) && !kokosankaProgress.test(message);
        if (current.pending?.sent && eventId > current.pending.afterEventId && substantive) {
          clearTimeout(current.timer);
          current.pending = null;
          updateShortcuts();
        }
        present(message);
        if (substantive) current.newAnswer = true;
      }
    },
    onRecording: recording => {
      if (live !== current) return;
      lastRecording = recording;
      replay.hidden = false;
    },
    onError: reason => failLive(current, words[reason]),
  });
}

function sendPending(current) {
  const request = current.pending;
  request.sent = true;
  request.afterEventId = current.connection.latestEventId;
  stopReplay();
  status(words.voiceWait);
  current.timer = setTimeout(() => failLive(current, words.replyTimeout), 30000);
  try {
    current.connection.send(request.prompt);
  } catch {
    failLive(current, words.sendError);
  }
}

function send(prompt, trigger) {
  if (!textBusy && trigger.id === 'read' && readPlan()) {
    stopLive();
    void textReply(language === 'en' ? 'Read my current plan.' : 'Odczytaj mój aktualny plan.');
    return;
  }
  if (!live) {
    startLive(prompt, trigger);
    return;
  }
  if (live.pending) {
    status(words.waitPrevious);
    return;
  }
  live.pending = { prompt, sent: false };
  updateShortcuts();
  live.trigger = trigger;
  if (!live.ready) {
    status(words.queued);
    return;
  }
  sendPending(live);
}

conversation.addEventListener('click', () => {
  if (live) {
    stopLive();
    signal(330);
    status(words.ended);
  } else {
    startLive();
  }
});

for (const id of Object.keys(words.shortcuts)) {
  get(id).addEventListener('click', event => send(words.shortcuts[id], event.currentTarget));
}
get('command-form').addEventListener('submit', event => {
  event.preventDefault();
  if (cancelText()) {
    status(words.cancelled);
    return;
  }
  const request = command.value.trim();
  if (request && !textBusy) {
    command.value = '';
    get('voice-error').textContent = '';
    stopLive();
    void textReply(request);
  }
});

replay.addEventListener('click', () => {
  if (replaying) {
    stopReplay();
    status(live?.ready ? words.replayStopped + ' ' + words.microphoneOn : words.replayStopped);
    return;
  }
  if (!lastRecording) return;
  if (replayUrl) URL.revokeObjectURL(replayUrl);
  replayUrl = URL.createObjectURL(lastRecording);
  player.src = replayUrl;
  live?.connection.pause(true);
  replaying = true;
  replay.textContent = words.stopReplay;
  void player.play().then(() => {
    if (replaying) status(words.replaying, 'quiet');
  }).catch(() => {
    if (!replaying) return;
    stopReplay();
    status(words.replayError, 'error');
  });
});
player.addEventListener('ended', () => {
  stopReplay();
  status(live?.ready ? words.replayFinished + ' ' + words.microphoneOn : words.replayFinished);
});

function renderLanguage() {
  document.documentElement.lang = language;
  document.title = words.heading + ' · Kokosanka';
  languageSelect.value = language;
  languageLabel.replaceChildren(words.language);
  if (language === 'pl') languageLabel.append(' / ', englishLanguageLabel);
  for (const element of document.querySelectorAll('[data-copy]')) {
    element.textContent = words[element.dataset.copy];
  }
  conversation.textContent = words.start;
  replay.textContent = words.replay;
  get('answer-title').textContent = words.answer;
  setTextBusy(false);
}

renderLanguage();
languageSelect.addEventListener('change', () => {
  const wasLive = Boolean(live);
  stopLive();
  if (wasLive) signal(330);
  if (!cancelText()) resetAgent();
  lastRecording = undefined;
  replay.hidden = true;
  if (replayUrl) {
    player.removeAttribute('src');
    player.load();
    URL.revokeObjectURL(replayUrl);
    replayUrl = undefined;
  }
  for (const id of ['transcript', 'answer-text', 'answer-announcement', 'voice-error', 'settings-status']) {
    get(id).textContent = '';
  }
  get('answer').hidden = true;
  get('transcript').hidden = true;
  language = languageSelect.value;
  words = copy[language];
  renderLanguage();
  const message = [words.languageChanged];
  if (wasLive) message.push(words.ended);
  if (!saveLanguage(language)) message.push(words.languageNotSaved);
  status(message.join(' '));
});

mode.value = 'bezwzrokowy';
const temporaryButton = get('temporary-mode');
get('settings').addEventListener('submit', async event => {
  event.preventDefault();
  const saved = await changeMode(mode.value, 'bezwzrokowy', '', closeBlindSession);
  get('settings-status').textContent = saved ? words.modeSaved : words.modeNotSaved;
  temporaryButton.hidden = saved;
});
temporaryButton.addEventListener('click', () => {
  temporaryButton.hidden = true;
  void changeMode(mode.value, 'bezwzrokowy', '', closeBlindSession, true);
});
function closeBlindSession() {
  const closing = stopLive();
  if (replayUrl) {
    player.removeAttribute('src');
    URL.revokeObjectURL(replayUrl);
    replayUrl = undefined;
  }
  if (textBusy) {
    textGeneration++;
    setTextBusy(false);
  }
  const closingText = resetAgent();
  return Promise.allSettled([closing, closingText]);
}
window.addEventListener('pagehide', closeBlindSession);
