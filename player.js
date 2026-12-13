(() => {
  'use strict';

  const voiceKey = 'rounds.voice.enabled';
  let voiceEnabled = true;
  try { voiceEnabled = localStorage.getItem(voiceKey) !== 'off'; } catch { /* Use the session preference. */ }

  function clock(seconds) {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  function open(plan, {onGesture, onPhase, onActive, onRelease, onClose, onRecord} = {}) {
    const phases = RoundsModel.playerPhases(plan);
    if (!phases.length || document.querySelector('.workout-player[open]')) return;
    const items = new Map(RoundsCatalog.items.map(item => [item.id, item]));
    const blocks = new Map(plan.blocks.map(block => [block.id, block]));
    let total = 0;
    const ends = phases.map(phase => (total += phase.seconds * 1000));
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player';
    dialog.setAttribute('aria-label', 'Таймер тренировки');
    dialog.innerHTML = '<div class="player-screen">'
      + '<p class="player-plan"></p>'
      + '<div class="player-stage" role="status" aria-atomic="true"><p class="player-phase"></p>'
      + '<h2 class="player-exercise"></h2><p class="player-dose"></p><p class="player-side"></p></div>'
      + '<div class="player-technique"></div><div class="player-timing"><div class="player-time" role="timer" aria-label="Оставшееся время"></div>'
      + '<div class="player-next"><span>Далее</span><strong></strong></div></div>'
      + '<div class="player-controls"><p class="player-playback" role="status" hidden></p><div class="player-voice-options"><label class="player-voice-label"><input type="checkbox" class="player-voice">Голосовые подсказки</label>'
      + '<div class="player-voice-notice" hidden><p role="status"></p><button type="button" class="text-btn player-retry">Повторить подсказку</button></div></div>'
      + '<button type="button" class="button player-primary" autofocus>Пауза</button>'
      + '<button type="button" class="button secondary player-foreground" hidden>С открытым экраном</button>'
      + '<button type="button" class="button secondary player-leave" hidden>Закончить без записи</button>'
      + '<button type="button" class="text-btn player-sound" hidden>Включить звук</button></div></div>';
    const element = name => dialog.querySelector('.player-' + name);
    const phaseText = element('phase'), exercise = element('exercise'), dose = element('dose');
    const sideText = element('side');
    const timer = element('time'), next = element('next'), primary = element('primary');
    const leave = element('leave'), sound = element('sound');
    const playbackNote = element('playback'), foreground = element('foreground');
    const voiceToggle = element('voice'), notice = element('voice-notice'), retry = element('retry');
    let index = 0, mode = 'idle', timeout, pausedAt = 0, startedAt, speechOnReturn = false;
    let lastCount = '', currentSide = '';
    const technique = element('technique');
    let demo = null, demoId = '', demoPending = false;
    const voice = RoundsVoice.create(voiceStatus);
    let media = globalThis.RoundsPlayback?.available ? RoundsPlayback.open(plan, dialog, mediaChanged, () => tick()) : null;
    voiceToggle.checked = (media || voice.supported) && voiceEnabled;
    voiceToggle.disabled = !media && !voice.supported;
    retry.hidden = !voice.supported;
    if (!media && !voice.supported) voiceStatus('В этом браузере голосовые подсказки недоступны.');
    element('plan').textContent = plan.title;

    function soundStatus(ok) {
      if (mode === 'running' || mode === 'paused') sound.hidden = ok !== false;
    }

    function gesture() {
      if (onGesture) Promise.resolve(onGesture()).then(soundStatus, () => soundStatus(false));
    }

    function voiceStatus(message) {
      if (!message) speechOnReturn = false;
      const text = notice.querySelector('p');
      if (text.textContent !== message) text.textContent = message;
      notice.hidden = !message;
    }

    function say(text, expiresAt) {
      if (!voiceToggle.checked) return;
      speechOnReturn = document.hidden;
      voice.speak(text, expiresAt);
    }

    function announce(phase, seconds) {
      say(RoundsModel.phaseAnnouncement(phase, items.get(phase?.id), blocks.get(phase?.id), seconds));
    }

    function repeatCue() {
      lastCount = '';
      if (mode === 'running') tick(true);
      else if (mode === 'paused') voice.speak('Тренировка на паузе.');
    }
    voiceToggle.onchange = () => {
      voiceEnabled = voiceToggle.checked;
      try { localStorage.setItem(voiceKey, voiceEnabled ? 'on' : 'off'); } catch { /* The choice still applies in this tab. */ }
      if (media) {
        media.load(voiceEnabled, mode === 'running', media.position());
        return;
      }
      if (voiceEnabled) repeatCue();
      else { voice.stop(); voiceStatus(''); }
    };
    retry.onclick = repeatCue;

    function label(phase) {
      if (phase.kind === 'ready') return 'До начала раунда';
      if (phase.kind === 'rest') return 'Отдых';
      if (phase.kind === 'transition') return 'Смена упражнения';
      if (phase.circuit) return 'Круг ' + phase.set + ' из ' + phase.sets;
      if (phase.relax) return 'Расслабление';
      const group = items.get(phase.id).group;
      if (group === 'warmup') return 'Разминка';
      return (group === 'sport' ? 'Раунд ' : 'Подход ') + phase.set + ' из ' + phase.sets;
    }

    function showTechnique(item) {
      if (item.id !== demoId) {
        const hadFocus = technique.contains(document.activeElement);
        demo?.close();
        demo = RoundsTechnique.create(technique, item);
        demoId = item.id;
        demoPending = true;
        if (hadFocus) technique.querySelector('button').focus({preventScroll:true});
      }
      if (mode === 'running' && !document.hidden && demoPending) {
        demoPending = false;
        demo.play(true);
      }
    }

    function stage() {
      const phase = phases[index], item = items.get(phase.id), block = blocks.get(phase.id);
      dialog.dataset.stage = mode === 'paused' ? 'paused' : phase.kind;
      phaseText.textContent = (mode === 'paused' ? 'Пауза · ' : '') + label(phase);
      exercise.textContent = item.name;
      const reps = block.reps ? block.reps + ' повт.' + (item.side ? ' на сторону' : '') + ' · ' : '';
      dose.textContent = phase.kind === 'rest' ? '' : reps + item.load;
      const after = phases[index + 1];
      let upcoming = 'Завершение тренировки';
      if (after) {
        upcoming = label(after);
        if (after.kind !== 'rest' && phase.kind !== 'transition') upcoming += ' · ' + items.get(after.id).name;
        upcoming += ' · ' + clock(after.seconds);
      }
      next.querySelector('strong').textContent = upcoming;
      showTechnique(item);
    }

    function controls() {
      const buttons = {loading:'Готовим аудио…', starting:'Запуск…', ready:'Начать со звуком',
        paused:'Продолжить', running:'Пауза', error:'Повторить запуск'};
      primary.textContent = buttons[mode];
      primary.disabled = mode === 'loading' || mode === 'starting';
      leave.hidden = mode === 'running';
      foreground.hidden = mode !== 'error';
      voiceToggle.disabled = primary.disabled || mode === 'error' || (!media && !voice.supported);
      const notes = {running:'Экран можно заблокировать.', ready:'Дорожка готова. Нажми, чтобы включить звук.',
        error:'Не удалось запустить фоновое аудио. Можно повторить запуск или продолжить с открытым экраном.'};
      const note = media ? notes[mode] : '';
      playbackNote.hidden = !note;
      playbackNote.textContent = note || '';
    }

    function mediaChanged(state) {
      if (mode === 'closed' || mode === 'finished') return;
      clearTimeout(timeout);
      if (state === 'ended') { finish(); return; }
      if (state === 'paused') demo?.pause();
      mode = state;
      stage();
      controls();
      tick();
    }

    function finish() {
      mode = 'finished';
      demo?.close();
      demo = null;
      technique.hidden = true;
      dialog.dataset.stage = 'finished';
      phaseText.textContent = '';
      exercise.textContent = 'Тренировка завершена';
      dose.textContent = '';
      sideText.textContent = '';
      timer.textContent = '0:00';
      next.hidden = sound.hidden = playbackNote.hidden = foreground.hidden = true;
      element('voice-options').hidden = true;
      primary.textContent = onRecord ? 'Записать результат' : 'К плану';
      primary.disabled = false;
      leave.textContent = 'К плану';
      leave.hidden = !onRecord;
      if (!media) onActive?.(false);
      primary.focus();
    }

    function tick(repeatSpeech = false) {
      clearTimeout(timeout);
      if (mode !== 'running' && mode !== 'paused') return;
      const now = Date.now(), previous = index;
      const elapsed = media ? media.position() * 1000 : mode === 'paused' ? pausedAt : now - startedAt;
      const nextIndex = ends.findIndex(end => elapsed < end);
      if (nextIndex === -1) {
        // The media file includes a short finish announcement after the last interval.
        if (media) timer.textContent = '0:00';
        else { onPhase?.(null); finish(); announce(null); }
        return;
      }
      index = nextIndex;
      if (index !== previous) {
        stage();
        if (!media) soundStatus(onPhase?.(phases[index]));
      }
      const phase = phases[index], item = items.get(phase.id);
      const remaining = ends[index] - elapsed;
      const seconds = Math.ceil(remaining / 1000);
      timer.textContent = clock(seconds);
      const pace = RoundsModel.paceInstruction(phase, seconds);
      const side = pace || RoundsModel.sideInstruction(phase, item, seconds, false);
      // Rest previews the leading foot of the next set; the recorded cycle starts on the right.
      const demoSet = phase.kind === 'rest' ? phase.set + 1 : phase.set;
      technique.classList.toggle('is-left-side', side === item.sideCues?.second || (item.id === 'line-step' && demoSet % 2 === 0));
      const sideChanged = side !== currentSide;
      if (sideChanged) {
        currentSide = side;
        sideText.textContent = side;
      }

      if (!media && mode === 'running') {
        const count = RoundsModel.roundCountdown(phase, phases[index + 1], seconds, items);
        if (count) {
          if (count !== lastCount || index !== previous) say(count, now + remaining - (seconds - 1) * 1000);
        } else if (index !== previous || repeatSpeech) announce(phase, seconds);
        else if (sideChanged && side) say(pace || RoundsModel.sideInstruction(phase, item, seconds));
        lastCount = count;
      }
      if (mode === 'running') timeout = setTimeout(tick, Math.ceil(remaining % 1000) || 1000);
    }

    function pause() {
      if (media) { media.pause(); return; }
      tick();
      if (mode !== 'running') return;
      pausedAt = Date.now() - startedAt;
      clearTimeout(timeout);
      mode = 'paused';
      demo?.pause();
      voice.stop();
      onActive?.(false);
      stage();
      controls();
    }

    function visibility() {
      if (document.hidden) { demo?.pause(); return; }
      if (media) { media.sync(); tick(); }
      else if (mode === 'running') tick(speechOnReturn);
      else if (mode === 'finished' && speechOnReturn) announce(null);
      if (mode === 'running') showTechnique(items.get(phases[index].id));
    }
    function leavePage() {
      if (media) return;
      speechOnReturn = mode === 'running' && voiceToggle.checked;
      voice.stop();
    }
    function close(record) {
      if (mode === 'closed') return;
      mode = 'closed';
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', visibility);
      window.removeEventListener('pagehide', leavePage);
      demo?.close();
      media?.close();
      voice.close();
      onActive?.(false);
      onRelease?.();
      dialog.close();
      dialog.remove();
      if (record && onRecord) onRecord();
      else onClose?.();
    }

    primary.onclick = () => {
      if (mode === 'finished') return close(true);
      if (mode === 'running') return pause();
      if (mode === 'error') return media.load(voiceEnabled, true, media.position());
      if (media) return media.play();
      startForeground();
    };

    function startForeground() {
      if (media) {
        pausedAt = media.position() * 1000;
        media.close();
        media = null;
        voiceToggle.checked = voice.supported && voiceEnabled;
        if (!voice.supported) voiceStatus('В этом браузере голосовые подсказки недоступны.');
      }
      startedAt = Date.now() - pausedAt;
      mode = 'running';
      gesture();
      stage();
      controls();
      onActive?.(true);
      tick(true);
    }
    foreground.onclick = startForeground;
    sound.onclick = gesture;
    leave.onclick = () => close(false);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (mode === 'running') pause();
      else close(false);
    });
    dialog.addEventListener('close', () => close(false));
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pageshow', visibility);
    window.addEventListener('pagehide', leavePage);
    document.body.append(dialog);
    stage();
    timer.textContent = clock(phases[0].seconds);
    dialog.showModal();
    if (media) media.load(voiceEnabled, true, 0);
    else startForeground();
  }

  globalThis.RoundsPlayer = {open, prime(plan) {
    if (globalThis.RoundsPlayback?.available) RoundsPlayback.prime(plan, voiceEnabled);
  }};
})();
