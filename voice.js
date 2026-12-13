(() => {
  'use strict';

  function create(onStatus) {
    const engine = globalThis.speechSynthesis;
    const Utterance = globalThis.SpeechSynthesisUtterance;
    const supported = Boolean(engine && typeof Utterance === 'function');
    const missingVoice = 'Добавь русский голос в настройках устройства и нажми «Повторить подсказку».';
    const tryAgain = 'Телефон не озвучил подсказку. Проверь русский голос и попробуй снова.';
    let active = null, startTimeout, waitingText = '', closed = false;

    function stop() {
      waitingText = '';
      clearTimeout(startTimeout);
      if (!active) return;
      active = null;
      try { engine.cancel(); } catch { /* The voice service may already be disconnected. */ }
    }

    function speak(text, expiresAt = Infinity) {
      if (closed || Date.now() >= expiresAt) return;
      stop();
      if (!text) return;
      if (!supported) {
        onStatus?.('В этом браузере нет синтеза речи.');
        return;
      }
      try {
        const voices = engine.getVoices();
        const russian = voices.filter(voice => /^ru(?:[-_]|$)/i.test(voice.lang));
        const voice = russian.find(v => v.localService) || russian[0];
        if (voices.length && !voice) {
          if (expiresAt === Infinity) waitingText = text;
          onStatus?.(missingVoice);
          return;
        }

        const message = new Utterance(text);
        message.lang = 'ru-RU';
        if (voice) message.voice = voice;
        active = message;
        message.onstart = () => {
          if (active !== message) return;
          if (Date.now() >= expiresAt) { stop(); return; }
          clearTimeout(startTimeout);
          onStatus?.('');
        };
        message.onend = () => {
          if (active !== message) return;
          clearTimeout(startTimeout);
          active = null;
        };
        message.onerror = event => {
          if (active !== message) return;
          clearTimeout(startTimeout);
          active = null;
          if (Date.now() >= expiresAt) return;
          if (event.error === 'canceled' || event.error === 'interrupted') return;
          const noVoice = event.error === 'voice-unavailable' || event.error === 'language-unavailable';
          if (noVoice && expiresAt === Infinity) waitingText = text;
          onStatus?.(noVoice ? missingVoice : tryAgain);
        };
        // Some devices expose the API before their voice service can start speaking.
        startTimeout = setTimeout(() => {
          if (active !== message) return;
          stop();
          if (Date.now() < expiresAt) onStatus?.(tryAgain);
        }, Math.min(6000, Math.max(0, expiresAt - Date.now())));
        if (engine.paused) engine.resume();
        engine.speak(message);
      } catch {
        stop();
        onStatus?.(tryAgain);
      }
    }

    function voicesChanged() {
      if (waitingText) speak(waitingText);
    }
    engine?.addEventListener?.('voiceschanged', voicesChanged);

    function close() {
      closed = true;
      stop();
      engine?.removeEventListener?.('voiceschanged', voicesChanged);
    }
    return {supported, speak, stop, close};
  }

  globalThis.RoundsVoice = {create};
})();
