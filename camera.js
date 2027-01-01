(() => {
  'use strict';
  const boxing=RoundsBoxing;
  const lifts=RoundsLifting;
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

  function liftLine({id,parts}) {
    let text;
    if (parts.length===2) text='Справа '+parts[0].count+' · слева '+parts[1].count;
    else {
      const n=parts[0].count;
      const unit=lifts.kind(id)==='march' ? ['шаг','шага','шагов'] : ['повтор','повтора','повторов'];
      const i=n%100>=11 && n%100<=14 ? 2 : n%10===1 ? 0 : n%10>=2 && n%10<=4 ? 1 : 2;
      text=n+' '+unit[i];
    }
    if (parts.every(p=>!p.count)) return 'Нет полного повтора';
    const flagged=parts.reduce((sum,p)=>sum+(p.reason?0:p.issues.length),0);
    if (parts.some(p=>p.reason)) text='Сверь счёт · '+text;
    return text+(flagged?' · '+flagged+' на проверку':'');
  }
  function liftDetail({parts}) {
    const reason=parts.find(p=>p.reason)?.reason;
    if (reason==='small') return 'Подъём пяток трудно различить. Сверь счёт вручную.';
    if (reason==='limit') return 'Счёт дошёл до 200. Проверь результат вручную.';
    if (reason==='missing') return 'Камера не увидела движение и возврат. Укажи свой результат.';
    if (reason==='unfinished') return 'Последнее движение без видимого возврата. Сверь итог.';
    if (reason) return 'Не все движения видны достаточно чётко. Проверь число вручную.';
    const focus=lifts.concern(parts);
    if (!focus) return 'Проверь число перед подтверждением.';
    return focus.title+(focus.late?' к концу подхода':'')+'. Отмеченные повторы входят в счёт.';
  }
  function angle(id) {
    switch (lifts.kind(id)) {
      case 'press': return 'Ляг боком к камере. Оставь в кадре плечи, таз и кисти.';
      case 'heel': return 'Повернись чуть боком. Оставь обе стопы в кадре.';
      case 'row': return 'Повернись рабочей рукой к камере.';
      case 'raise': return 'Встань лицом к камере. Обе руки должны помещаться в кадре.';
      default: return '';
    }
  }

  // Replay only the approximate joint paths from one movement.
  // No image, recording or trace is ever copied to local storage.
  function replay(host,frames,label,actions) {
    const view=document.createElement('div');
    view.className='lift-replay';
    view.innerHTML='<canvas width="440" height="300" aria-hidden="true"></canvas>'+
      '<div><strong></strong><p>Схема движения</p><input type="range" min="0" value="0" aria-label="Момент повтора">'+
      '<button class="text-btn" type="button">Закрыть схему</button></div>';
    const slider=view.querySelector('input'), close=view.querySelector('button');
    view.querySelector('strong').textContent=label;
    const caption=view.querySelector('p'), moves=actions && frames.filter(f=>f.action);
    if (actions) slider.setAttribute('aria-label','Момент связки');
    slider.max=frames.length-1;
    const previous=document.activeElement;
    host.querySelector('.lift-replay')?.remove();
    host.append(view);
    const ctx=view.querySelector('canvas').getContext('2d');
    const points=frames.flatMap(f=>f.p.filter(Boolean)), xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const minX=Math.min(...xs), maxX=Math.max(...xs), minY=Math.min(...ys), maxY=Math.max(...ys);
    const scale=Math.min(380/(maxX-minX||1),250/(maxY-minY||1));
    const x=v=>220+((minX+maxX)/2-v)*scale, y=v=>150+(v-(minY+maxY)/2)*scale;
    function draw(index) {
      const {p}=frames[index];
      slider.value=index;
      if (actions) {
        const n=moves.findLastIndex(f=>f.move.t<=frames[index].t);
        const text=n<0?'Начало движения':(n+1)+' из '+moves.length+' · '+actions[moves[n].action];
        if (caption.textContent!==text) caption.textContent=text;
        slider.setAttribute('aria-valuetext',text);
      }
      ctx.clearRect(0,0,440,300);
      ctx.lineWidth=7;
      ctx.lineCap=ctx.lineJoin='round';
      for (const path of [[7,8,2,1,7],[5,3,1],[6,4,2],[7,9,11,13,15],[8,10,12,14,16]]) {
        ctx.strokeStyle=path[0]%2?'#bcf4df':'#ff997f';
        ctx.beginPath();
        let last=false;
        for (const i of path) {
          if (p[i]) ctx[last?'lineTo':'moveTo'](x(p[i][0]),y(p[i][1]));
          last=!!p[i];
        }
        ctx.stroke();
      }
      ctx.fillStyle='#faf8f4';
      p.forEach((v,i)=>{
        if (!v) return;
        ctx.beginPath();
        ctx.arc(x(v[0]),y(v[1]),i===0?13:5,0,2*Math.PI);
        ctx.fill();
      });
    }
    let animation;
    const stop=()=>cancelAnimationFrame(animation);
    close.onclick=()=>{stop();view.remove();previous?.focus({preventScroll:!actions});};
    slider.oninput=()=>{stop();draw(+slider.value);};
    slider.onpointerdown=stop;
    const start=performance.now();
    function play(now) {
      if (!view.isConnected || view.closest('[hidden]') || document.hidden) return;
      const i=frames.findLastIndex(f=>f.t-frames[0].t<=(now-start)/1000);
      draw(Math.max(0,i));
      if (i<frames.length-1) animation=requestAnimationFrame(play);
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(frames.findIndex(f=>f.x===Math.max(...frames.map(x=>x.x))));
    } else play(start);
    slider.focus({preventScroll:true});
    view.scrollIntoView({block:'nearest'});
  }

  function review(host,row,edit=false) {
    host.replaceChildren();
    host.hidden=!row;
    if (!row) return;
    const {parts}=row;
    const title=document.createElement('strong'), detail=document.createElement('p');
    title.textContent=liftLine(row);
    detail.textContent=liftDetail(row);
    host.append(title);
    if (!host.closest('.lift-set') || parts.some(p=>p.reason || p.issues.length)) host.append(detail);
    const links=document.createElement('div');
    links.className='lift-links';
    parts.forEach((part,index)=>{
      if (part.reason) return;
      for (const [n,issue] of part.issues) {
        const frames=lifts.clip(part,n);
        if (!frames) continue;
        const button=document.createElement('button');
        button.type='button';
        button.className='text-btn';
        const number=(parts.length===1?'':index?'слева ':'справа ')+'№\u00a0'+n;
        button.textContent='Смотреть '+number;
        button.setAttribute('aria-label',button.textContent+' · '+lifts.issues[issue][0]+'. Схема движения');
        button.onclick=()=>replay(host,frames,number+' · '+lifts.issues[issue][0]);
        links.append(button);
      }
    });
    if (links.childElementCount>3) {
      const more=document.createElement('details');
      more.innerHTML='<summary>Посмотреть отмеченные повторы</summary>';
      more.append(links);
      host.append(more);
    } else if (links.childElementCount) host.append(links);
    if (!edit) return;
    const form=document.createElement('form');
    form.className='lift-accept';
    form.innerHTML='<label><span></span><input type="number" min="1" max="200" inputmode="numeric" required></label>'+
      '<button type="submit">Подтвердить</button>';
    form.querySelector('span').textContent=parts.length===2?'На сторону':'Учесть';
    const input=form.querySelector('input'),submit=form.querySelector('button');
    input.value=row.accepted ?? (parts.some(p=>p.reason)?'':lifts.score(parts));
    input.oninput=()=>{submit.textContent='Подтвердить';};
    form.onsubmit=e=>{
      e.preventDefault();
      if (!form.checkValidity()) return;
      row.accepted=Number(input.value);
      input.blur();
      submit.textContent='Подтверждено';
    };
    host.append(form);
  }

  function setup(buttonText,run,ids=[],probe,circuitSound,mainBoxing) {
    if (document.querySelector('.workout-player[open]')) return;
    // Circuit checks use the workout player after framing. Other probes stay in this dialog.
    const inlineProbe=probe && !circuitSound;
    const weighted=!!circuitSound || ids.some(id=>lifts.kind(id));
    const punches=!weighted || ids.includes('shadow-boxing');
    let fullBody=weighted, framedAt, lastFrame;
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
    const instruction=dialog.querySelector('.camera-instruction');
    const boxingSetup=instruction.textContent;
    if (weighted) instruction.textContent='Поставь телефон устойчиво, чуть сбоку. Встань без веса так, чтобы были видны руки и ноги до стоп.';
    if (circuitSound) {
      // Unlock sound on the tap, before the athlete walks away from Safari.
      circuitSound.onGesture(false);
      instruction.textContent='Поставь телефон чуть сбоку. Встань без гирь в полный рост. Оставь место над головой'+
        (ids.some(id=>['bird-dog','pushup','step-burpee'].includes(id))?' и для упражнений на полу. На полу повернись боком к камере.':'.');
    }
    if (probe) {
      dialog.querySelector('h2').textContent=circuitSound?'Пробный круг':weighted?'Пробный подход':'Пробный раунд';
      if (weighted && !circuitSound) instruction.textContent='Встань без веса в полный рост. Оставь место над головой и под стопами.';
      dialog.querySelector('[data-skip]').hidden=true;
    }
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
    let spoke=false,live,signal,stopCues,onDisabled;
    const rows=new Map(),sets=new Map();
    const track=()=>stream?.getVideoTracks()[0];
    const instructions={
      frame:['Войди в кадр','Отойди на шаг, проверь освещение и подними руки к лицу.'],
      body:['Встань в полный рост','Оставь в кадре немного места над головой и под стопами.'],
      still:['Замри на секунду','Проверяем, видны ли руки и ноги.'],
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
        const path=(points.length===17 ? [5,3,1,7,9,11,15] : [1,3,5]).map(n=>points[n+i-1]);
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
      stopCues?.();
      signal?.onRelease();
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
      if (live) live.hidden=true;
      feedback?.stop();
      if (ownsAudio) context?.close().catch(()=>{});
      lock.close();
    }
    function fail(reason) {
      if (closed) return;
      if (inlineProbe) setting=true;
      dispose();
      if (setting) {
        delete dialog.dataset.probe;
        dialog.querySelector('.probe-clock')?.remove();
        view.hidden=true;
        dialog.querySelector('.camera-instruction').hidden=true;
        dialog.classList.add('camera-error');
        start.disabled=false;
        start.textContent='Попробовать снова';
        start.onclick=()=>{ cancel(true); setup(buttonText,run,ids,probe,circuitSound,mainBoxing); };
        tell('error','Камера недоступна',reason || 'Проверь доступ к камере и попробуй снова.');
      } else {
        monitor.replaceChildren('Камера выключена');
        monitor.disabled=true;
        onDisabled?.(reason);
      }
    }
    function cancel(keepAudio=false) {
      dispose();
      if (keepAudio!==true) circuitSound?.onRelease();
      window.removeEventListener('hashchange',leave);
      dialog.onclose=null;
      dialog.close();
      dialog.remove();
    }
    function leave() {
      if (setting || inlineProbe) cancel();
      else fail(probe?'Проба прервалась. Оставь экран открытым и повтори круг.':undefined);
    }
    function hide() { if (document.hidden) leave(); }
    function watchdogStart() {
      clearTimeout(watchdog);
      watchdog=setTimeout(()=>fail(probe?'Нет новых кадров. Проверь камеру и повтори пробу.':'Нет новых кадров. Проверь камеру или продолжи без неё.'),6000);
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
        const lift=setting?fullBody:!!recorder.live;
        pending={t:setting ? stamp/1000 : clock(),recorder,w,h,lift};
        ctx.drawImage(video,0,0,w,h);
        const frame=ctx.getImageData(0,0,w,h);
        worker.postMessage({frame,stamp:Math.round(stamp),lift},[frame.data.buffer]);
      } catch { fail('Не удалось прочитать кадр. Перезапусти камеру.'); }
    }
    function receive({data}) {
      if (closed) return;
      if (data.failed) return fail('Не удалось запустить распознавание. При первом запуске нужен интернет.'+(probe?'':' Можно продолжить вручную.'));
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
      if (frame.lift && !setting) {
        if (circuitSound) {
          if (recorder.add(t,data.points,w,h)) source.update(recorder.live());
          return;
        }
        recorder.add(t,data.points,w,h);
        if (probe) {
          draw(data.points,w,h);
          if (probe.showCount) {
            const count=String(recorder.live().count);
            if (live.textContent!==count) live.textContent=count;
          }
          return;
        }
        const {count,side}=recorder.live();
        const label=(side==='right'?'Справа':side==='left'?'Слева':lifts.kind(source.id)==='march'?'Шаги':'Повторы')+' · '+count;
        if (live.textContent!==label) live.textContent=label;
        live.hidden=false;
        return;
      }
      if (setting && fullBody) {
        draw(data.points,w,h);
        if (profile && !circuitSound) return;
        if (circuitSound && t-lastFrame>.55) {
          framedAt=profile=undefined;
          start.disabled=true;
        }
        lastFrame=t;
        if (!lifts.fits(data.points,w,h)) {
          framedAt=undefined;
          if (circuitSound) {
            profile=null;
            start.disabled=true;
            start.textContent='Ждём полный рост';
          }
          const key=data.multiple?'multiple':'body';
          return tell(key,...instructions[key]);
        }
        framedAt ??= t;
        if (t-framedAt<.6) return tell('still',...instructions.still);
        if (punches) {
          fullBody=false;
          instruction.textContent=boxingSetup;
          return tell('frame',...instructions.frame);
        }
        profile={};
        if (circuitSound) {
          const seconds=Math.ceil(3.6-(t-framedAt));
          if (seconds<=0) return launch();
          tell('auto'+seconds,(probe?'Подготовка':'Разминка')+' через '+seconds+' с','Камера видит тебя. Оставайся в кадре.');
          start.textContent=buttonText;
          start.disabled=false;
          return;
        }
        if (probe) {
          instruction.textContent=probe.exercise;
          const prepare=lifts.kind(ids[0])==='press'?
            'После нажатия будет 10 с, чтобы лечь боком к камере. Затем '+probe.seconds+' с на жим.':
            '10 с на подготовку, затем '+probe.seconds+' с на пробу. '+probe.angle;
          tell('ok','Всё тело видно',prepare);
        } else tell('ok','Всё тело видно','Начинай по сигналу. Число повторов можно уточнить на отдыхе.');
        start.textContent=buttonText;
        start.disabled=false;
        return;
      }
      const arms=boxing.pose(data.points,w,h);
      if (!setting) {
        if (probe) draw(data.points,w,h);
        return recorder.add(t,arms,probe && data.points,w,h);
      }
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
      if (probe) instruction.textContent='Двойка нужна только для настройки. В счёт она не входит.';
      tell('ok','Двойка видна',(profile.lead?'Правая':'Левая')+' рука впереди. '+(probe?
        '10 с на подготовку, затем '+probe.seconds+' с на пробу.':'Сохрани этот ракурс. Разбор будет на отдыхе.'));
      start.textContent=buttonText;
      start.disabled=false;
    }
    function preview() {
      if (animation || closed) return;
      clearTimeout(timer);
      const key=fullBody?'body':'frame';
      tell(key,...instructions[key]);
      watchdogStart();
      animation=requestAnimationFrame(sample);
    }
    async function connect() {
      if (!navigator.mediaDevices?.getUserMedia || !globalThis.Worker || !globalThis.OffscreenCanvas) {
        return fail('Для камеры нужен актуальный Safari и защищённая ссылка.'+(probe?'':' Таймер доступен без камеры.'));
      }
      try {
        timer=setTimeout(()=>fail('Загрузка заняла слишком много времени. Проверь доступ к камере и подключение к интернету.'),60000);
        const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:24}},audio:false});
        if (closed) { media.getTracks().forEach(t=>t.stop()); return; }
        stream=media;
        // Start the compact voice download alongside the pose model, before
        // a user who is already warm can complete the first short set.
        if (weighted && !punches && !inlineProbe) RoundsTrack.preloadCoach(mainBoxing?'boxing':'strength',true).catch(()=>{});
        if (probe?.coaching) RoundsTrack.preloadCoach('boxing').catch(()=>{});
        // A slow first download must not consume the time spent granting access.
        clearTimeout(timer);
        timer=setTimeout(()=>fail(probe?'Загрузка модели прервалась. Проверь интернет.':'Загрузка модели прервалась. Проверь интернет или продолжи вручную.'),180000);
        worker=new Worker('./pose-worker.js');
        worker.onmessage=receive;
        worker.onerror=()=>fail('Не загрузилась модель. Открой приложение с интернетом и повтори.');
        track().onended=()=>fail(probe?'Камера отключилась. Повтори пробу.':'Камера отключилась. Перезапусти её или продолжи вручную.');
        tell('opening','Включаем камеру',probe?'Держи экран открытым до конца пробы.':'Держи экран открытым до конца тренировки.');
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
        fail(e.name==='NotAllowedError'?'Разреши доступ к камере в настройках сайта Safari'+(probe?'.':' или продолжи вручную.'):
          'Проверь, что камера свободна. Разрешение на микрофон не требуется.');
      }
    }

    function attach(player,audio,disabled) {
      if (closed) return;
      video.hidden=true;
      if (probe && circuitSound) {
        onDisabled=disabled;
        monitor=player.querySelector('.bell-stop');
        monitor.classList.add('camera-monitor');
        monitor.prepend(video);
        return;
      }
      monitor=document.createElement('button');
      monitor.type='button';
      monitor.className='text-btn camera-monitor';
      monitor.append(video,'Выключить камеру');
      monitor.onclick=()=>fail();
      if (circuitSound) {
        onDisabled=disabled;
        player.querySelector('.bell-options').before(monitor);
        return;
      }
      const host=player.querySelector('.player-voice-options') || player.querySelector('.player-controls');
      if (weighted && !player.querySelector('.player-voice-options')) {
        host.querySelector('.trial-options,.check-stop').before(monitor);
      } else host.prepend(monitor);
      if (weighted) {
        live=document.createElement('p');
        live.className='lift-live';
        live.setAttribute('aria-live','off');
        live.hidden=true;
        (player.querySelector('.player-stage') || player.querySelector('.check-prompt')).append(live);
      }
      if (context) return; // A maximum test can hand this camera to the main workout.
      const Context=window.AudioContext || window.webkitAudioContext;
      try {
        context=audio || new Context();
        ownsAudio=!audio;
        context.resume().catch(()=>{});
        RoundsTrack.restVoice(context,ownsAudio,weighted,punches,mainBoxing).then(v=>{if (!closed) feedback=v;}).catch(()=>{});
      } catch { /* The same advice remains visible during the break. */ }
    }

    function pause(interrupt=true) {
      if (interrupt && active) recorder?.reset?.();
      clearTimeout(watchdog);
      cancelAnimationFrame(animation);
      active=false;
      if (track()) track().enabled=false;
      if (monitor) video.hidden=true;
      if (live) live.hidden=true;
      feedback?.stop();
    }
    function watch(phase,readClock) {
      if (closed) return;
      if (source!==phase) {
        source=phase;
        if (circuitSound) recorder=phase.circuit;
        else if (lifts.kind(phase.id)) {
          recorder=lifts.round(phase);
          sets.delete(phase.id+'/'+phase.set);
        } else {
          recorder=boxing.round(profile,phase.coaching,phase.seconds);
          rows.delete(phase.set);
        }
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
      pause(false);
      if (!recorder) return;
      if (source.practice && !recorder.live) return recorder.review(stop);
      if (recorder.live) {
        const result=recorder.finish(stop);
        if (!source.test && !source.practice) sets.set(source.id+'/'+source.set,result);
        source=recorder=null;
        return result;
      }
      const row=recorder.finish(source.set,stop);
      const target=source.coaching?.interval ? RoundsModel.paceOpportunities(source.coaching,stop??source.seconds) : undefined;
      source=recorder=null;
      if (!RoundsModel.validCamera(row,row.set,target)) return;
      rows.set(row.set,row);
      return row;
    }
    function rest(row,elapsed,left,spoken=true,report='') {
      if (closed || !row || spoke || !spoken || !feedback) return;
      if (row.parts) {
        if (row.accepted!==undefined && row.accepted!==lifts.score(row.parts)) return;
        if (elapsed<4 || left<7) return;
        spoke=true;
        return feedback.lift(row,left-1);
      }
      if (elapsed<9 || left<8) return;
      spoke=true;
      feedback.advise(boxing.flag(row),report ? row : null,left-5,report==='commands');
    }
    // Keep the calibrated preview and workout recognizer inside the check.
    async function practice() {
      const {seconds,coaching}=probe;
      const time=document.createElement('div');
      time.className='probe-clock';
      time.setAttribute('role','timer');
      title.parentElement.after(time);
      dialog.dataset.probe='ready';
      signal=probe.sound();
      let voice,ready,began;
      const enabled=signal.onGesture(false);
      if (!weighted) instruction.textContent=coaching?'По командам тренера':'Свободный бой с тенью';
      if (coaching) {
        dialog.classList.add('probe-coach');
        tell('voice','Включаем голос','Проверь громкость на телефоне.');
        time.hidden=start.disabled=true;
        start.textContent='Подготовка…';
        const load=enabled.then(ok=>ok && !closed && RoundsTrack.paceVoice(signal.context,coaching.events.map(e=>e.key)));
        voice=await Promise.race([load.catch(()=>null),new Promise(resolve=>{timer=setTimeout(resolve,15000);})]);
        if (closed) return;
        clearTimeout(timer);
        start.disabled=false;
      }
      const elapsed=()=>Math.min(seconds,Math.max(0,(performance.now()-began)/1000));
      function silent() {
        voice=null;
        time.hidden=true;
        tell('silent','Голос недоступен','Можно читать команды на экране. Для озвучки проверь подключение и открой пробу заново.');
        start.textContent='Продолжить без голоса';
        start.onclick=countdown;
      }
      function countdown() {
        ready=performance.now()+10000;
        time.hidden=false;
        tell('prepare','Приготовься',probe.angle);
        start.textContent='Начать сейчас';
        start.onclick=begin;
        tick();
      }
      function stop() {
        if (closed) return;
        const row=end(elapsed());
        const chime=signal;
        if (chime.onPhase()) {
          signal=null;
          setTimeout(chime.onRelease,500);
        }
        cancel();
        run(row);
      }
      function begin() {
        if (closed || !setting) return;
        clearTimeout(timer);
        if (voice && signal.context.state!=='running') return silent();
        setting=false;
        cancelAnimationFrame(animation);
        dialog.dataset.probe='work';
        if (weighted) tell('work','Работа',probe.showCount?probe.unit:lifts.kind(ids[0])==='march'?'Считай каждый шаг.':'Считай каждый возврат в исходное положение.');
        else if (!coaching) tell('free','Свои связки','Между сериями выдерживай паузу в 2 секунды.');
        if (probe.showCount) {
          live=document.createElement('strong');
          live.className='probe-count';
          live.textContent='0';
          title.parentElement.append(live);
        }
        start.textContent=weighted?'Завершить подход':'Завершить раунд';
        start.onclick=stop;
        began=performance.now();
        signal.onPhase({kind:'work'});
        if (coaching) {
          began+=250;
          if (voice) stopCues=voice.round(coaching,signal.context.currentTime+.25);
        }
        watch({id:ids[0],set:1,seconds,side:probe.side,practice:true,coaching},elapsed);
        tick();
      }
      function tick() {
        if (closed) return;
        const left=Math.ceil(setting?(ready-performance.now())/1000:seconds-elapsed());
        if (left<=0) return setting?begin():stop();
        if (coaching && !setting) {
          if (stopCues && signal.context.state!=='running') {
            stopCues();
            stopCues=null;
            message='';
          }
          const i=Math.floor(elapsed()/coaching.interval),cue=coaching.events[i];
          if (cue) tell(cue.key,RoundsCatalog.coach.cues[cue.key],'Команда '+(i+1)+' из '+coaching.events.length+
            (stopCues?'':' · Без голоса'));
        }
        const label=Math.floor(left/60)+':'+String(left%60).padStart(2,'0');
        if (time.textContent!==label) time.textContent=label;
        timer=setTimeout(tick,100);
      }
      if (coaching && !voice) silent();
      else countdown();
    }
    function launch() {
      if (!profile || closed) return;
      if (inlineProbe) return practice();
      setting=false;
      lock.close();
      pause();
      dialog.close();
      dialog.remove();
      try {
        run({attach,watch,pause,end,rest,rows,sets,enabled:()=>!closed,
          testRest:(result,time)=>!closed && feedback?.lift(result,time,true),
          close(){ dispose(); monitor?.remove(); },
          discard(){ pause(); source=recorder=null; }});
      } catch (error) { dispose(); throw error; }
    }

    dialog.querySelector('[data-cancel]').onclick=cancel;
    if (!probe) dialog.querySelector('[data-skip]').onclick=()=>{cancel(true);run();};
    dialog.oncancel=e=>{e.preventDefault();cancel();};
    dialog.onclose=()=>{if (setting || inlineProbe) cancel();};
    start.onclick=launch;
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',leave);
    window.addEventListener('hashchange',leave);
    dialog.showModal();
    lock.setActive(true);
    tell('permission','Разреши доступ к камере','Микрофон не нужен. Видео не записывается.');
    connect();
  }

  globalThis.RoundsCamera={setup,line,detail,tip:r=>tips[boxing.flag(r)],liftLine,liftDetail,review,angle,replay};
})();
