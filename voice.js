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

  // Commands live only in this workout. Never persist transcripts or enable
  // recognition automatically from a stored preference or on page restore.
  function commandName(text) {
    const words=String(text).toLowerCase().replace(/[.,!?–—\s-]+/g,' ').trim().replace(/^тренер /,'');
    return new Map([['пауза','pause'],['продолжай','resume'],['продолжить','resume'],
      ['повтори','repeat'],['повтори команду','repeat'],['круг готов','lap']]).get(words);
  }
  const recognizer=()=>globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  function listen(onCommand,status) {
    const Engine=recognizer();
    let active, restart, ended=false, lastCommand='', lastAt=0, failedStarts=0;
    function stop(message='') {
      if (ended) return;
      ended=true;
      clearTimeout(restart);
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',leave);
      const current=active;
      active=null;
      try { current?.abort(); } catch { /* Already ended. */ }
      status(false,message);
    }
    const leave=()=>stop('Микрофон выключен. Для команд включи его снова.');
    function visibility() { if (document.hidden) leave(); }
    function start() {
      if (ended) return;
      if (document.hidden) return leave();
      const began=Date.now();
      try {
        const rec=active=new Engine();
        rec.lang='ru-RU';
        rec.continuous=true;
        rec.interimResults=false;
        rec.maxAlternatives=1;
        rec.onstart=()=>{ if (active===rec) status(true,''); };
        rec.onresult=e=>{
          if (rec!==active || document.hidden) return;
          // A delayed batch must never trigger two laps or pause and resume together.
          const i=e.results.length-1, result=e.results[i];
          if (i<e.resultIndex || !result?.isFinal) return;
          const name=commandName(result[0]?.transcript);
          const now=Date.now();
          if (!name || name===lastCommand && now-lastAt<(name==='lap'?4800:1200)) return;
          lastCommand=name;
          lastAt=now;
          onCommand(name);
        };
        rec.onerror=e=>{
          if (active!==rec || e.error==='no-speech') return;
          stop(e.error==='not-allowed'||e.error==='service-not-allowed'?
            'Нет доступа к микрофону или распознаванию. Пользуйся кнопками.':
            'Голосовые команды отключены. Таймер доступен с экрана.');
        };
        rec.onend=()=>{
          if (active!==rec) return;
          active=null;
          failedStarts=Date.now()-began<1800 ? failedStarts+1 : 0;
          if (failedStarts>=2) return stop('Телефон остановил распознавание. Управляй кнопками.');
          restart=setTimeout(start,350);
        };
        rec.start();
      } catch {
        stop('Не удалось включить микрофон. Управляй кнопками.');
      }
    }
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',leave);
    start();
    return stop;
  }

  globalThis.RoundsVoice = {create,commandName,listen,canListen:()=>typeof recognizer()==='function'};
})();
