import { Conversation } from '@elevenlabs/client';

export const agentId = import.meta.env.VITE_ELEVENLABS_AGENT_ID || 'agent_5401m8rvfzntf51bep1sy6bxxqj1';

export class ElevenLabsRecognition {
  #session;
  #timer;
  #closed = false;

  start() {
    const fail = error => {
      if (this.#closed) return;
      this.onerror?.({ error });
      this.abort();
      this.onend?.();
    };
    this.#timer = setTimeout(() => fail('agent-unavailable'), 20000);
    void Conversation.startSession({
      agentId,
      textOnly: false,
      connectionType: 'websocket',
      onMessage: ({ role, message }) => {
        if (role !== 'user' || !/[\p{L}\p{N}]/u.test(message) || this.#closed) return;
        const result = [{ transcript: message }];
        result.isFinal = true;
        this.onresult?.({ results: [result] });
        this.abort();
        this.onend?.();
      },
      onDisconnect: () => fail('agent-unavailable'),
      onError: () => fail('agent-unavailable'),
    }).then(session => {
      if (this.#closed) {
        void session.endSession().catch(() => {});
        return;
      }
      this.#session = session;
      session.setVolume({ volume: 0 });
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => fail('no-speech'), 18000);
      this.onstart?.();
    }).catch(error => {
      const cause = error.cause ?? error;
      fail(cause.name === 'NotAllowedError' ? 'not-allowed' :
        cause.name === 'NotFoundError' || cause.name === 'NotReadableError' ? 'audio-capture' : 'agent-unavailable');
    });
  }

  abort() {
    this.#closed = true;
    clearTimeout(this.#timer);
    void this.#session?.endSession().catch(() => {});
  }
}
