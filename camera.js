(() => {
  'use strict';
  const boxing=RoundsBoxing;
  const tips={
    guard:'Держи свободную руку у лица. После серии верни обе руки в защиту.',
    pace:'Начинай по голосу. Не догоняй пропущенную связку.',
    order:'Сначала услышь связку, затем повтори удары по порядку.',
    good:'Сохраняй ритм и возвращай руки к лицу.',
    unclear:'Проверь ракурс. Обе руки должны быть видны до конца удара.'
  };

  function line(r) {
    const total=boxing.total(r);
    if (r.seen<85 || (total && total===r.unknown)) return 'Не удалось надёжно оценить раунд';
    const counts=total ? ['В темпе '+r.ok+' из '+(total-r.unknown),r.late && 'поздно '+r.late,
      r.order && 'сбой в связке '+r.order,r.guard && 'сбой в защите '+r.guard,r.unknown && 'не видно '+r.unknown]
      : ['Прямых ударов '+r.hits,'возвратов в защиту '+r.returns,r.drops && 'руки опустились '+r.drops];
    return counts.filter(Boolean).join(' · ');
  }
  function detail(r) {
    return 'Видимость '+r.seen+'% · пар '+r.pairs+
      (r.reaction?' · от команды до движения '+(r.reaction/1000).toFixed(1).replace('.',',')+'\u00a0с':'')+
      (boxing.total(r)?' · прямых ударов '+r.hits+(r.drops?' · руки опустились '+r.drops:''):'');
  }

  function setup(buttonText,run) {
    if (document.querySelector('.workout-player[open]')) return;
    const dialog=document.createElement('dialog');
    dialog.className='workout-player camera-setup';
    dialog.setAttribute('aria-label','Проверка камеры');
    dialog.innerHTML=`<div class="camera-sheet">
      <div class="camera-header"><h2>Проверка камеры</h2><button class="text-btn" type="button" data-cancel>Отмена</button></div>
      <p class="camera-instruction">Поставь телефон чуть сбоку. В кадре должны быть голова, бёдра и обе руки при ударе.</p>
      <div class="camera-view"><video muted playsinline autoplay aria-hidden="true"></video><canvas aria-hidden="true"></canvas></div>
      <div role="status" aria-atomic="true"><h3></h3><p class="camera-hint"></p></div>
      <div class="camera-actions">
        <button type="button" class="button" data-go disabled>Подготовка…</button>
        <button type="button" class="text-btn" data-skip>Продолжить без камеры</button>
      </div>
    </div>`;
    document.body.append(dialog);
    const video=dialog.querySelector('video'),view=dialog.querySelector('.camera-view');
    video.muted=true;
    const guides=dialog.querySelector('canvas'), start=dialog.querySelector('[data-go]');
    const title=dialog.querySelector('h3'),hint=dialog.querySelector('.camera-hint');
    const mirror=guides.getContext('2d');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    const lock=RoundsPlayback.screenLock(()=>{});
    let worker, stream, ready=false, playing=false, closed=false, setting=true, pending, animation, timer, watchdog;
    let profile, observe=boxing.calibration(), lastStamp=-100, lastVideo=-1, lastGood=0, retryAt=0;
    let message='', monitor, source, recorder, clock, active=false, feedback, ownsAudio, context;
    let spoke=false;
    const rows=new Map();
    const track=()=>stream?.getVideoTracks()[0];
    const instructions={
      frame:['Войди в кадр','Отойди на шаг, проверь освещение и подними руки к лицу.'],
      multiple:['В кадре несколько человек','Для проверки в кадре должен быть один человек.'],
      stance:['Замри в стойке','Задержи обе руки в защите на секунду.'],
      double:['Пробей двойку','Сначала передней рукой, затем задней. Верни руки к лицу.'],
      rear:['Теперь задней','Затем верни обе руки к лицу.'],
      return:['Верни руки в защиту','Держи обе руки у лица.'],
      angle:['Повернись чуть боком','Удары плохо различимы. Измени ракурс и повтори двойку.']
    };
    function tell(key,head,body) {
      if (message===key) return;
      message=key;
      title.textContent=head;
      hint.textContent=body;
    }
    function draw(points,w,h) {
      if (guides.width!==w || guides.height!==h) {
        guides.width=w; guides.height=h;
      }
      mirror.clearRect(0,0,w,h);
      if (!points) return;
      for (const i of [1,2]) {
        const path=[points[i],points[i+2],points[i+4]];
        if (path.some(p=>p[2]<.45)) continue;
        mirror.beginPath();
        for (const [x,y] of path) mirror.lineTo(x*w,y*h);
        mirror.lineWidth=4; mirror.strokeStyle='#121214'; mirror.stroke();
        mirror.lineWidth=2; mirror.strokeStyle='#faf8f4'; mirror.stroke();
        for (const [x,y] of path) {
          mirror.beginPath(); mirror.arc(x*w,y*h,5,0,Math.PI*2);
          mirror.fillStyle=i===1?'#ff643a':'#075849'; mirror.fill(); mirror.stroke();
        }
      }
    }
    function dispose() {
      if (closed) return;
      closed=true;
      clearTimeout(timer);
      clearTimeout(watchdog);
      cancelAnimationFrame(animation);
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('pagehide',leave);
      if (!setting) window.removeEventListener('hashchange',leave);
      stream?.getTracks().forEach(t=>t.stop());
      video.onplaying=null;
      video.srcObject=null;
      worker?.terminate();
      canvas.width=guides.width=0;
      recorder=pending=profile=null;
      feedback?.stop();
      if (ownsAudio) context?.close().catch(()=>{});
      lock.close();
    }
    function fail(reason) {
      if (closed) return;
      dispose();
      if (setting) {
        view.hidden=true;
        dialog.querySelector('.camera-instruction').hidden=true;
        dialog.classList.add('camera-error');
        start.disabled=false;
        start.textContent='Попробовать снова';
        start.onclick=()=>{ cancel(); setup(buttonText,run); };
        tell('error','Камера недоступна',reason);
      } else {
        monitor.replaceChildren('Камера выключена');
        monitor.disabled=true;
      }
    }
    function cancel() {
      dispose();
      window.removeEventListener('hashchange',leave);
      dialog.onclose=null;
      dialog.close();
      dialog.remove();
    }
    function leave() {
      if (setting) cancel();
      else fail();
    }
    function hide() { if (document.hidden) leave(); }
    function watchdogStart() {
      clearTimeout(watchdog);
      watchdog=setTimeout(()=>fail('Нет новых кадров. Проверь камеру или продолжи без неё.'),6000);
    }
    function sample(stamp) {
      if (closed) return;
      animation=requestAnimationFrame(sample);
      if (pending || (!setting && !active) || stamp-lastStamp<42 ||
          video.readyState<2 || video.currentTime===lastVideo || !video.videoWidth) return;
      lastStamp=stamp;
      lastVideo=video.currentTime;
      const scale=Math.min(1,480/Math.max(video.videoWidth,video.videoHeight));
      const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale);
      if (canvas.width!==w || canvas.height!==h) { canvas.width=w; canvas.height=h; }
      try {
        pending={t:setting ? stamp/1000 : clock(),recorder,w,h};
        ctx.drawImage(video,0,0,w,h);
        const frame=ctx.getImageData(0,0,w,h);
        worker.postMessage({frame,stamp:Math.round(stamp)},[frame.data.buffer]);
      } catch { fail('Не удалось прочитать кадр. Перезапусти камеру.'); }
    }
    function receive({data}) {
      if (closed) return;
      if (data.failed) return fail('Не удалось запустить распознавание. При первом запуске нужен интернет. Можно продолжить вручную.');
      if (data.ready) {
        ready=true;
        if (playing) preview();
        return;
      }
      const frame=pending;
      pending=null;
      if (!frame || (!setting && (!active || frame.recorder!==recorder))) return;
      watchdogStart();
      const {t,w,h}=frame;
      const arms=boxing.pose(data.points,w,h);
      if (!setting) return recorder.add(t,arms);
      draw(data.points,w,h);
      if (profile || t<retryAt) return;
      if (arms) lastGood=t;
      else if (t-lastGood<.35) return;
      const stage=data.multiple?'multiple':observe(t,arms);
      if (typeof stage==='string') {
        tell(stage,...instructions[stage]);
        if (stage==='angle') {
          observe=boxing.calibration();
          retryAt=t+2.5;
        }
        return;
      }
      profile=stage;
      tell('ok','Двойка видна',(profile.lead?'Правая':'Левая')+' рука впереди. Сохрани этот ракурс. Разбор будет на отдыхе.');
      start.textContent=buttonText;
      start.disabled=false;
    }
    function preview() {
      if (animation || closed) return;
      clearTimeout(timer);
      tell('frame',...instructions.frame);
      watchdogStart();
      animation=requestAnimationFrame(sample);
    }
    async function connect() {
      if (!navigator.mediaDevices?.getUserMedia || !globalThis.Worker || !globalThis.OffscreenCanvas) {
        return fail('Для камеры нужен актуальный Safari и защищённая ссылка. Таймер доступен без камеры.');
      }
      try {
        timer=setTimeout(()=>fail('Загрузка заняла слишком много времени. Проверь доступ к камере и подключение к интернету.'),60000);
        const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}},audio:false});
        if (closed) { media.getTracks().forEach(t=>t.stop()); return; }
        stream=media;
        // A slow first download must not consume the time spent granting access.
        clearTimeout(timer);
        timer=setTimeout(()=>fail('Загрузка модели прервалась. Проверь интернет или продолжи вручную.'),180000);
        worker=new Worker('./pose-worker.js');
        worker.onmessage=receive;
        worker.onerror=()=>fail('Не загрузилась модель. Открой приложение с интернетом и повтори.');
        track().onended=()=>fail('Камера отключилась. Перезапусти её или продолжи вручную.');
        tell('opening','Включаем камеру','Держи экран открытым до конца тренировки.');
        watchdogStart();
        const opened=()=>{
          if (playing || closed || video.readyState<2) return;
          playing=true;
          clearTimeout(watchdog);
          video.onplaying=null;
          if (ready) preview();
          else tell('loading','Загружаем модель','При первом запуске загрузится около 23 МБ. Кадры остаются на устройстве.');
        };
        video.onplaying=opened;
        video.srcObject=media;
        await video.play();
        opened();
      } catch (e) {
        fail(e.name==='NotAllowedError'?'Разреши доступ к камере в настройках сайта Safari или продолжи вручную.':
          'Проверь, что камера свободна. Разрешение на микрофон не требуется.');
      }
    }

    function attach(player,audio) {
      monitor=document.createElement('button');
      monitor.type='button';
      monitor.className='text-btn camera-monitor';
      video.hidden=true;
      monitor.append(video,'Выключить камеру');
      monitor.onclick=()=>fail();
      const host=player.querySelector('.player-voice-options') || player.querySelector('.player-controls');
      host.prepend(monitor);
      const Context=window.AudioContext || window.webkitAudioContext;
      try {
        context=audio || new Context();
        ownsAudio=!audio;
        context.resume().catch(()=>{});
        RoundsTrack.restVoice(context,ownsAudio).then(v=>{if (!closed) feedback=v;}).catch(()=>{});
      } catch { /* The same advice remains visible during the break. */ }
    }

    function pause() {
      clearTimeout(watchdog);
      cancelAnimationFrame(animation);
      active=false;
      if (track()) track().enabled=false;
      if (monitor) video.hidden=true;
      feedback?.stop();
    }
    function watch(phase,readClock) {
      if (closed) return;
      if (source!==phase) {
        source=phase;
        recorder=boxing.round(profile,phase.coaching,phase.seconds);
        rows.delete(phase.set);
        clock=readClock;
        spoke=false;
      }
      if (!active) {
        active=track().enabled=true;
        video.hidden=false;
        video.play().catch(()=>fail());
        watchdogStart();
        animation=requestAnimationFrame(sample);
      }
    }
    function end(stop) {
      pause();
      if (!recorder) return;
      const row=recorder.finish(source.set,stop);
      const target=source.coaching?.interval ? RoundsModel.paceOpportunities(source.coaching,stop??source.seconds) : undefined;
      source=recorder=null;
      if (!RoundsModel.validCamera(row,row.set,target)) return;
      rows.set(row.set,row);
      return row;
    }
    function rest(row,elapsed,left,spoken=true,reportPairs=false) {
      if (closed || !row || spoke || elapsed<9 || left<8 || !spoken || !feedback) return;
      spoke=true;
      feedback.advise(boxing.flag(row),reportPairs ? row : null);
    }
    function launch() {
      if (!profile || closed) return;
      setting=false;
      lock.close();
      pause();
      dialog.close();
      dialog.remove();
      try {
        run({attach,watch,pause,end,rest,rows,enabled:()=>!closed,
          close(){ dispose(); monitor?.remove(); },
          discard(){ pause(); source=recorder=null; }});
      } catch (error) { dispose(); throw error; }
    }

    dialog.querySelector('[data-cancel]').onclick=cancel;
    dialog.querySelector('[data-skip]').onclick=()=>{cancel();run();};
    dialog.oncancel=e=>{e.preventDefault();cancel();};
    dialog.onclose=()=>{if (setting) cancel();};
    start.onclick=launch;
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',leave);
    window.addEventListener('hashchange',leave);
    dialog.showModal();
    lock.setActive(true);
    tell('permission','Разреши доступ к камере','Микрофон не нужен. Видео не записывается.');
    connect();
  }

  globalThis.RoundsCamera={setup,line,detail,tip:r=>tips[boxing.flag(r)]};
})();
