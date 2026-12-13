(() => {
  'use strict';

  const voiceKey = 'rounds.voice.enabled';
  let voiceEnabled = true;
  try { voiceEnabled = localStorage.getItem(voiceKey) !== 'off'; } catch { /* Use the session preference. */ }

  function clock(seconds) {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  function open(plan, {onGesture, onPhase, onActive, onRelease, onClose, onRecord} = {}) {
    const phases = RoundsModel.workoutPhases(plan);
    if (!phases.length || document.querySelector('.workout-player[open]')) return;
    const items = new Map(RoundsCatalog.items.map(item => [item.id, item]));
    const blocks = new Map(plan.blocks.map(block => [block.id, block]));
    // Older plans can start with a round, with no preceding warm-up or transition.
    if (items.get(phases[0].id).group === 'sport') phases.unshift({...phases[0], kind:'ready', seconds:5});
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player';
    dialog.setAttribute('aria-label', 'Таймер тренировки');
    dialog.innerHTML = '<div class="player-screen">'
      + '<p class="player-plan"></p>'
      + '<div class="player-stage" role="status" aria-atomic="true"><p class="player-phase"></p>'
      + '<h2 class="player-exercise"></h2><p class="player-dose"></p><p class="player-side"></p></div>'
      + '<div class="player-time" role="timer" aria-label="Оставшееся время"></div>'
      + '<div class="player-next"><span>Далее</span><strong></strong></div>'
      + '<div class="player-controls"><div class="player-voice-options"><label class="player-voice-label"><input type="checkbox" class="player-voice">Голосовые подсказки</label>'
      + '<div class="player-voice-notice" hidden><p role="status"></p><button type="button" class="text-btn player-retry">Повторить подсказку</button></div></div>'
      + '<button type="button" class="button player-primary" autofocus>Пауза</button>'
      + '<button type="button" class="button secondary player-leave" hidden>Закончить без записи</button>'
      + '<button type="button" class="text-btn player-sound" hidden>Включить звук</button></div></div>';
    const element = name => dialog.querySelector('.player-' + name);
    const phaseText = element('phase'), exercise = element('exercise'), dose = element('dose');
    const sideText = element('side');
    const timer = element('time'), next = element('next'), primary = element('primary');
    const leave = element('leave'), sound = element('sound');
    const voiceToggle = element('voice'), notice = element('voice-notice'), retry = element('retry');
    let index = 0, mode = 'running', timeout, remaining, speechOnReturn = false;
    let lastCount = '', currentSide = '';
    const voice = RoundsVoice.create(voiceStatus);
    voiceToggle.checked = voice.supported && voiceEnabled;
    voiceToggle.disabled = !voice.supported;
    retry.hidden = !voice.supported;
    if (!voice.supported) voiceStatus('В этом браузере голосовые подсказки недоступны.');
    element('plan').textContent = plan.title;
    let deadline = Date.now() + phases[0].seconds * 1000;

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
      if (voiceEnabled) repeatCue();
      else { voice.stop(); voiceStatus(''); }
    };
    retry.onclick = repeatCue;

    function label(phase) {
      if (phase.kind === 'ready') return 'До начала раунда';
      if (phase.kind === 'rest') return 'Отдых';
      if (phase.kind === 'transition') return 'Смена упражнения';
      const group = items.get(phase.id).group;
      if (group === 'warmup') return 'Разминка';
      return (group === 'sport' ? 'Раунд ' : 'Подход ') + phase.set + ' из ' + phase.sets;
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
      primary.textContent = mode === 'paused' ? 'Продолжить' : 'Пауза';
      leave.hidden = mode !== 'paused';
    }

    function finish() {
      mode = 'finished';
      dialog.dataset.stage = 'finished';
      phaseText.textContent = '';
      exercise.textContent = 'Тренировка завершена';
      dose.textContent = '';
      sideText.textContent = '';
      timer.textContent = '0:00';
      next.hidden = sound.hidden = true;
      element('voice-options').hidden = true;
      primary.textContent = onRecord ? 'Записать результат' : 'К плану';
      leave.textContent = 'К плану';
      leave.hidden = !onRecord;
      onActive?.(false);
      primary.focus();
    }

    function tick(repeatSpeech = false) {
      clearTimeout(timeout);
      if (mode !== 'running') return;
      const now = Date.now(), previous = index;
      while (now >= deadline) {
        index++;
        if (index >= phases.length) {
          onPhase?.(null);
          finish();
          announce(null);
          return;
        }
        deadline += phases[index].seconds * 1000;
      }
      if (index !== previous) {
        stage();
        soundStatus(onPhase?.(phases[index]));
      }
      const phase = phases[index], item = items.get(phase.id);
      remaining = deadline - now;
      const seconds = Math.ceil(remaining / 1000);
      timer.textContent = clock(seconds);
      const side = RoundsModel.sideInstruction(phase, item, seconds, false);
      const sideChanged = side !== currentSide;
      if (sideChanged) {
        currentSide = side;
        sideText.textContent = side;
      }

      const count = RoundsModel.roundCountdown(phase, phases[index + 1], seconds, items);
      if (count) {
        if (count !== lastCount || index !== previous) say(count, deadline - (seconds - 1) * 1000);
      } else if (index !== previous || repeatSpeech) announce(phase, seconds);
      else if (sideChanged && side) say(RoundsModel.sideInstruction(phase, item, seconds));
      lastCount = count;
      timeout = setTimeout(tick, remaining % 1000 || 1000);
    }

    function pause() {
      tick();
      if (mode !== 'running') return;
      clearTimeout(timeout);
      mode = 'paused';
      voice.stop();
      onActive?.(false);
      stage();
    }

    function visibility() {
      if (document.hidden) return;
      if (mode === 'running') tick(speechOnReturn);
      else if (mode === 'finished' && speechOnReturn) announce(null);
    }
    function leavePage() {
      speechOnReturn = mode === 'running' && voiceToggle.checked;
      voice.stop();
    }
    function close(record) {
      if (mode === 'closed') return;
      mode = 'closed';
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', leavePage);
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
      gesture();
      deadline = Date.now() + remaining;
      mode = 'running';
      stage();
      onActive?.(true);
      tick(true);
    };
    sound.onclick = gesture;
    leave.onclick = () => close(false);
    dialog.addEventListener('cancel', event => {
      event.preventDefault();
      if (mode === 'running') pause();
      else close(false);
    });
    dialog.addEventListener('close', () => close(false));
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', leavePage);
    document.body.append(dialog);
    stage();
    dialog.showModal();
    gesture();
    onActive?.(true);
    tick(true);
  }

  globalThis.RoundsPlayer = {open};
})();
