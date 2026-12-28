(() => {
  'use strict';

  function create(onStatus, getContext) {
    const engine = globalThis.speechSynthesis;
    const Utterance = globalThis.SpeechSynthesisUtterance;
    const supported = Boolean(engine && typeof Utterance === 'function');
    const missingVoice = 'Добавь русский голос в настройках устройства и нажми «Повторить подсказку».';
    const tryAgain = 'Телефон не озвучил подсказку. Проверь русский голос и попробуй снова.';
    let active = null, startTimeout, waitingText = '', closed = false;
    let request=0, nodes=[];

    function stop() {
      request++;
      for (const node of nodes) node.stop();
      nodes=[];
      waitingText = '';
      clearTimeout(startTimeout);
      if (!active) return;
      active = null;
      try { engine.cancel(); } catch { /* The voice service may already be disconnected. */ }
    }

    function speak(text, expiresAt = Infinity, keys, boxing=false) {
      if (closed || Date.now() >= expiresAt) return;
      stop();
      if (!text) return;
      const context=keys?.length && getContext?.();
      if (context && document.hidden) return;
      if (context && context.state!=='closed') {
        const current=request;
        const stale=()=>current!==request || document.hidden || Date.now()>=expiresAt;
        // Safari may still be enabling the context from the start button.
        async function playRecording() {
          const ready=context.state==='running' ? null : context.resume?.();
          const clips=RoundsTrack.clipsFor(context,[...new Set(keys)],undefined,boxing);
          const [play]=await Promise.all([clips,ready]);
          if (stale()) return;
          if (context.state!=='running') return speak(text,expiresAt);
          const end=context.currentTime+(expiresAt-Date.now())/1000;
          let at=context.currentTime+.04;
          for (const key of keys) {
            if (at+play.duration(key)>end) break;
            nodes.push(play(key,at));
            at+=play.duration(key)+.1;
          }
          onStatus?.('');
        }
        playRecording().catch(()=>{if (!stale()) speak(text,expiresAt);});
        return;
      }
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
    const recorded=Boolean(getContext && (globalThis.AudioContext || globalThis.webkitAudioContext));
    return {supported:supported || recorded, speak, stop, close};
  }

  globalThis.RoundsVoice = {create};
})();
