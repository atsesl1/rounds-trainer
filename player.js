(() => {
  'use strict';

  const voiceKey = 'rounds.voice.enabled';
  let voiceEnabled = true;
  try { voiceEnabled = localStorage.getItem(voiceKey) !== 'off'; } catch { /* Use the session preference. */ }

  function clock(seconds) {
    return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }

  function open(plan, {onGesture, onPhase, onActive, onRelease, onClose, onRecord} = {}) {
    const phases = RoundsModel.playerPhases(plan);
    if (!phases.length || document.querySelector('.workout-player[open]')) return;
    const items = new Map(RoundsCatalog.items.map(item => [item.id, item]));
    const blocks = new Map(plan.blocks.map(block => [block.id, block]));
    let total = 0;
    const ends = phases.map(phase => (total += phase.seconds * 1000));
    const theme = document.querySelector('meta[name=theme-color]');
    const previousTheme = theme?.content;
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player';
    dialog.setAttribute('aria-label', 'Таймер тренировки');
    dialog.innerHTML = `<div class="player-screen">
      <div class="player-readout">
        <div class="player-heading"><strong class="player-phase"></strong><span class="player-count"></span></div>
        <div class="player-command" role="status"></div>
        <div class="player-time" role="timer" aria-label="Оставшееся время"></div>
        <div class="player-meter" aria-hidden="true"><div class="player-fill"></div></div>
        <div class="player-stage" role="status" aria-atomic="true">
          <p class="player-lead"></p><h2 class="player-exercise"></h2><p class="player-dose"></p><p class="player-side"></p>
        </div>
      </div>
      <div class="player-technique"></div>
      <div class="player-controls">
        <div class="player-voice-options">
          <label class="player-voice-label"><input type="checkbox" class="player-voice" aria-label="Голосовые подсказки">Голос</label>
          <p class="player-playback" role="status" hidden></p>
          <button type="button" class="text-btn player-leave" hidden>Закончить без записи</button>
          <div class="player-voice-notice" hidden><p role="status"></p><button type="button" class="text-btn player-retry">Повторить подсказку</button></div>
          <button type="button" class="text-btn player-sound" hidden>Включить звук</button>
        </div>
        <div class="player-next"><div><span>Дальше</span><strong></strong></div><span></span></div>
        <div class="player-actions">
          <button type="button" class="player-step player-prev" aria-label="Предыдущий этап">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 4v16M19 5 9 12l10 7z"/></svg>
          </button>
          <button type="button" class="button player-primary" autofocus>
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path class="player-pause-icon" d="M4 3h4v14H4zm8 0h4v14h-4z"/><path class="player-play-icon" d="M5 2l13 8-13 8z"/></svg>
            <span>Пауза</span>
          </button>
          <button type="button" class="player-step player-forward" aria-label="Следующий этап">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M19 4v16M5 5l10 7-10 7z"/></svg>
          </button>
        </div>
        <button type="button" class="button secondary player-foreground" hidden>С открытым экраном</button>
      </div>
    </div>`;
    const element = name => dialog.querySelector('.player-' + name);
    const phaseText = element('phase'), exercise = element('exercise'), dose = element('dose');
    const command = element('command'), lead = element('lead');
    const sideText = element('side');
    const timer = element('time'), next = element('next'), primary = element('primary');
    const action = primary.querySelector('span');
    const fill = element('fill'), prev = element('prev'), forward = element('forward');
    const leave = element('leave'), sound = element('sound');
    const playbackNote = element('playback'), foreground = element('foreground');
    const voiceToggle = element('voice'), notice = element('voice-notice'), retry = element('retry');
    let index = 0, mode = 'idle', timeout, pausedAt = 0, startedAt, speechOnReturn = false;
    let lastCount = '', currentSide = '';
    const technique = element('technique');
    let demo = null, demoId = '', demoPending = false;
    const voice = RoundsVoice.create(voiceStatus);
    let media = globalThis.RoundsPlayback?.available ? RoundsPlayback.open(plan, dialog, mediaChanged, () => tick()) : null;
    let wakeStatus = 'off';
    const screen = globalThis.RoundsPlayback?.screenLock?.(status => {
      wakeStatus = status;
      playbackStatus();
    });
    voiceToggle.checked = (media || voice.supported) && voiceEnabled;
    voiceToggle.disabled = !media && !voice.supported;
    retry.hidden = !voice.supported;
    if (!media && !voice.supported) voiceStatus('В этом браузере голосовые подсказки недоступны.');
    dialog.setAttribute('aria-description', plan.title);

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
      if (technique.hidden) return;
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

    function pauseTechnique() {
      if (technique.querySelector('.is-playing')) demoPending = true;
      demo?.pause();
    }

    function stage() {
      const phase = phases[index], item = items.get(phase.id), block = blocks.get(phase.id);
      const active = mode === 'running' || mode === 'paused';
      const working = mode === 'running' && phase.kind === 'work';
      dialog.dataset.stage = mode === 'running' ? phase.kind : mode;
      dialog.dataset.mode = mode;
      command.textContent = working ? 'Работа' : mode === 'paused' ? 'Пауза'
        : mode === 'error' ? 'Стоп' : mode === 'running' && phase.kind === 'rest' ? 'Отдых' : 'Готовься';
      phaseText.textContent = phase.kind === 'rest' && mode==='running' ? 'До следующего старта' : label(phase);
      element('count').textContent = 'Этап ' + (index + 1) + ' из ' + phases.length;
      if (theme) theme.content = getComputedStyle(dialog).backgroundColor;
      prev.disabled = !active || index === 0;
      forward.disabled = !active || index === phases.length - 1;
      const after = phases[index + 1];
      lead.textContent = working || mode==='paused' ? '' : 'После сигнала';
      exercise.textContent = item.name;
      const reps = block.reps ? block.reps + ' повт.' + (item.side ? ' на сторону' : '') + ' · ' : '';
      const upcoming = !working && after?.kind==='work' && phase.kind!=='work' ? label(after)+' · ' : '';
      dose.textContent = upcoming + reps + item.load;
      next.hidden = !working;
      next.querySelector('strong').textContent = !after ? 'Завершение тренировки'
        : after.id !== phase.id ? items.get(after.id).name : label(after);
      next.lastElementChild.textContent = after ? (after.kind === 'transition' ? 'Переход ' : '') + clock(after.seconds) : '';
      if (!working && technique.contains(document.activeElement)) primary.focus({preventScroll:true});
      technique.hidden = !working;
      if (working) showTechnique(item);
      else if (phase.kind!=='work') {
        demo?.close();
        demo = null;
        demoId = '';
      } else pauseTechnique();
    }

    function playbackStatus() {
      const notes = {ready:'Дорожка готова. Нажми, чтобы включить звук.',
        error:'Не удалось запустить фоновое аудио. Можно повторить запуск или продолжить с открытым экраном.'};
      const note = mode==='running' ? (wakeStatus==='active' ? 'Экран останется включённым' :
        wakeStatus==='unavailable' ? 'Экран может погаснуть' : '') : notes[mode];
      playbackNote.hidden = !note;
      playbackNote.textContent = note || '';
    }

    function controls() {
      const buttons = {loading:'Готовим аудио…', starting:'Запуск…', ready:'Начать со звуком',
        paused:'Продолжить', running:'Пауза', error:'Повторить запуск'};
      action.textContent = buttons[mode];
      primary.disabled = mode === 'loading' || mode === 'starting';
      leave.hidden = mode === 'running';
      foreground.hidden = mode !== 'error';
      voiceToggle.disabled = primary.disabled || mode === 'error' || (!media && !voice.supported);
      screen?.setActive(mode === 'running');
      playbackStatus();
    }

    function mediaChanged(state) {
      if (mode === 'closed' || mode === 'finished') return;
      clearTimeout(timeout);
      if (state === 'ended') { finish(); return; }
      if (state === 'paused') pauseTechnique();
      mode = state;
      stage();
      controls();
      tick();
    }

    function finish() {
      mode = 'finished';
      screen?.setActive(false);
      demo?.close();
      demo = null;
      technique.hidden = true;
      dialog.dataset.stage = 'finished';
      dialog.dataset.mode = mode;
      command.textContent = lead.textContent = '';
      if (theme) theme.content = getComputedStyle(dialog).backgroundColor;
      phaseText.textContent = '';
      element('count').textContent = '';
      exercise.textContent = 'Тренировка завершена';
      dose.textContent = '';
      sideText.textContent = '';
      timer.textContent = clock(0);
      prev.hidden = forward.hidden = true;
      next.hidden = sound.hidden = playbackNote.hidden = foreground.hidden = true;
      element('voice-label').hidden = notice.hidden = true;
      element('voice-options').hidden = !onRecord;
      action.textContent = onRecord ? 'Записать результат' : 'К плану';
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
        if (media) {
          timer.textContent = clock(0);
          fill.style.transform = 'scaleX(0)';
        }
        else { onPhase?.(null); finish(); announce(null); }
        return;
      }
      index = nextIndex;
      if (index !== previous) {
        stage();
        if (!media && mode === 'running') soundStatus(onPhase?.(phases[index]));
      }
      const phase = phases[index], item = items.get(phase.id);
      const remaining = ends[index] - elapsed;
      const seconds = Math.ceil(remaining / 1000);
      timer.textContent = clock(seconds);
      fill.style.transform = 'scaleX(' + seconds / phase.seconds + ')';
      const pace = RoundsModel.paceInstruction(phase, seconds);
      const side = pace || RoundsModel.sideInstruction(phase, item, seconds, false);
      technique.classList.toggle('is-left-side', side === item.sideCues?.second || (item.id === 'line-step' && phase.set % 2 === 0));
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

    function jump(to) {
      if (!phases[to] || (mode !== 'running' && mode !== 'paused')) return;
      // Seek the clock that owns the workout so the voice and timer stay together.
      const offset = ends[to - 1] || 0;
      if (media) media.seek(offset / 1000);
      else if (mode === 'paused') pausedAt = offset;
      else startedAt = Date.now() - offset;
      tick();
    }
    prev.onclick = () => jump(index - 1);
    forward.onclick = () => jump(index + 1);

    function pause() {
      if (media) { media.pause(); return; }
      tick();
      if (mode !== 'running') return;
      pausedAt = Date.now() - startedAt;
      clearTimeout(timeout);
      mode = 'paused';
      pauseTechnique();
      voice.stop();
      onActive?.(false);
      stage();
      controls();
    }

    function visibility() {
      if (document.hidden) { pauseTechnique(); return; }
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
      screen?.close();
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
      if (theme) theme.content = previousTheme;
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
    if (theme) theme.content = getComputedStyle(dialog).backgroundColor;
    if (media) media.load(voiceEnabled, true, 0);
    else startForeground();
  }

  // A test measures a finished task, not the playback position of a workout.
  function measure(kind, {onGesture,onPhase,onRelease,onResult}) {
    if (document.querySelector('.workout-player[open]')) return;
    const task = RoundsModel.checks[kind];
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player check-player';
    dialog.setAttribute('aria-label','Проверка нагрузки');
    dialog.innerHTML = `<div class="check-screen">
      <div class="check-prompt">
        <p class="player-command" role="status"></p>
        <div class="player-time" role="timer"></div>
        <h2></h2><p class="check-hint"></p>
      </div>
      <div class="player-controls">
        <div class="player-actions"><button class="player-primary" type="button" hidden>Готово</button></div>
        <button type="button" class="text-btn check-cancel">Отменить проверку</button>
      </div>
    </div>`;
    document.body.append(dialog);
    const label = dialog.querySelector('.player-command');
    const time = dialog.querySelector('.player-time');
    const title = dialog.querySelector('h2');
    const hint = dialog.querySelector('.check-hint');
    const stop = dialog.querySelector('.player-primary');
    const cancel = dialog.querySelector('.check-cancel');
    const voice = voiceEnabled ? globalThis.RoundsVoice?.create() : null;
    const lock = RoundsPlayback.screenLock(()=>{});
    let stage, started, result, timer;

    function enter(next,message,heading,instruction) {
      stage = dialog.dataset.stage = next;
      started = Date.now();
      label.textContent = message;
      title.textContent = heading;
      hint.textContent = instruction;
      stop.hidden = next!=='work';
      if (next==='work') stop.focus({preventScroll:true});
      if (next!=='ready') onPhase({kind:next});
      voice?.speak(message+'. '+heading, started+4500);
    }
    function finish(timedOut) {
      if (stage!=='work') return;
      const elapsed = Date.now()-started;
      result = {seconds:Math.min(90,Math.max(1,Math.round(elapsed/1000))),timedOut:timedOut || elapsed>=90000};
      enter('rest','Отдых',result.timedOut?'Время вышло':'Время — '+result.seconds+' с',
        'Отдохни минуту. После сигнала попробуй сказать полную фразу без паузы на вдох.');
      time.textContent = '01:00';
    }
    function tick() {
      if (!dialog.open) return;
      const elapsed = Math.max(0,Date.now()-started);
      if (stage==='ready' && elapsed>=5000) {
        enter('work','Работа',task.task,kind==='strength'
          ? 'Сначала поставь гирю на пол. Затем нажми «Готово».' : 'Левая и правая вместе — одна пара. Закончи в своём темпе.');
        time.textContent = '00:00';
      } else if (stage==='work' && elapsed>=90000) finish(true);
      else if (stage==='rest' && elapsed>=60000) {
        onPhase();
        dialog.close('complete');
      } else time.textContent = clock(stage==='work' ? Math.floor(elapsed/1000) :
        Math.ceil(((stage==='ready'?5000:60000)-elapsed)/1000));
    }
    function interrupt() {
      if (dialog.open && ((stage!=='rest' && document.hidden) || location.hash!=='#check')) dialog.close('interrupted');
    }
    stop.onclick = ()=>finish(false);
    cancel.onclick = ()=>dialog.close();
    dialog.onclose = ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',interrupt);
      window.removeEventListener('hashchange',interrupt);
      lock.close();
      voice?.close();
      const complete = dialog.returnValue==='complete';
      if (complete) setTimeout(onRelease,500); // Let the end-of-rest signal finish.
      else onRelease();
      dialog.remove();
      onResult(complete ? result : null,dialog.returnValue==='interrupted');
    };
    document.addEventListener('visibilitychange',interrupt);
    window.addEventListener('hashchange',interrupt);
    dialog.showModal();
    lock.setActive(true);
    onGesture(false);
    enter('ready','Готовься',task.task,'Начинай после сигнала. Держи ровный темп.');
    tick();
    timer=setInterval(tick,100);
  }

  globalThis.RoundsPlayer = {open, measure, prime(plan) {
    if (globalThis.RoundsPlayback?.available) RoundsPlayback.prime(plan, voiceEnabled);
  }};
})();
