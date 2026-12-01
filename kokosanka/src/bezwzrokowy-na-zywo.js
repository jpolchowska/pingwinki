import { Conversation } from '@elevenlabs/client';
import greetingUrl from './powitanie-kokosanki.wav?url';
const agentId = import.meta.env.VITE_ELEVENLABS_AGENT_ID || 'agent_5401m8rvfzntf51bep1sy6bxxqj1';

function wave(chunks, sampleRate) {
  const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const header = new DataView(new ArrayBuffer(44));
  header.setUint32(0, 0x52494646);
  header.setUint32(4, size + 36, true);
  header.setUint32(8, 0x57415645);
  header.setUint32(12, 0x666d7420);
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true);
  header.setUint16(22, 1, true);
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true);
  header.setUint16(34, 16, true);
  header.setUint32(36, 0x64617461);
  header.setUint32(40, size, true);
  return new Blob([header.buffer, ...chunks], { type: 'audio/wav' });
}

export function connectLiveVoice({ context, greet, onReady, onStatus, onMessage, onRecording, onError }) {
  let session;
  let closed = false;
  let chunks = [];
  let sampleRate;
  let quiet;
  let latestEventId = -1;
  let ready = false;
  let heardOpening = false;
  let openingFinished = false;
  let greetingFinished = !greet;
  let openingTimer;
  let greetingTimer;
  const greeting = greet ? new Audio(greetingUrl) : null;

  function finishOpening() {
    if (closed || ready || !session || !openingFinished || !greetingFinished) return;
    ready = true;
    clearTimeout(openingTimer);
    session.setVolume({ volume: 1 });
    session.setMicMuted(false);
    onReady();
  }

  function finishGreeting() {
    if (closed || greetingFinished) return;
    clearTimeout(greetingTimer);
    greetingFinished = true;
    greeting.pause();
    finishOpening();
  }

  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(quiet);
    clearTimeout(openingTimer);
    clearTimeout(greetingTimer);
    greeting?.pause();
    void session?.endSession().catch(() => {});
  }

  function failed(message) {
    if (closed) return;
    stop();
    onError(message);
  }

  void Conversation.startSession({
    agentId,
    textOnly: false,
    connectionType: 'websocket',
    onConversationCreated: connection => {
      connection.setVolume({ volume: 0 });
      connection.setMicMuted(true);
    },
    onConversationMetadata: data => {
      sampleRate = Number(data.agent_output_audio_format?.match(/^pcm_(\d+)$/)?.[1]);
    },
    onModeChange: ({ mode }) => {
      if (closed) return;
      if (!ready) {
        if (mode === 'speaking') heardOpening = true;
        if (mode === 'listening' && heardOpening) {
          openingFinished = true;
          finishOpening();
        }
        return;
      }
      onStatus(mode === 'speaking' ? 'ElevenLabs odpowiada.' : 'ElevenLabs słucha.', mode);
    },
    onIncomingEvent: event => {
      const eventId = event.audio_event?.event_id ?? event.user_transcription_event?.event_id
        ?? event.agent_response_event?.event_id;
      if (Number.isFinite(eventId)) latestEventId = Math.max(latestEventId, eventId);
    },
    onMessage: ({ role, message, event_id }) => {
      if (Number.isFinite(event_id)) latestEventId = Math.max(latestEventId, event_id);
      const text = role === 'agent' ? message.replace(/\[[\p{L}\p{M} _-]+\]\s*/gu, '').trim() : message;
      if (!closed && ready) onMessage(role, text, event_id);
    },
    onAudio: base64 => {
      if (closed || !ready || !sampleRate) return;
      chunks.push(Uint8Array.from(atob(base64), char => char.charCodeAt(0)));
      clearTimeout(quiet);
      quiet = setTimeout(() => {
        onRecording(wave(chunks, sampleRate));
        chunks = [];
      }, 1100);
    },
    onDisconnect: () => failed('Sesja ElevenLabs została rozłączona. Możesz połączyć się ponownie.'),
    onError: () => failed('Błąd połączenia głosowego z ElevenLabs. Spróbuj ponownie.'),
  }).then(connection => {
    if (closed) {
      void connection.endSession().catch(() => {});
      return;
    }
    session = connection;
    session.sendContextualUpdate(context);
    openingTimer = setTimeout(() => {
      if (heardOpening) return;
      openingFinished = true;
      finishOpening();
    }, 7500);
    if (greeting) {
      onStatus('Kokosanka wita się.', 'greeting');
      greeting.addEventListener('ended', finishGreeting, { once: true });
      greeting.addEventListener('error', finishGreeting, { once: true });
      greetingTimer = setTimeout(finishGreeting, 7000);
      void greeting.play().catch(finishGreeting);
    }
    finishOpening();
  }).catch(error => {
    const cause = error.cause ?? error;
    failed(cause.name === 'NotAllowedError'
      ? 'Przeglądarka odmówiła dostępu do mikrofonu. Sprawdź zgodę albo wpisz polecenie.'
      : 'Nie udało się połączyć mikrofonu z ElevenLabs. Spróbuj ponownie.');
  });

  return {
    stop,
    get latestEventId() { return latestEventId; },
    send: message => session.sendUserMessage(message),
    pause: paused => {
      if (!ready) return;
      session?.setMicMuted(paused);
      session?.setVolume({ volume: paused ? 0 : 1 });
    },
  };
}
