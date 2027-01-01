(() => {
  'use strict';

  const voiceKey = 'rounds.voice.enabled';
  let voiceEnabled = true;
  try { voiceEnabled = localStorage.getItem(voiceKey) !== 'off'; } catch { /* Use the session preference. */ }

  function clock(seconds) {
    return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  }

  function commandControls(dialog,options,execute,enableAudio) {
    if (!RoundsVoice.canListen?.()) return;
    const host=dialog.querySelector(options.bell?'.bell-options':'.player-voice-options');
    const button=document.createElement('button');
    button.type='button';
    button.className='text-btn mic-toggle';
    button.textContent='Команды';
    button.setAttribute('aria-expanded','false');
    const panel=document.createElement('div'), status=document.createElement('p');
    panel.className='mic-help';
    panel.hidden=status.hidden=true;
    status.className='mic-status';
    status.setAttribute('role','status');
    const commands=options.bell ? '«Повтори» для задания. «Круг готов» для отметки без камеры. Паузы входят во время.' :
      '«Пауза», «Продолжай», «Повтори».';
    panel.innerHTML='<strong>Голосовые команды</strong><p>'+commands+'</p>'+
      '<p>Только с открытым экраном. Браузер может отправлять речь на распознавание. «Раунды» не сохраняют звук и текст.</p>'+
      '<button class="text-btn" type="button">Включить микрофон</button>';
    host.append(button);
    host.after(panel,status);
    let active=false,stop,timeout;
    const tell=message=>{
      clearTimeout(timeout);
      status.textContent=message;
      status.hidden=!message;
      if (message) timeout=setTimeout(()=>{status.hidden=true;},4700);
    };
    function show(open) {
      panel.hidden=!open;
      button.setAttribute('aria-expanded',String(open));
      button.textContent=active?'Выключить микрофон':open?'Закрыть':'Команды';
    }
    button.onclick=()=>{
      if (active) {stop?.();return;}
      show(panel.hidden);
      if (!panel.hidden) panel.scrollIntoView({block:'nearest'});
    };
    panel.querySelector('button').onclick=()=>{
      active=true;
      show(false);
      button.focus({preventScroll:true});
      tell('Включаем микрофон…');
      enableAudio?.(false);
      stop=RoundsVoice.listen(name=>{
        if (!dialog.open) return;
        const message=execute(name);
        if (button.isConnected) tell(message || 'Сейчас эта команда недоступна.');
      },(enabled,message)=>{
        active=enabled;
        show(false);
        tell(message || (enabled?'Слушаю команды':'Микрофон выключен'));
      });
    };
    return ()=>{
      stop?.();
      clearTimeout(timeout);
      panel.remove();
      status.remove();
      button.remove();
    };
  }

  function open(plan, {onGesture, onPhase, onActive, onRelease, onClose, onRecord, from=0, camera, getContext} = {}) {
    if (camera?.enabled() && plan.blocks.some(b=>RoundsLifting.kind(b.id))) plan={...plan,liftBreaks:true};
    const phases = RoundsModel.playerPhases(plan);
    if (!phases.length || document.querySelector('.workout-player[open]')) return camera?.close();
    const items = new Map(RoundsCatalog.items.map(item => [item.id, item]));
    const blocks = new Map(plan.blocks.map(block => [block.id, block]));
    let total = 0;
    const ends = phases.map(phase => (total += phase.seconds * 1000));
    const theme = document.querySelector('meta[name=theme-color]');
    const previousTheme = theme?.content;
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player';
    dialog.setAttribute('aria-label', plan.rehearsal ? 'Пробный раунд с соперником' : 'Таймер тренировки');
    dialog.innerHTML = `<div class="player-screen">
      <div class="player-readout">
        <div class="player-heading"><strong class="player-phase"></strong><span class="player-count"></span></div>
        <div class="player-command" role="status"></div>
        <div class="player-time" role="timer" aria-label="Оставшееся время"></div>
        <div class="player-meter" aria-hidden="true"><div class="player-fill"></div></div>
        <section class="lift-review" aria-label="Итог подхода" hidden></section>
        <div class="player-stage" role="status" aria-atomic="true">
          <p class="player-lead"></p><h2 class="player-exercise"></h2><p class="player-dose"></p><p class="player-side"></p>
          <p class="camera-result" hidden></p>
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
    if (plan.rehearsal) leave.textContent='Выйти из пробы';
    const playbackNote = element('playback'), foreground = element('foreground');
    const voiceToggle = element('voice'), notice = element('voice-notice'), retry = element('retry');
    let index = 0, mode = 'idle', timeout, pausedAt = from*1000, startedAt, speechOnReturn = false;
    let lastCount = '', currentSide = '', lastCue = '';
    const technique = element('technique');
    const cameraResult=dialog.querySelector('.camera-result');
    const liftReview=dialog.querySelector('.lift-review');
    let cameraIndex=-1;
    let demo = null, demoId = '', demoPending = false;
    const voice = RoundsVoice.create(voiceStatus,getContext);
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

    const boxing=RoundsTrack.boxingWorkout(plan);
    let closeCommands;
    function instruction(name) {
      if (name==='pause' && mode==='running') {
        pause();
        return 'Пауза';
      }
      if (name==='resume' && mode==='paused') {
        primary.click();
        return 'Продолжаем';
      }
      if (name!=='repeat' || mode!=='running') return;
      if (!voiceToggle.checked) return 'Сначала включи голос тренера.';
      const phase=phases[index];
      const left=Math.ceil((ends[index]-elapsedMs(Date.now()))/1000);
      const elapsed=phase.seconds-left;
      const event=phase.coaching?.events.findLast(e=>e.at<=elapsed);
      const nextCue=phase.coaching?.events.find(e=>e.at>elapsed);
      const gap=Math.min(left-5,nextCue ? nextCue.at-elapsed : Infinity);
      if (gap<3 || elapsed<3 || event && elapsed-event.at<2 || phase.kind==='rest' && camera && elapsed<16)
        return 'Скоро следующая подсказка.';
      const item=items.get(phase.id), block=blocks.get(phase.id);
      const words=event?.text || RoundsModel.phaseAnnouncement(phase,item,block,left);
      const clips=event?['coach:'+event.key]:RoundsTrack.announcement(phase,block,item,left);
      say(words,Date.now()+gap*1000,clips);
      return 'Повторяю подсказку';
    }
    function say(text, expiresAt, keys) {
      if (!voiceToggle.checked) return;
      speechOnReturn = document.hidden;
      voice.speak(text, expiresAt, keys, boxing);
    }

    function announce(phase, seconds) {
      const item=items.get(phase?.id), block=blocks.get(phase?.id);
      const keys=RoundsTrack.announcement(phase,block,item,seconds);
      say(RoundsModel.phaseAnnouncement(phase,item,block,seconds),undefined,keys);
    }

    function repeatCue() {
      lastCount = '';
      if (mode === 'running') tick(true);
      else if (mode === 'paused') say('Тренировка на паузе.',undefined,['test:pause']);
    }
    voiceToggle.onchange = () => {
      camera?.pause();
      if (!plan.rehearsal) {
        voiceEnabled = voiceToggle.checked;
        try { localStorage.setItem(voiceKey, voiceEnabled ? 'on' : 'off'); } catch { /* The choice still applies in this tab. */ }
      }
      if (media) {
        media.load(voiceToggle.checked, mode === 'running', media.position());
        return;
      }
      if (voiceToggle.checked) repeatCue();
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

    function elapsedMs(now = Date.now()) {
      return media ? media.position() * 1000 : mode === 'paused' ? pausedAt : now - startedAt;
    }

    function phaseTime() {
      return (elapsedMs() - (ends[index - 1] || 0)) / 1000;
    }

    function showTechnique(item) {
      if (technique.hidden) return;
      if (item.id !== demoId) {
        const hadFocus = technique.contains(document.activeElement);
        demo?.close();
        demo = RoundsTechnique.create(technique, item, phaseTime);
        demoId = item.id;
        demoPending = true;
        if (hadFocus) technique.querySelector('button').focus({preventScroll:true});
      }
      if (mode === 'running' && !document.hidden && demoPending) {
        demoPending = false;
        if (!phases[index].coaching) demo.play(true);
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
      if (plan.measuredLift && index===0 && mode==='running') {
        const counts=plan.measuredLift.counts;
        phaseText.textContent='Сохранено · '+Math.min(...counts)+' повт.'+(counts.length>1?' на сторону':'');
      }
      element('count').textContent = 'Этап ' + (index + 1) + ' из ' + phases.length;
      if (theme) theme.content = getComputedStyle(dialog).backgroundColor;
      prev.disabled = !active || index === 0;
      forward.disabled = !active || index === phases.length - 1;
      const after = phases[index + 1];
      lead.textContent = working || mode==='paused' ? '' : 'После сигнала';
      const task = phase.kind==='work' ? phase.coaching : after?.coaching;
      exercise.classList.toggle('is-coached',working && !!task);
      exercise.textContent = task?.title || item.name;
      const reps = block.reps ? block.reps + ' повт.' + (item.side ? ' на сторону' : '') + ' · ' : '';
      const upcoming = !working && after?.kind==='work' && phase.kind!=='work' ? label(after)+' · ' : '';
      const leadFoot = working && item.id==='line-step' ? (phase.set%2 ? 'Начни с правой ноги' : 'Начни с левой ноги') : '';
      const hint = task?.response ? RoundsCatalog.coach.cues[task.response] :
        block.pairs ? 'Ориентир · '+RoundsModel.pairCount(block.pairs) : leadFoot;
      dose.textContent = upcoming + reps + (hint ? hint+' · ' : '') +
        (task && !task.response ? item.name+' · ' : '') + item.load;
      if (phase.kind==='transition' && camera?.enabled() && RoundsCamera.angle(item.id)) {
        dose.textContent+=' · '+RoundsCamera.angle(item.id);
      }
      if (phase.between && mode==='running') {
        phaseText.textContent='До подготовки';
        lead.textContent='Дальше';
        exercise.textContent=items.get(after.id).name;
        dose.textContent='На подготовку ещё '+after.seconds+' с';
      }
      next.hidden = !working;
      next.querySelector('strong').textContent = !after ? (plan.rehearsal?'Конец пробы':'Завершение тренировки')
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
      if (mode!=='running') camera?.pause();
      playbackStatus();
    }

    function mediaChanged(state) {
      if (mode === 'closed' || mode === 'finished') return;
      clearTimeout(timeout);
      if (state === 'ended') { finish(); return; }
      if (state === 'paused') { pauseTechnique(); voice.stop(); }
      mode = state;
      stage();
      controls();
      tick();
    }

    function finish() {
      closeCommands?.();
      closeCommands=null;
      const last=camera?.end();
      camera?.close();
      cameraResult.hidden=true;
      if (camera) RoundsCamera.review(liftReview,last?.parts && last,true);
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
      if (camera?.rows.size) dose.textContent='Разбор по раундам доступен при записи результата.';
      if (camera?.sets.size) dose.textContent='Проверь счёт камеры при записи результата.';
      if (plan.rehearsal) {
        exercise.textContent='Пробный раунд завершён';
        dose.textContent='Дневник и программа не изменились.';
        const row=camera?.rows.get(1);
        if (row) {
          cameraResult.textContent=[RoundsCamera.line(row),RoundsCamera.detail(row),RoundsCamera.tip(row)].join('\n');
          cameraResult.hidden=false;
        } else if (camera) dose.textContent+=' Камере не хватило данных для разбора.';
      }
      sideText.textContent = '';
      timer.textContent = clock(0);
      prev.hidden = forward.hidden = true;
      next.hidden = sound.hidden = playbackNote.hidden = foreground.hidden = true;
      element('voice-label').hidden = notice.hidden = true;
      element('voice-options').hidden = !onRecord;
      action.textContent = onRecord ? 'Записать результат' : plan.rehearsal ? 'К выбору раунда' : 'К плану';
      primary.disabled = false;
      leave.textContent = 'К плану';
      leave.hidden = !onRecord;
      if (!media) onActive?.(false);
      primary.focus();
    }

    function syncCamera(phase,remaining) {
      if (!camera || mode!=='running') return;
      if (cameraIndex!==index) {
        const last=camera.end();
        cameraIndex=index;
        cameraResult.hidden=true;
        if (liftReview.contains(document.activeElement)) primary.focus({preventScroll:true});
        RoundsCamera.review(liftReview,phase.kind==='rest' && last?.parts && last,true);
        dialog.scrollTop=0;
        if (phase.id==='shadow-boxing' && phase.kind==='rest') {
          const row=camera.rows.get(phase.set);
          if (row) {
            const block=blocks.get(phase.id);
            const cameraRows=[...camera.rows.values()].filter(r=>r.set<=phase.set).sort((a,b)=>a.set-b.set);
            const stats=RoundsModel.boxingPace(block,{sets:phase.set,camera:cameraRows});
            const reaction=stats?.reaction, guard=stats?.guard;
            const seconds=n=>(n/1000).toFixed(2).replace('.',',');
            const share=([n,total])=>Math.round(100*n/total)+'%';
            const change=reaction?.end===phase.set?
              'Отклик · '+seconds(reaction.first)+' → '+seconds(reaction.last)+' с':
              guard?.end===phase.set?'Возвраты · '+share(guard.first)+' → '+share(guard.last):'';
            cameraResult.textContent=['Раунд '+row.set+' · '+RoundsCamera.line(row),change,RoundsCamera.tip(row)].filter(Boolean).join('\n');
            cameraResult.hidden=false;
          }
        }
      }
      if (RoundsLifting.kind(phase.id)) {
        if (phase.kind==='work') camera.watch(phase,phaseTime);
        if (phase.kind==='rest') camera.rest(camera.sets.get(phase.id+'/'+phase.set),
          phase.seconds-remaining,remaining,voiceToggle.checked);
        return;
      }
      if (phase.id!=='shadow-boxing') return;
      if (phase.kind==='work') camera.watch(phase,phaseTime);
      if (phase.kind==='rest') {
        const block=blocks.get(phase.id);
        camera.rest(camera.rows.get(phase.set),phase.seconds-remaining,remaining,voiceToggle.checked,
          !block.scenes?.[phase.set-1] && !plan.reduced ? (block.coach===1?'pairs':'commands') : '');
      }
    }

    function tick(repeatSpeech = false) {
      clearTimeout(timeout);
      if (mode !== 'running' && mode !== 'paused') return;
      const now = Date.now(), previous = index;
      const elapsed = elapsedMs(now);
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
      syncCamera(phase,remaining/1000);
      const seconds = Math.ceil(remaining / 1000);
      const shown=seconds+(phase.prepare || 0);
      timer.textContent = clock(shown);
      const span=phase.prepare || phase.afterTest ? RoundsModel.testProtocol.rest : phase.seconds;
      fill.style.transform = 'scaleX(' + shown / span + ')';
      const pace = RoundsModel.paceInstruction(phase, seconds);
      const signal = RoundsModel.coachSignal(phase,seconds);
      const cue = signal?.text || '';
      if (signal) {
        const title = cue || signal.demoTitle || phase.coaching.title;
        if (exercise.textContent!==title) exercise.textContent = title;
        if (phase.coaching.response && mode==='running') {
          const role = signal.film==='rivalReady' ? (signal.demoTitle?'Свободный бой с тенью':'Следи за соперником')
            : signal.film.startsWith('rival') ? 'Действие соперника' : 'Твой ответ';
          if (dose.textContent!==role) dose.textContent=role;
          if (plan.rehearsal) {
            const {response,events}=phase.coaching;
            const i=events.findIndex(e=>e.at>phase.seconds-seconds);
            const upcoming = i===-1 ? 'Конец пробы' : response==='guided' && i%2 ? 'Подсказка тренера' :
              'Ситуация '+(response==='guided'?i/2+1:i+1)+' из '+(response==='guided'?events.length/2:events.length);
            const label=next.querySelector('strong');
            if (label.textContent!==upcoming) label.textContent=upcoming;
          }
        }
        if (mode==='running' && !document.hidden) {
          demo.sync(signal, title);
        }
      }
      const side = pace || RoundsModel.sideInstruction(phase, item, seconds, false) ||
        (phase.kind==='transition' && phase.set===1 && item.cue) || '';
      technique.classList.toggle('is-left-side', side === item.sideCues?.second || (item.id === 'line-step' && phase.set % 2 === 0));
      const sideChanged = side !== currentSide;
      if (sideChanged) {
        currentSide = side;
        sideText.textContent = side;
      }

      if (!media && mode === 'running') {
        const count = RoundsModel.roundCountdown(phase, phases[index + 1], seconds, items);
        if (count) {
          if (count !== lastCount || index !== previous) say(count, now + remaining - (seconds - 1) * 1000,['count:'+seconds]);
        } else if (index !== previous || repeatSpeech) announce(phase, seconds);
        else if (cue && lastCue!==cue) {
          const event=phase.coaching.events.find(e=>e.at===signal.at);
          say(cue,now+Math.min(3000,remaining),['coach:'+event.key]);
        } else if (sideChanged && side) {
          const keys=pace ? (pace===RoundsModel.paceChanges[0].text?['faster','time:15']:['steady'])
            : ['change:'+item.id,'second:'+item.id];
          say(pace || RoundsModel.sideInstruction(phase,item,seconds),undefined,keys);
        }
        lastCue = cue;
        lastCount = count;
      }
      if (mode === 'running') timeout = setTimeout(tick, Math.ceil(remaining % 1000) || 1000);
    }

    function jump(to) {
      if (!phases[to] || (mode !== 'running' && mode !== 'paused')) return;
      voice.stop();
      camera?.discard();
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
      if (document.hidden) {
        pauseTechnique();
        if (!media) leavePage();
        return;
      }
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
    function exitRehearsal() { close(false); }
    function close(record) {
      if (mode === 'closed') return;
      mode = 'closed';
      closeCommands?.();
      closeCommands=null;
      camera?.close();
      screen?.close();
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pageshow', visibility);
      window.removeEventListener('pagehide', leavePage);
      window.removeEventListener('hashchange',exitRehearsal);
      demo?.close();
      media?.close();
      voice.close();
      onActive?.(false);
      onRelease?.();
      dialog.close();
      dialog.remove();
      if (theme) theme.content = previousTheme;
      if (record && onRecord) onRecord(camera && [...camera.rows.values()].sort((a,b)=>a.set-b.set),
        camera && [...camera.sets.values()].sort((a,b)=>a.set-b.set));
      else onClose?.();
    }

    primary.onclick = () => {
      if (mode === 'finished') return close(true);
      if (mode === 'running') return pause();
      if (mode === 'error') return media.load(voiceToggle.checked, true, media.position());
      if (media) return media.play();
      startForeground();
    };

    function startForeground() {
      if (media) {
        pausedAt = media.position() * 1000;
        media.close();
        media = null;
        voiceToggle.checked = voice.supported && voiceToggle.checked;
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
    if (plan.rehearsal) window.addEventListener('hashchange',exitRehearsal);
    document.body.append(dialog);
    camera?.attach(dialog);
    if (onRecord) closeCommands=commandControls(dialog,{},instruction,onGesture);
    stage();
    timer.textContent = clock(phases[0].seconds+(phases[0].prepare || 0)-from);
    dialog.showModal();
    if (theme) theme.content = getComputedStyle(dialog).backgroundColor;
    if (media) media.load(voiceEnabled, true, from);
    else startForeground();
  }

  function checkDialog(name,controls) {
    const dialog = document.createElement('dialog');
    dialog.className = 'workout-player check-player';
    dialog.setAttribute('aria-label',name);
    dialog.innerHTML = `<div class="check-screen">
      <div class="check-prompt">
        <p class="player-count"></p>
        <p class="player-command" role="status"></p>
        <div class="player-time" role="timer" aria-label="Оставшееся время"></div>
        <h2></h2><p class="check-hint" role="status"></p>
      </div>
      <div class="player-controls">
        <div class="player-technique" hidden></div>
        ${controls}
      </div>
    </div>`;
    document.body.append(dialog);
    const position = dialog.querySelector('.player-count');
    const label = dialog.querySelector('.player-command');
    const time = dialog.querySelector('.player-time');
    const title = dialog.querySelector('h2');
    const hint = dialog.querySelector('.check-hint');
    const technique = dialog.querySelector('.player-technique');
    return {dialog,position,label,time,title,hint,technique};
  }

  // A fixed pace needs one clock for speech, motion and scoring. Schedule only
  // the current round, never a faster one before the athlete confirms the rest.
  function pacedBoxing({preview=false,onResult,camera}) {
    const M=RoundsModel, {steps,ready,sample}=M.paceTest;
    const item=RoundsCatalog.items.find(i=>i.id===steps[0].id);
    const origin=location.hash, rounds=[];
    const {dialog,position,label,time,title,hint,technique}=checkDialog('Бокс по командам',`
      <div class="check-log" hidden>
        <p class="camera-result" hidden></p>
        <div class="pace-misses">
          <label for="pace-count">Пропуски <span></span></label>
          <input id="pace-count" aria-describedby="pace-hint" type="number" inputmode="numeric" name="count" min="0" step="1" autocomplete="off" required>
          <button type="button" class="text-btn">Без пропусков</button>
        </div>
        <fieldset class="options-list"><legend>Усилие</legend>
          <div class="fit-choices">
            <label><input name="effort" type="radio" value="easy">Легко</label>
            <label><input name="effort" type="radio" value="right">В самый раз</label>
            <label><input name="effort" type="radio" value="hard">Тяжело</label>
          </div>
        </fieldset>
      </div>
      <button type="button" class="text-btn check-stop">Отменить проверку</button>`);
    dialog.classList.add('pace-player');
    hint.id='pace-hint';
    const log=dialog.querySelector('.check-log'), count=log.querySelector('[name=count]');
    const cameraResult=log.querySelector('.camera-result');
    const stop=dialog.querySelector('.check-stop'), lock=RoundsPlayback.screenLock(()=>{});
    const restoreSession=RoundsPlayback.playbackSession();
    let audio, voice, timer, timeout, demo, stage, started, end, phase, result;
    let step=preview?sample:steps[0], reminded=false;
    const elapsed=()=>Math.max(0,audio.currentTime-started);
    const progress=()=>preview?'Без записи в дневник':'Раунд '+step.set+' из '+step.sets;
    const rhythm=()=> 'Каждые '+step.interval+' с';
    function enter(next,at,seconds) {
      stage=dialog.dataset.stage=next;
      started=at;
      end=at+seconds;
      position.textContent=progress();
      time.textContent=clock(seconds);
      dialog.scrollTop=0;
      log.hidden=next!=='rest';
      technique.hidden=next!=='work';
      if (next==='ready') {
        label.textContent='Готовься';
        title.textContent=rhythm()+' · '+step.target+' связок';
        hint.textContent=camera?.enabled()?'После команды верни руки в защиту. Проверь счёт на отдыхе.':'По голосу выполни связку и вернись в стойку. Считай пропуски.';
      } else if (next==='work') {
        label.textContent=preview?'Пример':'Работа';
        if (!preview) stop.textContent='Завершить досрочно';
        phase={coaching:step,seconds:step.work,set:step.set};
        camera?.watch(phase,elapsed);
        demo=RoundsTechnique.create(technique,item,elapsed);
      } else {
        demo.close();
        demo=null;
        label.textContent='Отдых';
        const stats=camera?.end();
        const known=stats && !stats.unknown && stats.seen>=85;
        rounds.push({id:step.id,seconds:step.work,count:'',effort:'',...(stats && {camera:stats})});
        count.value=known?String(RoundsBoxing.misses(stats)):'';
        cameraResult.hidden=!stats;
        if (stats) cameraResult.textContent=known ? RoundsCamera.tip(stats) :
          'Не всё видно. Введи число пропусков за весь раунд.';
        count.max=step.target;
        log.querySelector('label span').textContent='из '+step.target;
        for (const input of log.querySelectorAll(':checked')) input.checked=false;
        reminded=false;
        record();
      }
    }
    function record() {
      const row=rounds.at(-1), next=steps[step.set];
      const invalid=!count.validity.valid && !!(count.value || count.validity.badInput);
      count.setAttribute('aria-invalid',String(invalid));
      row.count=count.validity.valid ? step.target-count.valueAsNumber : '';
      row.effort=log.querySelector(':checked')?.value || '';
      title.textContent=row.count===''?'Сколько связок пропустил?':'Выполнено '+row.count+' из '+step.target;
      hint.textContent=invalid ? 'Введи целое число от 0 до '+step.target+'.'
        : row.count==='' || !row.effort ? (next?'Проверь счёт и отметь усилие до сигнала «Пять».':'Проверь счёт и отметь усилие.')
        : !next ? 'После сигнала попробуй спокойно произнести целую фразу.'
        : M.pacePassed(step,row) ? 'Дальше тренер даст команду каждые '+next.interval+' с.'
        : row.effort==='hard' ? 'Было тяжело. Остановимся на этом раунде.'
        : 'Остановимся. Для ускорения нужно '+step.minimum+' из '+step.target+' связок.';
    }
    function rest(left) {
      const row=rounds.at(-1), next=steps[step.set], missing=row.count==='' || !row.effort;
      camera?.rest(row.camera,step.rest-left,left);
      if (next && !reminded && left<=20 && left>ready+5) {
        reminded=true;
        if (missing) voice.play('pace:log',audio.currentTime);
      }
      if (!result && left<=ready) {
        // A suspended tab must not play several overdue countdowns at once.
        if (next && left<ready-0.5) return dialog.close('interrupted');
        if (next && !missing && M.pacePassed(step,row)) {
          count.blur();
          step=next;
          voice.round(step,end);
          enter('ready',end-ready,ready);
          return;
        }
        result=next && missing?'stopped':'complete';
        if (next) {
          count.blur();
          log.hidden=true;
          title.textContent=missing?'Не все ответы записаны':'Проверка завершена';
          hint.textContent='После сигнала проверь результаты.';
          voice.play('pace:stop',audio.currentTime);
        }
        voice.play(988,end);
      }
      if (left<=0) dialog.close(result);
    }
    function tick() {
      if (!dialog.open) return;
      const left=end-audio.currentTime;
      if (stage==='rest') rest(left);
      else if (left<=0) {
        if (stage==='ready') enter('work',end,step.work);
        else if (preview) return dialog.close();
        else enter('rest',end,step.rest);
      }
      const display=clock(Math.max(0,Math.ceil(end-Math.max(started,audio.currentTime))));
      if (time.textContent!==display) time.textContent=display;
      if (stage!=='work') return;
      const now=elapsed(), signal=M.coachSignal(phase,step.work-now);
      const cue=signal.text || (now<M.paceTest.lead && !preview?'Приготовься к первой связке':'В стойку');
      const number=step.events.filter(e=>e.at<=now).length;
      const detail=rhythm()+' · '+(number?'Связка '+number+' из '+step.target:step.target+' связок');
      if (title.textContent!==cue) title.textContent=cue;
      if (hint.textContent!==detail) hint.textContent=detail;
      demo.sync(signal,cue);
    }
    function halt() {
      if (!preview && stage==='work') {
        const seconds=Math.min(step.work,Math.floor(elapsed()));
        if (M.paceOpportunities(step,seconds)) {
          const stats=camera?.end(seconds);
          rounds.push({id:step.id,seconds,count:stats && !stats.unknown && stats.seen>=85 ? stats.ok : '',effort:'',...(stats && {camera:stats})});
        }
      }
      dialog.close('stopped');
    }
    function interrupt() {
      if (dialog.open && (document.hidden || location.hash!==origin || (timer && audio.state!=='running'))) dialog.close('interrupted');
    }
    log.oninput=record;
    log.querySelector('button').onclick=()=>{ count.value='0'; record(); };
    stop.onclick=halt;
    dialog.oncancel=e=>{ e.preventDefault(); halt(); };
    dialog.onclose=()=>{
      camera?.close();
      clearTimeout(timeout);
      clearInterval(timer);
      document.removeEventListener('visibilitychange',interrupt);
      window.removeEventListener('hashchange',interrupt);
      demo?.close();
      lock.close();
      const reason=dialog.returnValue;
      restoreSession?.();
      if (audio) {
        audio.onstatechange=null;
        const release=()=>audio.close().catch(()=>{});
        if (reason===result) setTimeout(release,230);
        else release();
      }
      dialog.remove();
      const keep=!preview && rounds.length && reason!=='interrupted';
      onResult(keep ? {rounds,stopped:reason!=='complete'} : null,reason==='interrupted');
    };
    document.addEventListener('visibilitychange',interrupt);
    window.addEventListener('hashchange',interrupt);
    dialog.dataset.stage='ready';
    title.textContent='Загружаем голос тренера…';
    if (preview) stop.textContent='К проверке';
    dialog.showModal();
    lock.setActive(true);
    function failed() {
      if (!dialog.open || timer) return;
      camera?.close();
      dialog.dataset.stage='error';
      title.textContent='Не удалось включить голос';
      hint.textContent='Проверь подключение и запусти ещё раз. Если голос не загрузится, обнови приложение.';
      stop.textContent='К проверке';
    }
    async function start() {
      try {
        audio=new (window.AudioContext || window.webkitAudioContext)();
        camera?.attach(dialog,audio);
        timeout=setTimeout(failed,15000);
        const [,clips]=await Promise.all([audio.resume(),RoundsTrack.paceVoice(audio)]);
        if (!dialog.open || dialog.dataset.stage==='error') return;
        if (audio.state!=='running') return failed();
        clearTimeout(timeout);
        voice=clips;
        const at=audio.currentTime+0.12;
        voice.round(step,at+(preview?0:ready));
        enter(preview?'work':'ready',at,preview?step.work:ready);
        tick();
        timer=setInterval(tick,70);
        audio.onstatechange=interrupt;
      } catch { failed(); }
    }
    start();
  }

  // Measure each effort separately. Ending a strength set early starts a full rest.
  function measure(kind, steps, options) {
    if (!steps.length || document.querySelector('.workout-player[open]')) return options.camera?.close();
    if (kind==='boxing') return pacedBoxing(options);
    const {onGesture,onPhase,onRelease,onResult,camera}=options, origin=location.hash;
    const items = new Map(RoundsCatalog.items.map(item=>[item.id,item]));
    const rounds = [];
    const {dialog,position,label,time,title,hint,technique}=checkDialog(
      'Проверка силовой выносливости',`
        <div class="check-log" hidden>
          <section class="lift-review" aria-label="Итог подхода" hidden></section>
          <label>Чистые повторы за ${steps[0].work} с <input name="count" type="number" inputmode="numeric" min="0" step="1"></label>
          <fieldset class="options-list"><legend>Запас повторов</legend>
            <div class="fit-choices">
              <label><input name="effort" type="radio" value="easy">4+</label>
              <label><input name="effort" type="radio" value="right">2–3</label>
              <label><input name="effort" type="radio" value="hard">0–1</label>
            </div>
          </fieldset>
        </div>
        <button type="button" class="text-btn check-stop" hidden>Завершить досрочно</button>
        <button type="button" class="text-btn check-cancel">Отменить проверку</button>`);
    const log = dialog.querySelector('.check-log');
    const count = log.querySelector('[name=count]');
    const review=log.querySelector('.lift-review');
    let result;
    const stop = dialog.querySelector('.check-stop');
    const cancel = dialog.querySelector('.check-cancel');
    const voice = voiceEnabled ? globalThis.RoundsVoice?.create(null,options.getContext) : null;
    const lock = RoundsPlayback.screenLock(()=>{});
    let index = 0, stage, started, end, timer, demo, lastSecond;

    function restHint() {
      const after = steps[index+1];
      if (!after) return 'После сигнала попробуй спокойно произнести целую фразу.';
      if (tooHard()) return 'Проверка закончится после отдыха. Продолжать не нужно.';
      return 'Дальше — '+(after.set>1?'второй подход':items.get(after.id).name.toLowerCase())+'.';
    }
    function effort() {
      return log.querySelector(':checked')?.value || '';
    }
    function tooHard() {
      return effort()==='hard' || count.valueAsNumber===0;
    }
    function enter(next) {
      const step = steps[index], item = items.get(step.id);
      stage = dialog.dataset.stage = next;
      started = Date.now();
      const seconds = next==='ready' ? 5 : step[next];
      end = started + seconds*1000;
      lastSecond = 0;
      const working = next==='work', resting = next==='rest';
      const sequence = 'Подход '+step.set+' из '+step.sets;
      position.textContent = 'Упражнение '+(Math.floor(index/step.sets)+1)+' из '+steps.length/step.sets+' · '+sequence;
      label.textContent = working?'Работа':resting?'Отдых':'Готовься';
      time.textContent = clock(seconds);
      title.textContent = item.name;
      hint.textContent = resting ? restHint() :
        item.load+' · '+step.work+' секунд. Считай только чистые повторы.';
      cancel.hidden = next!=='ready';
      stop.hidden = next==='ready';
      log.hidden = !resting;
      technique.hidden = !working;
      demo?.close();
      demo = null;
      if (working) {
        camera?.pause();
        if (camera && RoundsLifting.kind(step.id)) {
          camera.watch({...step,seconds:step.work,test:true},()=>(Date.now()-started)/1000);
        }
        demo = RoundsTechnique.create(technique,item);
        demo.play(true);
      }
      dialog.scrollTop = 0;
      if (next==='ready') return;
      onPhase({kind:next});
      const cue = resting ? 'Отдых. '+(seconds===120?'Две минуты. ':'Одна минута. ')+hint.textContent :
        'Работа. '+sequence+'. '+item.name+'. '+hint.textContent;
      const after=steps[index+1];
      const keys=resting ? ['rest','time:'+seconds]
        : ['bell:work','set:'+step.set,'of:'+step.sets,'name:'+step.id,'time:'+step.work,'test:count'];
      if (resting && !after) keys.push('test:talk');
      else if (resting) keys.push('next',after.set>1?'set:2':'name:'+after.id);
      voice?.speak(cue,started+10000,keys);
    }
    function recordWork(stopped=false) {
      const {id,work} = steps[index];
      const seconds = stopped ? Math.max(1,Math.min(work,Math.floor((Date.now()-started)/1000))) : work;
      rounds.push({id,seconds,count:'',effort:''});
      result=camera?.end(seconds);
      if (camera) RoundsCamera.review(review,result);
      count.value=result && !result.parts[0].reason ? result.parts[0].count : '';
      for (const input of log.querySelectorAll(':checked')) input.checked = false;
    }
    function recordRest() {
      rounds[index].count = count.validity.valid && Number.isSafeInteger(count.valueAsNumber) ? count.valueAsNumber : '';
      rounds[index].effort = effort();
    }
    function finish(why) {
      if (!dialog.open) return;
      if (stage==='work') recordWork(true);
      if (stage==='rest') recordRest();
      if (rounds.length && why!=='interrupted') onPhase();
      dialog.close(why);
    }
    function tick() {
      if (!dialog.open) return;
      const left = Math.ceil((end-Date.now())/1000);
      if (left<=0) {
        if (stage==='ready') return enter('work');
        if (stage==='work') {
          recordWork();
          return enter('rest');
        }
        if (!steps[index+1]) return finish('complete');
        if (tooHard()) return finish('stopped');
        recordRest();
        index++;
        return enter('work');
      }
      if (left===lastSecond) return;
      lastSecond = left;
      time.textContent = clock(left);
      if (stage==='rest' && result && !tooHard() && steps[index].rest-left>=9) {
        camera.rest(result,steps[index].rest-left,left,voiceEnabled);
      }
      if (left<=5 && (stage!=='rest' || (steps[index+1] && !tooHard()))) {
        voice?.speak(['','Один','Два','Три','Четыре','Пять'][left],end-(left-1)*1000,['count:'+left]);
      }
    }
    function interrupt() {
      if (document.hidden || location.hash!==origin) finish('interrupted');
    }
    log.oninput = ()=>{
      const message = count.validity.valid && (!count.value || Number.isSafeInteger(count.valueAsNumber))
        ? restHint() : 'Введи целое число от нуля и выше.';
      if (hint.textContent===message) return;
      hint.textContent = message;
      if (tooHard() && steps[index+1]) {
        camera?.pause();
        voice?.speak(message,end,['test:stop']);
      }
    };
    stop.onclick = ()=>finish('stopped');
    cancel.onclick = ()=>dialog.close();
    dialog.oncancel = e=>{ e.preventDefault(); finish('stopped'); };
    dialog.onclose = ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',interrupt);
      window.removeEventListener('hashchange',interrupt);
      demo?.close();
      lock.close();
      voice?.close();
      camera?.close();
      const complete = dialog.returnValue==='complete';
      if (rounds.length && dialog.returnValue!=='interrupted') setTimeout(onRelease,500); // Let the signal finish.
      else onRelease();
      dialog.remove();
      onResult(rounds.length ? {rounds,stopped:!complete} : null,dialog.returnValue==='interrupted');
    };
    document.addEventListener('visibilitychange',interrupt);
    window.addEventListener('hashchange',interrupt);
    camera?.attach(dialog);
    dialog.showModal();
    lock.setActive(true);
    onGesture(false);
    enter('ready');
    tick();
    timer=setInterval(tick,100);
  }

  // Manual taps and observed laps share one stopwatch, including all rests.
  function bellWorkout(task,sound,onResult,camera,best) {
    if (document.querySelector('.workout-player[open]')) return camera?.close();
    const probe=task.probe===true;
    const items=new Map([...RoundsCatalog.items,...RoundsCatalog.bellItems].map(i=>[i.id,i]));
    const {dialog,position,label,time,title,hint,technique}=checkDialog(probe?'Пробный круг · '+task.name:task.name,`
      <div class="bell-board"></div>
      <div class="player-actions"><button type="button" class="player-primary" autofocus></button></div>
      <div class="bell-options">
        <label class="player-voice-label"><input type="checkbox" class="player-voice">Голос</label>
        <button type="button" class="text-btn bell-undo" hidden>Отменить круг</button>
        <button type="button" class="text-btn bell-stop">Выйти</button>
      </div>
      <p class="bell-audio" role="status" hidden></p>`);
    dialog.classList.add('bell-player');
    const counter=document.createElement('p');
    counter.hidden=true;
    counter.className='bell-counter';
    counter.setAttribute('role','status');
    title.before(counter);
    const report=document.createElement('p');
    report.hidden=true;
    report.className='bell-report';
    report.setAttribute('role','status');
    hint.before(report);
    const board=dialog.querySelector('.bell-board'),action=dialog.querySelector('.player-primary');
    const stop=dialog.querySelector('.bell-stop'),undo=dialog.querySelector('.bell-undo');
    const voice=dialog.querySelector('.player-voice'), audioNote=dialog.querySelector('.bell-audio');
    const splits=[], laps=[], limit=task.limit*1000;
    const auto=()=>camera?.enabled();
    let carry=false, lostAt=-Infinity, closeCommands;
    const lock=RoundsPlayback.screenLock(()=>{});
    const speech=RoundsVoice.create(message=>{
      if (!message) return;
      audioNote.hidden=false;
      audioNote.textContent=message;
    },sound.getContext);
    const warm=RoundsModel.testProtocol.warmup;
    let start=Date.now()+(probe?10000:300000), stage='', last=-1, timer, demo, result;
    const elapsed=()=>Math.min(limit,Date.now()-start);
    const remaining=()=>Math.max(0,(splits.at(-1)||0)+RoundsModel.bellRest(task,splits)-elapsed());
    function quiet() { speech.stop(); }
    function announce(keys,text,seconds=12) {
      if (!voice.checked || document.hidden) return;
      speech.speak(text,Date.now()+seconds*1000,keys);
    }
    function film(item) {
      demo?.close();
      technique.hidden=!item;
      technique.classList.remove('is-left-side');
      demo=item && RoundsTechnique.create(technique,item);
      demo?.play(true);
    }
    function showMove(index) {
      const line=board.children[index];
      if (line?.getAttribute('aria-expanded')!=='true') {
        for (const b of board.children) b.setAttribute('aria-expanded',String(b===line));
        film(line && items.get(task.moves[index]));
      }
      const active=laps[splits.length];
      technique.classList.toggle('is-left-side',active?.move===index && task.moves[index]!=='bird-dog' && !!active.side);
    }
    function dose(n,step) {
      return step?RoundsModel.spokenCount(n,'шаг','шага','шагов'):RoundsModel.spokenCount(n,'повторение','повторения','повторений');
    }
    // The benchmark was recorded as whole phrases. Other doses still use the exact row.
    function fullCue(id,n,side) {
      if (id==='double-deadlift' && n===10) return 'bell:ten';
      if (id==='goblet-squat' && n===8) return 'bell:eight';
      if (id==='row' && n===6 && side!==undefined) return side?'bell:left':'bell:right';
    }
    function list(index,read,replay=false) {
      const row=task.rows[index], keys=['circuit:'+(index+1)], words=['Круг '+(index+1)];
      if (!replay) {
        board.replaceChildren();
        keys.unshift(index?'bell:work':'bell:start');
      }
      for (const [j,id] of task.moves.entries()) {
        const item=items.get(id), n=row[j], step=id.endsWith('-march');
        if (!replay) {
          const line=document.createElement('button'), number=document.createElement('strong');
          line.type='button';
          number.textContent=(task.sides[j]===2?n+' + '+n:n)+(step?' ш.':'');
          const name=document.createElement('span');
          name.textContent=item.name;
          const load=document.createElement('small');
          load.textContent=item.load+(item.side?(id==='bird-dog'?' · чередуй':' · справа, слева'):'');
          name.append(load);
          line.append(number,name);
          line.setAttribute('aria-expanded','false');
          line.onclick=()=>{
            const open=line.getAttribute('aria-expanded')!=='true';
            showMove(open?j:-1);
            if (open) technique.scrollIntoView({block:'nearest'});
          };
          board.append(line);
        }
        const whole=fullCue(id,n);
        if (whole) keys.push(whole);
        else keys.push('name:'+id,(step?'steps:':'reps:')+n);
        words.push(item.name+', '+dose(n,step));
        if (item.side) {
          keys.push(id==='bird-dog'?'bell:alternate':'bell:side');
          words.push(id==='bird-dog'?'Чередуй стороны':'На каждую сторону. Сначала справа, потом слева');
        }
      }
      if (read) announce(keys,words.join('. '),stage==='rest'?Math.min(25,remaining()/1000-5):25);
    }
    function instruction(name) {
      if (result) return;
      const i=splits.length;
      if (name==='lap') {
        if (auto()) return 'Круг отмечает камера.';
        if (stage!=='work' || elapsed()>=limit || elapsed()-(splits.at(-1)||0)-RoundsModel.bellRest(task,splits)<3000) return;
        action.click();
        return 'Круг '+(i+1)+' готов';
      }
      if (name==='pause' || name==='resume') return 'Паузы входят в общее время.';
      if (name!=='repeat') return;
      if (!voice.checked) return 'Сначала включи голос тренера.';
      if (stage==='rest' && remaining()<10000 || stage==='ready' || limit-elapsed()<8000)
        return 'Скоро следующая подсказка.';
      if (stage.startsWith('warm')) {
        const item=items.get(warm[Number(stage.at(-1))].id);
        announce(['warmup','name:'+item.id],'Разминка. '+item.name);
      } else if (stage==='work' && auto()) cue(i,laps[i],false);
      else list(i,true,true);
      return 'Повторяю подсказку';
    }
    function checkpoint() {
      const current=RoundsModel.bellCheckpoint(task,splits,laps,best);
      if (!current) return;
      const {round,ms,diff,delta,check}=current;
      const value=document.createElement('strong');
      value.textContent='Круг '+round+' за '+clock(Math.ceil(ms/1000));
      const gap=diff!==undefined && Math.round(Math.abs(diff)/1000);
      const comparison=check?'Сверь повторы после финиша.':
        diff!==undefined ? (gap?'С начала на '+gap+' с '+(diff<0?'быстрее':'медленнее')+', чем в лучшей попытке.':'Вровень с лучшей попыткой.'):
        delta===undefined?'':delta===0?'Темп как в первом круге':
        (task.sizes[0]===task.sizes[round-1]?'Время круга':'Время на повтор')+' к первому · '+(delta>0?'+':'−')+Math.abs(delta)+'%';
      report.replaceChildren(value,comparison);
      report.hidden=false;
      if (check) return ['bell:check','Сверь повторы после финиша.'];
      if (delta>=10) return ['coach:steady',RoundsCatalog.coach.cues.steady];
      if (delta<=-10) return ['lift:tempo','Сверь темп.'];
    }
    function cue(lap,{move,side,counts},first) {
      const id=task.moves[move], item=items.get(id), n=task.rows[lap][move], step=id.endsWith('-march');
      const done=id==='bird-dog'?counts[move][0]+counts[move][1]:counts[move][side];
      const remaining=id==='bird-dog' && done?2*n-done:n-done;
      const round=probe?task.round:lap+1;
      const keys=first?[lap?'bell:work':'bell:start','circuit:'+round]:[];
      const words=first?['Круг '+round]:[];
      const whole=!done && fullCue(id,n,side);
      if (whole) keys.push(whole);
      if (item.side && id!=='bird-dog') {
        if (side && !done) {
          if (!whole) keys.push('change:'+id);
          words.push(item.sideCues.change);
        }
        const key=side?'second':'first';
        if (!whole) keys.push(key+':'+id);
        words.push(item.sideCues[key]);
      } else {
        if (!whole) keys.push('name:'+id);
        words.push(item.name);
      }
      if (done) keys.push('bell:more');
      if (!whole) keys.push((step?'steps:':'reps:')+remaining);
      words.push((done?'Ещё ':'')+dose(remaining,step));
      if (id==='bird-dog') {
        keys.push(done?'bell:alternate':'bell:each');
        words.push((done?'':'На каждую сторону. ')+'Чередуй стороны.');
      }
      announce(keys,words.join('. '));
    }
    function observe(i,now) {
      if (stage!=='work' || result || splits.length!==i || !auto()) return;
      const ms=elapsed();
      if (ms>=limit) return finish(limit);
      const prev=laps[i];
      laps[i]=now;
      if (now.done) {
        carry=now.nextLap!==undefined;
        return mark(carry?Math.round(now.nextLap*1000):ms);
      }
      const {move,side,counts,unseen}=now, id=task.moves[move];
      const alternate=id==='bird-dog', n=task.rows[i][move];
      const sideText=!alternate && task.sides[move]===2?(side?'Левая рука':'Правая рука'):'';
      const changed=!prev || prev.move!==move || (!alternate && prev.side!==side);
      if (changed) {
        if (demo) showMove(move);
        for (const [j,line] of [...board.children].entries()) {
          if (j===move) line.setAttribute('aria-current','step');
          else line.removeAttribute('aria-current');
          if (j<move) {
            const full=counts[j].every(c=>c===task.rows[i][j]);
            if (!full) line.querySelector('strong').textContent=counts[j].join('+')+'/'+task.rows[i][j];
            line.querySelector('small').textContent=full && !now.review.includes(j)?'Готово':'Сверить после финиша';
          }
        }
        const item=items.get(id);
        title.textContent=item.name;
        if (sideText) board.children[move].querySelector('small').textContent=sideText+' · '+item.load;
        cue(i,now,!prev);
      }
      const count=alternate?counts[move][0]+counts[move][1]:counts[move][side];
      const target=alternate?n*2:n;
      const value=count+' / '+target;
      if (counter.textContent!==value) {
        counter.textContent=value;
      }
      counter.setAttribute('aria-label',title.textContent+' · '+(sideText?sideText+' · ':'')+count+' из '+target);
      if (unseen!==prev?.unseen) label.textContent=unseen?'Вернись в кадр':'Работа';
      const help=unseen?'Время идёт. Счёт возобновится сам.':alternate?'Чередуй стороны · по '+n:
        sideText || (id.endsWith('-march')?'Шаги на месте':'Камера считает повторы');
      if (hint.textContent!==help) hint.textContent=help;
      if (unseen && ms-lostAt>15000) {
        lostAt=ms;
        announce(['bell:lost'],'Тебя не видно. Проверь, что ты в кадре.');
      }
    }
    function manual(reason) {
      if (result || !dialog.open) return;
      if (probe) return finish(Math.max(0,elapsed()),reason || 'Камера отключилась. Проверь доступ и повтори пробу.');
      if (stage==='work') {
        delete dialog.dataset.counting;
        label.textContent='Работа';
        counter.hidden=title.hidden=true;
        action.hidden=false;
        film(null);
        list(splits.length,false);
        hint.textContent='Дальше отмечай круги кнопкой. Сверишь счёт после финиша.';
      }
      announce(['bell:manual'],'Камера выключена. Отмечай круги кнопкой.');
    }
    function enter(next) {
      if (stage===next) return;
      stage=next;
      last=-1;
      quiet();
      film(null);
      dialog.scrollTop=0;
      const warming=next.startsWith('warm'), working=next==='work', resting=next==='rest', ready=next==='ready';
      dialog.dataset.stage=warming?'warmup':(result?'rest':stage);
      const counting=working && auto();
      report.hidden=true;
      dialog.toggleAttribute('data-counting',!!counting);
      counter.hidden=!counting;
      hint.setAttribute('aria-live',resting?'off':'polite');
      undo.hidden=!resting;
      const i=splits.length;
      board.hidden=!(working || resting || ready);
      action.hidden=ready || resting || !!counting;
      action.disabled=false;
      stop.hidden=!!result;
      if (!probe) stop.textContent=warming || ready?'Выйти':'Закончить раньше';
      time.setAttribute('aria-label',working?'Общее время с паузами':'Осталось времени');
      title.hidden=working && !counting || resting;
      position.textContent=task.name;
      if (warming) {
        const item=items.get(warm[Number(next.at(-1))].id);
        label.textContent='Разминка';
        title.textContent=item.name;
        hint.textContent='До старта · разминка входит в полчаса';
        action.textContent='Я уже размялся';
        film(item);
        announce(['warmup','name:'+item.id],'Разминка. '+item.name);
      } else if (ready) {
        label.textContent='Готовься';
        title.textContent=probe?'Пробный круг':'Круг 1 из '+task.rows.length;
        hint.textContent=auto()?'Для перехода жестом поставь гири на пол и подними обе руки на 2 секунды.':'Начни по сигналу. Паузы входят во время.';
        list(0,false);
        if (auto()) announce(['bell:gesture'],hint.textContent,5);
        else announce(['bell:ready'],'Поставь гири рядом. Приготовься.');
      } else if (working || resting) {
        label.textContent=working?'Работа':'Отдых';
        position.textContent=probe?'Пробный круг'+(task.roundCount>1?' '+task.round:''):(working?'Круг ':'Дальше · круг ')+(i+1)+' из '+task.rows.length;
        if (working) hint.textContent='Лимит '+clock(task.limit)+' · нажми на движение для показа';
        list(i,working && !counting);
        action.textContent=i===task.rows.length-1?'Закончить последний круг':'Круг '+(i+1)+' готов';
        sound.onPhase({kind:next});
        if (counting) {
          const circuit=RoundsLifting.circuit(task,i,carry);
          carry=false;
          observe(i,circuit.live());
          camera.watch({circuit,update:now=>observe(i,now)},()=>elapsed()/1000);
        }
        if (resting) {
          const rest=RoundsModel.bellRest(task,splits)/1000;
          const keys=rest===60 || rest===45?['rest','time:'+rest]:['rest'];
          const tip=checkpoint();
          const left=remaining()/1000;
          if (tip && left>=12) keys.push(tip[0]);
          if (left>6) announce(keys,'Отдых. '+Math.ceil(left)+' секунд. '+(left>=12 && tip?tip[1]:''),left-5);
        }
      } else if (probe) {
        clearInterval(timer);
        label.textContent='Стоп';
        title.textContent='Проба завершена';
        time.hidden=action.hidden=true;
        hint.textContent='Камера выключена';
        sound.onPhase();
        timer=setTimeout(()=>dialog.close('result'),650);
      } else {
        const full=i===task.rows.length;
        const end=next==='end';
        label.textContent=end?'Готово':'Заминка';
        title.textContent=full?(laps.length?'Время · ':'Все круги за ')+clock(Math.ceil(result.ms/1000)):
          (result.ms===limit?'Лимит времени':'Завершено раньше')+' · '+clock(Math.ceil(result.ms/1000));
        hint.textContent=(end?'': 'Спокойный шаг, восстанови дыхание. ')+
          (laps.length?'Сверь повторы перед записью.':full?'Подтверди результат.':'Укажи повторы в последнем неполном круге.');
        action.textContent='К результату';
        if (full) checkpoint();
        if (!end) film(items.get('loose-march'));
        sound.onPhase();
        const keys=end?['finish']:full?['bell:end']:result.ms===limit?['bell:limit','bell:cool']:['bell:cool'];
        if (laps.length) keys.push(end?'bell:review':'bell:check');
        announce(keys,title.textContent+'. '+hint.textContent);
        if (end) {
          clearInterval(timer);
          lock.setActive(false);
          // Keep the result visible through both the finish and camera-review clips.
          if (laps.length) timer=setTimeout(()=>dialog.close('result'),voice.checked?5200:3500);
        }
      }
    }
    function finish(ms,reason) {
      closeCommands?.();
      closeCommands=null;
      camera?.close();
      result={ms,splits:[...splits],...(laps.length?{laps}:{})};
      if (probe) {
        result.reason=reason || (ms===limit?'Время пробы вышло.':!splits.length?'Проба завершена раньше.':'');
        return enter('end');
      }
      enter('cool');
      tick();
    }
    function mark(ms) {
      if (stage!=='work' || result || ms<=(splits.at(-1)||0)+RoundsModel.bellRest(task,splits)) return;
      camera?.discard();
      splits.push(ms);
      if (splits.length===task.rows.length) return finish(ms);
      stage='';
      tick();
    }
    function tick() {
      if (!dialog.open || stage==='end') return;
      const ms=elapsed();
      let count;
      if (result) {
        count=Math.max(0,Math.ceil((start+result.ms+300000-Date.now())/1000));
        if (!count) enter('end');
      } else if (ms>=limit) return finish(limit);
      else if (ms<0) {
        enter(ms< -180000?'warm0':ms< -60000?'warm1':ms< -10000?'warm2':'ready');
        count=Math.ceil(-ms/1000);
      } else {
        const wait=remaining();
        enter(wait?'rest':'work');
        count=wait?Math.ceil(wait/1000):Math.floor(ms/1000);
        if (wait && count!==last) hint.textContent='Общее время · '+clock(Math.ceil(ms/1000))+' из '+clock(task.limit);
        action.disabled=ms-(splits.at(-1)||0)<1000;
      }
      if (count!==last) {
        time.textContent=clock(count);
        last=count;
        if ((stage==='ready'||stage==='rest') && count>=1 && count<=5)
          announce(['count:'+count],String(count),1);
        if (stage==='work' && limit/1000-count<=5 && limit/1000-count>=1)
          announce(['count:'+(limit/1000-count)],String(limit/1000-count),1);
      }
    }
    function exit() {
      if (result) return dialog.close('result');
      if (elapsed()<0) return dialog.close();
      const end=elapsed();
      if (probe) return finish(end);
      if (confirm('Завершить работу и записать выполненную часть?')) finish(Math.max(1,end));
      else tick();
    }
    action.onclick=()=>{
      if (result) return dialog.close('result');
      if (stage.startsWith('warm')) {
        start=Date.now()+10000;
        return tick();
      }
      const ms=elapsed();
      if (ms>=limit || stage!=='work' || remaining() || ms-(splits.at(-1)||0)<1000) return tick();
      mark(ms);
    };
    undo.onclick=()=>{
      if (stage==='rest' && splits.length && elapsed()<limit) {
        splits.pop();
        laps.splice(splits.length);
        tick();
      }
    };
    stop.onclick=exit;
    dialog.oncancel=e=>{e.preventDefault();exit();};
    const interrupt=()=>{ if (dialog.open) dialog.close(); };
    const resume=()=>{
      if (document.hidden) { quiet(); demo?.pause(); }
      else { tick(); demo?.play(true); }
    };
    dialog.onclose=()=>{
      clearInterval(timer);
      closeCommands?.();
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('hashchange',interrupt);
      camera?.close();
      speech.close();demo?.close();lock.close();
      sound.onActive(false);
      sound.onRelease();
      dialog.remove();
      if (dialog.returnValue==='result') onResult(result);
    };
    voice.checked=voiceEnabled;
    voice.onchange=()=>{
      if (!probe) {
        voiceEnabled=voice.checked;
        try { localStorage.setItem(voiceKey,voiceEnabled?'on':'off'); } catch {}
      }
      quiet();
      if (voice.checked) sound.onGesture(false).then(()=>{
        if (!dialog.open || (probe && result)) return;
        if (auto() && stage==='work') cue(splits.length,laps[splits.length],false);
        else {stage='';tick();}
      });
    };
    window.addEventListener('hashchange',interrupt);
    document.addEventListener('visibilitychange',resume);
    if (probe) stop.textContent='Завершить пробу';
    camera?.attach(dialog,sound.context,manual);
    if (!probe) closeCommands=commandControls(dialog,{bell:true},instruction,sound.onGesture);
    dialog.showModal();
    lock.setActive(true);
    sound.onActive(true);
    sound.onGesture(false).then(ok=>{
      if (!ok) {audioNote.hidden=false; audioNote.textContent='Сигнал недоступен. Следи за экраном.';}
    });
    timer=setInterval(tick,100);
    tick();
  }

  function testMaxima(ids,{onGesture,onPhase,onRelease,onSave,onFinish,workout,camera,getContext}) {
    const {testProtocol:rules,liftTestSteps}=RoundsModel;
    const steps=liftTestSteps(ids);
    if (!steps.length || document.querySelector('.workout-player[open]')) return camera?.close();
    const items=new Map(RoundsCatalog.items.map(item=>[item.id,item]));
    const {dialog,position,label,time,title,hint,technique}=checkDialog('Тест максимумов',`
      <form class="check-log trial-log" hidden novalidate>
        <section class="lift-review" aria-label="Итог подхода" hidden></section>
        <label><span></span><input name="count" type="text" inputmode="numeric" autocomplete="off" aria-describedby="trial-error" required></label>
        <p id="trial-error" class="form-error" role="alert"></p>
        <div class="player-actions"><button type="submit" class="player-primary">Готово</button></div>
      </form>
      <div class="player-actions trial-actions"><button type="button" class="player-primary"></button></div>
      <div class="trial-options">
        <button type="button" class="text-btn trial-skip">Пропустить</button>
        <button type="button" class="text-btn check-stop">Закончить тест</button>
      </div>`);
    dialog.classList.add('trial-player');
    const log=dialog.querySelector('form'), count=log.elements.count, error=log.querySelector('#trial-error');
    const review=log.querySelector('.lift-review');
    let result,edited;
    const actions=dialog.querySelector('.trial-actions'), action=actions.querySelector('button');
    const skip=dialog.querySelector('.trial-skip'), stop=dialog.querySelector('.check-stop');
    const voice=voiceEnabled ? globalThis.RoundsVoice?.create(null,getContext) : null;
    const lock=RoundsPlayback.screenLock(()=>{});
    const rows=[];
    let index=0, warm=0, stage, started, end, timer, demo, last, elapsed, first, next, pausedAt;
    const origin=location.hash, start=Date.now(), deadline=start+(workout?.limit ?? rules.limit)*1000;
    const stopLabel=workout?'К плану без теста':'Закончить тест';
    let warmup;
    const speak=(text,keys)=>voice?.speak(text,Date.now()+12000,keys);
    const promptKeys=step=>['name:'+step.id,...(step.side?[(step.side==='right'?'first:':'second:')+step.id]:[])];
    const side=step=>step.side==='right'?'Справа':step.side==='left'?'Слева':'';
    const prompt=step=>{
      const item=items.get(step.id);
      return item.name+'.'+(step.side ? ' '+item.sideCues[step.side==='right'?'first':'second'] : '');
    };
    function close(reason='') {
      if (!dialog.open) return;
      clearInterval(timer);
      dialog.close(reason);
    }
    function ready() {
      warmup ??= Math.min(rules.warmup.reduce((sum,w)=>sum+w.seconds,0),Math.floor((Date.now()-start)/1000));
      // Reserve preparation and at least 30 seconds for each side before starting a pair.
      const minimum=rules.ready+30;
      const needed=steps[index].side==='right'?2*minimum+rules.rest:minimum;
      if (deadline-Date.now()<=needed*1000) return close('short');
      enter('ready',rules.ready);
    }
    function advance() {
      if (!steps[next]) return close();
      index=next;
      ready();
    }
    function enter(name,seconds) {
      stage=dialog.dataset.stage=name;
      started=Date.now();
      end=Math.min(deadline,started+seconds*1000);
      last=-1;
      const warming=name==='warmup', working=name==='work', resting=name==='rest';
      // The final recovery belongs to the main workout and has time reserved there.
      if (resting && workout && !steps[next]) end=started+seconds*1000;
      const step=warming ? rules.warmup[warm] : steps[index], item=items.get(step.id);
      position.textContent=warming ? 'Разминка · '+(warm+1)+' из '+rules.warmup.length :
        (workout?'Тест максимума':'Упражнение '+step.number+' из '+ids.length)+(step.side?' · '+side(step):'');
      label.textContent=warming?'Разминка':working?'Работа':resting?'Отдых':'Готовься';
      title.textContent=item.name;
      time.setAttribute('aria-label',working?'Время подхода':'Оставшееся время');
      time.textContent=clock(working?0:Math.ceil((end-started)/1000));
      skip.hidden=warming || !!workout;
      actions.hidden=!(warming || working);
      action.textContent=warming?'Я уже размялся':'Подход закончен';
      stop.textContent=warming&&!workout?'Отменить тест':stopLabel;
      log.hidden=!resting;
      if (!resting) {
        result=null;
        review.replaceChildren();
        review.hidden=true;
      }
      error.textContent='';
      count.removeAttribute('aria-invalid');
      demo?.close();
      demo=null;
      technique.hidden=!(working || warming);
      if (!technique.hidden) {
        technique.classList.toggle('is-left-side',step.side==='left');
        demo=RoundsTechnique.create(technique,item);
        demo.play(true);
      }
      if (name!=='ready') onPhase({kind:resting?'rest':'work'});
      if (resting) {
        result=camera?.end(elapsed);
        const part=result?.parts[0];
        edited=false;
        if (result) RoundsCamera.review(review,result);
        if (result && !workout) stop.textContent='Выйти без записи';
        count.value=part && !part.reason?part.count:'';
        log.querySelector('[type=submit]').textContent=workout && !steps[next]?'Сохранить и продолжить':result?'Подтвердить':'Готово';
        log.querySelector('label span').textContent=(result?'Сколько учесть?':'Чистые повторы')+(step.side?' · '+side(step).toLowerCase():'');
        hint.textContent='Подход '+clock(elapsed)+'. '+(first?'Справа — '+first.count+'. ':step.side?'Запишем максимум после обеих сторон. ':'')+
          (steps[next]?'Дальше — '+prompt(steps[next]):workout?'Дальше — '+items.get(workout.main.blocks[0].id).name+'.':'Это последний подход.');
        voice?.stop();
        if (!result || !voiceEnabled || !camera.testRest(result,(end-started)/1000)) {
          const more=steps[next]||workout;
          speak('Отдых. Запиши чистые повторы.'+(more?' Две минуты.':''),['rest','test:record',...(more?['time:120']:[])]);
        }
      } else if (warming) {
        hint.textContent=workout?'После разминки — тест. '+items.get(ids[0]).name+'.':'Без веса. Двигайся в комфортном темпе.';
        speak('Разминка. '+item.name+'.',['warmup','name:'+item.id]);
      } else {
        const cue=step.side ? item.sideCues[step.side==='right'?'first':'second'] : '';
        const march=step.id.includes('march');
        if (working) camera?.watch({...step,set:1,test:true},()=>(Date.now()-started)/1000);
        const auto=camera?.enabled();
        const angle=auto && !working && RoundsCamera.angle(step.id);
        hint.textContent=item.load+'. '+(cue?cue+' ':'')+(angle?angle+' ':'')+(working?
          (march?'Один шаг — один повтор. ':auto?'':'Считай чистые повторы. ')+'Сначала поставь вес, затем нажми кнопку.' :
          'Если теряешь технику или чувствуешь боль, остановись.');
        const keys=promptKeys(step);
        // Ten seconds of prep include a five-second countdown. Give the side priority.
        if (working) keys.unshift('bell:work');
        else if (!step.side) keys.unshift(workout?'test:max':'test:ready');
        if (working&&!auto) keys.push('test:count');
        speak((working?'Работа. ':workout?'Тест максимума. ':'Готовься. ')+prompt(step)+(working&&!auto?' Считай чистые повторы.':''),keys);
      }
      dialog.scrollTop=0;
    }
    function tick() {
      if (!dialog.open || pausedAt) return;
      const now=Date.now();
      if (now>=deadline && (stage!=='rest' || log.hidden)) return close('limit');
      const left=Math.max(0,Math.ceil((end-now)/1000));
      const shown=stage==='work' ? Math.floor((now-started)/1000) : left;
      if (left===0) {
        if (stage==='warmup') {
          if (++warm===rules.warmup.length) return ready();
          return enter('warmup',rules.warmup[warm].seconds);
        }
        if (stage==='ready') return enter('work',rules.limit);
        if (stage==='rest' && log.hidden) return advance();
        if (last!==0) {
          label.textContent='Запиши';
          hint.textContent=now>=deadline?'Время вышло. Запиши завершённый подход.':workout?'Укажи повторы, чтобы продолжить тренировку.':'Введи число повторов или пропусти упражнение.';
        }
      }
      if (shown===last) return;
      last=shown;
      time.textContent=clock(shown);
      if (stage==='ready' && left<=5) voice?.speak(['','Один','Два','Три','Четыре','Пять'][left],end-(left-1)*1000,['count:'+left]);
      if (stage==='work' && left===30) {
        hint.textContent='Через 30 секунд тест закончится. Не ускоряйся.';
        speak(hint.textContent,['test:limit']);
      }
    }
    function finishSet() {
      if (Date.now()>=deadline) return close('limit');
      elapsed=Math.max(1,Math.floor((Date.now()-started)/1000));
      next=index+1;
      enter('rest',rules.rest);
    }
    function between(message) {
      count.blur();
      camera?.pause();
      log.hidden=skip.hidden=true;
      stop.textContent=stopLabel;
      if (!steps[next] || Date.now()>=deadline) return close(steps[next]?'limit':'');
      if (Date.now()>=end) return advance();
      const following=steps[next];
      const change=following.side==='left' ? items.get(following.id).sideCues.change+' ' : '';
      position.textContent=workout?'Тест максимума · смени сторону':'Дальше · упражнение '+following.number+' из '+ids.length;
      hint.textContent=message;
      title.textContent=prompt(following);
      speak(change+'Дальше — '+title.textContent,[...(change?['change:'+following.id]:[]),'next',...promptKeys(following)]);
      dialog.scrollTop=0;
    }
    function showError(text) {
      error.textContent=text;
      stop.textContent='Выйти без записи подхода';
      count.focus({preventScroll:true});
      count.scrollIntoView({block:'center'});
    }
    function accept(finish=false) {
      if (!dialog.open || stage!=='rest' || log.hidden) return;
      const reps=RoundsModel.maximumValue(count.value.trim());
      if (!reps) {
        count.setAttribute('aria-invalid','true');
        return showError('Введи целое число от 1 до 200.');
      }
      const step=steps[index];
      if (step.side==='right') {
        first={count:reps,elapsed,part:result?.parts[0]};
        return between('Справа — '+reps+'. Максимум сохраним после второй стороны.');
      }
      const row={id:step.id,counts:first?[first.count,reps]:[reps],seconds:first?[first.elapsed,elapsed]:[elapsed]};
      if (result) {
        const parts=first?[first.part,result.parts[0]]:result.parts;
        const observations=[RoundsLifting.summary({set:1,parts})];
        if (RoundsLifting.valid(step.id,observations,row.counts,true)) row.liftCamera=observations;
      }
      if (workout) {
        row.warmup=warmup;
        row.finishedAt=started;
      }
      const saved=onSave([...rows,row]);
      if (saved.error) return showError(saved.error);
      rows.push(row);
      first=null;
      if (finish) return close();
      if (workout) {
        // Start the prepared audio within this tap for Safari.
        dialog.onclose=null;
        close('continue');
        release();
        return onFinish(rows.length,'continue',camera);
      }
      between('Сохранено '+Math.min(...row.counts)+' повт.'+(step.side?' на сторону.':'')+' '+saved.forecast);
    }
    log.onsubmit=e=>{
      e.preventDefault();
      accept();
    };
    const canFinish=()=>stage==='rest' && !log.hidden && (!result || edited) &&
      steps[index].side!=='right' && count.value.trim() && !error.textContent;
    count.oninput=()=>{
      edited=true;
      error.textContent='';
      count.removeAttribute('aria-invalid');
      stop.textContent=canFinish()?(workout?'Сохранить и выйти':'Записать и закончить'):
        result && !workout?'Выйти без записи':stopLabel;
    };
    action.onclick=()=>{
      if (stage==='warmup') ready();
      else if (stage==='work') finishSet();
    };
    skip.onclick=()=>{
      if (stage==='work') finishSet();
      if (!dialog.open) return;
      next=index+1;
      if (steps[next]?.side==='left') next++;
      first=null;
      if (stage==='ready') advance();
      else between('Упражнение пропущено. Максимум не изменился.');
    };
    stop.onclick=()=>canFinish()?accept(true):close();
    dialog.oncancel=e=>{e.preventDefault();close();};
    function interrupt() {
      if (!dialog.open) return;
      if (location.hash!==origin) return close('leave');
      if (document.hidden) {
        if (stage==='work') return close('interrupted');
        pausedAt=Date.now();
        demo?.pause();
        voice?.stop();
      } else if (pausedAt) {
        if (stage==='warmup') {
          end=Math.min(deadline,end+Date.now()-pausedAt);
          demo?.play(true);
        }
        pausedAt=0;
        if (stage==='ready') ready();
        else tick();
      }
    }
    function release() {
      clearInterval(timer);
      if (dialog.returnValue==='continue') camera?.pause();
      else camera?.close();
      document.removeEventListener('visibilitychange',interrupt);
      window.removeEventListener('hashchange',interrupt);
      demo?.close();
      voice?.close();
      lock.close();
      if (['limit','short'].includes(dialog.returnValue) || rows.length && !['leave','interrupted','continue'].includes(dialog.returnValue)) {
        onPhase();
        setTimeout(onRelease,500);
      } else onRelease();
      dialog.remove();
    }
    dialog.onclose=()=>{
      release();
      onFinish(rows.length,dialog.returnValue);
    };
    document.addEventListener('visibilitychange',interrupt);
    window.addEventListener('hashchange',interrupt);
    camera?.attach(dialog);
    dialog.showModal();
    lock.setActive(true);
    onGesture(false);
    enter('warmup',rules.warmup[0].seconds);
    timer=setInterval(tick,150);
  }

  globalThis.RoundsPlayer = {open, measure, testMaxima, bellWorkout, prime(plan) {
    if (globalThis.RoundsPlayback?.available) RoundsPlayback.prime(plan, voiceEnabled);
  }};
})();
