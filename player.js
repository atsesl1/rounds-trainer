(() => {
  'use strict';

  function clock(seconds) {
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }

  function open(plan, {onGesture, onPhase, onActive, onRelease, onClose, onRecord} = {}) {
    const phases = RoundsModel.workoutPhases(plan);
    if (!phases.length || document.querySelector('.workout-player[open]')) return;
    const items = new Map(RoundsCatalog.items.map(item => [item.id, item]));
    const blocks = new Map(plan.blocks.map(block => [block.id, block]));
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player';
    dialog.setAttribute('aria-label', 'Таймер тренировки');
    dialog.innerHTML = '<div class="player-screen">'
      + '<p class="player-plan"></p>'
      + '<div class="player-stage" role="status" aria-atomic="true"><p class="player-phase"></p>'
      + '<h2 class="player-exercise"></h2><p class="player-dose"></p></div>'
      + '<div class="player-time" role="timer" aria-label="Оставшееся время"></div>'
      + '<div class="player-next"><span>Далее</span><strong></strong></div>'
      + '<div class="player-controls"><button type="button" class="button player-primary" autofocus>Пауза</button>'
      + '<button type="button" class="button secondary player-leave" hidden>Закончить без записи</button>'
      + '<button type="button" class="text-btn player-sound" hidden>Включить звук</button></div></div>';
    const element = name => dialog.querySelector('.player-' + name);
    const phaseText = element('phase'), exercise = element('exercise'), dose = element('dose');
    const timer = element('time'), next = element('next'), primary = element('primary');
    const leave = element('leave'), sound = element('sound');
    element('plan').textContent = plan.title;
    let index = 0, mode = 'running', timeout, remaining;
    let deadline = Date.now() + phases[0].seconds * 1000;

    function soundStatus(ok) {
      if (mode === 'running' || mode === 'paused') sound.hidden = ok !== false;
    }

    function gesture() {
      if (onGesture) Promise.resolve(onGesture()).then(soundStatus, () => soundStatus(false));
    }

    function label(phase) {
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
      timer.textContent = '0:00';
      next.hidden = sound.hidden = true;
      primary.textContent = onRecord ? 'Записать результат' : 'К плану';
      leave.textContent = 'К плану';
      leave.hidden = !onRecord;
      onActive?.(false);
      primary.focus();
    }

    function tick() {
      clearTimeout(timeout);
      if (mode !== 'running') return;
      const now = Date.now(), previous = index;
      while (now >= deadline) {
        index++;
        if (index >= phases.length) {
          onPhase?.(null);
          finish();
          return;
        }
        deadline += phases[index].seconds * 1000;
      }
      if (index !== previous) {
        stage();
        soundStatus(onPhase?.(phases[index]));
      }
      remaining = deadline - now;
      timer.textContent = clock(Math.ceil(remaining / 1000));
      timeout = setTimeout(tick, remaining % 1000 || 1000);
    }

    function pause() {
      tick();
      if (mode !== 'running') return;
      clearTimeout(timeout);
      mode = 'paused';
      onActive?.(false);
      stage();
    }

    function visibility() { if (!document.hidden) tick(); }
    function close(record) {
      if (mode === 'closed') return;
      mode = 'closed';
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', visibility);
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
      tick();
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
    document.body.append(dialog);
    stage();
    dialog.showModal();
    gesture();
    onActive?.(true);
    tick();
  }

  globalThis.RoundsPlayer = {open};
})();
