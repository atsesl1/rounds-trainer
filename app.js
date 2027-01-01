(() => {
  'use strict';
  const C = globalThis.RoundsCatalog, M = globalThis.RoundsModel;
  const main = document.querySelector('#main');
  if (!C || !M) {
    main.textContent = 'Не удалось загрузить план. Обнови страницу, чтобы повторить.';
    return;
  }
  const byId = new Map([...C.items,...C.bellItems].map(item => [item.id, item]));
  const dbKey = 'rounds.diary.v1';
  const kinds = {strength:'Силовая',boxing:'Бокс',light:'Лёгкая',rest:'Отдых'};
  const templates = new Map([...C.routines,...C.boxing].map(r=>[r.id,r]));
  const dayType = p => p.daily && p.kind==='strength' ? 'Гири' : kinds[p.kind];
  const lessonNumber = p => 'Занятие '+p.number+' из '+(p.daily ? 28 : 8);
  const efforts = {easy:'Легко',right:'В самый раз',hard:'Тяжело'};
  const techniqueRatings = {clean:'Техника сохранилась',uneven:'Иногда сбивался',lost:'Техника ухудшилась'};
  const reserve = {easy:'4+',right:'2–3',hard:'0–1'};
  const fits = {good:'Подходит',lighter:'Хочу легче',dislike:'Не моё'};
  const views = {opponent:['Раунд с соперником'],form:['Моя форма'],backup:['Резервная копия'],sound:['Проверка голосов'],camera:['Проверка камеры'],'max-test':['Тест максимумов'],'max-results':['Результаты теста'],max:['Мои максимумы'],check:['Проверка нагрузки','clock'],today:['Сегодня','home'],routines:['Программа','calendar'],history:['Дневник','chart'],settings:['Настройки','settings']};
  const paths = {
    home:'<path d="m3 10 9-7 9 7v10H15v-7H9v7H3z"/>',
    chart:'<path d="M4 20h17M6 16v-5m6 5V4m6 12V8"/>',
    dumbbell:'<rect x="4" y="5" width="4" height="14" rx="1"/><rect x="16" y="5" width="4" height="14" rx="1"/><path d="M8 12h8M1.5 9v6m21-6v6"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    history:'<path d="M3 11a9 9 0 1 1 2.4 7m-2.6-12v5h5m5-4v5l3 2"/>',
    settings:'<path d="M3 6h7m5 0h6M3 17h3m5 0h10"/><circle cx="12.5" cy="6" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    camera:'<path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="13" r="4"/>',
    arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
    left:'<path d="m15 6-6 6 6 6"/>',
    right:'<path d="m9 6 6 6-6 6"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    play:'<path d="m8 4 12 8-12 8V4Z"/>',
    pause:'<path d="M8 5v14m8-14v14"/>',
    speaker:'<path d="M3 9h4l5-4v14l-5-4H3zM16 9a4 4 0 0 1 0 6m3-9a8 8 0 0 1 0 12"/>',
    book:'<path d="M12 6C8.7 3.8 5.2 4 2.5 4.7v14c3-.9 6.4-.7 9.5 1.4m0-14c3.3-2.3 6.8-2.1 9.5-1.4v14c-3-.9-6.4-.7-9.5 1.4V6Z"/>',
    check:'<path d="m4 12 5 5L20 6"/>',
    weight:'<path d="M8.2 10a5 5 0 1 1 7.6 0"/><path d="M6.5 11c-2.5 3.6-2.9 7.6-.6 9.1 1.8 1.2 10.4 1.2 12.2 0 2.3-1.5 1.9-5.5-.6-9.1-1.9-2.4-9.1-2.4-11 0Z"/>'
  };
  function icon(name, cls='') {
    return '<svg class="icon '+cls+'" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
  }
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const dateFmt = (key, opts) => new Date(key+'T12:00:00').toLocaleDateString('ru-RU', opts);
  const pretty = key => dateFmt(key,{day:'numeric',month:'long'});
  const cap = s => s.charAt(0).toUpperCase()+s.slice(1);
  const plural = (n,one,few,many) => n%10===1 && n%100!==11 ? one : n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14) ? few : many;
  const length = seconds => (seconds>=60 ? Math.floor(seconds/60)+' мин'+(seconds%60?' ':'') : '')+(seconds%60 ? seconds%60+' с' : '') || '0 с';
  const localToday = () => M.todayKey();
  const validKey = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && M.todayKey(new Date(key+'T12:00:00'))===key;
  let state = null, rawState = null, storageIssue = '', activeDay = localToday(), view = '', historyFilter = '', pendingHistoryDate = '', recording = false;
  let keepVariantOn = '', skipTestOn = '', cameraRows, liftRows;
  const planFor = (s,date)=>M.plan(keepVariantOn===date ? {...s,keepVariantOn} : s,date);
  const inRange = (n,low,high) => Number.isInteger(n) && n>=low && n<=high;
  function validResult(row) {
    if (!row || !byId.has(row.id) || !inRange(row.sets,0,20) || !inRange(row.reps,0,200) ||
        typeof row.effort!=='string' || !Object.hasOwn(efforts,row.effort)) return false;
    if (row.work!==undefined && !inRange(row.work,1,1800)) return false;
    if (row.quality!==undefined && (typeof row.quality!=='string' || !Object.hasOwn(techniqueRatings,row.quality) ||
        (!row.reps && row.id!=='shadow-boxing'))) return false;
    if (row.pairs!==undefined && (row.id!=='shadow-boxing' || !Array.isArray(row.pairs) ||
        !inRange(row.pairs.length,1,row.sets) || !row.pairs.every(n=>Number.isSafeInteger(n) && n>=0))) return false;
    if (row.camera!==undefined && (row.id!=='shadow-boxing' || !Array.isArray(row.camera) ||
        !inRange(row.camera.length,1,row.sets) || !row.camera.every((r,i)=>M.validCamera(r,r?.set) &&
          r.set<=row.sets && (!i || row.camera[i-1].set<r.set)))) return false;
    if (row.perSet!==undefined && (!Array.isArray(row.perSet) || row.perSet.length!==row.sets ||
        !row.perSet.every(n=>inRange(n,1,200)) || (row.sets && Math.min(...row.perSet)!==row.reps))) return false;
    if (row.liftCamera!==undefined && !RoundsLifting.valid(row.id,row.liftCamera,row.perSet)) return false;
    return row.sets && byId.get(row.id).group==='strength' ? row.reps>0 : row.reps===0;
  }
  function validSession(h) {
    if (!h || !validKey(h.date) || typeof h.kind!=='string' || !Object.hasOwn(kinds,h.kind) ||
        (h.fit!==undefined && (typeof h.fit!=='string' || !Object.hasOwn(fits,h.fit))) ||
        (h.note!==undefined && (typeof h.note!=='string' || h.note.length>160)) ||
        !Array.isArray(h.results) || h.results.length>byId.size || !h.results.every(validResult)) return false;
    const ids = new Set(h.results.map(r=>r.id));
    if (ids.size!==h.results.length) return false;
    const p = h.plan;
    if (p===undefined) return h.bell===undefined && h.results.every(r=>!r.pairs || r.pairs.length===r.sets);
    if (p?.measuredLift!==undefined && (p.kind!=='strength' || p.afterTest!==true ||
        !M.validLiftTest({date:h.date,embedded:true,rows:[p.measuredLift]},h.date,h.date) ||
        ids.has(p.measuredLift.id) || M.sessionSeconds(p)>1800)) return false;
    if (!p || p.date!==h.date || p.kind!==h.kind || !validKey(p.nextStrength) ||
        (p.month!==undefined && (!validKey(p.month) || p.month>p.date)) ||
        (p.daily!==undefined && typeof p.daily!=='boolean') ||
        (p.goal!==undefined && p.goal!==M.goalOf(p)) ||
        (p.number!==undefined && !inRange(p.number,1,p.daily?28:8)) ||
        (p.reduced!==undefined && typeof p.reduced!=='boolean') ||
        (p.restart!==undefined && typeof p.restart!=='boolean') ||
        typeof p.title!=='string' || typeof p.why!=='string' || !inRange(p.minutes,0,30) ||
        !inRange(p.seconds,0,1800) || !inRange(p.transition,0,1800) || !Array.isArray(p.blocks) ||
        p.blocks.length!==ids.size || (p.omitted!==undefined && (!Array.isArray(p.omitted) ||
          !p.omitted.every(id=>byId.has(id) && M.weighted(byId.get(id)) && !ids.has(id))))) return false;
    if (p.bell!==undefined || h.bell!==undefined || (typeof p.routine==='string' && Object.hasOwn(C.bellComplexes,p.routine)))
      return M.validBell(h);
    const shadow=p.blocks.find(b=>b?.id==='shadow-boxing');
    const counted=h.results.find(r=>r.pairs);
    if (counted && counted.pairs.length!==(Array.isArray(shadow?.scenes) ?
        M.pairRounds(shadow,counted.sets).length : counted.sets)) return false;
    return p.blocks.every(b=>b && ids.delete(b.id) && inRange(b.sets,1,20) && inRange(b.reps,0,200) &&
      inRange(b.work,1,1800) && inRange(b.rest,0,1800) && inRange(b.seconds,1,1800) &&
      (b.pairs===undefined || (b.id==='shadow-boxing' && inRange(b.pairs,1,60))) &&
      (b.focus===undefined || (b.id==='shadow-boxing' && b.coach && !p.reduced &&
        ['guard','order','pace'].includes(b.focus) && b.response==='guided')) &&
      (b.coach===undefined || (b.id==='shadow-boxing' && inRange(b.coach,1,C.coach.levels.length) &&
        b.sets<=C.coach.rounds.length && (p.reduced || b.coach===1 || b.sets===8 && b.work===120))) &&
      ((b.scenes===undefined && b.response===undefined) ||
        (b.coach && !p.reduced && ['guided','choice'].includes(b.response) &&
          Array.isArray(b.scenes) && b.scenes.length===b.sets && b.scenes[0]===null &&
          b.scenes.every(key=>key===null || typeof key==='string' && Object.hasOwn(C.coach.scenes,key)))) &&
      (b.pairGuide===undefined || (b.coach>1 && inRange(b.pairGuide,1,60))) &&
      (b.slot===undefined || (typeof b.slot==='string' && Object.hasOwn(C.progressions,b.slot) && C.progressions[b.slot].includes(b.id))) &&
      (b.boxStep===undefined || (b.id==='shadow-boxing' && inRange(b.boxStep,1,M.maxBoxStep))) &&
      ((b.testDate===undefined && b.testGoal===undefined) || (validKey(b.testDate) && b.testDate<=p.date &&
        inRange(b.testGoal,1,b.id==='shadow-boxing'?M.maxBoxStep:b.id==='pushup'?15:byId.get(b.id).max))) &&
      ((b.maxDate===undefined && b.maxReps===undefined) || (validKey(b.maxDate) && b.maxDate<=p.date &&
        !b.testDate && C.progressions['knee-pushup'].includes(b.id) && inRange(b.maxReps,1,200))) &&
      (b.liftMax===undefined || M.weighted(byId.get(b.id)) && validKey(b.liftMax?.date) &&
        b.liftMax.date<=p.date && inRange(b.liftMax.count,3,200)) &&
      (b.increase===undefined || b.increased && inRange(b.increase,1,3)) &&
      ['pace','circuit','relax','increased','addedSet','advanced'].every(key=>b[key]===undefined || typeof b[key]==='boolean') &&
      (!b.circuit || b.sets<=(p.daily?M.maxDailyCircuits:2)) && (b.window===undefined || b.window===b.work) &&
      typeof b.reason==='string' && (b.limit===undefined || typeof b.limit==='string'));
  }
  function validDiary(saved) {
    return !!saved && validKey(saved.start) && Array.isArray(saved.known) && saved.known.length<=byId.size &&
      (saved.books===undefined || saved.books==='daily' || typeof saved.books==='boolean') &&
      (saved.extraSet===undefined || typeof saved.extraSet==='boolean') &&
      (saved.month===undefined || validKey(saved.month) && saved.month>=saved.start) &&
      saved.known.every(id=>byId.has(id)) && Array.isArray(saved.history) &&
      saved.history.every(h=>validSession(h) && h.date>=saved.start) &&
      new Set(saved.history.map(h=>h.date)).size===saved.history.length;
  }
  function read() {
    try {
      rawState = localStorage.getItem(dbKey);
      const saved = rawState===null ? null : JSON.parse(rawState);
      if (rawState!==null && !validDiary(saved)) throw Error();
      state = M.openDiary(saved); storageIssue = '';
      if (state!==saved) save(state);
    } catch { state = null; storageIssue = 'Браузер не открыл сохранённый дневник. Проверь доступ к хранилищу и обнови страницу. Существующие записи сохранены без изменений.'; }
  }
  function save(next) {
    if (isProbe(route())) return false;
    if (storageIssue) { show(storageIssue); return false; }
    try {
      if (localStorage.getItem(dbKey)!==rawState) {
        read(); render(); show('Дневник изменился в другой вкладке. Проверь обновлённые данные и повтори действие.'); return false;
      }
      const raw = JSON.stringify(next);
      localStorage.setItem(dbKey, raw); rawState = raw; state = next; return true;
    } catch { show('Не удалось сохранить. Освободи место или разреши хранение данных в браузере и попробуй ещё раз.'); return false; }
  }
  let toastTimer;
  function show(message,ms=7000) {
    const n = document.querySelector('#notice'); n.hidden = false; n.textContent = message;
    clearTimeout(toastTimer); toastTimer = setTimeout(()=>{n.hidden = true;},ms);
  }
  function sourceLink(source) {
    return '<a href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+' ↗</a>';
  }
  function references(refs) {
    return refs.map(([book, pages]) => '<p class="subtle">'+esc(C.books[book])+' · '+esc(pages)+'</p>').join('');
  }
  function dose(item,b) {
    if (b.circuit) return b.sets+' '+plural(b.sets,'круг','круга','кругов')+' по '+(b.reps ? b.reps+' повт.'+(item.side?' на сторону':'') : length(b.work));
    if (item.group==='strength') {
      const reps = b.reps+' повт.'+(item.side?' на сторону':'');
      if (b.window) return (b.sets>1?b.sets+' × ':'')+b.reps+' повт. за '+length(b.window/(item.side?2:1))+(item.side?' на каждую сторону':'');
      return b.sets+' × '+reps;
    }
    const time=length(b.work || item.work || b.seconds);
    if (item.group==='sport') return b.sets+' '+plural(b.sets,'раунд','раунда','раундов')+' по '+time+
      (Array.isArray(b.pairs)?' · Пары в ровных раундах — '+b.pairs.join(' / '):b.pairs?' · Ориентир на ровный раунд — '+M.pairCount(b.pairs):'');
    return b.sets===1 ? time : b.sets+' × '+time;
  }
  let planDemo = null;
  function previewButton(item) {
    return '<button type="button" class="demo-trigger" data-demo="'+esc(item.id)+'" aria-expanded="false" aria-label="Показать технику · '+esc(item.name)+'">'
      + '<img src="./technique/'+esc(item.id)+'.jpg" alt="" width="72" height="48" loading="lazy">'+icon('play','demo-play')+icon('down','demo-collapse')+'</button>';
  }
  function demoLabel(button, open) {
    const item = byId.get(button.dataset.demo);
    const dose = [button.querySelector('.row-dose')?.textContent, button.querySelector('small')?.textContent].filter(Boolean).join(' ');
    button.setAttribute('aria-expanded', String(open));
    button.setAttribute('aria-label', (open?'Скрыть':'Показать')+' технику · '+item.name+(dose?' · '+dose:''));
  }
  function closePlanDemo() {
    if (!planDemo) return;
    const {button, host, clip} = planDemo;
    clip.close();
    host.hidden = true;
    demoLabel(button, false);
    planDemo = null;
  }
  function togglePlanDemo(button) {
    const closing = planDemo?.button === button;
    closePlanDemo();
    if (closing) return;
    const card = button.closest('.exercise-card, .option-row');
    const item = byId.get(button.dataset.demo), host = card.querySelector('.plan-technique');
    const clip = RoundsTechnique.create(host.querySelector('.clip') || host, item);
    host.hidden = false;
    planDemo = {button, host, clip};
    demoLabel(button, true);
    clip.play();
    // Closing a previous clip above this one also moves the newly selected row.
    const start = document.querySelector('.start-bar, .trial .max-save');
    const bottom = start && ['fixed','sticky'].includes(getComputedStyle(start).position) ? start : document.querySelector('.mobile-nav');
    const edge = bottom.getBoundingClientRect();
    const available = edge.height ? edge.top : innerHeight;
    const top = card.getBoundingClientRect().top - 8;
    const overflow = host.getBoundingClientRect().bottom + 8 - available;
    if (top < 0 || overflow > 0) window.scrollBy(0, Math.min(Math.max(overflow,0), top));
  }
  function clock(seconds) {
    return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  function coachPlan(b,date) {
    const level = C.coach.levels[b.coach-1];
    const tasks = Array.from({length:b.sets},(_,i)=>M.coachRound(b,i+1,date));
    const scenario=tasks.find(t=>t.response);
    const guided=b.response==='guided';
    const example=scenario && guided ? 'Например, «'+esc(scenario.events[0].text)+'». Через три секунды — «'+esc(scenario.events[1].text)+'».' : '';
    const how=scenario?'<p><strong>Ситуационные раунды.</strong> '+
      (guided?'Сначала увидишь соперника лицом к себе, затем показ ответа. '+example :
        'Увидишь действие соперника. Сам выбери защиту, отход или ответную атаку.')+
      ' Здесь пары считать не нужно.</p><a class="text-btn" href="#opponent">Попробовать без записи '+icon('right')+'</a>':'';
    const instructions = b.coach===1 ? 'В ровном раунде по команде «Пробей двойку» сделай два прямых удара, сначала передней рукой, затем задней. Это одна пара. После шага вернись в стойку.' :
      'Между командами продолжай бой с тенью в своём темпе. Джеб — прямой передней рукой. Двойка — два прямых, передней и задней. После удара возвращай руки к лицу. Пары считать не нужно.';
    return '<details class="coach-plan sources"><summary>Тренер · '+esc(level)+icon('down')+'</summary>'+
      how+'<ol>'+tasks.map(t=>'<li>'+esc(t.title)+(t.response?' · <strong>'+(guided?'с подсказкой':'решай сам')+'</strong>':'')+'</li>').join('')+'</ol><p>'+instructions+'</p>'+
      (guided?'<p>После двух полных лёгких занятий с сохранённой техникой будешь выбирать ответ сам. Если растёт нагрузка, подсказки пока останутся.</p>':'')+
      (b.coach>=3?'<p>Порядок команд меняется от занятия к занятию.'+(b.coach>=5?' В пятом и седьмом раундах есть ускорение на 10 секунд.':'')+'</p>':'')+
      '<p class="subtle">Все раунды без веса. Команды видны на экране. Для озвучивания включи «Голос» в таймере.</p></details>';
  }
  function blockHtml(b,index,p) {
    const date=p.date;
    const item = byId.get(b.id);
    if (!item) return '';
    const prev = state && lastResult(item.id,date);
    const previous = prev ? '<p><strong>В прошлый раз, '+pretty(prev.date)+'.</strong> '+esc(resultDose(prev.result,item))+' · '+rating(prev.result)+'.</p>' : '';
    const source = item.refs ? references(item.refs) : item.demo ? '<a href="'+esc(item.demo)+'" target="_blank" rel="noopener noreferrer">Источник с демонстрацией<span class="sr-only"> в новой вкладке</span></a>'
      : '<p class="subtle">Вариант упражнения для домашней программы «Раундов».</p>';
    const count = (b.circuit || b.sets===1 ? '' : b.sets+' × ')+(b.reps?b.reps+' повт.':clock(b.work));
    const partial = b.circuit && p.blocks.some(other=>other.circuit && other.sets>b.sets);
    const tested = b.testDate && b.reps && measurements().some(c=>c.date===b.testDate && c.rounds?.some(r=>r.id===b.id));
    const extra = [b.advanced?'Новый вариант':'',partial?'Круги 1–'+b.sets:'',
      item.side?'На сторону':'', b.window?'за '+length(b.window/(item.side?2:1)):'', b.relax?'Расслабление':'',
      b.pairs?'в ровном раунде — '+M.pairCount(b.pairs):'', b.pace?'Смена темпа по сигналу':'',
      b.id==='shadow-boxing' && b.sets>1?'отдых '+length(b.rest).replace(' ','\u00a0'):'',
      b.addedSet?'Всего '+b.sets*b.reps+' повт.':b.increased?(b.increase?'На '+b.increase+' повтора больше':'На 1 повтор больше'):
        b.liftMax?'Максимум · '+b.liftMax.count:tested?'По проверке от '+shortDate(b.testDate):''].filter(Boolean).join(' · ');
    return '<div class="exercise-card"><button type="button" class="block-row" data-demo="'+esc(item.id)+'" aria-expanded="false" aria-label="Показать технику · '+esc(item.name)+' · '+esc(count+' '+extra)+'">'
      + '<span class="row-index">'+String(index+1).padStart(2,'0')+'</span><span class="block-title">'+esc(item.name)+(extra?'<small>'+esc(cap(extra))+'</small>':'')+'</span>'
      + '<span class="row-dose">'+esc(count)+'</span><span class="row-play">'+icon('play','demo-play')+icon('down','demo-collapse')+'</span></button>'
      + '<div class="plan-technique" hidden><div class="clip"></div><p class="clip-load">'+esc(item.load)+' · '+esc(dose(item,b))+'</p><p>'+esc(item.tip)+'</p>'
      + (state && M.weighted(item)?'<a class="text-btn" href="#max/'+item.id+'">'+(b.liftMax?'Изменить максимум':'Указать максимум')+icon('right')+'</a>':'')
      + '<details class="sources"><summary>Зачем это упражнение '+icon('down')+'</summary><p>'+esc(item.why)+'</p>'+previous
      + (b.reason?'<p>'+esc(b.reason)+'</p>':'')+(b.limit&&typeof b.limit==='string'?'<p>'+esc(b.limit)+'</p>':'')
      + (b.rest&&b.sets>1?'<p>Отдых между '+(item.group==='sport'?'раундами':'подходами')+' — '+length(b.rest)+'.</p>':'')
      + source+'</details></div>'+(b.coach && !p.reduced?coachPlan(b,date):'')+'</div>';
  }
  function exerciseList(p) {
    const laps = Math.max(0,...p.blocks.filter(b=>b.circuit).map(b=>b.sets));
    const items = p.blocks.map((block, index) => {
      let heading = '';
      if (!index || (index===1 && byId.get(p.blocks[0].id).group==='warmup')) {
        const warmup = !index && byId.get(block.id).group==='warmup';
        const title = warmup?'Разминка':block.circuit?['','Один круг','Два круга','Три круга','Четыре круга','Пять кругов','Шесть кругов'][laps]:'Основная часть';
        const hint = warmup?'Один раз':block.circuit?'По очереди':'По порядку';
        heading = '<div class="list-heading"><strong>'+title+'</strong><span>'+hint+'</span></div>';
      }
      return heading+blockHtml(block, index, p);
    });
    return '<div class="block-list">'+items.join('')+'</div>';
  }
  function methodCard(p) {
    const routine=templates.get(p.routine);
    if (p.month && !routine) return '<aside class="method-card"><span class="method-icon">'+icon('book')+'</span><h2>Программа на месяц</h2><p>'+esc(p.why)+'</p>'
      +(p.kind==='light'?'<p>Сначала переноси вес на месте, затем добавь шаг по Денисову и поворот по Иванову. Занятие можно пропустить, даты основных тренировок сохранятся.</p>':'')
      +'<a href="#routines">Расписание на четыре недели '+icon('right')+'</a></aside>';
    if (routine) return '<aside class="method-card"><span class="method-icon">'+icon('book')+'</span><h2>Методика комплекса</h2>'+routineMethod(routine,p)+(p.month?'':'<p>'+esc(p.why)+'</p>')+'</aside>';
    return '<aside class="method-card"><span class="method-icon">'+icon('book')+'</span><h2>Почему такой план</h2><p>'+esc(p.why)+'</p><details class="sources"><summary>Методика и источники '+icon('down')+'</summary><p>'+esc(C.sources.modern.note)+' '+sourceLink(C.sources.modern)+'</p><p>'+esc(C.sources.historic.note)+' '+sourceLink(C.sources.historic)+'</p><p>План начинается с двух силовых занятий в неделю. После каждого есть дни для лёгкого движения и восстановления. Длительность раундов и правило прибавки повторов подобраны для домашнего занятия с этим инвентарём.</p></details></aside>';
  }
  function routineMethod(r,p) {
    if (r.refs) {
      const adapted = p?.blocks.some(b=>b.slot && !['double-deadlift','pushup'].includes(b.id) || b.id==='suitcase-march');
      const tactics = !p?.reduced && p?.blocks.some(b=>b.response || b.coach>1);
      const method = adapted && r.id==='bell-sets' ? 'Заверши все подходы одного упражнения перед следующим. Используем повторный метод. Отдыхай между подходами, чтобы сохранить контроль в каждом повторе.' :
        adapted && r.id==='minute-stations' ? 'На каждую станцию отведена минута. В односторонних упражнениях меняй сторону через 30 секунд. Если закончил раньше, дождись сигнала.' : r.method;
      return '<p>'+esc(method)+'</p><p>'+esc(r.strength)+'</p>'
        +(tactics?'<p>По Денисову меняй решения в бою с воображаемым соперником. Задания и голосовые команды подготовлены для «Раундов».</p>':'')
        +(adapted?'<p>Более сложные варианты и число подходов подобраны по твоим записям. Из пособия взят принцип занятия.</p>':'')
        + '<p><strong>Как оценить прогресс.</strong> '+esc(r.check)+'</p>'
        + '<details class="sources"><summary>Пособия и адаптация '+icon('down')+'</summary>'
        + '<p>'+esc(r.adaptation)+'</p>'
        + (r.circuit ? '<p>Число кругов подбирают «Раунды». После тяжёлой или незавершённой станции в следующем занятии будет один круг. Выполни его полностью без отметок «Тяжело», чтобы вернуться к двум.</p>' : '')
        + references(r.refs)+'</details>';
    }
    return '<p>'+esc(r.method)+'</p><p><strong>Как развивается сила.</strong> '+esc(r.strength)+'</p><p>'+sourceLink({url:r.source,title:r.sourceTitle || 'Источник методики'})+'</p><p class="subtle">Источник описывает принцип тренировки. Длительность раундов и число подходов подобраны для этого домашнего комплекса.</p>';
  }
  function roundCount(p) {
    const n=p.blocks.reduce((sum,b)=>sum+(byId.get(b.id).group==='sport'?b.sets:0),0);
    return n+' '+plural(n,'спортивный раунд','спортивных раунда','спортивных раундов');
  }
  function scheduledDate(s) {
    if (!s.known.length && !s.history.length && !s.liftTests?.length) return localToday();
    const p=M.plan(s,localToday());
    return (p.kind==='strength' || p.omitted) && !s.history.some(h=>h.date===p.date) ? p.date : p.nextStrength;
  }
  function currentMonth(s) {
    const month = s && M.monthSchedule(s);
    return month && localToday()<month.end ? month : null;
  }
  function nextLesson(month) {
    return month.days.find(d=>!d.done)?.date || month.end;
  }
  function goalPicker(s) {
    const goal=M.goalOf(s);
    return '<details class="goal-picker sources" id="goal-picker"><summary><span>Цель программы<span> · '+C.goals[goal].short+'</span></span>'+icon('down')+'</summary>'+
      '<form id="goal-form"><fieldset class="options-list"><legend class="sr-only">Цель программы на месяц</legend>'+
      Object.entries(C.goals).map(([id,g])=>'<label class="choice"><input type="radio" name="goal" value="'+id+'" '+(id===goal?'checked':'')+'>'+
        '<span><strong>'+esc(g.name)+'</strong><span class="dose">'+esc(M.bellMode(s)&&g.timed||g.detail)+'</span></span></label>').join('')+
      '</fieldset><p class="subtle">Изменятся только будущие задания. Бокс и гири по-прежнему чередуются. Лимит — 30 минут.</p>'+
      '<button class="button" type="submit">Сохранить цель '+icon('check')+'</button></form></details>';
  }
  const tierNames=['Базовый','Рабочий','Сложный','Продвинутый'];
  const bellCount=Object.keys(C.bellComplexes).length;
  const workingBells=(bellCount-1)+' '+plural(bellCount-1,'комплекс','комплекса','комплексов');
  const tierLabel=n=>n+' · '+tierNames[n-1];
  const bellOptions=chosen=>C.bellPaths.map(path=>'<optgroup label="'+esc(path.name)+'">'+
    path.ids.map((id,i)=>'<option value="'+id+'" '+(id===chosen?'selected':'')+'>'+(i+1)+' · '+
      esc(C.bellComplexes[id].name)+'</option>').join('')+'</optgroup>').join('');
  function pairPicker(s,forecast) {
    const {main,manual}=M.bellFocus(s);
    const name=id=>esc(C.bellComplexes[id].name);
    const count=id=>forecast.days.filter(d=>d.id===id && !d.done).length;
    return '<details class="goal-picker sources" id="pair-picker"><summary><span>Основные комплексы'+
      '<span class="dose">'+main.map(name).join(' · ')+'</span></span>'+icon('down')+'</summary>'+
      '<p>'+(manual?'Пара закреплена до конца цикла. Верни автоматический выбор, чтобы переходить к новым комплексам.':
        'Дважды подряд пройди комплекс с чистой техникой и усилием до 6 из 10 на одном объёме от 3 из 5. Тогда перейдёшь на следующий уровень, если он есть. Можно закрепить пару вручную.')+'</p>'+
      '<form id="pair-form">'+main.map((id,i)=>'<label class="field">'+(i?'Второй':'Первый')+
        ' комплекс<select name="complex">'+bellOptions(id)+'</select></label>').join('')+
      '<p class="form-error" id="pair-error" role="alert"></p>'+
      '<p class="subtle">Впереди по текущему плану · '+main.map(id=>name(id)+' × '+count(id)).join(', ')+
      '. Изменятся только будущие задания. В новом цикле снова подберём пару автоматически.</p>'+
      '<button class="button" type="submit">Закрепить до конца цикла '+icon('check')+'</button>'+
      (manual?'<button class="text-btn" type="submit" value="auto">Вернуть автоматический выбор</button>':'')+
      '</form></details>';
  }

  function monthCard(s, active) {
    const preview = active ? s : M.startMonth(s);
    const forecast = active || M.monthSchedule(preview);
    const now = localToday();
    const resume = C.routines.find(r=>r.id===s.routine)?.name;
    const progress = active ? '<span aria-hidden="true" class="month-meter">'+active.days.map(day=>'<i class="'+(day.done?'logged':day.number===active.done+1?'upcoming':'')+'"></i>').join('')+'</span>' : '';
    const status = active ? 'Записано '+active.done+' из 28 занятий' : '4 недели · 14 тренировок с гирями и 14 по боксу';
    const dates = pretty(forecast.days[0].date)+' — '+pretty(M.addDays(forecast.end,-1));
    function row(day) {
      const key = day.date;
      const lesson = planFor(preview,key);
      const label = day.done ? 'Записано' : key===now ? 'Сегодня' : '';
      const kind = dayType(lesson)+' · '+workoutDuration(lesson,active && key===now && selectedTest(s,lesson))+(lesson.reduced?' · Разгрузка':'');
      const content = '<span class="month-date">'+esc(dateFmt(key,{day:'numeric',month:'short'}))+'</span>'
        +'<span><strong>'+esc(lesson.title)+'</strong><span class="dose">'+kind+(label?' · '+label:'')+'</span></span>';
      if (!active) return '<div class="month-row">'+content+'</div>';
      return '<button type="button" class="month-row month-day" data-open-date="'+key+'" '+(key===now?'aria-current="date"':'')+'>'+content+icon(day.done?'check':'right')+'</button>';
    }
    const weeks = C.month.map((week,i)=>{
      const days = forecast.days.filter(day=>day.week===i+1);
      const current = days.some(day=>day.date===now) || (!i && now<days[0].date);
      return '<details class="month-week" '+(current?'open':'')+'><summary>Неделя '+(i+1)+' · '+esc(week)+'<span class="chev">'+icon('down')+'</span></summary>'+days.map(row).join('')+'</details>';
    }).join('');
    const form = '<form id="month-form"><button type="submit" class="button">Начать программу '+icon('arrow')+'</button></form>';
    return '<details class="month" '+(active?'open':'')+'><summary class="routine-head"><span><strong>Бокс и гири на месяц</strong><span class="routine-focus">'+dates+'</span>'+progress+'<span class="dose">'+status+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
      +'<div class="month-body">'
      +goalPicker(s)
      +(active?bellFormat(s)+(M.bellMode(s)?pairPicker(s,forecast)+'<a class="text-btn" href="#bells">Все комплексы на время '+icon('right')+'</a>':maxLink(true)):'')
      +'<p>Бокс и гири чередуются. На «Сегодня» можно поменять тренировку. После пропуска очередь сохранится.</p>'
      +(active?weeks:form)
      +'<details class="sources"><summary>Как меняется нагрузка '+icon('down')+'</summary>'
      +'<p><strong>Бокс.</strong> Начинай сразу с раундов. Учитываем результаты обычных тренировок. После двух полных лёгких занятий на одной ступени меняем одну цель. Удлиняем раунды до двух минут, добавляем ускорения в шагах, затем раунды боя с тенью. После пяти раундов сокращаем отдых до 45 секунд.</p>'
      +'<p>После шести раундов добавляем седьмой. Затем сокращаем отдых до 40 и до 30 секунд. Наконец добавляем восьмой раунд. Чтобы уложиться в 30 минут, часть времени на шаги отдаём бою с тенью.</p>'
      +'<p>Записывай пары только в ровных раундах. Если дважды удержишь темп с запасом, ориентир может вырасти на одну или две пары. Если хотя бы в одном раунде пар меньше цели, прибавку отложим. При успешной повторной проверке сохраняем освоенные раунды и отдых.</p>'
      +'<p><strong>Голосовой тренер.</strong> Уже во втором раунде представь соперника. Сначала тренер называет ситуацию и через три секунды подсказывает ответ. После двух полных лёгких занятий с чистой техникой ты сможешь выбирать ответ сам. Если в тот же день растёт нагрузка, подсказки пока останутся. При сбоях вернём подсказки. В разгрузку ситуаций нет.</p>'
      +'<p>Когда восемь раундов даются легко и темп освоен, вместо подсчёта пар появятся разные задания. Затем команды станут более частыми, добавятся короткие ускорения и связки. Время раундов и отдыха останется прежним.</p>'
      +(M.bellMode(preview)?bellRules():'<p><strong>Сила по подходам.</strong> Из теста берём 40–50% меньшего результата каждого движения. В разделе «Мои максимумы» можно указать чистые повторы за один подход без таймера. Начнём с 40% результата для конкретного варианта и веса.</p>'
      +'<p>С указанным максимумом первые девять полных силовых занятий отводим на подбор нагрузки. После одного чистого выполнения с запасом 4+ добавим от одного до трёх повторов, позже по одному. При запасе 2–3 сохраним объём. Сложный вариант можно получить уже после двух чистых выполнений с запасом, когда достигнут предел повторов.</p>'
      +'<p>Без максимума прибавляем повтор или подход после двух лёгких выполнений одного задания. Для дополнительного круга все станции должны даваться легко, а тяга или отжимания дважды достичь предела. Всего до шести кругов.</p>'
      +'<p>На верхней границе появятся паузы, медленное опускание и работа каждой стороной отдельно. В длинной круговой тренировке новый вариант сначала займёт первые два или три круга. Незнакомое движение можно отложить.</p>')
      +'<p><strong>Техника.</strong> Если иногда сбивался, повторим задание. При потере техники снизим нагрузку.</p>'
      +'<p><strong>Разгрузка.</strong> Если было тяжело, не удалось закончить или ты выбрал «Хочу легче», снизим нагрузку. После двух таких занятий за семь дней '+(M.bellMode(preview)?'сократим число раундов в боксе и объём работы с гирями. Замер отложим до восстановления.':'оставим по одному подходу, кругу или раунду.')+' Два полных занятия подряд без трудностей вернут часть нагрузки. После четырёх вернём рабочий объём. На четвёртой неделе действуют те же правила.</p>'
      +'<p>Из пособий взяты упражнения, методы и принципы самоконтроля. '+(M.bellMode(preview)?'У комплексов на время свои источники. Они указаны в описании каждого комплекса. ':'')+'Ежедневное чередование и правила прибавки выбраны для «Раундов».</p>'+references(C.monthRefs)+'</details>'
      +(active?'':weeks)+'<p class="subtle">После 28 занятий начнётся новый цикл. Результаты останутся в дневнике.</p>'
      +(active?'<button class="text-btn" type="button" data-action="stop-month">'+(resume?'Вернуться к комплексу «'+esc(resume)+'»':'Перейти на автоплан')+'</button>':'')+'</div></details>';
  }
  function routinesPage() {
    const s=state || {start:localToday(),known:[],history:[]};
    const total=bellCount+C.routines.length+C.boxing.length;
    const date=scheduledDate(s);
    const active=currentMonth(s);
    const selected=!active && C.routines.find(r=>r.id===s.routine);
    function routineCard(r) {
      const p=M.routinePlan(s,r.id,date);
      if (!p) return '';
      const chosen=r.id===selected?.id;
      const missing=p.blocks.filter(b=>!s.known.includes(b.id)).map(b=>byId.get(b.id).name);
      const confirm=missing.length?'<label class="choice routine-confirm"><input type="checkbox" name="familiar" required><span>Я знаю эти движения и хочу добавить их в план. <strong>'+esc(missing.join(', '))+'.</strong></span></label>':'';
      const focus = r.focus ? '<span class="routine-focus">'+esc(r.focus)+'</span>' : '';
      const circuit = p.blocks.find(b=>b.circuit);
      const format = circuit ? (circuit.sets===1 ? '1 круг' : '2 круга') : roundCount(p);
      return '<details class="routine"><summary class="routine-head"><span><strong>'+esc(r.name)+'</strong>'+focus
        + '<span class="dose">'+length(p.seconds)+' · '+format+(chosen?' · Выбран':'')+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
        + '<div class="routine-body">'+routineMethod(r)+'<h3 class="routine-subtitle">Порядок упражнений</h3>'
        + (p.omitted?'<p class="plan-note">'+esc(p.why)+'</p>':'')+exerciseList(p)
        + (chosen?'':'<form class="routine-form" data-routine="'+esc(r.id)+'">'+confirm+'<button class="button" type="submit">'+(active?'Выбрать вместо программы':'Выбрать комплекс')+' '+icon('check')+'</button></form>')+'</div></details>';
    }
    const group = (title, routines) => '<section class="routine-group"><h2>'+title+'</h2><div class="routine-list">'+routines.map(routineCard).join('')+'</div></section>';
    return '<div class="page-head"><h1 class="view-title">Программа</h1><div class="section-line">'+
      '<details class="catalog-count"><summary class="text-btn"><span>Каталог · '+total+'<span class="sr-only"> '+plural(total,'занятие','занятия','занятий')+'</span></span>'+icon('down')+'</summary>'+
      '<p class="subtle">Гири на время · '+workingBells+' и замер Bell Basics Five<br>Обычные и смешанные комплексы · '+C.routines.length+
      '<br>Бокс в программе на месяц · '+C.boxing.length+'</p><p class="subtle">Пробы и варианты объёма отдельно не считаем.</p></details>'+
      '<a class="text-btn" href="#opponent">'+icon('play')+'Раунд с соперником</a></div>'
      + (selected?'<p class="subtle">Ближайшее занятие с комплексом «'+esc(selected.name)+'» — '+pretty(date)+'.</p>':active?'':'<p class="subtle">Выбери программу на месяц или один комплекс для силовых дней.</p>')+'</div>'
      + (state?weekPanel(s):'') + monthCard(s, active)
      + bellLibrary(s,active)
      + group('По пособиям о боксе и гирях', C.routines.filter(r=>r.refs))
      + group('Другие комплексы', C.routines.filter(r=>!r.refs))
      + (selected?'<button class="text-btn" type="button" data-action="auto">Вернуться к чередованию тренировок А и Б '+icon('right')+'</button>':'');
  }
  function weekPanel(s) {
    const week = M.week(s,activeDay);
    const first = week[0].date, last = week[6].date, now=localToday();
    const range = dateFmt(first,{day:'numeric',month:first.slice(0,7)===last.slice(0,7)?undefined:'short'})+'–'+pretty(last);
    return '<section class="week-panel" aria-label="Расписание на неделю"><div class="section-line"><h2>Моя неделя</h2>'
      +'<div class="week-controls"><button class="icon-button" type="button" aria-label="Предыдущая неделя" data-shift="-7" '+(first<=s.start?'disabled':'')+'>'+icon('left')+'</button><span>'+range+'</span>'
      +'<button class="icon-button" type="button" aria-label="Следующая неделя" data-shift="7">'+icon('right')+'</button></div></div><div class="week-grid">'+week.map(p=>{
      const before=p.date<s.start,done=p.checkDay || s.history.some(h=>h.date===p.date), missed=p.missed || (!before && p.date<now && !done && p.kind==='strength');
      const label=before?'До старта':p.checkDay?'День проверки':done?'Записано':missed?'Пропуск':dayType(p);
      const symbol=before?'':done?icon('check'):missed?'Проп.':p.kind==='rest'?'':p.daily?dayType(p):p.kind==='light'?'Лёгк.':'Сила';
      return '<button class="day'+(done?' logged':'')+'" type="button" data-day="'+p.date+'" data-kind="'+(before?'before':p.kind)+'" aria-pressed="'+(p.date===activeDay)+'" aria-label="'+esc(pretty(p.date)+', '+label)+'" '
        +(p.date===now?'aria-current="date" ':'')+(before?'disabled':'')+'><span class="dow">'+cap(dateFmt(p.date,{weekday:'short'}))+'</span>'
        +'<span class="day-num">'+Number(p.date.slice(-2))+'</span><span class="day-kind">'+symbol+'</span></button>';
    }).join('')+'</div></section>';
  }
  function equipment(blocks) {
    const loads = blocks.map(b=>byId.get(b.id).load);
    const pair = loads.some(l=>l.includes('2 гири'));
    const gear = [];
    if (pair || loads.some(l=>l.includes('1 гиря'))) gear.push('<span>'+icon('weight')+(pair?'2 гири по 12 кг':'Гиря 12 кг')+'</span>');
    if (loads.some(l=>l.includes('гантел'))) gear.push('<span>'+icon('dumbbell')+'2 гантели по 2 кг</span>');
    return '<div class="equipment">'+(gear.join('') || 'Без веса')+'</div>';
  }
  function selectedTest(s,plan,test=M.workoutTest(s,plan)) {
    if (test?.saved || skipTestOn!==plan.date) return test;
  }
  function recoveryElapsed(row,plan) {
    if (!row?.finishedAt) return 0;
    return Math.max(0,Math.min(M.testProtocol.rest-plan.transition,Math.floor((Date.now()-row.finishedAt)/1000)));
  }
  function workoutDuration(plan,test) {
    if (plan.bell) return 'до '+plan.minutes+' мин';
    if (!test) return length(M.sessionSeconds(plan));
    if (!test.saved) return 'до 30 мин';
    return 'осталось '+length(test.main.seconds-recoveryElapsed(test.saved,test.main));
  }
  function liftReceipt(row,forecast=false) {
    const item=byId.get(row.id);
    const next=forecast && maximumForecast(row.id,M.strengthProfile(state)?.entries.get(row.id),upcomingLifts(state).get(row.id));
    return '<div class="lift-receipt"><strong>'+icon('check')+'Максимум сохранён</strong><p>'+
      esc(item.name)+' · '+esc(item.load)+'</p><p>'+trialNumbers(row)+
      (item.side?' · для расчёта '+Math.min(...row.counts):'')+'</p>'+liftReport(row)+
      (next?'<p><strong>В плане · '+esc(next)+'</strong></p>':'')+'</div>';
  }
  function workoutTestCard(test) {
    if (test.saved) return liftReceipt(test.saved,true);
    const item=byId.get(test.id);
    const disabled=skipTestOn===activeDay;
    return '<section class="workout-test"><div class="test-heading"><h2>'+(disabled?'Сегодня без теста':'Тест максимума')+'</h2>'+
      '<button class="text-btn" type="button" data-action="toggle-test">'+(disabled?'Вернуть тест':'Без теста')+'</button></div>'+
      (disabled?'':'<div class="option-row"><div><strong>'+esc(item.name)+'</strong><span class="dose">'+esc(item.load)+
      (item.side?' · 1 подход на сторону':' · Один подход')+'</span></div>'+previewButton(item)+'<div class="plan-technique" hidden></div></div>'+
      '<p>После 5 минут разминки выполняй повторы, пока сохраняешь технику. На отдыхе подтверди число. Тест заменит обычные подходы этого упражнения.</p>')+'</section>';
  }
  const bellTask=p=>M.bellTask(p.routine,p.bell.level);
  const bellClock=ms=>clock(Math.ceil(ms/1000));
  const bellReps=n=>n+' '+plural(n,'повтор','повтора','повторов');
  function bellVolume(t,withRounds=true) {
    const n=t.rows.length, step=t.moves.findIndex(id=>id.endsWith('-march'));
    const steps=step<0?0:t.rows.reduce((sum,row)=>sum+row[step]*t.sides[step],0);
    return (withRounds?n+' '+plural(n,'круг','круга','кругов')+' · ':'')+bellReps(t.total-steps)+(steps?' и '+steps+' '+plural(steps,'шаг','шага','шагов'):'');
  }
  function bellRest(t) {
    if (t.rest==='match') return 'Отдых по времени круга';
    return t.rest?'Отдых между кругами · '+t.rest+' с':'Отдых по самочувствию';
  }
  function bellList(t) {
    return '<div class="bell-list">'+t.moves.map((id,j)=>{
      const item=byId.get(id), counts=t.rows.map(row=>row[j]);
      const same=counts.every(n=>n===counts[0]);
      const ladder=!same && counts.at(-1)===1 && counts.every((n,i)=>n===counts[0]-i);
      const n=counts[0], unit=id.endsWith('-march')?' · шаги':'';
      const number=same ? (item.side?n+'+'+n:n) : ladder ? n+'→1' : Math.min(...counts)+'–'+Math.max(...counts);
      const detail=unit+(item.side?(id==='bird-dog'?' · чередуй стороны':' · справа, слева'):'');
      return '<div class="option-row bell-move"><div class="bell-item"><strong class="bell-count">'+number+'</strong>'+
        '<div><strong>'+esc(item.name)+'</strong><span class="dose">'+esc(item.load+detail)+'</span>'+
        (!same&&!ladder?'<span class="dose bell-ladder">По кругам · '+counts.join(' / ')+'</span>':'')+
        '</div></div>'+previewButton(item)+'<div class="plan-technique" hidden></div></div>';
    }).join('')+'</div>';
  }
  function bellSource(t) {
    if (t.refs) return '<p>'+esc(t.method)+'</p><p class="subtle">Авторский комплекс «Раундов». В пособиях описаны принципы или отдельные движения. Порядок и объём подобраны для двух гирь по 12 кг.</p>'+references(t.refs);
    return '<p>'+esc(t.method)+'</p><p class="subtle">Домашняя адаптация по материалам '+
      sourceLink({title:t.source,url:t.url})+'. Вес и правила прогрессии выбраны для «Раундов».</p>';
  }
  function bellNext(id) {
    const stage=M.bellStage(id);
    if (!stage) return '';
    return '<p class="subtle">'+(stage.next?'Следующий уровень · '+esc(C.bellComplexes[stage.next].name):
      'Последний уровень направления. После освоения в новом цикле приоритет у других направлений.')+'</p>';
  }
  const volumeLabel=n=>'Объём '+n+' из 5';
  function bellDay(s,p,{picker,meta,logged,canStart,doneToday,next,brief}) {
    const t=bellTask(p), control=t.id===C.benchmark;
    const stage=M.bellStage(t.id);
    const entry=s.history.find(h=>h.date===p.date);
    const previous=s.history.filter(h=>h.plan?.routine===t.id && h.bell && h.date<p.date &&
      h.plan.bell.level===p.bell.level).sort((a,b)=>a.date.localeCompare(b.date)).at(-1);
    const title=doneToday?'На сегодня всё':p.title;
    const head=picker+'<p class="dateline">'+esc(meta)+'</p><h1>'+esc(title)+'</h1>';
    const controls=canStart?'<div class="start-bar">'+(t.moves.every(id=>s.known.includes(id))?'':
      '<label class="choice day-confirm"><input type="checkbox" required id="day-familiar"><span>Мне знакомы движения с этим весом</span></label>')+
      '<button class="button" type="button" data-action="start-bell">'+icon('play')+(control?'Начать замер':'Начать тренировку')+'</button></div>':
      logged?'<button type="button" class="text-btn" data-action="history">Посмотреть запись '+icon('right')+'</button>':
        '<button type="button" class="text-btn" data-action="today">'+icon('left')+'К плану на сегодня</button>';
    const details=(control?'':'<p class="subtle">'+esc(stage.path.name)+' · Уровень '+tierLabel(stage.tier)+'</p>')+
      '<p class="bell-volume">'+bellVolume(t)+'</p>'+bellList(t)+
      '<p class="bell-pause">'+icon('clock')+bellRest(t)+'</p>'+
      (canStart?cameraOption(true,false,t):'')+
      '<p class="subtle">Разминка 5 мин · работа до '+t.limit/60+' мин · заминка&nbsp;5&nbsp;мин</p>'+
      '<p class="plan-note"><strong>'+(control?'Контроль на время':volumeLabel(p.bell.level))+'.</strong> '+esc(p.why)+'</p>'+
      (control || doneToday?'':bellNext(t.id))+
      (previous?'<p class="subtle">Прошлый результат · '+pretty(previous.date)+' · '+esc(bellSummary(previous))+'</p>':'')+
      '<p>Все паузы входят во время. Учитывай только чистые повторы. Без камеры отмечай круг кнопкой, когда поставишь гири на пол.</p>'+
      '<p class="subtle">Оставь приложение открытым. При боли, головокружении или потере контроля остановись.</p>'+
      '<details class="sources"><summary>Как выполнять комплекс '+icon('down')+'</summary>'+bellSource(t)+'</details>';
    if (canStart) RoundsTrack.preloadCoach('strength').catch(()=>{});
    const options=canStart?'<a class="text-btn" href="#bells">Выбрать другой комплекс '+icon('right')+'</a>':'';
    const body=doneToday ? '<p>'+esc(p.title)+'</p>'+bellEntry(entry)+next+controls+brief+
      '<details class="sources"><summary>План занятия '+icon('down')+'</summary>'+details+'</details>':
      details+options+controls+brief;
    return '<section class="workout bell-day">'+head+body+'</section>'+weekPanel(s);
  }

  function bellFormat(s) {
    const active=M.bellMode(s);
    return '<details class="goal-picker sources"><summary><span>Гири · '+(active?'На время':'По подходам')+'</span>'+icon('down')+'</summary>'+
      '<p>На время — замер Bell Basics Five и '+workingBells+' четырёх уровней. По подходам — занятия по пособиям с личными максимумами. Камера доступна в обоих режимах.</p>'+
      '<button type="button" class="text-btn" data-bell-mode="'+(active?'classic':'timed')+'">'+
      (active?'Перейти на подходы':'Перейти на время')+icon('right')+'</button></details>';
  }
  function bellRules() {
    return '<p><strong>Гири на время.</strong> Пройди Bell Basics Five. Повторный замер появится в первый подходящий силовой день через 14 дней. Сравниваем пять полных кругов с той же техникой. Если оба раза истекло 20 минут, сравним число повторов.</p>'+
      '<p><strong>Уровень</strong> определяет набор движений. В шести направлениях по четыре уровня. Например, после «Минотавра» идёт «Мах и тяга по сторонам». Смена упражнений важнее дополнительных повторов.</p>'+
      '<p><strong>Объём</strong> показывает, сколько кругов и повторов предстоит. У каждого комплекса пять вариантов объёма. После двух полных выполнений подряд на одном объёме с чистой техникой и усилием до 6 из 10 поднимем объём с 1 до 2 или с 2 до 3. При объёме от 3 предложим следующий уровень, если он есть. После четвёртого в новом цикле дадим приоритет другим направлениям. Тяжёлое или неполное занятие уменьшит объём. Во время разгрузки переход подождёт.</p>'+
      '<p>Первый замер подбирает старт. В знакомых комплексах учитываем свои результаты в каждом. Закреплённая вручную пара сохраняется до конца цикла. В автоматическом режиме она меняется по мере освоения.</p>'+
      '<p>Это правила подбора нагрузки для «Раундов». Замер показывает силовую выносливость в этом комплексе. Максимумы отдельных упражнений храним отдельно.</p>';
  }
  function bellLibrary(s,active) {
    const now=localToday();
    const available=active && !alreadyTrained() && M.chooseKind(s,'strength',now);
    const plan=available && M.plan({...available,bellMode:'timed',bellChoice:undefined},now);
    const past=s.history.filter(h=>h.date<=now).sort((a,b)=>a.date.localeCompare(b.date));
    const pair=M.bellMode(s)?M.bellFocus(s).main:[];
    function card(id) {
      const control=id===C.benchmark;
      const load=M.bellLoad(past,id);
      const today=available && !control && M.plan({...available,bellMode:'timed',bellChoice:{date:now,id}},now);
      const t=M.bellTask(id,control?3:today?.bell?.level||load.level);
      const tier=M.bellStage(id)?.tier;
      const label=control?'Контрольный замер':(pair.includes(id)?'Основной · ':'')+'Уровень '+tierLabel(tier);
      const choose=available && (!control || plan?.routine===id);
      return '<details class="routine" data-complex="'+id+'" data-tier="'+(tier||'')+'"><summary class="routine-head"><span><strong>'+esc(t.name)+'</strong>'+
        '<span class="dose">'+label+'</span><span class="dose">'+bellVolume(t)+' · до&nbsp;'+(10+t.limit/60)+'&nbsp;мин</span></span><span class="chev">'+icon('down')+'</span></summary>'+
        '<div class="routine-body">'+(control?'':'<p><strong>'+volumeLabel(t.level)+'.</strong> '+esc(today?.why||load.why)+(today?.reduced?' Обычный объём — '+load.level+'.':'')+'</p>')+
        bellList(t)+'<p class="bell-pause">'+bellRest(t)+'</p>'+bellSource(t)+bellNext(id)+cameraLink(true,t)+
        (choose?'<button class="button" type="button" data-bell="'+id+'">'+(M.bellMode(s)?'Выбрать на сегодня':'Включить гири на время и выбрать')+icon('arrow')+'</button>':
          control&&available?'<p>Замер появится в расписании через две недели после предыдущего, когда восстановишься.</p>':'')+
        '</div></details>';
    }
    return '<section class="routine-group bell-library"><h2 id="bell-library" tabindex="-1">Гири на время</h2>'+
      '<p class="subtle">'+workingBells+' и один контрольный замер. '+
      (available?'Выбор заменит только сегодняшнее задание.':'Выбрать комплекс на сегодня можно в программе на месяц до начала занятия.')+'</p>'+
      '<details class="sources"><summary>Как растёт нагрузка '+icon('down')+'</summary>'+bellRules()+'</details>'+
      '<div class="bell-filters"><label class="field">Направление<select id="bell-path"><option value="">Все</option>'+
      C.bellPaths.map((path,i)=>'<option value="'+i+'">'+esc(path.name)+'</option>').join('')+
      '</select></label><label class="field">Уровень<select id="bell-tier"><option value="">Все</option>'+
      tierNames.map((name,i)=>'<option value="'+(i+1)+'">'+tierLabel(i+1)+'</option>').join('')+
      '</select></label></div><p class="subtle" role="status" id="bell-found"></p>'+
      '<div class="routine-list" data-control>'+card(C.benchmark)+'</div>'+
      C.bellPaths.map((path,i)=>'<div class="bell-group" data-path="'+i+'"><h3>'+esc(path.name)+'</h3>'+
        '<div class="routine-list">'+path.ids.map(card).join('')+'</div></div>').join('')+'</section>';
  }

  function todayPage() {
    const s = state || M.openDiary(null), now = localToday(), p = planFor(s,activeDay);
    const logged = s.history.some(h=>h.date===activeDay);
    const canStart = state && activeDay===now && !logged && (p.bell || p.blocks.length>0);
    const month = currentMonth(s);
    const report=month && activeDay===now ? M.weekReport(s,now) : null;
    const brief=report ? '<a href="#history" class="week-advice"><span><strong>На неделю</strong> · '+
      esc(report.advice)+'<span class="sr-only"> Открыть разбор в дневнике</span></span>'+icon('right')+'</a>' : '';
    const date = (activeDay===now?'Сегодня, ':cap(dateFmt(activeDay,{weekday:'long'}))+', ')+pretty(activeDay);
    if (p.checkDay) {
      const tests=M.liftTests(s);
      const test=tests.findLast(t=>t.date===activeDay);
      if (test) {
        const nextDate=month ? nextLesson(month) : scheduledDate(s);
        const lesson=planFor(s,nextDate);
        const report=test===tests.at(-1)?'<a class="text-btn" href="#max-results">Как изменился план '+icon('right')+'</a>':
          '<button type="button" class="text-btn" data-action="history">В дневник '+icon('right')+'</button>';
        return '<section class="workout"><p class="dateline">'+date+'</p><h1>Тест максимумов</h1>'+
          '<p class="plan-note">Результаты в дневнике. '+(month?'Очередное занятие сохранено в программе.':'Силовая нагрузка пересчитана.')+'</p>'+
          test.rows.map(row=>'<div class="history-row"><strong>'+esc(byId.get(row.id).name)+'</strong><span>'+
            Math.min(...row.counts)+' повт.'+(row.counts.length===2?' на сторону':'')+'</span></div>').join('')+
          report+'<button type="button" class="month-row next-lesson" data-open-date="'+nextDate+'"><span><span class="dose">Ближайшее занятие · '+pretty(nextDate)+'</span><strong>'+
          esc(lesson.title)+'</strong></span>'+icon('right')+'</button>'+maxLink()+'</section>'+weekPanel(s);
      }
      const entry=measurements().findLast(c=>c.version && c.date===activeDay);
      const nextDate=nextLesson(month);
      const lesson=M.plan(s,nextDate);
      return '<section class="workout"><p class="dateline">'+date+'</p><h1>День проверки</h1><p>'+checkTask(entry)+' · '+levelNames[M.checkLevel(entry)]+'</p>'+
        '<p class="plan-note">Проверка записана. Занятие по программе осталось в расписании.</p>'+
        brief+reportButton(entry)+maxLink()+
        '<button type="button" class="month-row next-lesson" data-open-date="'+nextDate+'"><span><span class="dose">'+pretty(nextDate)+' · '+dayType(lesson)+'</span><strong>'+esc(lesson.title)+'</strong></span>'+icon('right')+'</button>'+
        '<button type="button" class="text-btn" data-action="history">В дневник '+icon('right')+'</button></section>'+weekPanel(s);
    }
    const auto = state && !p.routine && !p.month && !s.routine && !month;
    const program = p.daily ? dayType(p) : p.month ? 'Бокс и гири на месяц' : auto ? 'Автоплан' : '';
    const doneToday = month && logged && activeDay===now;
    const proposal=canStart && M.workoutTest(s,p,now);
    const guided=proposal && selectedTest(s,p,proposal);
    const planned=guided?.main || p;
    const duration=workoutDuration(p,guided);
    const choice=canStart && p.daily && !proposal?.saved;
    const picker=choice?'<div class="sport-choice" role="group" aria-label="Тренировка на сегодня">'+
      ['boxing','strength'].map(kind=>'<button type="button" data-workout-kind="'+kind+'" aria-pressed="'+(kind===p.kind)+'">'+
        (kind==='boxing'?'Бокс':'Гири')+'</button>').join('')+
      '<span class="subtle">Дальше — '+(p.kind==='boxing'?'гири':'бокс')+'</span></div>':'';
    const meta = [logged?'Записано':choice?'':program,date,!doneToday && p.seconds && duration].filter(Boolean).join('\u00a0· ');
    const note = p.month && p.routine ? '<p class="plan-note"><strong>'+lessonNumber(p)+'.</strong> '+esc(p.why)+'</p>'
      : (p.reduced || p.omitted) && !p.month ? '<p class="plan-note">'+esc(p.why)+'</p>' : '';
    let next = '';
    if (doneToday) {
      const nextDate = nextLesson(month);
      const lesson = M.plan(s,nextDate,now);
      const label = 'Завтра · '+dayType(lesson);
      next = '<button type="button" class="month-row next-lesson" data-open-date="'+nextDate+'"><span><span class="dose">'+label+'&nbsp;· '+pretty(nextDate).replace(' ','&nbsp;')+'</span><strong>'+esc(lesson.title)+'</strong></span>'+icon('right')+'</button>';
    }
    if (p.bell) return bellDay(s,p,{picker,meta,logged,canStart,doneToday,next,brief});
    const shadow = p.blocks.find(b=>b.id==='shadow-boxing');
    const gear = p.kind==='boxing' && shadow
      ? '<div class="equipment">Бой с тенью · '+shadow.sets+' × '+length(shadow.work)+' · Без веса</div>'+
        (shadow.coach && !p.reduced?'<p class="subtle">'+esc(coachLabel(shadow))+'</p>':'')
      : equipment(p.blocks);
    const test = activeDay===now && !M.bellMode(s) && p.kind!=='boxing' ? checkLink('next') : '';
    const variantChoice = canStart && (p.blocks.some(b=>b.advanced) || keepVariantOn===activeDay) ?
      '<button class="text-btn" type="button" data-action="variant">'+(keepVariantOn===activeDay?'Вернуть усложнение':'Сегодня без усложнения')+'</button>' : '';
    const special=proposal?workoutTestCard(proposal):p.measuredLift?liftReceipt(p.measuredLift,activeDay===now):'';
    const weighted=planned.blocks.some(b=>M.weighted(byId.get(b.id))) || (guided && !guided.saved);
    const camera=canStart && (weighted || shadow) ? cameraOption(weighted,!!shadow):'';
    const workout = p.blocks.length ? gear+camera+special+(p.daily && !guided?note:'')+(doneToday||guided?'':brief)+variantChoice+
      (canStart&&!guided?test:'')+exerciseList(planned)+(guided?brief+test:'')
      +'<p class="transition-note">'+icon('clock')+'<span>На смену упражнения — '+length(p.transition)+'. Начинай, когда увидишь «Работа».</span></p>'
      : next || p.missed ? '' : '<p class="status-box">Следующая силовая тренировка — '+pretty(p.nextStrength)+'.</p>';
    let actions = '';
    if (canStart) {
      RoundsPlayer.prime(planned);
      const unseen = p.blocks.filter(b=>!s.known.includes(b.id));
      const unfamiliar = unseen.find(b=>b.advanced);
      const familiar = unseen.length ? '<label class="choice day-confirm"><input type="checkbox" required id="day-familiar"><span>Мне знакомы эти движения'+(unfamiliar?', включая «'+esc(byId.get(unfamiliar.id).name)+'»':unseen.some(b=>b.id==='pair-squat')?', включая присед с двумя гирями по 12 кг':unseen.some(b=>b.id==='double-deadlift')?', включая тягу двух гирь по 12 кг':'')+'</span></label>' : '';
      actions = '<div class="start-bar">'+familiar+'<button type="button" class="button" data-action="start">'+icon('play')+
        (proposal?.saved?'Продолжить тренировку':'Начать тренировку')+'</button></div>'
        +'<button type="button" class="text-btn" data-action="record">'+(guided&&!proposal.saved?'Записать без таймера и теста':'Записать результат')+' '+icon('right')+'</button>';
    } else if (logged) {
      actions = '<button type="button" class="text-btn" data-action="history">Посмотреть запись '+icon('right')+'</button>';
    } else if (activeDay!==now) {
      actions = '<button type="button" class="text-btn" data-action="today">'+icon('left')+'К плану на сегодня</button>';
    }
    const recovery = p.kind==='light' && !logged ? '<p class="subtle recovery-note">Можно пропустить. Следующая силовая тренировка — '+pretty(p.nextStrength)+'.</p>' : '';
    const volume = auto ? '<label class="choice auto-volume"><input type="checkbox" id="extra-set" '+(s.extraSet?'checked':'')+'>'
      +'<span><strong>Ещё один силовой подход</strong><span class="dose">В одном упражнении автоплана, если позволяет время. После тяжёлого или неполного занятия прибавку пропустим.</span></span></label>' : '';
    const books = auto ? '<div><a class="text-btn" href="#month">Открыть программу по книгам '+icon('right')+'</a></div>' : '';
    const title = doneToday ? 'На сегодня всё' : p.title;
    const body = doneToday ? '<p>'+esc(p.title)+'&nbsp;· '+duration+'</p>'+next+brief+test+actions+'<details class="sources"><summary>План занятия '+icon('down')+'</summary>'+workout+methodCard(p)+'</details>'
      : recovery+workout+next+actions+volume+books+(p.daily||guided?'':note)+(!canStart && !month?test:'');
    return '<section class="workout">'+picker+'<p class="dateline">'+esc(meta)+'</p><h1>'+esc(title)+'</h1>'+body+'</section>'
      + weekPanel(s)+(doneToday?'':methodCard(p));
  }
  function missingGroup(known) {
    return ['strength','sport','warmup'].find(group=>!known.some(id=>byId.get(id).group===group));
  }
  function backupPage(focus) {
    const B=RoundsBackup;
    const summary=s=>{
      if (!s) return 'Дневник недоступен';
      const last=s.history.map(h=>h.date).sort().at(-1);
      const n=s.history.length,k=(s.checks?.length||0)+(s.liftTests?.length||0);
      const counts=n+' '+plural(n,'занятие','занятия','занятий')+' · '+k+' '+plural(k,'проверка','проверки','проверок');
      return counts+(last?'<br>Последнее занятие · '+dateFmt(last,{day:'numeric',month:'long',year:'numeric'}):'');
    };
    let share=false;
    try { share=navigator.share && navigator.canShare?.({files:[new File(['{}'],'rounds.json',{type:'application/json'})]}); }
    catch { /* The download button works without native file sharing. */ }
    main.innerHTML='<section class="probe backup"><h1>Резервная копия</h1>'+
      '<p>В копии сохранятся дневник с заметками, программа, проверки, максимумы и голоса.</p>'+
      '<h2>На этом устройстве</h2><p class="subtle">'+summary(state)+'</p>'+
      '<div class="backup-actions">'+(share?'<button class="button" type="button" data-share>Сохранить в «Файлы»</button>':'')+
      '<button class="'+(share?'text-btn':'button')+'" type="button" data-download>Скачать копию</button></div>'+
      '<p class="form-error" role="alert" data-export-error></p><p class="subtle" role="status" data-export-status></p>'+
      '<p class="subtle">'+(share?'В меню выбери «Сохранить в Файлы», затем папку на iPhone или в iCloud Drive. ':'')+
      'Файл JSON содержит личные данные без шифрования. Храни его в своей папке. Обновляй копию вручную.</p>'+
      '<h2>Восстановить из файла</h2><p>Сначала проверим копию и покажем, сколько в ней записей.</p>'+
      '<input type="file" accept=".json,application/json" hidden>'+
      '<button type="button" data-pick class="text-btn">Выбрать файл '+icon('right')+'</button>'+
      '<p class="form-error" role="alert" data-import-error></p><p class="subtle" role="status" data-import-status></p>'+
      '<div class="restore-preview" hidden><h3 tabindex="-1">Проверь копию</h3><div></div>'+
      '<p>Копия заменит текущий дневник и настройки целиком. Чтобы сохранить обе версии, сначала скачай текущую копию.</p>'+
      '<div class="backup-actions"><button type="button" class="button" data-restore>Заменить данные на устройстве</button>'+
      '<button type="button" class="text-btn" data-cancel>Отмена</button></div></div>'+
      '<a class="text-btn" href="#settings">'+icon('left')+' Настройки</a></section>';
    if (focus) {main.focus({preventScroll:true});window.scrollTo(0,0);}
    const find=selector=>main.querySelector(selector);
    const input=find('input[type=file]'),pick=find('[data-pick]'),preview=find('.restore-preview');
    const status=find('[data-import-status]'),error=find('[data-import-error]');
    const saved=find('[data-export-status]'),failed=find('[data-export-error]');
    let pending;
    const clear=()=>{
      saved.textContent=failed.textContent=error.textContent=status.textContent=input.value='';
      preview.hidden=true;
      pending=undefined;
    };
    async function download(useShare) {
      saved.textContent=failed.textContent='';
      try {
        const [,voice,raw]=B.snapshot(localStorage);
        if (!state || raw!==rawState) throw Error();
        const json=B.create(state,RoundsTrack.coaches(),voice!=='off');
        B.parse(json,validDiary);
        const file=new File([json],'rounds-'+localToday()+'.json',{type:'application/json'});
        if (useShare) await navigator.share({files:[file]});
        else {
          const link=document.createElement('a');
          link.href=URL.createObjectURL(file);
          link.download=file.name;
          main.append(link);
          link.click();
          link.remove();
          setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        }
        saved.textContent='Файл подготовлен. Проверь, что он сохранился.';
      } catch (e) {
        if (e.name!=='AbortError') failed.textContent=useShare?'Не удалось открыть меню. Попробуй «Скачать копию».':
          'Не удалось создать копию. Проверь доступ к дневнику и обнови страницу.';
      }
    }
    if (share) find('[data-share]').onclick=()=>download(true);
    find('[data-download]').onclick=()=>download(false);
    pick.onclick=()=>{clear();input.click();};
    find('[data-cancel]').onclick=()=>{clear();pick.focus();};
    input.onchange=async()=>{
      const file=input.files[0];
      if (!file) return;
      clear();
      pick.disabled=true;
      status.textContent='Проверяем файл…';
      try {
        if (file.size>B.sizeLimit) throw Error();
        const previous=B.snapshot(localStorage);
        const data=B.parse(await file.text(),validDiary);
        if (!input.isConnected) return;
        const d=new Date(data.createdAt).toLocaleString('ru-RU',{dateStyle:'long',timeStyle:'short'});
        preview.querySelector('div').innerHTML='<p>'+esc(d)+'</p><p>'+summary(data.diary)+'</p>';
        pending={data,previous};
        preview.hidden=false;
        preview.querySelector('h3').focus({preventScroll:true});
        preview.scrollIntoView({block:'center'});
      } catch {
        error.textContent='Не удалось проверить файл. Выбери целую копию JSON из «Раундов». Данные на устройстве сохранены.';
      } finally { pick.disabled=false;status.textContent=''; }
    };
    find('[data-restore]').onclick=()=>{
      if (!pending) return;
      try {
        if (!B.replace(localStorage,pending.previous,pending.data)) {
          clear();
          error.textContent='После проверки данные изменились. Выбери файл ещё раз.';
          return;
        }
        pending=undefined;
        window.history.replaceState(null,'','#history');
        location.reload();
      } catch {
        preview.hidden=true;
        error.textContent='Восстановить копию не удалось. Освободи место на устройстве и выбери файл ещё раз.';
        pick.focus();
      }
    };
  }

  function settingsPage() {
    const auto=location.hash==='#auto';
    const monthly=!auto && currentMonth(state);
    const known = new Set(state?.known || ['march']);
    const routine = C.routines.find(r=>r.id===state?.routine);
    const groups = [['strength','Силовые упражнения'],['bells','Для комплексов на время'],['sport','Спортивные раунды без веса'],['warmup','Разминка']];
    const hint = monthly ? 'Отметь знакомые движения. Остальные можно подтвердить перед занятием.' : 'Отметь хотя бы одно движение для разминки, одно силовое упражнение и один спортивный раунд.';
    return '<div class="page-head settings-head"><h1 class="view-title">'+(auto?'Настроить автоплан':'Настройки')+'</h1><p class="subtle">'+hint+'</p>'+(state?maxLink():'')+cameraLink()
      +'<a class="text-btn check-link" href="#sound">Проверить и выбрать голос · 1 мин'+icon('right')+'</a>'
      +'<a class="text-btn" href="#backup">Резервная копия '+icon('right')+'</a>'
      +(monthly?'<a class="text-btn" href="#goal">Цель · '+C.goals[M.goalOf(state)].short+icon('right')+'</a>'+
        '<p class="subtle">Если убрать знакомое движение из программы на месяц, программа остановится. Записи останутся в дневнике.</p>':!auto && routine?'<p class="subtle">Если убрать движение из комплекса «'+esc(routine.name)+'», в силовые дни вернётся чередование тренировок А и Б.</p>':'')+'</div><div class="content-grid"><form id="settings-form" class="panel">'+groups.map(([group,title])=>'<fieldset class="options-list"><legend>'+title+'</legend>'+(group==='bells'?C.bellItems:C.items.filter(i=>i.group===group)).map(i=>'<div class="option-row"><label class="option-pick"><input type="checkbox" name="known" value="'+i.id+'" '+(known.has(i.id)?'checked':'')+'><span><strong>'+esc(i.name)+'</strong><span class="dose">'+esc(i.load)+'</span></span></label>'+previewButton(i)+'<div class="plan-technique" hidden></div></div>').join('')+'</fieldset>').join('')+'<p class="form-error" id="settings-error" role="alert"></p><div class="actions"><button class="button" type="submit">'+(auto?'Включить автоплан':'Сохранить выбор')+' '+icon('arrow')+'</button></div></form><aside class="method-card"><span class="method-icon">'+icon('weight')+'</span><h2>Твой инвентарь</h2><p>Две гири по 12 кг<br>Две гантели по 2 кг</p><p>Занятие занимает до 30 минут вместе с разминкой и перерывами. В программе на месяц бокс и гири чередуются каждый день.</p><p class="subtle">Выбор и дневник хранятся в этом браузере.</p></aside></div>';
  }
  function rating(r) {
    const effort = r.reps && r.quality ? 'В запасе '+reserve[r.effort] : efforts[r.effort];
    return effort+(r.quality?' · '+techniqueRatings[r.quality]:'');
  }
  function coachLabel(b) {
    const mode=b.response==='choice'?'ответ выбираешь сам':'ответ с подсказкой';
    return 'Тренер · '+C.coach.levels[b.coach-1]+(b.response?' · '+mode:'');
  }
  function resultDose(r,item) {
    if (!r.sets) return 'Пропущено';
    if (item.group!=='strength') return r.work ? dose(item,r) : 'Время не записано';
    const counts = r.perSet || Array(r.sets).fill(r.reps);
    return (counts.every(n=>n===counts[0])?r.sets+' × '+counts[0]:counts.join(' / '))+' повт.'+(item.side?' на сторону':'');
  }
  const shortDate = date => dateFmt(date,{day:'numeric', month:'short', ...(date.slice(0,4)!==localToday().slice(0,4)?{year:'numeric'}:{})});
  function progressItem({id,current,previous,status}) {
    const item = byId.get(id);
    const fact = ({date,result}) => shortDate(date)+' · '+resultDose(result,item)+(result.sets?' · '+rating(result):'');
    let change;
    if (status==='more') {
      const gain = current.volume-previous.volume;
      change = current.pairChange ? '+'+M.pairCount(current.pairChange)+' за то же время'
        : current.block.reps ? 'На '+gain+' '+plural(gain,'повтор','повтора','повторов')+' больше'+(item.side?' на сторону':'')
        : 'На '+length(gain)+' дольше за все раунды';
    } else if (status==='technique') {
      change = current.result.quality==='lost' ? 'Техника ухудшилась. Снизим нагрузку.' : 'Сначала повтори задание без прибавки.';
    } else if (status==='hard') {
      change = previous?.result.effort==='hard' ? 'Дважды тяжело. Попробуй меньший объём.' : 'Было тяжело. Пока без прибавки.';
    } else {
      change = {easier:'Тот же объём дался легче', steady:'Тот же объём и усилие', changed:'Объём или усилие изменились',
        short:'Выполнена часть плана. Цель — '+dose(item,current.block), skip:'Пропуск без оценки нагрузки',
        reduced:'Облегчённое занятие', first:'Пока нет пары для сравнения'}[status];
    }
    const level = current.block.coach && status!=='reduced' ? ' · '+coachLabel(current.block) : '';
    return '<div class="progress-item"><strong>'+esc(item.name)+'</strong><span class="dose">'+esc(current.title+level)+'</span><p class="delta">'+esc(change)+'</p>'
      +(previous?'<span class="dose">'+esc(fact(previous))+'</span>':'')
      +'<span class="dose">'+esc(fact(current))+'</span></div>';
  }
  function routineSummary({title,entries,comfortable}) {
    const votes = Object.entries(fits).map(([v,n])=>{
      const count = entries.filter(h=>h.fit===v).length;
      return count ? '«'+n+'» — '+count : '';
    }).filter(Boolean);
    const hard = entries.filter(h=>h.bell?h.bell.effort>=8:h.results.some(r=>r.sets && r.effort==='hard' && byId.get(r.id).group!=='warmup')).length;
    return '<div class="progress-item"><strong>'+esc(title)+'</strong>'
      +'<span class="dose">По плану без трудностей с нагрузкой и техникой — '+comfortable+' из '+entries.length+'</span>'
      +(hard?'<span class="dose">С отметкой «Тяжело» — '+hard+'</span>':'')
      +(votes.length?'<p>'+votes.join(' · ')+'</p>':'')
      +(entries.at(-1).fit==='dislike'?'<a class="text-btn" href="#routines">Посмотреть другие комплексы '+icon('right')+'</a>':'')+'</div>';
  }
  function weekNumbers({current:c,previous:p,lifts,profile}) {
    if (!c.sessions) return '';
    const row=(label,detail,value)=>'<div class="history-row"><div><strong>'+esc(label)+'</strong><span class="dose">'+
      esc(detail)+'</span></div><div class="history-value">'+esc(value)+'</div></div>';
    const change=(n,prior)=>prior==null ? n : prior+' → '+n;
    const rate=value=>value?.toLocaleString('ru-RU',{maximumFractionDigits:1});
    const lift=({id,sets,reps,circuit,date,previous})=>{
      const item=byId.get(id);
      const diff=previous?.reps ? Math.round((reps/previous.reps-1)*100) : null;
      const units=circuit ? plural(sets,'круг','круга','кругов') : plural(sets,'подход','подхода','подходов');
      return row(item.name,shortDate(date)+' · '+sets+' '+units+(item.side?' на сторону':''),
        change(reps,previous?.reps)+' повт.'+(diff ? ' ('+(diff>0?'+':'')+diff+'%)':''));
    };
    const pace=c.counted ? row('Темп бокса',c.counted+' '+plural(c.counted,'ровный раунд','ровных раунда','ровных раундов'),change(rate(c.rate),rate(p.rate))+' пар/мин')
      : c.boxingSeconds ? row('Бой с тенью','Сумма раундов без пауз',length(c.boxingSeconds))
      : row('Бокс','Пока нет раундов за неделю','—');
    return pace+
      (c.camera ? row('Разбор камеры',c.camera.cues?'Связки по команде в темпе':'Прямые удары за неделю',
        c.camera.cues?c.camera.ok+' из '+c.camera.cues:c.camera.hits) : '')+
      (c.scenes ? row('Ситуационные раунды','Из всех раундов боя с тенью',c.scenes+' из '+c.rounds) : '')+
      row('Техника','Отметки «Техника сохранилась»',c.rated?c.clean+' из '+c.rated:'Нет оценок')+
      row('Нагрузка','Дни с трудностями',c.hard+' из '+c.sessions)+
      (profile?.rated && !profile.expired ? row('Запас 2–3 повтора','Силовые упражнения в рабочем диапазоне',profile.working+' из '+profile.rated) : '')+
      (c.liftCamera ? row('Камера · силовые','На проверку, в том числе по обеим сторонам',
        c.liftCamera.flagged+' из '+c.liftCamera.reps) : '')+
      '<h3>Силовая выносливость</h3>'+
      (c.circuits?row('Гири на время','Занятий за неделю',c.circuits):'')+
      (lifts.length ? lift(lifts[0]) : c.circuits?'':'<p class="subtle">Для сравнения нужны все подходы с отметкой «Техника сохранилась» в обычной тренировке.</p>')+
      (lifts.length>1 ? '<details class="sources"><summary>Другие результаты · '+(lifts.length-1)+icon('down')+'</summary>'+
        lifts.slice(1).map(lift).join('')+'</details>' : '');
  }
  function weekPlan(days) {
    const first=days[0];
    if (first.bell) return '<button class="month-row week-next" type="button" data-open-date="'+first.date+'"><span><strong>Гири · '+
      days.length+' '+plural(days.length,'занятие','занятия','занятий')+'</strong><span class="dose">'+shortDate(first.date)+
      ' · '+esc(first.title)+' · '+bellVolume(bellTask(first))+'</span></span>'+icon('right')+'</button>';
    const box=first.kind==='boxing';
    const b=box ? first.blocks.find(b=>b.id==='shadow-boxing') :
      first.blocks.find(b=>b.advanced || b.addedSet) || first.blocks.find(b=>b.maxDate) ||
      first.blocks.find(b=>b.increased || b.liftMax) || first.blocks.find(b=>b.reps) ||
      first.blocks.find(b=>byId.get(b.id).group==='sport') || first.blocks[0];
    const item=byId.get(b.id);
    const task=box ? (first.reduced?'Бой с тенью':b.response==='choice'?'Выбирай ответ сам':'Повторяй ответ за тренером') : item.name;
    return '<button class="month-row week-next" type="button" data-open-date="'+first.date+'"><span><strong>'+
      dayType(first)+' · '+days.length+' '+plural(days.length,'занятие','занятия','занятий')+'</strong>'+
      '<span class="dose">'+shortDate(first.date)+' · '+(first.reduced?'Разгрузка · ':'')+esc(task)+' · '+esc(dose(item,b))+'</span></span>'+icon('right')+'</button>';
  }
  function weeklyPanel(report) {
    const {start,asOf,priorStart,current,days,next,end,goal,advice,reason}=report;
    const kinds=[...new Set(days.map(p=>p.kind))];
    const methods='<details class="sources"><summary>Как читать показатели '+icon('down')+'</summary>'+
      '<p class="subtle">Слева от стрелки — результат за предыдущие семь дней ('+shortDate(priorStart)+' — '+shortDate(M.addDays(start,-1))+'). Справа — за последние семь. Если сравнить пока не с чем, показываем одно число.</p>'+
      '<p class="subtle">Складываем повторы за последнее занятие, где ты выполнил все подходы упражнения и сохранил технику. Для сравнения должны совпасть комплекс, вариант упражнения, число подходов и отдых. Процент показывает изменение числа повторов.</p>'+
      (report.profile?.rated?'<p class="subtle">Для запаса берём последнюю оценку каждого упражнения в своём комплексе за неделю с момента настройки максимума. В рабочем диапазоне задание выполнено полностью и чисто, осталось 2–3 повтора. Разгрузки пропускаем.</p>':'')+
      '<p class="subtle">Для темпа делим число записанных пар прямых ударов на время этих раундов в минутах. Пропускаем раунды по ситуации. Если пар нет, показываем общее время боя с тенью. В сравнение темпа и повторов разгрузки не входят.</p>'+
      (current.camera?'<p class="subtle">В разбор вошли подтверждённые раунды с видимостью рук от 85% времени. Всего раундов — '+current.camera.rounds+
        '. Проверяем порядок ударов и возврат в защиту до следующей команды.'+
        (current.camera.unknown?' Не удалось различить связок — '+current.camera.unknown+'. Их пропускаем.':'')+'</p>':'')+
      (current.liftCamera?'<p class="subtle">В разбор силовых вошли подтверждённые подходы с хорошей видимостью. Считаем обе стороны. Если в двух сопоставимых занятиях повторилось одно замечание, прибавку для этого движения отложим.</p>':'')+
      '<p class="subtle">Технику оцениваешь ты в силовых и бою с тенью. День с отметкой «Тяжело», ухудшением техники, неполным заданием или просьбой «Хочу легче» учитываем один раз. По этим сигналам программа снижает нагрузку. Усталость напрямую она не измеряет.</p></details>';
    return '<section class="progress week-review"><h2>Разбор за 7 дней</h2><p class="routine-focus">'+shortDate(start)+' — '+shortDate(asOf)+
      ' · '+current.sessions+' '+plural(current.sessions,'занятие','занятия','занятий')+'</p>'+
      '<p class="week-tip"><strong>'+esc(advice)+'</strong></p><p class="subtle">'+esc(reason)+'</p>'+
      '<a class="text-btn" href="#goal">Цель · '+esc(C.goals[goal].short)+icon('right')+'</a>'+
      weekNumbers(report)+(current.sessions?methods:'')+
      '<h3>На следующие 7 дней</h3><p class="dose">'+shortDate(next)+' — '+shortDate(end)+' · Ближайшее задание по каждому направлению. План меняется после записи.</p>'+
      kinds.map(kind=>weekPlan(days.filter(p=>p.kind===kind))).join('')+'</section>';
  }
  function progressPanel(history) {
    const {sessions, exercises, routines, start} = M.progress(history);
    if (!sessions.length) return '<p class="plan-note">За последние четыре недели записей нет. Прошлые занятия остались в дневнике.</p>';
    const adjust = exercises.filter(e=>['hard','short','technique'].includes(e.status));
    const gains = exercises.map(e=>e.beforeTaper || e).filter(e=>['more','easier'].includes(e.status));
    const rest = exercises.filter(e=>!adjust.includes(e) && !gains.includes(e.beforeTaper || e));
    const extra = [...adjust.slice(1),...gains.slice(1),...rest];
    const detail = (title,rows,renderRow) => rows.length ? '<details class="sources"><summary>'+title+icon('down')+'</summary>'+rows.map(renderRow).join('')+'</details>' : '';
    const latest = sessions[0];
    const rated = routines.find(r=>r.fits);
    return '<section class="progress"><h2>Итоги за 4 недели</h2>'
      +'<p class="routine-focus">'+shortDate(start)+' — '+shortDate(localToday())+'&nbsp;· '+sessions.length+' '+plural(sessions.length,'занятие','занятия','занятий')+'</p>'
      +(latest.fit==='lighter'?'<p class="subtle">По твоей просьбе следующее занятие будет облегчённым.</p>':'')
      +(latest.fit==='dislike'?'<p class="subtle">Ты отметил «Не моё». <a href="#routines">Выбрать другой комплекс</a></p>':'')
      +(adjust.length?'<h3>Что скорректировать</h3>'+progressItem(adjust[0]):'')
      +(gains.length?'<h3>Где есть прогресс</h3>'+progressItem(gains[0]):'')
      +(rated?'<h3>Что тебе подходит</h3><div class="progress-item"><strong>'+esc(rated.title)+'</strong><p>Ты несколько раз выбрал «Подходит» и каждый раз выполнил план без отметок «Тяжело».</p></div>':'')
      +(!gains.length && !adjust.length && !rated ? '<p class="subtle">'+(exercises.some(e=>e.previous)
        ? 'Сравни повторы, время и усилие по упражнениям ниже.'
        : 'Когда повторишь занятие, запиши результат. Здесь увидишь, что стало даваться легче.')+'</p>' : '')
      +detail((adjust.length || gains.length?'Остальные упражнения':'По упражнениям')+' · '+extra.length,extra,progressItem)
      +detail('Как подошли комплексы',routines,routineSummary)
      +'<details class="sources"><summary>Как считаем прогресс '+icon('down')+'</summary>'
      +'<p class="subtle">Сравниваем одинаковые варианты упражнения и задания тренера в том же комплексе, с тем же числом подходов и отдыхом. Прошлая запись может быть старше четырёх недель.</p>'
      +'<p class="subtle">Считаем повторы или время. При равной длительности сравниваем и число пар, если ты записал их оба раза. Отмечаем, если сделал больше без роста усилия или тот же объём дался легче. Разминку и разгрузку в сравнение не включаем.</p>'
      +'<p class="subtle">Выделяем комплекс, если ты выбрал «Подходит» хотя бы дважды, включая последний раз, без других оценок за период. При этом на каждом занятии нужно выполнить все основные упражнения без отметок «Тяжело».</p></details>'
      +copyControls()+'</section>';
  }
  function copyControls() {
    return '<button type="button" class="text-btn" data-action="copy-progress">Скопировать сводку без заметок '+icon('right')+'</button>'
      +'<label class="field" hidden id="manual-copy">Выдели и скопируй сводку<textarea readonly></textarea></label>';
  }
  async function copyProgress() {
    const {sessions,start} = M.progress(state.history);
    const checks = measurements().filter(c=>c.date>=start).map(c=>c.date+' · Проверка · '+checkSummary(c));
    const trials = M.liftTests(state).filter(t=>t.date>=start).map(t=>t.date+(t.embedded?' · Тест в силовой':' · Тест максимумов')+'\n'+trialSummary(t));
    const text = ['Раунды · '+start+' — '+localToday(), ...checks,...trials,...sessions.map(h=>{
      const title = h.plan?.title || kinds[h.kind];
      const rows = h.results.filter(r=>byId.get(r.id).group!=='warmup').map(r=>{
        const i=byId.get(r.id);
        const block = h.plan?.blocks.find(b=>b.id===r.id);
        return i.name+' ('+i.load+') — '+resultDose(r,i)+(block?.coach && !h.plan.reduced?' · '+coachLabel(block):'')+(r.sets?' · '+rating(r):'');
      });
      if (h.bell) rows.push(bellSummary(h),bellSplits(h));
      return [h.date+' · '+title+(h.plan?.goal?' · Цель — '+C.goals[h.plan.goal].short:'')+(h.plan?.reduced?' · Облегчённое':'')+(h.fit?' · '+fits[h.fit]:''),...rows].join('\n');
    })].join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      show('Сводка скопирована без личных заметок.');
    } catch {
      const label = document.getElementById('manual-copy');
      if (!label) return;
      label.hidden=false;
      const field=label.querySelector('textarea');
      field.value=text; field.focus(); field.select();
    }
  }
  function nextWorkout(history) {
    const month = currentMonth(state), now = localToday();
    const date = month ? nextLesson(month) : scheduledDate(state);
    const plan=planFor(state,date), test=selectedTest(state,plan);
    const next=test?.main || plan;
    const previous = history.find(h=>h.date<date && h.kind===next.kind && h.plan?.routine===next.routine && h.plan?.month===next.month);
    const comparisons = next.blocks.map(b=>{
      const item = byId.get(b.id), result = previous?.results.find(r=>r.id===b.id && r.sets);
      if (!result || item.group==='warmup' || (!b.reps && !result.work)) return '';
      const varied = result.perSet?.some(n=>n!==result.reps);
      const old = varied ? result.perSet.join(' / ') : result.sets+' × '+(b.reps?result.reps:length(result.work));
      const goal = b.sets+' × '+(b.reps?b.reps:length(b.work));
      return '<div class="history-row"><div><strong>'+esc(item.name)+'</strong><span class="dose">'+(b.reps?'Повторы'+(item.side?' на сторону':''):'Время')+'</span></div>'
        +'<div class="history-change"><span><span class="sr-only">Результат </span>'+old+'</span>'+icon('arrow')+'<strong><span class="sr-only">План </span>'+goal+'</strong></div></div>';
    }).join('');
    return '<section class="next-workout"><h2>'+esc(next.title)+'</h2><p class="routine-focus">План на '+(date===now?'сегодня':pretty(date))+' · '+workoutDuration(plan,test)+'</p>'
      +(test && !test.saved?'<p>Тест после разминки · '+esc(byId.get(test.id).name)+'</p>':'')
      +(comparisons?'<p class="subtle">Результат за '+pretty(previous.date)+' и план на '+pretty(date)+'</p>'+comparisons:'')
      +'<p class="subtle">'+esc(next.why)+'</p><button type="button" class="text-btn" data-open-date="'+date+'">Открыть план '+icon('right')+'</button></section>';
  }
  const levelNames = {ease:'Снизить нагрузку',base:'Рабочая нагрузка',build:'Есть запас'};
  const qualities = {clean:'Всё выполнил ровно',lost:'Техника ухудшилась',short:'Остановился раньше'};
  let checkKind, attempt, checked;

  function measurements() {
    return Array.isArray(state?.checks) ? state.checks.filter(c=>M.validCheck(c) && c.date<=localToday()) : [];
  }
  function techniqueResult(c) {
    return M.pacedCheck(c) && c.quality==='clean' ? 'Техника сохранена' : qualities[c.quality];
  }
  function checkTask(c) {
    return c.kind==='boxing' && !M.pacedCheck(c) ? 'Бокс в своём темпе' : M.checks[c.kind].task;
  }
  function paceTotal(r,i) {
    return M.paceOpportunities(M.paceTest.steps[i],r.seconds);
  }
  function paceLine(r,i) {
    return 'Раз в '+M.paceTest.steps[i].interval+' с · '+r.count+' из '+paceTotal(r,i)+' · '+efforts[r.effort];
  }
  function checkSummary(c) {
    const box = c.kind==='boxing';
    const title = M.checks[c.kind].title;
    const recovery = c.recovered?'Дыхание восстановилось':'Нужно больше отдыха';
    if (!c.version) return title+' · Короткая проба · '+clock(c.seconds)+' · '+efforts[c.effort]+' · '+qualities[c.quality]+' · '+recovery;
    const protocol = M.pacedCheck(c) ? ' по командам · Связки' : box ? ' в своём темпе' : M.timedCheck(c) ? ' · По 45 с' : ' · С лимитом повторов';
    const lines = [title+protocol+' · '+levelNames[M.checkLevel(c)]];
    for (const [i,r] of c.rounds.entries()) {
      if (M.pacedCheck(c)) {
        lines.push('Раунд '+(i+1)+' · '+clock(r.seconds)+' · '+paceLine(r,i));
        continue;
      }
      if (!box && i%2===0) lines.push(byId.get(r.id).name+' · '+byId.get(r.id).load);
      lines.push((box?'Раунд '+(i+1):'Подход '+(i%2+1))+' · '+clock(r.seconds)+' · '+r.count+
        (box?' '+plural(r.count,'пара','пары','пар')+' · '+efforts[r.effort]:' повт. · запас '+reserve[r.effort]));
    }
    lines.push(techniqueResult(c)+(c.quality==='short'?'':' · '+recovery));
    return lines.join('\n');
  }
  function checkHistory() {
    const rows = measurements().reverse();
    if (!rows.length) return '';
    return '<details class="sources check-history"><summary>Проверки нагрузки · '+rows.length+icon('down')+'</summary>'+
      rows.map(c=>'<p><strong>'+shortDate(c.date)+'</strong><span class="dose">'+esc(checkSummary(c))+'</span>'+reportButton(c)+'</p>'+checkCamera(c)).join('')+'</details>';
  }
  function reportButton(c) {
    if (!state?.month || !M.timedCheck(c) || M.lastCheck(state,c.kind,localToday())!==c) return '';
    return '<button type="button" class="text-btn" data-report="'+c.kind+'">Как изменился план '+icon('right')+'</button>';
  }
  function maxLink(progress=false) {
    const profile=M.strengthProfile(state);
    const total=profile ? [...profile.entries].filter(([id,e])=>!e.expired && (state.month || id!=='pushup')).length : 0;
    const stage=progress && profile && !profile.expired ? '<span class="dose">'+
      (profile.ramp?'Подбор нагрузки · '+profile.done+' из '+M.rampSessions+' силовых':'Цель · 2–3 повтора в запасе')+'</span>' : '';
    return '<a class="text-btn check-link" href="#max">'+icon('dumbbell')+'<span>Мои максимумы'+(total?' · '+total:'')+stage+'</span>'+icon('right')+'</a>';
  }
  function checkLink(kind) {
    if (!state) return '';
    return '<details class="sources"><summary>Дополнительные проверки '+icon('down')+'</summary><p class="subtle">По желанию. Для бокса достаточно обычных тренировок.'+
      (M.bellMode(state)?' Максимумы влияют на силовые по подходам. Для комплексов на время используется Bell Basics Five.':'')+
      '</p><div class="load-links">'+maxLink()+trialLink()+(state.month?'<button type="button" class="text-btn check-link" data-check="'+kind+'">'+icon('clock')+'Тест на выносливость</button>':'')+'</div></details>';
  }

  const maximumValue=M.maximumValue;
  const setsNote=()=>M.bellMode(state)?'<p class="plan-note">Прогноз по максимумам действует в формате «По подходам». Сейчас нагрузку для гирь задаёт Bell Basics Five. <a href="#month">Открыть программу</a></p>':'';
  // Preview each strength routine once, including a possible switch to the next cycle.
  function upcomingLifts(s) {
    if (M.bellMode(s)) s={...s,bellMode:'classic'};
    const month=currentMonth(s);
    const first=month ? nextLesson(month) : scheduledDate(s);
    const pending=M.liftTests(s).find(t=>t.embedded && t.date===first)?.rows[0];
    const upcoming=new Map(), seen=new Set();
    for (let i=0;i<(month ? 14 : 1);i++) {
      const plan=planFor(s,M.addDays(first,i));
      if (plan.bell || (plan.kind!=='strength' && !plan.omitted) || seen.has(plan.routine)) continue;
      if (i || !pending) seen.add(plan.routine);
      for (const b of plan.blocks) {
        if (!b.reps || !i && b.id===pending?.id) continue;
        const id=M.weighted(byId.get(b.id))?b.id:month?'pushup':null;
        if (id && !upcoming.has(id)) upcoming.set(id,{plan,block:b});
      }
      for (const id of plan.omitted || []) if (!upcoming.has(id)) upcoming.set(id,{plan});
      if (seen.size===C.monthBells.length) break;
    }
    return upcoming;
  }
  function maximumForecast(id,entry,next) {
    const item=byId.get(id);
    const {plan,block:b}=next || {};
    const date=plan ? shortDate(plan.date)+' · ' : '';
    if (entry?.expired) return 'Было '+entry.count+' · Укажи заново';
    if (entry && !entry.tested && id!=='pushup' && entry.count<3) return date+'Пока пропустим · нет запаса';
    if (plan && !b) return date+'Пропуск по проверке';
    if (b) {
      const variant=id!=='pushup' || b.id===id?'':b.id==='knee-pushup'?'с колен · ':b.id==='pause-pushup'?'с паузой · ':'медленно · ';
      const reason=plan.reduced?' · разгрузка':entry?.tested?' · по тесту на время':'';
      return date+variant+b.sets+' × '+b.reps+(item.side?' на сторону':'')+reason;
    }
    if (!entry) return '';
    if (id==='pushup') return 'Пока пропустим по результатам проверки';
    if (entry.tested) return 'Приоритет у проверки на время';
    return 'На старте до '+M.liftGoal(item,entry.count)+(item.side?' на сторону':' за подход');
  }

  function maximumPage() {
    const back='<button type="button" class="text-btn" data-action="today">'+icon('left')+'На сегодня</button>';
    if (!state) return back;
    const month=currentMonth(state);
    const profile=M.strengthProfile(state), entries=profile?.entries || new Map();
    const preset=maximumValue(location.hash.slice(5));
    const upcoming=upcomingLifts(state);
    const active=new Set(month && preset ? ['pushup'] : []);
    for (const id of upcoming.keys()) active.add(id);
    if (month) active.add('pushup');
    const others=new Map();
    for (const item of C.items.filter(M.weighted)) {
      if (!others.has(item.load)) others.set(item.load,[]);
      if (!active.has(item.id)) others.get(item.load).push(item.id);
    }
    const row=id=>{
      const item=byId.get(id), entry=entries.get(id), push=id==='pushup';
      const count=(push && preset) || (entry && !entry.expired ? entry.count : '');
      const label=push?'Отжимания от пола':item.name;
      const load=(active.has(id)?item.load:'')+(item.side?(active.has(id)?' · ':'')+'На сторону':'');
      const picks=push && (!entry || preset) ? '<div class="max-picks" role="group" aria-label="Выбрать число отжиманий">'+
        [10,20,30,40].map(n=>'<button type="button" data-max="'+n+'" aria-pressed="'+(count===n)+'">'+n+'</button>').join('')+'</div>' : '';
      return '<div class="max-row"><label for="max-'+id+'"><strong>'+esc(label)+'</strong>'+
        (load?'<span class="dose">'+esc(load)+'</span>':'')+'</label>'+
        '<input type="text" name="'+(push?'pushups':id)+'" data-lift="'+id+'" id="max-'+id+'" value="'+count+
        '" placeholder="—" inputmode="numeric" autocomplete="off" aria-describedby="forecast-'+id+' error-'+id+'">'+
        '<span class="max-forecast" id="forecast-'+id+'" aria-live="polite">'+esc(maximumForecast(id,entry,upcoming.get(id)))+'</span>'+
        '<span class="form-error" id="error-'+id+'"></span>'+picks+'</div>';
    };
    const extra=[...others].filter(([,ids])=>ids.length).map(([load,ids])=>'<details class="sources max-group"><summary><span>'+esc(load)+
      '</span><span class="group-total">'+ids.length+' упр.'+icon('down')+'</span></summary>'+ids.map(row).join('')+'</details>').join('');
    const stage=month && profile && !profile.expired ? '<p class="subtle">'+(profile.ramp ?
      'Подбор нагрузки · '+profile.done+' из '+M.rampSessions+' силовых занятий':'Рабочий режим · цель 2–3 повтора в запасе')+'</p>':'';
    return '<section class="check-body maximum"><div class="page-head">'+back+'<h1>Мои максимумы</h1>'+
      setsNote()+
      '<p>Укажи максимум чистых повторов за один подход с этим весом. Если справа и слева получается по-разному, впиши меньшее число.</p>'+trialLink()+'</div>'+
      '<form id="max-form" novalidate><div class="section-line"><h2>'+(active.size?'Ближайшие занятия':'Упражнения')+'</h2><span class="dose">Макс.</span></div>'+
      [...active].map(row).join('')+
      (active.size?'<h2>Другие упражнения</h2><p class="subtle">Учтём максимум, когда именно этот вариант появится в плане.</p>':'')+
      extra+'<p class="subtle max-hint">Заполни только то, что знаешь. Чтобы убрать максимум, очисти поле и сохрани изменения.</p>'+
      '<details class="sources max-help"><summary>Как меняется нагрузка '+icon('down')+'</summary>'+
      '<p>Старт — 40% максимума с округлением до целого. Учитываем время подхода и предел повторов для каждого движения. Если с этим весом получается только 1–2 повтора, упражнение пропустим.</p>'+
      (month?'<p>Для отжиманий от пола предел — 15 повторов в круге. При максимуме меньше четырёх начнём с колен. На подбор отводим 2–3 недели при ежедневном чередовании бокса и гирь.</p>'+
      '<dl class="reserve-rules"><dt>4+</dt><dd>При чистой технике добавим 1–3 повтора или предложим вариант сложнее.</dd>'+
      '<dt>2–3</dt><dd>Рабочий запас. Сохраним объём.</dd><dt>0–1</dt><dd>Снизим нагрузку.</dd></dl>'+stage:'')+
      '<p>В марше с гирей один шаг считается за повтор. После перерыва или при усталости нагрузка может быть ниже.</p>'+
      '<p>Если 28 дней не выполнять упражнение, его максимум нужно обновить. При результате в 1–2 повтора пропуск сохраняется, пока результат не изменится.</p>'+
      (month?'<p>Для проверенного движения используем результат теста на время, если ты прошёл его в день ввода максимума или позже.</p>':'')+'</details>'+
      '<div class="max-save"><p class="form-error" id="max-error" role="alert"></p>'+
      '<button class="button" type="submit">'+(month?'Применить к программе':'Сохранить максимумы')+' '+icon('check')+'</button></div></form></section>';
  }

  // Build a draft without touching local storage, the dates of unchanged results or the diary.
  function maximumDraft(form) {
    const date=localToday(), after=state.history.some(h=>h.date===date);
    const entries=M.strengthProfile(state,date)?.entries;
    const lifts={...state.liftMaxima};
    let push=state.maxPushups, invalid;
    for (const field of form.querySelectorAll('[data-lift]')) {
      const id=field.dataset.lift, old=entries?.get(id);
      const value=field.value.trim(), count=maximumValue(value);
      if (value && !count) { invalid ||= field; continue; }
      if ((!count && (!old || old.expired)) || (count===old?.count && !old.expired)) continue;
      const record=count ? {date,count,after} : undefined;
      if (id==='pushup') push=record;
      else if (record) lifts[id]=record;
      else delete lifts[id];
    }
    return {next:{...state,maxPushups:push,liftMaxima:Object.keys(lifts).length?lifts:undefined},invalid};
  }
  function refreshMaximum(form,field) {
    if (field) {
      field.removeAttribute('aria-invalid');
      document.getElementById('error-'+field.dataset.lift).textContent='';
    }
    form.querySelector('#max-error').textContent='';
    const {next}=maximumDraft(form);
    const entries=M.strengthProfile(next)?.entries, upcoming=upcomingLifts(next);
    for (const input of form.querySelectorAll('[data-lift]')) {
      const id=input.dataset.lift, value=input.value.trim();
      const output=document.getElementById('forecast-'+id);
      const forecast=value && !maximumValue(value)?'':maximumForecast(id,entries?.get(id),upcoming.get(id));
      if (output.textContent!==forecast) output.textContent=forecast;
    }
    for (const pick of form.querySelectorAll('[data-max]')) pick.setAttribute('aria-pressed',String(pick.dataset.max===form.elements.pushups.value));
  }

  function trialLink() {
    return '<a class="text-btn check-link" href="#max-test">'+icon('weight')+'Отдельный тест максимумов'+icon('right')+'</a>';
  }
  function trialNumbers(row) {
    const set=i=>row.counts[i]+' повт. за '+clock(row.seconds[i]);
    return row.counts.length===1 ? set(0) : 'Справа '+set(0)+' · слева '+set(1);
  }
  function trialSummary(test) {
    return test.rows.map(row=>{
      const item=byId.get(row.id);
      return item.name+' ('+item.load+') — '+trialNumbers(row)+(item.side?' · максимум '+Math.min(...row.counts)+' на сторону':'');
    }).join('\n');
  }
  function trialHistory(tests) {
    if (!tests.length) return '';
    return '<details class="sources check-history"><summary>Тесты максимумов · '+tests.length+icon('down')+'</summary>'+
      tests.slice().reverse().map((test,i)=>'<p><strong>'+shortDate(test.date)+(test.embedded?' · В силовой тренировке':'')+'</strong><span class="dose">'+
        esc(trialSummary(test))+'</span></p>'+test.rows.map(r=>liftReport(r,true)).join('')+
        (i?'':'<a class="text-btn" href="#max-results">Посмотреть нагрузку '+icon('right')+'</a>')).join('')+'</details>';
  }
  function trialResults(tests) {
    const test=tests.at(-1), previous=new Map();
    for (const t of tests.slice(0,-1)) {
      for (const row of t.rows) previous.set(row.id,Math.min(...row.counts));
    }
    const upcoming=upcomingLifts(state), entries=M.strengthProfile(state)?.entries;
    const month=currentMonth(state), date=month ? nextLesson(month) : scheduledDate(state);
    const lesson=planFor(state,date);
    return '<section class="check-body trial-results"><div class="page-head"><button type="button" class="text-btn" data-action="today">'+icon('left')+'На сегодня</button>'+
      '<h1>Результаты теста</h1><p>'+pretty(test.date)+' · '+test.rows.length+' '+plural(test.rows.length,'упражнение','упражнения','упражнений')+
      '. Результаты в дневнике, план пересчитан.</p>'+setsNote()+'</div>'+
      test.rows.map(row=>{
        const item=byId.get(row.id), n=Math.min(...row.counts);
        const next=upcoming.get(row.id), last=previous.get(row.id) || 0;
        const forecast=maximumForecast(row.id,entries?.get(row.id),next);
        const change=last===n?'без изменений':(n>last?'+':'−')+Math.abs(n-last)+' повт.';
        return '<div class="check-line"><div class="section-line"><h2>'+esc(item.name)+'</h2><strong>'+n+' повт.'+(item.side?' на сторону':'')+'</strong></div>'+
          '<span class="dose">'+esc(item.load)+' · '+trialNumbers(row)+'</span>'+liftReport(row)+
          (last?'<span class="dose">Прошлый тест — '+last+' · '+change+'</span>':'')+
          (next?'':'<span class="dose">В ближайших занятиях этого движения нет.</span>')+
          '<a class="text-btn" href="#max/'+row.id+'">'+esc(forecast || 'Уточнить максимум')+icon('right')+'</a></div>';
      }).join('')+
      '<h2>Ближайшее занятие</h2><button class="month-row next-lesson" type="button" data-open-date="'+date+'"><span><span class="dose">'+
      pretty(date)+' · '+workoutDuration(lesson,selectedTest(state,lesson))+'</span><strong>'+esc(lesson.title)+'</strong></span>'+icon('right')+'</button>'+
      '<p class="subtle">Для расчёта берём чистые повторы, для двух сторон — меньший результат. Время сохраняем для сравнения. Чтобы уточнить максимум, нажми на задание.</p>'+
      '<div class="load-links">'+maxLink()+'<button type="button" class="text-btn" data-action="history">В дневник '+icon('right')+'</button></div></section>';
  }
  function alreadyTrained(tests=M.liftTests(state)) {
    const now=localToday();
    return state.history.some(h=>h.date===now) || tests.some(t=>t.date===now) || measurements().some(c=>c.version && c.date===now);
  }
  function trialPage() {
    if (!state) return '<a href="#today" class="text-btn">На сегодня</a>';
    const tests=M.liftTests(state);
    if (view==='max-results' && tests.length) return trialResults(tests);
    const upcoming=upcomingLifts(state), entries=M.strengthProfile(state)?.entries;
    const selected=M.suggestLiftTest(state,[...upcoming.keys()]);
    const done=alreadyTrained(tests);
    function option(id) {
      const item=byId.get(id), entry=entries?.get(id);
      const note=entry ? (entry.expired?'Было ':'Макс. ')+entry.count : upcoming.has(id)?'В плане':'';
      return '<div class="option-row"><label class="option-pick"><input type="checkbox" name="exercise" value="'+id+'" '+(selected.includes(id)?'checked':'')+'>'+
        '<span><strong>'+esc(item.name)+'</strong><span class="dose">'+[item.load,item.side?'Обе стороны':'',note].filter(Boolean).map(esc).join(' · ')+'</span></span></label>'+
        previewButton(item)+'<div class="plan-technique" hidden></div></div>';
    }
    const others=C.items.filter(i=>M.weighted(i) && !selected.includes(i.id));
    return '<section class="check-body trial"><div class="page-head"><a class="text-btn" href="#max">'+icon('left')+'Мои максимумы</a>'+
      '<h1>Тест максимумов</h1><p>Этот тест займёт отдельный день.'+(M.bellMode(state)?'':' Для проверки одного упражнения во время силовой открой <a href="#today">«Сегодня»</a>.')+'</p>'+setsNote()+'</div>'+
      '<p class="trial-time"><strong>До 30 мин</strong> · Разминка 5 мин · Отдых 2 мин</p>'+
      (done?'<p class="subtle">Сегодня уже есть запись. Лучше провести тест в отдельный день, когда восстановишься.</p>':'')+
      cameraOption(true,false)+'<form id="trial-form" novalidate><fieldset class="options-list"><legend>Упражнения на тест</legend>'+selected.map(option).join('')+
      '<details class="sources trial-more"><summary>Другие упражнения · '+others.length+icon('down')+'</summary>'+
      [...new Set(others.map(i=>i.load))].map(load=>'<h3>'+esc(load)+'</h3>'+others.filter(i=>i.load===load).map(i=>option(i.id)).join('')).join('')+'</details></fieldset>'+
      '<p class="subtle">Можно заменить упражнения. Каждая сторона занимает один подход. В план пойдёт меньший результат.</p>'+
      '<details class="sources trial-how"><summary>Как проходить тест '+icon('down')+'</summary>'+
      '<p>Выбери знакомые движения. Сначала предлагаем упражнения из ближайших занятий, для которых ещё нет максимума. Остальные можно проверить в другой день.</p>'+
      '<p>Секундомер идёт вверх. Остановись, когда следующий повтор уже не получится чисто. Поставь вес и нажми «Подход закончен». В марше один шаг считается за повтор.</p>'+
      '<p>На отдыхе проверь число и подтверди результат. При плохой видимости укажи свой счёт. После двух сторон сохраним оба результата. Если подход не получился, пропусти его. Уже записанные упражнения останутся в дневнике.</p>'+
      '<p>Сохраним очередное занятие и пересчитаем нагрузку. На старте берём 40% максимума в пределах лимита упражнения. При 1–2 повторах движение пропустим. В день проверки на время у неё приоритет для тех же движений.</p>'+
      '<p>Время и правила расчёта выбраны для «Раундов». Держи экран открытым. При боли, головокружении или потере контроля прекрати тест.</p>'+
      '<a href="https://www.mayoclinic.org/healthy-lifestyle/fitness/in-depth/weight-training/art-20045842" target="_blank" rel="noopener noreferrer">Mayo Clinic · Разминка и техника</a></details>'+
      '<div class="max-save"><p class="dose" id="trial-size" role="status"></p>'+
      '<label class="choice"><input type="checkbox" name="familiar" required>Я знаю технику и хорошо себя чувствую</label>'+
      '<p class="form-error" id="trial-error-form" role="alert"></p>'+
      '<button class="button" type="submit">'+icon('play')+'Начать тест</button></div></form></section>';
  }
  function trialSelection(form) {
    const ids=new FormData(form).getAll('exercise');
    const sets=M.liftTestSteps(ids).length;
    const message=!ids.length?'Выбери хотя бы одно упражнение.' : !sets?
      'Оставь до '+M.testProtocol.maxSets+' подходов. Правая и левая стороны считаются отдельно.':'';
    document.getElementById('trial-size').textContent=sets?sets+' '+plural(sets,'подход','подхода','подходов')+' · максимум '+M.testProtocol.maxSets:'';
    document.getElementById('trial-error-form').textContent=message;
    return sets ? ids : [];
  }
  function startTrial(form) {
    const ids=trialSelection(form);
    if (!ids.length || !state) return;
    if (!form.elements.familiar.checked) return formError('trial-error-form','Подтверди, что знаком с движениями и готов к тесту.',form.elements.familiar);
    const date=localToday(), original=state;
    let expected=state;
    launch('Начать тест',camera=>RoundsPlayer.testMaxima(ids,{...soundCues(),camera,
      onSave(rows) {
        const next=M.applyLiftTest(original,{date,rows});
        if (!next) return {error:'Проверь число повторов и дату на телефоне.'};
        if (state!==expected || !save(next)) return {error:state!==expected?
          'Дневник изменился в другой вкладке. Заверши тест и проверь максимумы.':'Не удалось сохранить. Проверь доступ к памяти телефона и повтори.'};
        expected=state;
        const id=rows.at(-1).id;
        return {forecast:maximumForecast(id,M.strengthProfile(state)?.entries.get(id),upcomingLifts(state).get(id))};
      },
      onFinish(saved,reason) {
        if (reason==='leave' || view!=='max-test') return;
        if (saved && state===expected) go('max-results');
        if (reason==='limit') show('Время теста вышло. Новые подходы оставь на другой день.');
        else if (reason==='short') show('На следующее упражнение мало времени. Оставь его на другой день.');
        else if (reason==='interrupted') show('Подход прерван. Подтверждённые результаты сохранены.');
        else if (!saved) show('Тест завершён без записей. Максимумы не изменились.');
      }
    }),ids);
  }

  function testExercises(variants) {
    return M.checkSteps('strength',variants).filter(s=>s.set===1).map(s=>{
      const item=byId.get(s.id);
      const dose='2 подхода по '+length(s.work)+' · '+item.load;
      return '<div class="option-row"><div><strong>'+esc(item.name)+'</strong><span class="dose">'+dose+'</span></div>'+
        previewButton(item)+'<div class="plan-technique" hidden></div></div>';
    }).join('');
  }
  function bellProbeOptions(task) {
    const options='<option value="'+C.benchmark+'" '+(task.id===C.benchmark?'selected':'')+'>Bell Basics Five</option>'+bellOptions(task.id);
    const rounds=task.roundCount>1?'<div class="probe-pick"><span aria-hidden="true">Круг '+task.round+' из '+task.roundCount+'</span>'+
      icon('down')+'<select id="probe-round" aria-label="Пробный круг" autocomplete="off">'+
      Array.from({length:task.roundCount},(_,i)=>'<option value="'+(i+1)+'"'+(task.round===i+1?' selected':'')+'>Круг '+(i+1)+'</option>').join('')+
      '</select></div>':'';
    return '<h2 class="probe-pick"><span aria-hidden="true">'+esc(task.name)+'</span>'+icon('down')+
      '<select id="probe-complex" aria-label="Комплекс" autocomplete="off">'+options+'</select></h2>'+
      '<div class="probe-volume">'+rounds+'<p class="bell-volume" aria-live="polite">'+bellVolume(task,!rounds)+'</p></div>'+
      bellList(task);
  }

  function coachOptions(name,title,labels,selected=Object.keys(labels)[0]) {
    return '<fieldset class="options-list" data-coach="'+name+'"><legend>'+title+'</legend><div class="fit-choices">'+
      Object.entries(labels).map(([value,label])=>'<label><input type="radio" autocomplete="off" name="'+name+'" value="'+value+'"'+
        (selected===value?' checked':'')+'>'+label+'</label>').join('')+'</div></fieldset>';
  }

  function opponentPage(focus) {
    const {scenes,cues}=C.coach;
    main.innerHTML='<form class="probe rival-probe" autocomplete="off">'+
      '<header><div><h1>Раунд с соперником</h1><p>1 минута без записи в дневник</p></div>'+
        '<video muted playsinline preload="auto" aria-hidden="true" disablepictureinpicture src="./technique/box-rivalReady.mp4#t=0.1"></video></header>'+
      '<label class="field">Сценарий<select name="scene">'+Object.keys(scenes).map(key=>
        '<option value="'+key+'"'+(key==='defence'?' selected':'')+'>'+esc(cues[key])+'</option>').join('')+'</select></label>'+
      coachOptions('response','Кто выбирает ответ',{guided:'Тренер',choice:'Я сам'})+
      '<p class="subtle" role="status"></p>'+
      coachOptions('speed','Новая ситуация',{normal:'Раз в 12 с',fast:'Раз в 8 с'})+
      cameraOption()+
      '<p class="subtle">Боксируй без веса. До начала раунда будет 5 секунд на подготовку.</p>'+
      '<div class="start-bar"><button class="button" type="submit">'+icon('play')+'Начать пробный раунд</button></div></form>';
    const form=main.querySelector('form');
    let plan;
    function select() {
      const {scene,response,speed}=form.elements;
      const guided=response.value==='guided';
      plan=M.rivalPlan({scene:scene.value,response:response.value,fast:speed.value==='fast'});
      form.querySelector('[role=status]').textContent=guided ?
        'Сначала увидишь соперника. Через 3 секунды тренер назовёт и покажет твой ответ.' :
        'Тренер назовёт действие соперника. Выбери защиту или контратаку без подсказки.';
      form.querySelector('#camera-info').textContent=guided ?
        'После раунда сверишь удары и защиту по командам. Шаги камера не оценивает.' :
        'После раунда увидишь число прямых ударов и возвратов в защиту. Выбор ответа свободный.';
      RoundsPlayer.prime(plan);
    }
    form.onchange=select;
    form.onsubmit=event=>{
      event.preventDefault();
      event.stopPropagation();
      launch('Начать пробный раунд',camera=>{
        if (!form.isConnected) return camera?.close();
        RoundsPlayer.open(plan,{...soundCues(),camera});
      },['shadow-boxing'],plan);
    };
    select();
    if (focus) { main.focus({preventScroll:true}); window.scrollTo(0,0); }
  }

  let closeSound, coachSaved;
  function soundPage(focus) {
    const plan=RoundsTrack.soundCheck, duration=plan.workoutSeconds;
    const prefs=RoundsTrack.coaches();
    const names={A:'А · Спокойный',B:'Б · Энергичный'};
    const choice=(name,title,labels=names)=>coachOptions(name,title,labels,prefs[name]);
    main.innerHTML='<section class="probe sound-check"><h1>'+plan.title+'</h1>'+
      '<p class="sound-guide">После первого сигнала заблокируй iPhone боковой кнопкой. Достаточно просто слушать.</p>'+
      '<div class="sound-player"><div class="section-line"><strong></strong><span role="timer" aria-label="Осталось"></span></div>'+
        '<div class="player-meter" aria-hidden="true"><div class="player-fill"></div></div>'+
        '<div class="sound-actions"><button type="button" class="button"></button>'+
        '<button type="button" class="text-btn" hidden>Остановить</button></div>'+
        '<p class="form-error" role="alert"></p></div>'+
      '<ol class="sound-cues">'+
        '<li><span>00:00</span><div><strong>Голос '+names.A+'</strong>'+icon('speaker')+'<p>Тяга правой рукой, смена руки, отсчёт и отдых.</p></div></li>'+
        '<li><span>'+clock(plan.boxingAt)+'</span><div><strong>Голос '+names.B+'</strong>'+icon('speaker')+'<p>Джеб, двойка, блок с ответом, отсчёт и отдых.</p></div></li>'+
      '</ol><p class="subtle">Дневник и программа не изменятся.</p>'+
      '<section class="coach-choice" aria-label="Голос тренера">'+
        choice('mode','Голос на тренировках',{separate:'По видам',all:'Один для всех'})+
        choice('boxing','Бокс')+choice('strength','Гири и гантели')+choice('all','Все тренировки')+
        '<p class="coach-mixed">В смешанной тренировке голос основного занятия звучит до конца.</p>'+
        '<p class="subtle" role="status">Выбор сохраняется на этом устройстве.</p>'+
        '<button type="button" class="text-btn" hidden>Сохранить ещё раз</button>'+
      '</section><details class="sources"><summary>Управление таймером голосом '+icon('down')+'</summary>'+
      '<p>'+(globalThis.RoundsVoice?.canListen?.()?'В таймере тренировки нажми «Команды», затем «Включить микрофон».':
        'В этом режиме браузер не поддерживает распознавание речи. Управляй таймером кнопками.')+'</p>'+
      '<p>В обычной тренировке можно сказать «Пауза», «Продолжай» или «Повтори». В комплексах на время работают «Повтори» и, при выключенной камере, «Круг готов».</p>'+
      '<p class="subtle">При блокировке экрана и выходе из приложения микрофон отключается. Браузер может отправлять речь на распознавание. «Раунды» не сохраняют звук и текст.</p></details></section>';
    const picker=main.querySelector('.coach-choice');
    function showChoices(mode) {
      picker.querySelector('[data-coach=all]').hidden=mode!=='all';
      for (const element of picker.querySelectorAll('[data-coach=boxing], [data-coach=strength], .coach-mixed')) {
        element.hidden=mode==='all';
      }
    }
    const retry=picker.querySelector('button');
    function savedStatus(saved) {
      coachSaved=saved;
      retry.hidden=saved;
      const note=picker.querySelector('[role=status]');
      note.classList.toggle('form-error',!saved);
      note.textContent=saved?'Выбор сохранён на этом устройстве.':
        'Выбор действует до перезагрузки страницы. Разреши хранение данных и попробуй снова.';
    }
    showChoices(prefs.mode);
    if (coachSaved===false) savedStatus(false);
    retry.onclick=()=>{
      savedStatus(RoundsTrack.saveCoaches());
      if (coachSaved) picker.querySelector('input:checked').focus({preventScroll:true});
    };
    picker.onchange=event=>{
      const {name,value}=event.target;
      if (name==='mode') showChoices(value);
      savedStatus(RoundsTrack.chooseCoach(name,value));
    };
    const player=main.querySelector('.sound-player'), start=player.querySelector('.button');
    const stop=player.querySelector('.text-btn'), error=player.querySelector('[role=alert]');
    const label=player.querySelector('strong'), time=player.querySelector('[role=timer]');
    const bar=player.querySelector('.player-fill'), rows=main.querySelectorAll('.sound-cues li');
    let media, mode, started=false;
    function update() {
      const active=mode==='running' || mode==='paused';
      const at=active ? Math.min(duration,media.position()) : mode==='ended' ? duration : 0;
      time.textContent=clock(Math.ceil(duration-at));
      bar.style.transform='scaleX('+(at/duration)+')';
      if (mode==='running') label.textContent=plan.cues.findLast(c=>c.at<=at).label;
      rows.forEach((row,i)=>{
        if (active && i===Number(at>=plan.boxingAt)) row.setAttribute('aria-current','step');
        else row.removeAttribute('aria-current');
      });
    }
    function change(next) {
      if (next==='running') started=true;
      mode=next==='paused' && !started?'idle':next;
      const [status,action]={
        loading:['До конца','Загружаем голоса…'], idle:['До конца','Начать проверку'],
        ready:['Нажми для запуска','Включить звук'], starting:['До конца','Запускаем…'],
        running:['','Пауза'], paused:['На паузе','Продолжить'],
        ended:['Проверка завершена','Повторить'], stopped:['Остановлено','Начать заново'],
        error:['Нет звука','Попробовать снова']
      }[mode];
      if (['ended','stopped','error'].includes(mode)) {
        media?.close();
        media=null;
      }
      label.textContent=status;
      const busy=mode==='loading' || mode==='starting';
      start.setAttribute('aria-disabled',String(busy));
      start.innerHTML=busy?action:icon(mode==='running'?'pause':'play')+action;
      stop.hidden=mode!=='running' && mode!=='paused';
      main.querySelector('.sound-cues').hidden=main.querySelector('.sound-guide').hidden=mode==='ended';
      start.classList.toggle('secondary',mode==='ended');
      error.textContent=mode==='error'?'Не удалось включить запись. Проверь подключение и попробуй снова.':'';
      update();
    }
    function load(play) {
      started=false;
      media=RoundsPlayback.open(plan,player,change,update);
      media.load(true,play,0);
    }
    start.onclick=()=>{
      if (mode==='loading' || mode==='starting') return;
      if (!media) load(true);
      else if (mode==='running') media.pause();
      else media.play();
    };
    stop.onclick=()=>{ change('stopped'); start.focus(); };
    function sync() {
      if (!document.hidden && media) { media.sync(); update(); }
    }
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('pageshow',sync);
    closeSound=()=>{
      document.removeEventListener('visibilitychange',sync);
      window.removeEventListener('pageshow',sync);
      media?.close();
      closeSound=null;
    };
    load(false);
    if (focus) { main.focus({preventScroll:true}); window.scrollTo(0,0); }
  }

  function cameraPage(focus) {
    const box=location.hash==='#camera/boxing';
    const [,,complex,level=3,round=1]=location.hash.split('/');
    let task=isBellProbe() && (M.bellProbe(complex,+level,+round) || M.bellProbe());
    const open='<button class="button" type="button" data-probe-open>'+icon('camera')+'Включить камеру</button>';
    const duration='<label class="field probe-duration">Время пробы<select autocomplete="off">'+
        '<option value="20">20 секунд</option><option value="30" selected>30 секунд</option><option value="60">1 минута</option></select></label>';
    main.innerHTML='<section class="probe"><h1>Проверка камеры</h1>'+
      '<p>'+(task?'Один круг. ':'')+(box || task?'План и дневник не изменятся.':'Проба не меняет дневник, максимумы и программу.')+'</p>'+
      '<nav class="probe-nav" aria-label="Вид тренировки">'+
        '<a href="#camera" '+(box || task?'':'aria-current="page"')+'>Силовые</a>'+
        '<a href="'+(task?bellProbeLink(task):'#camera/bells')+'" '+(task?'aria-current="page"':'')+'>Комплексы</a>'+
        '<a href="#camera/boxing" '+(box?'aria-current="page"':'')+'>Бокс</a></nav>'+
      (task?'<div class="probe-bells">'+bellProbeOptions(task)+'</div>'+
        '<p>Разомнись и встань в кадр без гирь. До старта будет 10 секунд.</p>':
        box?'<fieldset class="options-list"><legend>Пробный раунд</legend><div class="fit-choices">'+
        '<label><input type="radio" name="probe-mode" value="coach" checked>По командам</label>'+
        '<label><input type="radio" name="probe-mode" value="free">Свои связки</label></div></fieldset>'+
        '<div class="probe-guide" aria-live="polite"></div>'+duration+
        '<p>Встань чуть боком и пробей двойку для настройки.</p>':liftOptions(duration))+
      (task?'<div class="start-bar">'+open+'</div>'+
        '<p>Если счёт отстал, переходи к следующему движению. Сверишь повторы после круга.</p>':open)+
      '<p class="subtle">Видео не записывается и не отправляется. Первая загрузка модели — около 23 МБ.</p></section>'+
      '<section class="probe" id="probe-result" hidden></section>';
    const page=main.querySelector('.probe'), result=main.querySelector('#probe-result');
    if (task) {
      const picker=page.querySelector('.probe-bells');
      picker.onchange=({target})=>{
        closePlanDemo();
        task=target.id==='probe-round'?M.bellProbe(task.id,task.level,+target.value):M.bellProbe(target.value,task.level);
        const href=bellProbeLink(task);
        window.history.replaceState(null,'',href);
        page.querySelector('.probe-nav [aria-current]').href=href;
        picker.innerHTML=bellProbeOptions(task);
        picker.querySelector('#'+target.id).focus({preventScroll:true});
      };
    }
    const prepare=task?()=>({report:(host,row)=>bellProbeResult(host,task,row)}):box?boxingProbe(page):liftProbe(page);
    function start() {
      closePlanDemo();
      const {id,report,...probe}=prepare();
      function finish(row) {
        if (!page.isConnected || route()!=='camera') return;
        page.hidden=true;
        result.hidden=false;
        report(result,row);
        result.querySelector('[data-retry]').onclick=start;
        result.querySelector('[data-choose]').onclick=()=>{
          result.hidden=true;
          result.replaceChildren();
          page.hidden=false;
          page.querySelector('input:checked,select').focus({preventScroll:true});
          window.scrollTo(0,0);
        };
        main.focus({preventScroll:true});
        window.scrollTo(0,0);
      }
      if (task) {
        const sound=soundCues();
        RoundsTrack.preloadCoach('strength').catch(()=>{});
        RoundsCamera.setup('Начать пробу',camera=>RoundsPlayer.bellWorkout(task,sound,finish,camera),task.moves,task,sound);
      } else RoundsCamera.setup('Начать пробу',finish,[id],{...probe,sound:soundCues});
    }
    page.querySelector('[data-probe-open]').onclick=start;
    if (focus) { main.focus({preventScroll:true}); window.scrollTo(0,0); }
  }

  function bellProbeResult(host,task,{laps,ms,reason}) {
    const lap=laps?.[0], changes=lap?.changes || [];
    const detected={'goblet-squat':'первому приседу',row:'тяге справа',swing:'первому маху',pushup:'первому отжиманию',
      'bell-row':'тяге к животу','double-deadlift':'тяге с пола','bird-dog':'движению на четвереньках',
      'step-burpee':'первому бёрпи','farmer-march':'первому шагу','suitcase-march':'первому шагу'};
    const rows=task.moves.flatMap((id,move)=>Array.from({length:task.sides[move]},(_,side)=>{
      // Alternating extensions have two counters but only one transition.
      const alternate=id==='bird-dog', first=side+1<task.sides[move];
      let name=byId.get(id).name;
      if (alternate) name=side?'Левая рука и правая нога':'Правая рука и левая нога';
      else if (id==='suitcase-march') name=side?'Шаги с гирей слева':'Шаги с гирей справа';
      else if (id==='farmer-march') name='Шаги с двумя гирями';
      else if (task.sides[move]===2) name+=side?' · слева':' · справа';
      const change=changes.find(c=>c.move===move && (alternate?!first:c.side===side));
      const reached=lap && (move<lap.move || move===lap.move && (alternate || side<=lap.side));
      const count=reached?lap.counts[move][side]:null;
      let how=!reached?'':alternate && first?'На четвереньках · по очереди':'Проба остановлена';
      if (change) {
        const action=first?'Смена руки':move+1===task.moves.length?'Финиш':'Переход';
        const label=change.via==='movement'?(first?'Смена руки по движению':'Переход по '+(detected[task.moves[move+1]] || 'движению')):
          action+(change.via==='gesture'?' по жесту':' по счёту');
        how=clock(Math.floor(change.at))+' · '+label;
      }
      if (lap?.review?.includes(move)) how+=' · Проверь паузу внизу';
      return {name,count,goal:task.rows[0][move],how};
    }));
    const total=rows.reduce((sum,row)=>sum+(row.count??0),0);
    host.innerHTML='<h1>Итог пробы</h1><p>'+esc(task.name)+(task.roundCount>1?' · круг '+task.round:'')+' · '+clock(Math.floor(ms/1000))+'</p>'+
      (reason?'<p role="status">'+esc(reason)+'</p>':'')+
      '<div class="probe-lap"><h2>'+(lap?'Камера · '+total+' из '+task.total:'Счёт не начался')+'</h2>'+
      (lap?rows.map(({name,count,goal,how},i)=>
        '<div class="probe-move"><div><strong>'+esc(name)+'</strong><span class="dose">'+how+'</span></div>'+
        '<strong>'+(count===null?'<span class="sr-only">Счёта нет</span>—':count+' из '+goal)+'</strong>'+
        (count===null?'':'<label class="field" hidden>Мой счёт<span class="sr-only"> · '+esc(name)+'</span>'+
          '<input type="text" inputmode="numeric" name="own-'+i+'" autocomplete="off" aria-describedby="diff-'+i+'"></label>'+
          '<span class="dose" id="diff-'+i+'" role="status"></span>')+'</div>').join('')+
        '<label class="choice"><input type="checkbox" autocomplete="off" data-compare>Сравнить со своим счётом</label>':'')+'</div>'+
      (lap && task.moves.includes('suitcase-march')?'<p>Камера считает шаги. В какой руке гиря, она не видит.</p>':'')+
      (lap?.firstLoss!=null?'<p>На '+clock(Math.floor(lap.firstLoss))+' камера потеряла тебя из виду. Проверь ракурс и освещение.</p>':'')+
      '<p class="subtle">Камера выключена. Дневник и программа без изменений.</p>'+
      '<div class="probe-actions"><button type="button" class="button" data-retry>Повторить пробу</button>'+
      '<button type="button" class="text-btn" data-choose>Выбрать другой комплекс'+icon('right')+'</button></div>';
    if (!lap) return;
    const compare=host.querySelector('[data-compare]');
    const fields=[...host.querySelectorAll('.probe-move label')];
    compare.onchange=()=>{
      for (const field of fields) field.hidden=field.nextElementSibling.hidden=!compare.checked;
      if (compare.checked) fields[0].querySelector('input').focus();
    };
    fields.forEach((field,i)=>{
      const input=field.querySelector('input'), note=field.nextElementSibling;
      input.oninput=()=>{
        const value=input.value.trim(), valid=/^\d{1,3}$/.test(value);
        input.setAttribute('aria-invalid',String(!!value && !valid));
        const delta=rows[i].count-Number(value);
        note.textContent=!value?'':!valid?'Введи целое число от 0 до 999.':
          !delta?'Счёт совпал':'Камера насчитала на '+Math.abs(delta)+(delta>0?' больше':' меньше');
      };
    });
  }

  function liftOptions(duration) {
    const groups=new Map();
    for (const item of C.items.filter(M.weighted)) {
      if (!groups.has(item.load)) groups.set(item.load,[]);
      groups.get(item.load).push('<option value="'+item.id+'">'+esc(item.name)+'</option>');
    }
    const options=Array.from(groups,([load,items])=>'<optgroup label="'+esc(load)+'">'+items.join('')+'</optgroup>').join('');
    return '<div class="probe-choice"><label for="probe-id">Упражнение</label><div class="option-row">'+
        '<div class="probe-pick"><span aria-hidden="true"></span>'+icon('down')+'<select id="probe-id" autocomplete="off">'+options+'</select></div>'+
        '<div class="plan-technique" hidden></div></div></div>'+
      '<fieldset class="options-list" hidden><legend>Сторона</legend><div class="fit-choices">'+
        '<label><input type="radio" name="probe-side" value="right" checked>Правая</label>'+
        '<label><input type="radio" name="probe-side" value="left">Левая</label></div></fieldset>'+
      '<div class="probe-guide" aria-live="polite"></div>'+
      duration+'<label class="choice"><input type="checkbox" id="probe-live" autocomplete="off">Показывать счёт сразу</label>';
  }

  function liftProbe(page) {
    const pick=page.querySelector('select'), sides=page.querySelector('fieldset'), live=page.querySelector('#probe-live');
    const demo=page.querySelector('.plan-technique');
    let item,side,angle,march;
    function select() {
      closePlanDemo();
      item=byId.get(pick.value);
      march=RoundsLifting.kind(item.id)==='march';
      page.querySelector('.probe-pick span').innerHTML='<strong>'+esc(item.name)+'</strong><span class="dose">'+esc(item.load)+'</span>';
      page.querySelector('.demo-trigger')?.remove();
      demo.insertAdjacentHTML('beforebegin',previewButton(item));
      sides.hidden=!item.side;
      side=item.side?sides.querySelector(':checked').value:undefined;
      demo.classList.toggle('is-left-side',side==='left');
      const cue=side?item.sideCues[side==='right'?'first':'second']+' ':'';
      angle=cue+(RoundsCamera.angle(item.id) || 'Встань чуть боком к камере.');
      page.querySelector('.probe-guide').textContent=RoundsLifting.kind(item.id)==='press'?
        'Сначала встань в полный рост для проверки камеры. Во время обратного отсчёта ляг боком к камере.':
        angle+' '+(march?'Считай шаги.':'Считай повторы.')+' Потом сверим с камерой.';
    }
    pick.onchange=sides.onchange=select;
    select();
    return ()=>({id:item.id,side,angle,exercise:item.name,unit:march?'Шаги':'Повторы',showCount:live.checked,
      seconds:+page.querySelector('.probe-duration select').value,
      report:(result,row)=>cameraResult(result,item,side,row,march,live.checked)});
  }

  function boxingProbe(page) {
    const mode=page.querySelector('fieldset'), duration=page.querySelector('.probe-duration');
    const guide=page.querySelector('.probe-guide'), task=RoundsBoxing.probe;
    function select() {
      duration.hidden=mode.querySelector(':checked').value==='coach';
      guide.innerHTML=duration.hidden?
        '<strong>'+task.events.length+' команд за '+task.work+' секунд</strong><p>Каждые '+task.interval+' секунд выполняй одну команду тренера. «Закройся» — высокий блок.</p>':
        '<strong>Прямые удары и высокий блок</strong><p>Делай паузу в 2 секунды между связками. Считай удары каждой рукой и блоки, потом сверим.</p>';
    }
    mode.onchange=select;
    select();
    return ()=>({id:'shadow-boxing',coaching:duration.hidden?task:null,
      seconds:duration.hidden?task.work:+duration.querySelector('select').value,
      angle:duration.hidden?'Выполни каждую команду один раз и верни руки в защиту.':'Считай свои прямые удары и блоки.',
      report:(result,row)=>boxingResult(result,row,duration.hidden)});
  }

  function boxingResult(host,round,guided) {
    const {lead,front,rear,blocks,seen,rows}=round;
    const totals=[['Джебы',front],[lead?'Левые':'Правые',rear],['Блоки',blocks]];
    const stance=(lead?'Правая':'Левая')+' рука впереди';
    const unreliable=seen<85 || round.interrupted || rows.some(r=>r.verdict==='gap');
    host.innerHTML='<h1>Итог пробы</h1><p>'+(guided?'По командам':'Свои связки')+' · '+stance+'</p>'+
      '<form novalidate autocomplete="off" '+(guided?'hidden':'')+'><fieldset class="options-list"><legend>Сколько ты насчитал?</legend>'+
      '<p class="subtle">Достаточно заполнить одно поле.</p><div class="probe-inputs">'+
      totals.map(([label])=>'<label class="field">'+label+'<input type="text" inputmode="numeric" maxlength="4" aria-describedby="probe-error"></label>').join('')+
      '</div></fieldset><p role="alert" class="form-error" id="probe-error"></p>'+
      '<button class="button" type="submit">Сравнить</button>'+
      '<button class="text-btn" type="button" data-reveal>Показать без сравнения</button></form>'+
      '<div class="probe-report" hidden><div class="probe-score" tabindex="-1"><h2>'+(unreliable?'Предварительный счёт':'Счёт камеры')+'</h2>'+
        '<dl></dl><p>Руки видны '+seen+'% времени.</p>'+
        (unreliable?'<p>Часть движений могла пропасть. Проверь свет и оставь обе руки в кадре до конца удара.</p>':'')+
        (guided?'':'<button type="button" class="text-btn" data-edit>Указать свой счёт</button>')+'</div>'+
        '<div class="probe-series"></div></div>'+
      '<div class="probe-actions"><button type="button" class="button secondary" data-retry>Повторить пробу</button>'+
      '<button type="button" class="text-btn" data-choose>Выбрать режим'+icon('right')+'</button></div>'+
      '<p class="subtle">Камера выключена. Дневник и программа без изменений.</p>';
    const form=host.querySelector('form'), report=host.querySelector('.probe-report'), score=host.querySelector('.probe-score');
    const inputs=[...form.querySelectorAll('input')], error=form.querySelector('[role=alert]');
    function compare(own=[]) {
      score.querySelector('dl').innerHTML=totals.map(([label,count],i)=>{
        const n=own[i], delta=count-n;
        const note=n==null?'':'<span class="dose">У тебя '+n+'<br>'+(delta?'На '+Math.abs(delta)+(delta>0?' больше':' меньше'):'Совпало')+'</span>';
        return '<div><dt>'+label+'</dt><dd>'+count+note+'</dd></div>';
      }).join('');
      form.hidden=true;
      report.hidden=false;
      if (!guided) {
        score.querySelector('[data-edit]').textContent=own.length?'Изменить свой счёт':'Указать свой счёт';
        score.focus();
      }
    }
    if (guided) compare();
    else {
      form.onsubmit=e=>{
        e.preventDefault();
        const raw=inputs.map(i=>i.value.trim());
        const bad=raw.every(v=>!v)?0:raw.findIndex(v=>v && !/^\d{1,3}$/.test(v));
        if (bad>=0) {
          error.textContent='Укажи хотя бы одно число от 0 до 999 без дробной части.';
          inputs[bad].setAttribute('aria-invalid','true');
          return inputs[bad].focus();
        }
        compare(raw.map(v=>v?Number(v):null));
      };
      form.oninput=()=>{error.textContent='';inputs.forEach(i=>i.removeAttribute('aria-invalid'));};
      form.querySelector('[data-reveal]').onclick=()=>{form.oninput();compare();};
      score.querySelector('[data-edit]').onclick=()=>{report.hidden=true;form.hidden=false;inputs[0].focus();};
    }
    const list=host.querySelector('.probe-series');
    if (!rows.length) {
      list.innerHTML='<h2>Движений не видно</h2><p>Попробуй ещё раз. Повернись чуть боком и покажи прямые удары с возвратом в стойку.</p>';
      return;
    }
    list.innerHTML='<h2>'+(guided?'Разбор по командам':'Связки по времени')+'</h2>'+
      '<p>Отметь, верно ли камера распознала твои движения.</p><span class="sr-only" role="status"></span>';
    const summary=document.createElement('p');
    summary.className='probe-summary';
    summary.setAttribute('aria-hidden','true');
    const actions={F:'Джеб',R:lead?'Левый':'Правый',B:'Блок'};
    rows.forEach(({at,key,actual,verdict,returned,exposed,clip},i)=>{
      const title=guided?(i+1)+'. '+C.coach.cues[key]:clock(Math.floor(at))+' · Серия '+(i+1);
      const sequence=Array.from(actual,v=>actions[v]).join(' → ');
      const warning={partial:'Раунд остановлен до конца команды.',gap:'Руки пропадали из кадра. Оценки нет.',
        empty:'Проверь, видны ли обе руки до конца удара.',unknown:'Блок не распознан.',order:'Движения отличаются от команды.',
        late:'Камера не увидела конец связки до сигнала.'}[verdict];
      const guard=(exposed?'Свободная рука опустилась. ':'')+(returned?'Руки вернулись в защиту.':'Возврата в защиту не видно.');
      const row=document.createElement('section');
      row.className='probe-series-row';
      row.innerHTML='<h3>'+esc(title)+'</h3><p>Камера · '+(sequence||'ничего не распознано')+'</p>'+
        '<p class="subtle">'+(warning||guard)+'</p>'+
        '<div class="probe-verdict" role="group" aria-label="Как камера распознала движения? '+esc(title)+'">'+
        '<button type="button" aria-pressed="false">Верно</button><button type="button" aria-pressed="false">Ошибка</button>'+
        (clip.length?'<button type="button" class="text-btn" aria-label="Схема · '+esc(title)+'">Схема'+icon('play')+'</button>':'')+'</div>';
      const [yes,no,replay]=row.querySelectorAll('button');
      if (replay) replay.onclick=()=>{
        list.querySelector('.lift-replay')?.remove();
        RoundsCamera.replay(row,clip,title,actions);
      };
      for (const button of [yes,no]) button.onclick=()=>{
        (button===yes?no:yes).setAttribute('aria-pressed','false');
        button.setAttribute('aria-pressed',String(button.getAttribute('aria-pressed')!=='true'));
        const checked=list.querySelectorAll('[aria-pressed=true]').length;
        const correct=list.querySelectorAll('button:first-child[aria-pressed=true]').length;
        row.after(summary);
        summary.textContent=checked?'По твоей оценке камера верно распознала '+correct+' из '+checked+'.':'';
        list.querySelector('[role=status]').textContent=summary.textContent;
      };
      list.append(row);
    });
    list.insertAdjacentHTML('beforeend','<p class="subtle">Камера видит подъём рук при блоке. Силу удара, шаги и уклоны она не оценивает.</p>');
  }

  function cameraResult(host,item,side,row,march,reveal) {
    const [part]=row.parts;
    const {count,issues,reason}=part;
    const flags=new Map(issues);
    const unit=march?'шагов':'повторов', movement=march?'Шаг':'Повтор';
    const sideText=side==='right'?' · справа':side==='left'?' · слева':'';
    host.innerHTML='<h1>Итог пробы</h1><p>'+esc(item.name)+sideText+'</p>'+
      '<form novalidate autocomplete="off"><div class="probe-compare"><label class="field">Сколько '+unit+' ты насчитал?'+
      '<input type="text" inputmode="numeric" name="own" maxlength="4" enterkeyhint="done" aria-describedby="probe-error"></label>'+
      '<button class="button" type="submit">Сравнить</button></div>'+
      '<p class="form-error" id="probe-error" role="alert"></p>'+
      '<label class="choice" '+(reason?'hidden':'')+'><input type="checkbox" name="checkForm">Сравнить замечания по технике</label>'+
      '<div class="probe-marks" hidden><p class="subtle"></p><div></div></div>'+
      '<button class="text-btn" type="button" data-reveal>Показать без сравнения</button></form>'+
      '<div class="probe-report" hidden><div class="probe-score" tabindex="-1"></div>'+
      '<div class="probe-technique"></div></div>'+
      '<div class="probe-actions"><button type="button" class="button secondary" data-retry>Повторить пробу</button>'+
      '<button type="button" class="text-btn" data-choose>Выбрать упражнение'+icon('right')+'</button></div>'+
      '<p class="subtle">Камера выключена. Дневник, максимумы и программа без изменений.</p>';
    const form=host.querySelector('form'), input=form.elements.own, error=host.querySelector('[role=alert]');
    const report=host.querySelector('.probe-report'), score=host.querySelector('.probe-score');
    const skip=form.querySelector('[data-reveal]'), marks=form.querySelector('.probe-marks');
    const grid=marks.querySelector('div'), enabled=form.elements.checkForm;
    function ownCount() {
      const raw=input.value.trim();
      if (/^\d{1,3}$/.test(raw) && +raw<=200) return +raw;
    }
    function numbers() {
      marks.hidden=!enabled.checked;
      if (marks.hidden) return;
      const n=ownCount();
      marks.querySelector('p').textContent=n===undefined?'Сначала введи свой счёт.':!n?'Для сравнения техники нужен хотя бы один '+movement.toLowerCase()+'.':
        'Отметь спорные '+(march?'шаги':'повторы')+'. Если замечаний нет, оставь номера пустыми.';
      while (grid.childElementCount>(n||0)) grid.lastChild.remove();
      for (let i=grid.childElementCount+1;i<=n;i++) {
        grid.insertAdjacentHTML('beforeend','<button type="button" aria-pressed="false" aria-label="'+movement+' '+i+'">'+i+'</button>');
      }
    }
    enabled.onchange=numbers;
    grid.onclick=({target})=>{
      if (target.matches('button')) target.setAttribute('aria-pressed',String(target.getAttribute('aria-pressed')!=='true'));
    };
    function compare(own) {
      const diff=own===undefined?0:count-own;
      const title=reason?'Предварительный счёт':own===undefined?'Счёт камеры':diff?'Камера насчитала на '+Math.abs(diff)+(diff>0?' больше':' меньше'):'Счёт совпал';
      score.innerHTML='<h2>'+title+'</h2><dl>'+(own===undefined?'':'<div><dt>Мой счёт</dt><dd>'+own+'</dd></div>')+
        '<div><dt>Камера</dt><dd>'+count+'</dd></div></dl>';
      report.hidden=false;
      skip.hidden=true;
      form.hidden=own!==undefined;
      if (form.hidden) {
        if (diff && !reason) {
          score.insertAdjacentHTML('beforeend','<p>Номера могут сместиться. Сверь схемы вручную.</p>');
        } else if (enabled.checked && !reason) {
          const mine=Array.from(grid.querySelectorAll('[aria-pressed=true]'),b=>Number(b.textContent));
          const lines=[
            ['Ты и камера',mine.filter(n=>flags.has(n))],
            ['Только ты',mine.filter(n=>!flags.has(n))],
            ['Только камера',[...flags.keys()].filter(n=>!mine.includes(n))]
          ].filter(([,ns])=>ns.length).map(([label,ns])=>label+' · № '+ns.join(', '));
          if (!lines.length) lines.push('У тебя и у камеры нет замечаний.');
          for (const line of lines) score.insertAdjacentHTML('beforeend','<p>'+line+'</p>');
        }
        score.insertAdjacentHTML('beforeend','<button type="button" class="text-btn">Исправить свой счёт</button>');
        score.querySelector('button').onclick=()=>{
          form.hidden=false;
          report.hidden=true;
          input.focus();
          input.select();
        };
      }
    }
    form.onsubmit=e=>{
      e.preventDefault();
      const own=ownCount();
      if (own===undefined) {
        error.textContent='Введи целое число от 0 до 200.';
        input.setAttribute('aria-invalid','true');
        input.focus();
        return;
      }
      compare(own);
      score.focus();
    };
    input.oninput=()=>{error.textContent='';input.removeAttribute('aria-invalid');numbers();};
    skip.onclick=()=>{enabled.checked=false;input.oninput();compare();score.focus();};
    if (reveal) compare();
    cameraTechnique(host.querySelector('.probe-technique'),part,flags,march);
  }

  function cameraTechnique(technique,part,flags,march) {
    const {count,issues,reason,seen}=part;
    const advice={
      missing:'Камера не увидела полного движения с возвратом. Проверь ракурс и попробуй ещё раз.',
      gap:'Часть движения не видна или кадров мало. Проверь свет и оставь всё тело в кадре.',
      unfinished:'Камера не увидела последний возврат. Задержись в исходном положении перед остановкой.',
      small:'Подъём пяток трудно различить. Поставь телефон ближе, оставив обе стопы в кадре.',
      limit:'Камера дошла до предела в 200. Попробуй более короткий подход.'
    };
    technique.innerHTML='<h2>'+(reason?'Счёт ненадёжен':issues.length?'На проверку · '+issues.length:'Без замечаний камеры')+'</h2>'+
      '<p class="subtle">Движение видно '+seen+'% времени.</p>';
    if (reason) {
      technique.insertAdjacentHTML('beforeend','<p>'+advice[reason]+' Оценки техники нет.</p>');
      return;
    }
    if (issues.length) {
      technique.insertAdjacentHTML('beforeend','<p>'+(march?'Отмеченные шаги':'Отмеченные повторы')+' входят в счёт.</p>');
      for (const key of new Set(flags.values())) {
        const [title,tip]=RoundsLifting.issues[key];
        const numbers=issues.filter(pair=>pair[1]===key).map(([n])=>n).join(', ');
        technique.insertAdjacentHTML('beforeend','<p><strong>'+esc(title)+' · № '+numbers+'</strong><br>'+esc(tip)+'</p>');
      }
    }
    technique.insertAdjacentHTML('beforeend','<div class="probe-clips"><p>Нажми на номер, чтобы увидеть движение</p><div></div></div>'+
      '<p class="subtle">Камера оценивает видимую амплитуду и темп. Вес и безопасность движения по схеме определить нельзя.</p>');
    const clips=technique.querySelector('.probe-clips div');
    for (let n=1;n<=count;n++) {
      const key=flags.get(n);
      const label='№ '+n+' · '+(key?RoundsLifting.issues[key][0]:'Без замечаний');
      const button=document.createElement('button');
      button.type='button';
      button.textContent=n;
      button.classList.toggle('flagged',!!key);
      button.setAttribute('aria-label',(march?'Шаг ':'Повтор ')+label+'. Показать схему');
      button.onclick=()=>RoundsCamera.replay(technique,RoundsLifting.clip(part,n),label);
      clips.append(button);
    }
  }

  function bellProbeLink({id,level,round=1}) {
    if (id===C.benchmark && level===3) return '#camera/bells';
    return '#camera/bells/'+id+(level!==3 || round!==1?'/'+level:'')+(round!==1?'/'+round:'');
  }
  function cameraLink(weighted=true,circuit=false) {
    const href=circuit?bellProbeLink(circuit):weighted?'#camera':'#camera/boxing';
    return '<a class="text-btn check-link" href="'+href+'">Проверить камеру без записи'+icon('right')+'</a>';
  }
  function cameraOption(weighted=false,box=true,circuit=false) {
    const what=circuit?'Упражнения и круги сменяются сами. Сверишь счёт после финиша.':
      (weighted ? 'Счёт повторов, амплитуда, паузы и темп.'+(box?' В боксе — удары и защита.':'') : 'Порядок ударов, защита и темп.')+' Замечания только на отдыхе.';
    const setup=circuit?'Встань в кадр для старта. Выполняй движения по порядку. Если счёт отстал, продолжай. Для перехода жестом поставь гири на пол и подними обе руки над головой на 2 секунды.':
      weighted ? 'Встань в полный рост.'+(box?' Затем пробей двойку.':'')+' Счёт примерный. Вес и безопасность движения камера не определяет.' : 'Перед стартом пробей двойку.';
    return '<div class="camera-option"><button type="button" class="camera-toggle" role="switch" aria-checked="false" aria-describedby="camera-info" data-action="camera">'+
      icon('camera')+'<span>'+(weighted?'Считать повторы камерой':'Проверять камерой')+'</span><span class="camera-switch" aria-hidden="true"></span></button>'+
      '<p class="subtle" id="camera-info">'+what+'</p>'+(view==='opponent'?'':cameraLink(weighted,circuit))+
      '<p class="subtle" id="camera-privacy" hidden>'+setup+(circuit?'<br>Счёт примерный. Камера не определяет вес.':'')+
      ' Держи экран открытым. Видео обрабатывается на телефоне без записи и отправки. Первая загрузка около 23 МБ.</p></div>';
  }
  function launch(label,run,ids,workout) {
    closePlanDemo();
    if (!main.querySelector('.camera-toggle[aria-checked=true]')) return run();
    if (workout?.blocks.some(b=>RoundsLifting.kind(b.id))) RoundsPlayer.prime({...workout,liftBreaks:true});
    RoundsCamera.setup(label,run,ids,undefined,undefined,workout && RoundsTrack.boxingWorkout(workout));
  }
  function cameraReport(rows,open=false) {
    if (!rows?.length) return '';
    const hits=rows.reduce((n,r)=>n+r.hits,0);
    return '<details class="camera-report sources" '+(open?'open':'')+'><summary>Камера · '+hits+' '+plural(hits,'удар','удара','ударов')+icon('down')+'</summary>'+
      rows.map(r=>'<div class="camera-row"><strong>Раунд '+r.set+'</strong><span>'+esc(RoundsCamera.line(r))+'</span>'+
        '<span class="dose">'+esc(RoundsCamera.detail(r))+'</span></div>').join('')+
      '<p class="subtle">Оценка по положению рук. Видимость показывает, какую часть раунда камера различала движения. Шаги, силу удара и точность блока она не оценивает.</p></details>';
  }
  function checkCamera(c) {
    return M.pacedCheck(c) ? cameraReport(c.rounds.map(r=>r.camera).filter(Boolean)):'';
  }
  function liftReport(row,name=false) {
    if (!row.liftCamera) return '';
    return '<details class="camera-report sources"><summary>Камера · '+
      (name?esc(byId.get(row.id).name):'Подтверждённый счёт')+icon('down')+'</summary>'+
      row.liftCamera.map(({set,parts})=>{
        const detail=parts.flatMap((p,index)=>p.issues.map(([n,key])=>
          (parts.length===2?(index?'Слева ':'Справа '):'')+'№ '+n+' · '+RoundsLifting.issues[key][0].toLowerCase()));
        return '<div class="camera-row"><strong>'+(row.counts?'':'Подход '+set+' · ')+
          esc(RoundsCamera.liftLine({id:row.id,parts}))+'</strong>'+
          (detail.length?'<span class="dose">'+esc(detail.join('. '))+'</span>':'')+'</div>';
      }).join('')+'</details>';
  }
  function checkForm(a) {
    const box = a.kind==='boxing';
    const field = (name,label,values)=>'<fieldset class="options-list"><legend>'+label+'</legend><div class="fit-choices">'+
      Object.entries(values).map(([v,n])=>'<label><input type="radio" name="'+name+'" value="'+v+'" required>'+n+'</label>').join('')+'</div></fieldset>';
    const rounds = a.rounds.map((r,i)=>{
      const total=box && paceTotal(r,i);
      const value=box && r.count!=='' ? total-r.count : r.count;
      const labels = box ? efforts : reserve;
      const title = box?'Раунд '+(i+1):'Подход '+(i%2+1);
      const options = Object.entries(labels).map(([v,n])=>'<option value="'+v+'" '+(r.effort===v?'selected':'')+'>'+n+'</option>').join('');
      return (!box && i%2===0 ? '<h3>'+esc(byId.get(r.id).name)+'</h3>':'')+
        '<div class="check-fields" role="group" aria-label="'+esc(byId.get(r.id).name)+' · '+title+'"><span>'+title+'<small class="dose">'+(box?'из '+total+(r.seconds<120?' · '+clock(r.seconds):''):clock(r.seconds))+'</small></span>'+
        '<label class="field">'+(box?'Пропуски':'Повторы')+'<input type="number" inputmode="numeric" name="count'+i+'" min="0" '+(box?'max="'+total+'" ':'')+'step="1" required value="'+esc(value)+'"></label>'+
        '<label class="field">'+(box?'Усилие':'В запасе')+'<select name="effort'+i+'" required><option value="">Выбери</option>'+options+'</select></label></div>'+
        (r.camera?'<p class="camera-review subtle">Камера · '+esc(RoundsCamera.line(r.camera))+'. '+esc(RoundsCamera.detail(r.camera))+'</p>':'');
    }).join('');
    return '<form class="check-body" id="check-result"><h2>Проверь результаты</h2><p class="subtle">'+
      (box ? a.rounds.some(r=>r.camera) ? 'Проверь пропуски. Если изменишь число, для этого раунда сохраним только твой счёт. Подтверждённый разбор останется в дневнике.' :
        'Укажи пропуски в каждом раунде. Если успел выполнить все связки, поставь 0.' :
        'Считай только чистые повторы. В запасе — сколько ещё мог бы выполнить с той же техникой.')+'</p>'+
      '<div class="check-fields-list">'+rounds+'</div>'+(box?'<p class="plan-note" id="pace-review" role="status" hidden></p>':'')+
      (a.stopped?'<p class="plan-note">Тест прерван. Можно сохранить выполненную часть. Следующее занятие этого вида станет легче.</p>':
        field('quality','Как прошла проверка?',box?{...qualities,clean:'Сохранил технику'}:qualities)+field('recovery','После минуты отдыха можешь спокойно произнести целую фразу?',{yes:'Да',no:'Пока нет'}))+
      '<button class="button" type="submit">Сохранить и обновить план</button><button type="button" class="text-btn" data-check="'+a.kind+'">Отменить замер</button></form>';
  }

  // A correction may change where the test should have ended. Show the
  // affected rounds before saving, and never credit a skipped step.
  function checkAnswers(form,a) {
    const box=a.kind==='boxing', steps=M.paceTest.steps, rounds=[];
    let ended=false;
    for (const [i,r] of a.rounds.entries()) {
      const field=form.elements['count'+i], effort=form.elements['effort'+i];
      field.disabled=effort.disabled=ended;
      if (ended) continue;
      const count=box?paceTotal(r,i)-field.valueAsNumber:field.valueAsNumber;
      const row={id:r.id,seconds:r.seconds,count,effort:effort.value};
      if (r.camera && r.camera.ok===count && !r.camera.unknown && r.camera.seen>=85) row.camera=r.camera;
      rounds.push(row);
      ended=box && field.validity.valid && effort.value!=='' && !M.pacePassed(steps[i],row);
    }
    const incomplete=box && !ended && rounds.length<steps.length &&
      M.pacePassed(steps[rounds.length-1],rounds.at(-1));
    if (box) {
      const note=form.querySelector('#pace-review');
      note.textContent=rounds.length<a.rounds.length ? 'С этими ответами тест заканчивается после раунда '+rounds.length+'. Поздние раунды не сохранятся.'
        : incomplete && !a.stopped ? 'Теперь можно было бы ускориться, но следующего раунда нет. Сохраним тест как прерванный.' : '';
      note.hidden=!note.textContent;
    }
    return {rounds,stopped:a.stopped || incomplete};
  }

  function paceOutcome(c,previous,goal) {
    const pace=passed=>passed?'Раз в '+M.paceTest.steps[passed-1].interval+' с':'Ритм не удержан';
    const last=previous ? '<p class="subtle">Прошлый тест · '+shortDate(previous.date)+' · '+pace(M.paceScore(previous).passed)+
      ' · '+previous.rounds.map(r=>r.count).join(' → ')+' связок</p>' : '';
    return '<div class="check-line"><strong>Связки по командам</strong>'+
      c.rounds.map((r,i)=>'<p>'+paceLine(r,i)+'</p>').join('')+last+
      '</div><div class="check-line"><strong>Следующий бой с тенью</strong>'+goal+
      (M.checkLevel(c)==='ease'?'':'<p class="subtle">В ровном раунде считай пары прямых ударов. Двойка с блоком даёт одну пару, четыре прямых — две.</p>')+'</div>';
  }

  function checkReport(c,month) {
    const box = c.kind==='boxing', level=M.checkLevel(c), paced=M.pacedCheck(c);
    const timedStrength=!box && M.bellMode(state);
    const previous = measurements().findLast(old=>old.date<c.date && M.timedCheck(old) && old.kind===c.kind &&
      old.quality==='clean' && c.quality==='clean' && paced===M.pacedCheck(old) &&
      (paced || old.rounds.length===c.rounds.length && old.rounds.every((r,i)=>r.id===c.rounds[i].id)));
    // Use real upcoming lessons, including a taper or a new month, for both the dates and the dose.
    const plans = [];
    for (let i=0; i<10; i++) {
      const plan = M.plan(state,M.addDays(nextLesson(month),i));
      if (plan.kind!==c.kind) continue;
      plans.push(plan);
      if (box || (plans.some(p=>p.routine==='bell-circuit') && plans.some(p=>p.routine==='bell-sets'))) break;
    }
    const series = (rows,key)=>rows.map(r=>key==='count'?r.count:(box?efforts:reserve)[r.effort]).join(' → ');
    const rows = c.rounds.map((r,i)=>{
      if (box?i>0:i%2) return '';
      const slice = log=>log.rounds.slice(i,i+(box?3:2));
      const current=slice(c), first=current[0].count, last=current.at(-1).count;
      const retained=current.length<2 || c.quality==='short' || !first ? '' : Math.round(100*last/first)+'%';
      const routine = r.id==='bell-row' ? 'bell-sets' : 'bell-circuit';
      const plan = box ? plans[0] : plans.find(p=>p.routine===routine);
      const target = plan?.blocks.find(b=>b.id===r.id || byId.get(b.id).harder===r.id || b.slot && C.progressions[b.slot].includes(r.id));
      let goal = timedStrength?'':'<p>Пока пропустим это движение.</p>';
      if (target) {
        const name = target.id===r.id ? '' : byId.get(target.id).name+' · ';
        const volume = dose(byId.get(target.id),target);
        goal = '<button type="button" class="text-btn check-goal" data-open-date="'+plan.date+'"><span class="sr-only">Открыть занятие · '+esc(byId.get(target.id).name)+' · </span>'+
          '<span>'+shortDate(plan.date)+' · '+esc(name+volume)+'</span>'+icon('right')+'</button>'+
          (plan.reduced?'<p class="subtle">Облегчённое занятие</p>':target.testDate && !box?'<p class="subtle">'+esc(target.reason)+'</p>':'');
      }
      if (paced) return paceOutcome(c,previous,goal);
      return '<div class="check-line"><strong>'+esc(byId.get(r.id).name)+'</strong>'+goal+
        '<p>'+(box?'Пары':c.quality==='short'?'Чистые повторы':'За 45 с')+' · '+series(current,'count')+
        (!box && retained?' повт. · '+retained+' от первого':'')+'</p>'+
        (c.quality==='short'?'<p class="subtle">Время · '+current.map(r=>clock(r.seconds)).join(' → ')+'</p>':'')+
        '<p class="subtle">'+(box?'Усилие':'В запасе')+' · '+series(current,'effort')+'</p>'+
        (box && retained?'<p class="subtle">Темп третьего раунда — '+retained+' от первого.</p>':'')+
        (previous?'<p class="subtle">Прошлый тест · '+shortDate(previous.date)+' · '+series(slice(previous),'count')+
          (box?' пар · усилие ':' повт. · запас ')+series(slice(previous),'effort')+'</p>':'')+'</div>';
    }).join('');
    const next = plans[0];
    const shadow = box && next?.blocks.find(b=>b.id==='shadow-boxing');
    const score=paced && M.paceScore(c);
    const reason = timedStrength ? 'Сохранили результат для занятий по подходам. Для комплексов на время используем замер Bell Basics Five.' :
      level==='ease' || next?.reduced ? 'Ближайшее занятие этого вида станет легче. Если ещё не восстановился, отдохни.' :
      shadow?.coach>1 ? 'Сохраняем восемь раундов и задание «'+C.coach.levels[shadow.coach-1]+'». Отмечай технику и выполнение команд.' :
      shadow?.sets>3 ? 'В следующей тренировке '+shadow.sets+' '+plural(shadow.sets,'раунд','раунда','раундов')+' по две минуты. Отдых между ними — '+length(shadow.rest).replace(' ','&nbsp;')+'. Чтобы повысить ориентир, запиши пары в двух полных лёгких тренировках подряд.' :
      paced ? 'Ты удержал ритм раз в '+M.paceTest.steps[score.passed-1].interval+' с. Для обычных раундов берём '+Math.round(score.ratio*100)+'% этого темпа с поправкой на пропуски.' :
      box ? 'Стартовый ориентир — 80% темпа самого медленного раунда. По записям он может вырасти до 95%, максимум одна пара за две секунды. Сохраняй технику, даже если выйдет меньше.' :
      'Для каждого движения взяли меньший результат из двух подходов.';
    return '<section class="check-body"><h2>'+levelNames[level]+'</h2><p>'+reason+'</p><div>'+rows+'</div>'+checkCamera(c)+
      '<p class="subtle">'+techniqueResult(c)+(c.quality==='short'?'':c.recovered?' · Дыхание восстановилось':' · Нужно больше отдыха')+'</p>'+
      (next?'<button type="button" class="month-row next-lesson" data-open-date="'+next.date+'"><span><span class="dose">Ближайшее занятие · '+pretty(next.date)+'</span><strong>'+
        esc(next.title)+'</strong><span class="dose">'+length(next.seconds)+'</span></span>'+icon('right')+'</button>':'')+
      '<button class="button" type="button" data-action="today">К плану на сегодня</button>'+
      '<button class="text-btn" type="button" data-action="history">В дневник '+icon('right')+'</button></section>';
  }

  function defaultCheck(month) {
    const yesterday = M.addDays(localToday(),-1);
    const recent = measurements().findLast(c=>c.version && c.date===yesterday && c.quality==='clean');
    return recent ? (recent.kind==='boxing'?'strength':'boxing') : M.plan(state,nextLesson(month)).kind;
  }

  function paceIntro() {
    const {steps,sample}=M.paceTest;
    return '<div class="pace-intro"><p>Без веса · 2 мин работы · 1 мин отдыха</p>'+
      '<ol class="pace-ladder">'+steps.map(s=>'<li><span>Раунд '+s.set+'</span><strong>Раз в '+s.interval+' с</strong><span>'+s.target+' связок</span></li>').join('')+'</ol>'+
      '<button class="text-btn pace-preview" type="button" data-action="pace-preview">'+icon('play')+'Проверить звук и связки · '+length(sample.work)+'</button></div>';
  }

  function checkPage() {
    const back = '<button type="button" class="text-btn" data-action="today">'+icon('left')+'На сегодня</button>';
    const month = currentMonth(state);
    if (!month) return back+'<h1>Проверка нагрузки</h1><p>Проверка доступна в программе «Бокс и гири на месяц».</p><a class="text-btn" href="#month">Открыть программу</a>';
    const heading = '<div class="page-head">'+back+'<h1 class="view-title">Проверка нагрузки</h1></div>';
    if (checked) return heading+checkReport(checked,month);
    if (attempt) return heading+checkForm(attempt);
    const kind = checkKind || (location.hash==='#check/boxing'?'boxing':defaultCheck(month));
    const task = M.checks[kind], box = kind==='boxing';
    const previous=measurements().findLast(c=>M.timedCheck(c) && c.kind===kind && (!box || M.pacedCheck(c)));
    const full=!box && C.progressions['knee-pushup'].indexOf(upcomingLifts(state).get('pushup')?.block?.id)>0;
    const picker=Object.entries(M.checks).map(([key,t])=>'<button type="button" data-check="'+key+'" aria-pressed="'+(key===kind)+'">'+t.title+'</button>').join('');
    const options = box?'':'<div class="check-variants"><label class="field">Тяга с пола<select name="load"><option value="one">1 гиря · 12 кг</option><option value="two">2 гири по 12 кг</option></select></label>'+
      '<label class="field">Отжимания<select name="press"><option value="knees">С колен</option><option value="full" '+(full?'selected':'')+'>От пола</option></select></label></div>';
    const instructions = box?'Опоздал или перепутал удары — один пропуск. Не догоняй. На отдыхе проверь счёт и отметь усилие.':
      'Камеру можно включить для тяг. Отжимания посчитай сам. Учитывай только полные движения, которые успел закончить до сигнала. На отдыхе проверь число. Между подходами — 2 минуты.';
    const rule = box?'Для следующего раунда выполни хотя бы 90% связок без тяжёлого усилия. Минимум по раундам — '+M.paceTest.steps.map(s=>s.minimum).join(', ')+'. Ответь до отсчёта последних 5 секунд отдыха. Иначе ускорения не будет.</p>'+
      '<p>Двойка, блок с ответной двойкой и четыре прямых — три отдельные связки. Камера предложит счёт. Если часть движений не видна, укажи пропуски сам. План учитывает итоговые числа после сохранения.</p>'+
      '<p>Самый быстрый ритм, который ты удержал, задаёт длину трёх стартовых раундов — 60, 90 или 120 секунд. Для обычной тренировки пересчитаем связки в пары ударов. На каждый пропуск вычтем по две пары. Возьмём 80% полученного темпа, если было легко, и 70%, если пришлось поработать.</p>'+
      '<p>Если повторная проверка не хуже, сохраним освоенный объём с учётом усталости и перерывов.':
      'Для каждого движения берём меньший результат. Если в обоих подходах оставалось 4 повтора или больше и во втором сохранилось хотя бы 90% повторов первого, берём 50%. В остальных полных подходах с запасом — 40%. Округляем до целого, минимум один повтор.</p>'+
      '<p>Отжимания от пола и тягу двух гирь оставим в плане, если в обоих подходах есть хотя бы 4 чистых повтора. Иначе начнём с колен или с одной гири. Предел за подход — 15 повторов от пола, 8 в тяге двух гирь и 10 для остальных движений теста.';
    const done=alreadyTrained();
    return heading+'<form id="check-start" class="check-body" data-kind="'+kind+'"><div class="check-picker" role="group" aria-label="Вид нагрузки">'+picker+'</div>'+
      '<div class="section-line"><h2>'+task.task+'</h2><span class="dose">'+(box?'до 9 мин 05 с':'15 мин 35 с')+'</span></div>'+
      (!box && M.bellMode(state)?'<p class="plan-note">Эта проверка влияет на силовые по подходам. Чтобы пройти Bell Basics Five, открой <a href="#today">«Сегодня»</a> и выбери «Гири».</p>':'')+
      (done?'<p class="plan-note">Сегодня уже есть запись. Оставь тест на другой день, когда восстановишься.</p>':'')+
      (box?paceIntro()+cameraOption():options+cameraOption(true,false)+'<div class="check-exercises">'+testExercises({full})+'</div><div class="load-links">'+maxLink()+trialLink()+'</div>')+'<p>'+instructions+'</p>'+
      '<p class="subtle">'+(box?'Голос включён. Не блокируй экран. ':'Двигайся плавно. Две гири выбирай, только если уже работал с этим весом. Оставь экран открытым. ')+(done?'':'Тест займёт отдельный день. ')+'При боли, головокружении или потере контроля остановись.</p>'+
      '<label class="choice"><input type="checkbox" required>Я размялся 5–10 минут, знаю движения и хорошо себя чувствую</label>'+
      '<button class="button" type="submit">Начать проверку</button>'+
      (previous?'<p class="subtle">Прошлый тест · '+shortDate(previous.date)+' · '+levelNames[M.checkLevel(previous)]+'</p>'+reportButton(previous):'')+
      '<details class="sources"><summary>Как это меняет план '+icon('down')+'</summary>'+
      '<p>'+rule+' Это ориентиры приложения. Не гонись за цифрами. На отдыхе запиши результат, в конце оцени технику и дыхание.</p>'+
      (!box?'<p>Если запишешь 0 повторов или выберешь запас «0–1», тест завершится после отдыха. Выполненную часть можно сохранить.</p>':'')+
      '<p>Если пришлось остановиться, было тяжело, сбилась техника или дыхание не восстановилось, ближайшее занятие этого вида станет легче. На старт даём 28 дней. Дальше учитываем записи в дневнике. Предельную силу и общую физическую форму тест не определяет.</p>'+
      '<p>Из пособий взяли принцип повторных усилий и сравнения темпа. Длительность, упражнения и условия прибавки выбраны для дома.</p>'+
      (box?'<a href="https://www.cdc.gov/physical-activity-basics/measuring/" target="_blank" rel="noopener noreferrer">CDC · Как оценить интенсивность по речи</a>':
        '<a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/" target="_blank" rel="noopener noreferrer">ACSM · Силовые занятия и запас повторов</a>')+
      references(box?[['gradopolov','с. 236–238, 257']]:[['vorotyntsev','PDF с. 168–169, 182, 185–186, 237–238']])+'</details></form>';
  }
  function bellAmount(t,n) {
    return t.moves.some(id=>id.endsWith('-march'))?n+' из '+t.total+' движений':n+' из '+t.total+' повторов';
  }
  function bellSummary(h) {
    const r=h.bell,t=bellTask(h.plan);
    return bellClock(r.ms)+' · '+bellAmount(t,r.reps)+' · усилие '+r.effort+'/10 · '+techniqueRatings[r.quality].toLowerCase();
  }
  function bellSplits(h) {
    const {splits,roundReps}=h.bell;
    if (!splits.length) return 'Нет полных кругов';
    const {rows}=M.bellPace(bellTask(h.plan),splits,roundReps);
    return 'Круги без обязательных пауз · '+rows.map(r=>bellClock(r.ms)+(r.full?'':' (неполный)')).join(' / ');
  }
  const paceRow=(name,value)=>'<div class="pace-line"><span>'+name+'</span><strong>'+value+'</strong></div>';
  const secondsLabel=ms=>(ms/1000).toFixed(2).replace('.',',')+'&nbsp;с';
  function lapReport(h) {
    const {splits,roundReps,quality}=h.bell;
    if (splits.length<2) return '<p class="dose">'+esc(bellSplits(h))+'</p>';
    const task=bellTask(h.plan);
    const {rows,varying,delta}=M.bellPace(task,splits,roundReps);
    const last=rows.length;
    const compare=delta===undefined?'Время по кругам':(varying?'Время на повтор':'Время круга')+
      ' · '+(delta===0?'без изменений':(delta>0?'+':'−')+Math.abs(delta)+'%');
    const advice=quality!=='clean'?'В следующий раз сосредоточься на технике. Время пока вторично.':
      delta===undefined?'Сравниваем только полные круги с той же пропорцией движений, что в первом.':
      delta>=10?'Начни следующий раз спокойнее. Попробуй удержать темп до конца.':
      delta<=-10?'Конец прошёл быстрее. Проверь, сохранилась ли амплитуда в последних повторах.':
      'Разница меньше 10%. Сохрани этот ритм при следующем выполнении.';
    return '<details class="pace-report sources"><summary>'+compare+icon('down')+'</summary>'+
      '<p class="subtle">'+(delta===undefined?'':'Круг '+last+' в сравнении с первым. ')+
      'Вычли обязательный отдых. Переходы между упражнениями входят во время.</p>'+
      rows.map((row,i)=>paceRow('Круг '+(i+1)+' · '+bellClock(row.ms),
        !row.full?row.count+' из '+task.sizes[i]:!row.comparable?'Другой состав':row.delta===undefined?'Без сравнения':
        (varying?secondsLabel(row.ms/row.count)+'/повт.':'')+
        (i && row.delta!==undefined?(varying?' · ':'')+(row.delta>0?'+':'')+row.delta+'%':varying?'':'Базовый круг'))).join('')+
      '<p>'+advice+'</p></details>';
  }
  function boxingReport(b,r) {
    const stats=M.boxingPace(b,r);
    if (!stats) return '';
    const ratio=([n,total])=>n+' из '+total;
    const labels={pairs:['Двойки',String],reaction:['До первого движения',secondsLabel],
      missed:['Не зачтено команд',ratio],guard:['Возвраты в защиту',ratio]};
    const {pairs,missed,guard,reaction}=stats;
    const share=([n,total])=>n/total;
    const tip=r.quality==='lost' || guard && share(guard.last)<share(guard.first)-.1 ?
      'В следующем бою с тенью следи за возвратом рук после серии.':
      missed && share(missed.last)>share(missed.first) || reaction && reaction.last>reaction.first+200 ?
      'К концу стало труднее отвечать на команды. Начни с коротких серий и оставь время на ответ.':
      pairs && pairs.last<pairs.first*.9?'Попробуй распределить двойки ровнее с первого раунда.':
      'На следующем занятии сверь ритм и защиту в тех же раундах.';
    return '<details class="pace-report sources"><summary>Темп в начале и конце '+icon('down')+'</summary>'+
      Object.entries(stats).map(([k,row])=>{
        const [label,format]=labels[k];
        return paceRow(label+'<span class="dose">Раунды '+row.start+' и '+row.end+'</span>',
          format(row.first)+' → '+format(row.last));
      }).join('')+'<p>'+tip+'</p><p class="subtle">Сравниваем обычные раунды без ситуаций.'+
      (missed||guard||reaction?' Камера учитывает только различимые команды и движения при видимости от 85%.':'')+'</p></details>';
  }
  function bellEntry(h) {
    const r=h.bell;
    return '<div class="bell-entry"><strong>'+esc(bellSummary(h))+'</strong><p class="dose">'+
      (r.limiter==='none'?'Остался запас':'Ограничение темпа · '+M.bellLimiters[r.limiter])+
      (h.plan.routine===C.benchmark?'':' · Уровень '+M.bellStage(h.plan.routine).tier+' · '+volumeLabel(h.plan.bell.level))+'</p>'+lapReport(h)+'</div>';
  }
  function bellReview(history) {
    const records=history.filter(h=>h.bell && h.plan.routine===C.benchmark);
    const latest=records[0];
    if (!latest) return '';
    const r=latest.bell;
    const full=r.reps===150;
    const earlier=r.quality==='clean' && records.slice(1).find(h=>h.bell.quality==='clean' &&
      (full?h.bell.reps===150:r.ms===1200000 && h.bell.ms===1200000 && h.bell.reps<150));
    let comparison='Следующий сопоставимый замер покажет изменение.';
    if (r.quality!=='clean') comparison='При сбоях техники время не сравниваем.';
    if (earlier) {
      const old=earlier.bell;
      const diff=full?Math.ceil(old.ms/1000)-Math.ceil(r.ms/1000):r.reps-old.reps;
      comparison='С '+pretty(earlier.date)+' · '+(full?
        (!diff?'то же время':(diff>0?'быстрее':'медленнее')+' на '+length(Math.abs(diff))):
        (!diff?'столько же повторов':(diff>0?'на '+bellReps(diff)+' больше':'на '+bellReps(-diff)+' меньше')))+
        '. Усилие '+old.effort+' → '+r.effort+' из 10.';
    }
    const month=currentMonth(state);
    const first=month && nextLesson(month);
    let next;
    if (month && M.bellMode(state)) {
      for (let i=0;i<5;i++) {
        const p=planFor(state,M.addDays(first,i));
        if (p.bell) {next=p;break;}
      }
    }
    const repeat=month?.days.find(d=>!d.done && d.id===C.benchmark);
    return '<section class="progress bell-review"><h2>Bell Basics Five</h2><p class="routine-focus">'+pretty(latest.date)+' · 2 гири по 12 кг</p>'+
      bellEntry(latest)+'<p class="subtle">'+comparison+'</p>'+
      (next?'<button class="month-row next-lesson" type="button" data-open-date="'+next.date+'"><span><span class="dose">Ближайшие гири · '+pretty(next.date)+'</span><strong>'+
        esc(next.title)+'</strong><span class="dose">'+bellVolume(bellTask(next))+
        (next.routine===C.benchmark?'':' · Уровень '+M.bellStage(next.routine).tier+' · '+volumeLabel(next.bell.level))+'</span></span>'+icon('right')+'</button><p class="subtle">'+esc(next.why)+'</p>':'')+
      (next && next.routine!==C.benchmark?'<p class="dose">Повторный замер '+(repeat?'· '+pretty(repeat.date):'не раньше '+pretty(M.addDays(latest.date,14)))+'</p>':'')+'</section>';
  }

  let bellDraft;
  function bellTally(t,form) {
    const {splits,laps=[]}=bellDraft, n=splits.length;
    const totals=t.sizes.slice(0,n);
    let invalid;
    for (const [i,lap] of laps.entries()) {
      totals[i]=0;
      let valid=true;
      for (const [j,counts] of lap.counts.entries()) {
        const goal=t.rows[i][j];
        for (const [side,count] of counts.entries()) {
          const field=form?.elements['rep-'+i+'-'+j+'-'+side];
          const value=field?field.value.trim():String(count);
          if (!/^\d{1,3}$/.test(value) || +value>goal) {
            invalid ??= {field,goal};
            valid=false;
          } else totals[i]+=Number(value);
        }
      }
      const label=form?.querySelector('[data-lap-total="'+i+'"]');
      if (label) {
        label.textContent=valid?totals[i]+' из '+t.sizes[i]:'Проверь ввод';
        const check=label.closest('summary').querySelector('[data-lap-check]');
        if (check) check.hidden=valid && totals[i]===t.sizes[i] && !lap.review.length;
      }
    }
    const extra=form?.elements.extra;
    if (extra) {
      const value=extra.value.trim();
      if (!/^\d{1,3}$/.test(value) || +value>=t.sizes[n]) invalid={field:extra,goal:t.sizes[n]-1};
      else totals[n]=Number(value);
    }
    return {totals,reps:totals.reduce((a,b)=>a+b,0),invalid};
  }
  function bellCameraLog(t,totals) {
    const {laps,splits}=bellDraft;
    if (!laps) return '';
    const rows=laps.map(({counts,review},i)=>{
      const partial=i===splits.length, check=totals[i]!==t.sizes[i] || review.length>0;
      const fields=counts.map((pair,j)=>{
        const id=t.moves[j],goal=t.rows[i][j];
        return pair.map((count,side)=>{
          const name=byId.get(id).name+(pair.length===2?(side?' · слева':' · справа'):'');
          const note=review.includes(j)?' · проверь паузу':'';
          return '<label class="field"><span>'+esc(name)+'<span class="dose">Камера · '+count+' из '+goal+note+'</span></span>'+
            '<input required type="text" inputmode="numeric" name="rep-'+i+'-'+j+'-'+side+'" value="'+count+'" autocomplete="off"></label>';
        }).join('');
      }).join('');
      return '<details class="sources"'+(check?' open':'')+'><summary><span>Круг '+(i+1)+
        (partial?' · неполный':'<span data-lap-check'+(check?'':' hidden')+'> · сверь счёт</span>')+'</span><span data-lap-total="'+i+'">'+totals[i]+' из '+t.sizes[i]+'</span>'+
        icon('down')+'</summary>'+fields+'</details>';
    }).join('');
    return '<section class="bell-camera-log"><h2>Сверь счёт камеры</h2><p class="subtle">Исправь пропуски и лишние повторы. В дневник попадёт только подтверждённый итог.</p>'+rows+'</section>';
  }
  function bellRecord(p) {
    const {ms,splits,laps}=bellDraft,t=bellTask(p),n=splits.length;
    const complete=n===t.rows.length;
    const {totals,reps}=bellTally(t);
    const possible=!complete && !laps?.[n] && ms>(splits.at(-1)||0)+M.bellRest(t,splits);
    const input=possible?'<label class="field">Сколько ещё в круге '+(n+1)+'?<span class="dose">Только чистые повторы'+
      (t.moves.some(id=>id.endsWith('-march'))?' и шаги':'')+', от 0 до '+(t.sizes[n]-1)+'.</span>'+
      '<input type="text" inputmode="numeric" name="extra" required autocomplete="off"></label>':'';
    const choices=(name,title,entries)=>'<fieldset class="options-list"><legend>'+title+'</legend><div class="bell-choices">'+
      Object.entries(entries).map(([v,text])=>'<label class="choice"><input required type="radio" name="'+name+'" value="'+v+'">'+text+'</label>').join('')+'</div></fieldset>';
    return '<section class="bell-log"><h1>'+esc(p.title)+'</h1><p class="bell-score">'+bellClock(ms)+'</p>'+
      '<p><strong id="bell-total" aria-live="polite">'+bellAmount(t,reps)+'</strong> · '+(complete?(laps?'Финиш':'Все круги'):ms===t.limit*1000?'Лимит времени':'Завершено раньше')+'</p>'+
      (n?'<p class="subtle">'+bellSplits({plan:p,bell:bellDraft})+'</p>':'')+
      '<form id="bell-form" class="check-body" novalidate>'+bellCameraLog(t,totals)+input+
      '<fieldset class="options-list"><legend>Усилие за весь комплекс</legend><div class="bell-scale">'+
      Array.from({length:10},(_,i)=>'<label><input type="radio" name="rating" value="'+(i+1)+'" required><span>'+(i+1)+'</span></label>').join('')+
      '</div><p class="dose">1 — очень легко, 10 — предел сил</p></fieldset>'+
      choices('formQuality','Удалось сохранить технику?',techniqueRatings)+
      '<label class="field">Что первым мешало держать темп?<select name="limiter" required><option value="">Выбери вариант</option>'+
      Object.entries(M.bellLimiters).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label>'+
      '<details class="sources"><summary>Оценка занятия и заметка '+icon('down')+'</summary><div class="fit-choices">'+
        Object.entries(fits).map(([k,v])=>'<label class="choice"><input type="radio" name="fit" value="'+k+'">'+v+'</label>').join('')+'</div>'+
        '<label class="field">Заметка<textarea name="note" maxlength="160"></textarea></label></details>'+
      '<p role="alert" id="bell-error" class="form-error"></p>'+
      '<button class="button" type="submit">'+(laps?'Подтвердить и сохранить':'Сохранить результат')+' '+icon('check')+'</button>'+
      '<button class="text-btn" type="button" data-action="discard-bell">Выйти без записи</button></form></section>';
  }
  function saveBell(form) {
    const p=recording;
    if (!p?.bell || !bellDraft || !state || p.date!==activeDay || state.history.some(h=>h.date===p.date)) return;
    const t=bellTask(p), {ms,splits}=bellDraft;
    const n=splits.length;
    const {extra,rating,formQuality,limiter,fit,note}=form.elements;
    const error=(message,input)=>{
      if (input) {
        const details=input.closest('details');
        if (details) details.open=true;
        input.setAttribute('aria-invalid','true');
        input.setAttribute('aria-describedby','bell-error');
        input.closest('fieldset,.field').after(document.getElementById('bell-error'));
      }
      formError('bell-error',message,input);
    };
    const {totals,reps,invalid}=bellTally(t,form);
    if (invalid) return error('Укажи повторы целым числом от 0 до '+invalid.goal+'.',invalid.field);
    if (totals[n]>=t.sizes[n])
      return error('В неполном круге укажи меньше '+t.sizes[n]+' движений.',form.elements['rep-'+n+'-0-0']);
    if (!reps) return error('Для записи нужен хотя бы один повтор. Можно выйти без записи.',extra || form.elements['rep-0-0-0']);
    if (!rating.value) return error('Оцени усилие от 1 до 10.',rating[0]);
    if (!formQuality.value) return error('Отметь, удалось ли сохранить технику.',formQuality[0]);
    if (!limiter.value) return error('Выбери, что повлияло на темп, или отметь запас.',limiter);
    const bell={ms,splits,reps,effort:Number(rating.value),quality:formQuality.value,limiter:limiter.value};
    const roundReps=totals.slice(0,n);
    if (roundReps.some((v,i)=>v!==t.sizes[i])) bell.roundReps=roundReps;
    const h={date:p.date,kind:p.kind,plan:p,results:[],fit:fit.value||undefined,note:note.value.trim()||undefined,bell};
    if (!validSession(h)) return error('Проверь время и число выполненных повторов. Запись не добавлена.');
    const next={...state,history:[...state.history,h]};
    if (next.dayChoice?.date===p.date) delete next.dayChoice;
    if (next.bellChoice?.date===p.date) delete next.bellChoice;
    if (save(next)) {
      historyFilter='';
      bellDraft=undefined;
      go('history');
      show('Результат сохранён. План пересчитан.');
    }
  }

  const metrics={
    control:['Bell Basics Five','После первого полного замера с ровной техникой здесь появится время пяти кругов.'],
    complex:['Рабочие комплексы','Закончи комплекс на время с ровной техникой и подтверди повторы.'],
    strength:['Силовые максимумы','Внеси свой максимум или запиши результат теста в силовой тренировке.'],
    pace:['Темп в боксе','Запиши число двоек в обычных раундах боя с тенью.'],
    reaction:['Отклик на команду','Включи камеру в бою с тенью по командам.'],
    guard:['Возврат рук в защиту','Включи камеру в бою с тенью. Держи обе руки в кадре.'],
  };
  let formDays=30;
  const formSelection=new Map();
  function metricLabel(metric,line) {
    if (metric==='control') return '5 кругов · 150 повторов';
    if (metric==='complex') return C.bellComplexes[line.id].name+' · '+volumeLabel(line.level);
    if (metric==='strength') return byId.get(line.id).name+' · '+(line.work?'за '+line.work+' с':'один подход');
    const focus={guard:'защита',order:'порядок ударов',pace:'темп'}[line.focus];
    return (line.coach?C.coach.levels[line.coach-1]:'Бой с тенью')+(focus?' · '+focus:'')+
      (line.pace?' · ускорения':'')+' · '+line.work+' с · раунды '+line.sets.join(', ');
  }
  function metricValue(metric,value) {
    if (metric==='control' || metric==='complex') return clock(value);
    const unit={strength:' повт.',pace:' пар/мин',reaction:' с',guard:'%'};
    return value.toLocaleString('ru-RU',{maximumFractionDigits:2})+unit[metric];
  }
  function metricNote(metric,point) {
    if (point.effort) return 'Усилие '+point.effort+'/10'+(point.delta===undefined?'':
      ' · время '+(metric==='control'?'круга':'на повтор')+' к первому '+(point.delta>0?'+':'')+point.delta+'%');
    if (metric==='strength') return point.manual?'Введено вручную':'Тест';
    if (metric==='pace') return M.pairCount(point.total);
    if (metric==='guard') return point.returns+' из '+point.checks;
    return point.cues+' '+plural(point.cues,'команда','команды','команд');
  }
  function trendPlot(metric,points) {
    const first=points[0],last=points.at(-1),format=value=>metricValue(metric,value);
    if (points.length<2) return '<p class="form-solo">'+shortDate(first.date)+' · '+metricNote(metric,first)+'</p>'+
      '<p class="subtle">Ещё один такой результат в другой день покажет изменение.</p>';
    const values=points.map(p=>p.value);
    const lo=Math.min(...values),hi=Math.max(...values);
    const span=Math.max(hi-lo,hi*.12,metric==='reaction'?0.05:1);
    const from=Date.parse(first.date),range=Date.parse(last.date)-from;
    const dots=points.map(p=>[4+292*(Date.parse(p.date)-from)/range,46-72*(p.value-(hi+lo)/2)/span]
      .map(x=>x.toFixed(2)).join(','));
    const marks=dots.length<=32?dots:[dots[0],dots.at(-1)];
    const difference=last.value-first.value;
    const timed=metric==='control' || metric==='complex';
    const delta=Math.abs(difference).toLocaleString('ru-RU',{maximumFractionDigits:2});
    const change=!difference?'Как в начале':timed?'На '+delta+' с '+(difference<0?'быстрее':'медленнее'):
      (difference>0?'+':'−')+delta+({strength:' повт.',pace:' пар/мин',reaction:' с',guard:' п. п.'}[metric]);
    const peak=timed || metric==='reaction'?lo:hi;
    return '<div class="form-caption"><strong>'+change+'</strong><span>Лучший результат · '+format(peak)+'</span></div>'+
      '<svg class="form-plot" viewBox="0 0 300 92" preserveAspectRatio="none" aria-hidden="true">'+
      '<path class="form-grid" d="M0 10H300 M0 46H300 M0 82H300"/>'+
      '<polyline points="'+dots.join(' ')+'"/><path class="form-dots" d="M'+marks.join('h.01 M')+'h.01"/></svg>'+
      '<div class="form-caption"><span>'+shortDate(first.date)+'</span><span>'+shortDate(last.date)+'</span></div>'+
      '<details class="sources form-dates"><summary>Значения по дням · '+points.length+' '+icon('down')+'</summary>'+
      points.slice().reverse().map(p=>'<div class="history-row"><div>'+shortDate(p.date)+
        '<span class="dose">'+metricNote(metric,p)+'</span></div><strong>'+format(p.value)+'</strong></div>').join('')+'</details>';
  }
  function formMetric(metric,lines,open) {
    const [title,empty]=metrics[metric];
    if (!lines.length) return '<div class="form-empty"><h3>'+title+'</h3><p class="subtle">'+empty+'</p>'+
      (metric==='strength'?'<a class="text-btn" href="#max">Мои максимумы '+icon('right')+'</a>':'')+'</div>';
    const line=lines.find(item=>item.key===formSelection.get(metric)) || lines[0];
    const {points}=line;
    const first=points[0],last=points.at(-1),format=point=>metricValue(metric,point.value);
    const detail={
      control:'Время с обязательными паузами по минуте. Сравнивай также усилие и темп последнего круга.',
      complex:'Один и тот же комплекс, вес и объём. Считаем полное время с паузами.',
      strength:line.work?'Первый подход за '+line.work+' с в проверке нагрузки.':(byId.get(line.id)?.side?
        'Для каждой даты берём результат более слабой стороны.':'Подтверждённые максимумы за один подход.'),
      pace:'Подтверждённые двойки за минуту в обычных раундах одинаковой длительности.',
      reaction:'Среднее время от команды до первого замеченного движения. Чем меньше, тем раньше начат ответ.',
      guard:'Доля возвратов в защиту среди ударов, после которых камера различила положение рук.',
    }[metric];
    const camera=metric==='guard' || metric==='reaction';
    return '<details class="form-metric" data-metric="'+metric+'" '+(open?'open':'')+'>'+
      '<summary class="routine-head"><span><strong>'+title+'</strong><span class="dose">'+esc(metricLabel(metric,line))+
      '</span><span class="form-values">'+(points.length>1?format(first)+' → ':'')+format(last)+'</span></span>'+
      '<span class="chev">'+icon('down')+'</span></summary>'+
      (lines.length>1?'<label class="form-choice"><span aria-hidden="true">Выбрать другой вариант '+icon('down')+'</span>'+
        '<select aria-label="Выбрать другой вариант · '+title+'" data-series="'+metric+'">'+
        lines.map((item,i)=>'<option value="'+i+'" '+(item===line?'selected':'')+'>'+esc(metricLabel(metric,item))+
          ' · '+item.points.length+' '+plural(item.points.length,'запись','записи','записей')+'</option>').join('')+'</select></label>':'')+
      trendPlot(metric,points)+'<p class="subtle">'+detail+
      (camera?' Только обычные раунды без пропусков камеры при видимости от 85%.':'')+'</p></details>';
  }
  function formCharts(report) {
    const groups=Object.entries(report.series);
    const expanded=(groups.find(([,lines])=>lines[0]?.points.length>1) || groups.find(([,lines])=>lines.length))?.[0];
    return '<p class="dose" role="status">'+shortDate(report.start)+' — '+shortDate(report.asOf)+'</p>'+
      groups.map(([key,lines])=>formMetric(key,lines,expanded===key)).join('');
  }
  function formPage() {
    const report=M.fitnessReport(state,formDays);
    const {current:c,prior:p}=report.monthly;
    const count=n=>n+' '+plural(n,'тренировка','тренировки','тренировок');
    const past=p?'За предыдущие 30 дней '+count(p.sessions)+'. ':'';
    const bell=report.series.control[0]?.points.filter(r=>r.date>=report.monthly.start);
    let note='';
    if (bell?.length>1) {
      const first=bell[0],last=bell.at(-1);
      const d=last.value-first.value;
      note='Bell Basics Five '+(d?'пройден на '+Math.abs(d)+' с '+(d<0?'быстрее':'медленнее'):'пройден за то же время')+
        '. Усилие '+(first.effort===last.effort?'осталось '+last.effort:
          (first.effort>last.effort?'снизилось':'выросло')+' с '+first.effort+' до '+last.effort)+' из 10.';
    } else if (c.sessions) {
      note=c.hard?'С высокой нагрузкой '+c.hard+' из '+c.sessions+'. Сюда входят усилие от 8 из 10 и отметка «Тяжело».':
        'Ни разу не отмечено усилие от 8 из 10 или «Тяжело».';
    } else note='Запиши результат занятия, чтобы увидеть первый итог.';
    return '<div class="section-line"><h1 class="view-title">Моя форма</h1><a class="text-btn" href="#history">'+icon('left')+'Дневник</a></div>'+
      '<section class="form-month"><h2>'+(c.sessions?count(c.sessions)+' за 30 дней':'За 30 дней пока нет тренировок')+'</h2>'+
      (c.bells||c.rounds?'<p>'+[c.bells&&c.bells+' '+plural(c.bells,'комплекс','комплекса','комплексов')+' с гирями',
        c.rounds&&c.rounds+' '+plural(c.rounds,'раунд','раунда','раундов')+' боя с тенью'].filter(Boolean).join(' · ')+'</p>':'')+
      '<p class="subtle">'+past+note+'</p>'+
      (c.sessions?'':'<a class="text-btn" href="#today">К плану на сегодня '+icon('right')+'</a>')+'</section>'+
      '<section class="form-trends"><h2>Динамика</h2><div class="check-picker" role="group" aria-label="Период для графиков">'+
      [30,90,180].map(n=>'<button type="button" data-days="'+n+'" aria-pressed="'+(formDays===n)+'">'+n+' дней</button>').join('')+
      '</div><div id="form-charts">'+formCharts(report)+'</div></section>';
  }

  function historyPage() {
    const history = (state?.history || []).filter(h=>h.date<=localToday()).sort((a,b)=>b.date.localeCompare(a.date));
    const checks = trialHistory(M.liftTests(state))+checkHistory();
    const week=currentMonth(state) ? weeklyPanel(M.weekReport(state)) : '';
    const head = '<div class="page-head"><div class="section-line"><h1 class="view-title">Дневник</h1>'+
      '<a class="text-btn" href="#form">'+icon('chart')+'Моя форма'+icon('right')+'</a></div>'+bellReview(history)+week+checkLink('next')+checks+'</div>';
    if (!history.length) return head+(checks?copyControls():'')+'<div class="empty-state"><h2>Пока нет тренировок</h2><p>После занятия нажми «Записать результат». Здесь появятся повторы, время и твоя оценка нагрузки.</p><button class="button" type="button" data-action="today">К плану на сегодня '+icon('arrow')+'</button></div>';
    const movements=h=>h.bell?bellTask(h.plan).moves:h.results.map(r=>r.id).concat(h.plan?.measuredLift?.id || []);
    const used = new Set(history.flatMap(movements));
    const filters = [...byId.values()].filter(i=>used.has(i.id));
    if (!used.has(historyFilter)) historyFilter='';
    const shown = history.filter(h=>!historyFilter || movements(h).includes(historyFilter));
    return head+progressPanel(history)+nextWorkout(history)+'<div class="history-tools"><h2>Прошлые занятия · '+history.length+'</h2><label class="field">Упражнение<select id="history-filter"><option value="">Все упражнения</option>'+filters.map(i=>'<option value="'+i.id+'" '+(i.id===historyFilter?'selected':'')+'>'+esc(i.name)+'</option>').join('')+'</select></label></div>'
      +'<div class="history-cards">'+shown.map((h,index)=>{
        const title = h.plan?.title || kinds[h.kind];
        const date = cap(dateFmt(h.date,{weekday:'short',day:'numeric',month:'long',year:'numeric'}));
        const expanded = historyFilter || (pendingHistoryDate ? pendingHistoryDate===h.date : index===0);
        const results = h.results.filter(r=>!historyFilter || r.id===historyFilter).map(r=>{
          const i=byId.get(r.id);
          const b=h.plan?.blocks.find(b=>b.id===r.id);
          const label = b?.coach && !h.plan.reduced ? coachLabel(b) : b?.advanced ? 'Новый вариант' : '';
          return '<div class="history-row"><div><strong>'+esc(i.name)+'</strong><span class="dose">'+esc(i.load)+(label?' · '+esc(label):'')+'</span></div>'
            +'<div class="history-value">'+esc(resultDose(r,i))+(r.sets?'<span class="dose">'+rating(r)+'</span>':'')+'</div></div>'+boxingReport(b,r)+cameraReport(r.camera)+liftReport(r);
        }).join('');
        return '<details class="history-card" '+(expanded?'open':'')+'><summary class="routine-head" id="entry-'+h.date+'"><span><strong>'+esc(title)+'</strong>'
          +'<span class="dose">'+date+(h.plan?.number?' · '+lessonNumber(h.plan):'')+(h.plan?.goal?' · '+esc(C.goals[h.plan.goal].short):'')+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
          +(h.fit || h.note ? '<div class="entry-feedback">'+(h.fit?'<strong>'+fits[h.fit]+'</strong>':'')+(h.note?'<p>'+esc(h.note)+'</p>':'')+'</div>':'')
          +(h.plan?.measuredLift && (!historyFilter || h.plan.measuredLift.id===historyFilter)?liftReceipt(h.plan.measuredLift,h.date===localToday()):'')
          +(h.bell?bellEntry(h):results)+'<button class="text-btn" type="button" data-open-date="'+h.date+'">План этого занятия '+icon('right')+'</button></details>';
      }).join('')+'</div>';
  }
  function lastResult(id,date) {
    return state.history.filter(h=>h.date<date).sort((a,b)=>b.date.localeCompare(a.date)).map(h=>({date:h.date,result:h.results.find(r=>r.id===id && r.sets>0)})).find(x=>x.result);
  }

  function beginRecording(plan,observations,lifts) {
    if (!state || plan.date < state.start || state.history.some(h=>h.date===plan.date)) {
      go('today');
      show('Проверь дневник перед записью результата.');
      return;
    }
    if (route() !== 'today') window.history.replaceState(null, '', '#today');
    activeDay = plan.date;
    recording = plan;
    cameraRows=observations;
    liftRows=lifts;
    render(true);
  }

  function soundCues() {
    let audio, released = false;

    function ring(phase) {
      if (audio?.state !== 'running') return false;
      const tone = audio.createOscillator(), gain = audio.createGain();
      const now = audio.currentTime;
      tone.frequency.value = !phase ? 988 : phase.kind === 'work' ? 784 : 523;
      tone.connect(gain);
      gain.connect(audio.destination);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      tone.onended = () => { tone.disconnect(); gain.disconnect(); };
      tone.start(now);
      tone.stop(now + 0.45);
      return true;
    }

    async function enableSound(chime=true) {
      if (released) return false;
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      try {
        audio ??= new Context();
        if (audio.state !== 'running') await audio.resume();
        return !released && (!chime || ring({kind:'work'}));
      } catch { return false; }
    }

    function onVisibility() {
      if (!document.hidden && audio && audio.state !== 'running') audio.resume().catch(()=>{});
    }

    return {
      get context() { return audio; },
      getContext: () => audio,
      onGesture: enableSound,
      onPhase: ring,
      onActive(active) {
        if (active) document.addEventListener('visibilitychange', onVisibility);
        else document.removeEventListener('visibilitychange', onVisibility);
      },
      onRelease() {
        released = true;
        audio?.close().catch(()=>{});
      },
    };
  }
  function startWorkout(plan,existing) {
    const from=recoveryElapsed(plan.measuredLift,plan);
    const start=camera=>RoundsPlayer.open(plan, {...soundCues(),from,camera,onRecord:(rows,lifts)=>beginRecording(plan,rows,lifts),
      onClose:()=>{if (plan.measuredLift) render(true);}});
    if (existing!==undefined) start(existing);
    else launch('Начать тренировку',start,plan.blocks.map(b=>b.id),plan);
  }
  function measuredPlan(test,row) {
    return {...test.main,measuredLift:row,why:'Контрольный подход заменил обычные подходы упражнения «'+byId.get(row.id).name+'».'};
  }
  function startWithTest(plan,test) {
    const original=state;
    let measured;
    launch('Начать тренировку',camera=>RoundsPlayer.testMaxima([test.id],{...soundCues(),workout:test,camera,
      onSave([row]) {
        const next=M.applyWorkoutTest(original,plan,row);
        if (!next) return {error:'Проверь дату на телефоне и число повторов.'};
        if (state!==original || !save(next)) return {error:state!==original?
          'Дневник изменился в другой вкладке. Выйди и проверь записи.':'Не удалось сохранить. Освободи место и повтори.'};
        measured=measuredPlan(test,next.liftTests.at(-1).rows[0]);
        return {};
      },
      onFinish(saved,reason,session) {
        if (reason==='leave' || view!=='today') return session?.close();
        if (reason==='continue') return startWorkout(measured,session || null);
        if (!saved) skipTestOn=activeDay;
        render(true);
        if (saved) show('Максимум сохранён. Основную часть можно продолжить сегодня.');
        else if (reason==='limit' || reason==='short') show('Времени на тест больше нет. Незаконченный подход не записан.');
        else if (reason==='interrupted') show('Тест прерван. Максимум не изменился.');
      }
    }),plan.blocks.map(b=>b.id),test.main);
  }

  function reviewSets(field) {
    const host=field.querySelector('.lift-sets');
    if (!host) return;
    const id=field.dataset.id, n=field.elements.sets.valueAsNumber;
    if (!inRange(n,0,20)) return;
    const block=recording.blocks.find(b=>b.id===id);
    for (let set=host.childElementCount+1;set<=n;set++) {
      const observed=liftRows.find(r=>r.id===id && r.set===set);
      const group=document.createElement('div');
      group.className='lift-set';
      group.innerHTML='<label class="field">'+(block.circuit?'Круг ':'Подход ')+set+
        '<input type="text" inputmode="numeric" name="liftCount" required autocomplete="off"></label>'+
        '<div class="lift-review"></div>';
      if (observed) {
        const manual=observed.parts.some(p=>p.reason);
        group.querySelector('input').value=observed.accepted ?? (manual?'':RoundsLifting.score(observed.parts));
        RoundsCamera.review(group.querySelector('.lift-review'),observed);
      } else group.querySelector('.lift-review').textContent='Нет счёта камеры. Укажи число вручную.';
      host.append(group);
    }
    [...host.children].forEach((group,i)=>{
      group.hidden=i>=n;
      group.querySelector('input').disabled=i>=n;
    });
    const confirm=field.elements.confirmLifts;
    if (confirm) confirm.disabled=n===0;
  }

  function recordPage() {
    if (recording.bell) return bellRecord(recording);
    const p = recording;
    const check = p.daily && p.kind==='boxing' && !p.reduced ? 'Успевал отвечать на действия соперника, сохранять равновесие и возвращать руки в защиту? Оцени это в строке «Бой с тенью».' :
      p.daily && p.kind==='strength' ? 'Считай чистые повторы. В конце последнего подхода оцени, сколько ещё смог бы сделать без потери техники. Цель — 2–3 в запасе. Для двух сторон запиши меньший результат.' :
      templates.get(p.routine)?.check;
    return '<div class="page-head"><button type="button" class="text-btn" data-action="today">'+icon('left')+'К плану</button><h1 class="view-title">Результат занятия</h1><p class="subtle">'+pretty(activeDay)+' · '+dayType(p)+'. Укажи фактическую нагрузку и выбери, как далось каждое выполненное упражнение. Чтобы пропустить упражнение, укажи 0 в первом поле.</p>'
      +(p.measuredLift?liftReceipt(p.measuredLift,true):'')
      +(check?'<p class="plan-note"><strong>'+esc(p.title)+'.</strong> '+esc(check)+'</p>':'')
      +'</div><form id="result-form" class="panel log-panel">'+p.blocks.map(b=>{
      const i=byId.get(b.id), strength=i.group==='strength',last=lastResult(i.id,activeDay);
      const setsLabel = b.circuit ? 'Кругов' : i.group==='sport' ? 'Раундов' : 'Подходов';
      const unit = b.circuit ? 'Секунд за круг' : i.group==='sport' ? 'Секунд в раунде' : 'Секунд в подходе';
      const countsLabel = (b.circuit ? 'Повторы по кругам' : 'Повторы по подходам')+(i.side?' на сторону':'');
      const pairs = !p.reduced && (b.pairs || b.coach===1) ? '<label class="field">Пары в ровных раундах · необязательно<input name="pairs" type="text" aria-describedby="pairs-hint"></label>'+
        '<p class="subtle input-hint" id="pairs-hint">'+pairHint(b,b.sets)+'</p>' : '';
      const review=i.id==='shadow-boxing' && cameraRows?.length ? cameraReport(cameraRows,true)+
        '<label class="choice camera-confirm"><input type="checkbox" name="confirmCamera">Учесть разбор камеры в программе</label>'+
        '<p class="subtle">Подтверди, если согласен. После двух занятий с одинаковой трудностью тренер изменит первый раунд. При плохой видимости счёт вводишь ты.</p>' : '';
      const measured = p.daily && (strength || b.id==='shadow-boxing');
      const observed=liftRows?.filter(r=>r.id===i.id);
      const counted=observed?.length;
      const counts=counted ? '' : '<label class="field">'+(strength?countsLabel:unit)+
        (strength?'<input type="text" name="counts" required value="'+Array(b.sets).fill(b.reps).join(', ')+'" aria-describedby="hint-'+i.id+'">':
          '<input type="number" inputmode="numeric" name="work" min="1" max="1800" value="'+b.work+'" required>')+'</label>';
      const checkSets=counted ? '<p class="subtle">Проверь '+(i.side?'меньшее число на каждую сторону':'число чистых повторов')+
        ' в каждом подходе.</p><div class="lift-sets"></div>'+
        (observed.some(r=>r.parts.every(p=>!p.reason)) ?
          '<label class="choice camera-confirm"><input type="checkbox" name="confirmLifts">Учесть разбор камеры в программе</label>'+
          '<p class="subtle">Если замечание повторится два занятия подряд, отложим прибавку. Для подходов с исправлениями сохраним только твой счёт.</p>':'') : '';
      const useReserve = measured && strength;
      const quality = measured ? '<label class="field">'+(strength || p.reduced?'Техника':'Техника и команды')+
        '<select name="quality" required><option value="">Как получилось?</option><option value="clean">Всё чисто</option>'+
        '<option value="uneven">Сбивался</option><option value="lost">Техника ухудшилась</option></select></label>' : '';
      return '<fieldset class="result-row" data-id="'+i.id+'"><legend>'+esc(i.name)+'</legend>'+
        '<p class="subtle">'+esc(i.load)+' · В плане '+esc(dose(i,b))+(b.coach && !p.reduced?' · '+esc(coachLabel(b)):'')+'</p>'+
        (last?'<p class="last-result">В прошлый раз, '+pretty(last.date)+' · '+esc(resultDose(last.result,i))+' · '+rating(last.result)+'</p>':'')+
        review+'<div class="form-grid"><label class="field">'+setsLabel+'<input type="number" inputmode="numeric" name="sets" min="0" max="20" required value="'+b.sets+'"></label>'+counts+
        '<label class="field">'+(useReserve?'Запас повторов':'Усилие')+'<select name="effort" required><option value="">'+(useReserve?'Сколько ещё?':'Как далось?')+'</option>'+
        Object.entries(efforts).map(([v,n])=>'<option value="'+v+'">'+(useReserve?reserve[v]:n)+'</option>').join('')+'</select></label></div>'+
        (strength&&!counted?'<p class="subtle input-hint" id="hint-'+i.id+'">Одно число для всех '+(b.circuit?'кругов':'подходов')+' или повторы через запятую.</p>':'')+checkSets+quality+pairs+'</fieldset>';
    }).join('')+'<fieldset class="options-list workout-fit"><legend>Как тебе занятие?</legend>'
      +'<p class="subtle" id="fit-hint">Можно пропустить. Если выберешь «Хочу легче», облегчим следующее занятие.</p>'
      +'<div class="fit-choices">'+Object.entries({...fits,'':'Без оценки'}).map(([v,n])=>'<label><input type="radio" name="fit" value="'+v+'" '+(v?'':'checked')+' aria-describedby="fit-hint">'+n+'</label>').join('')+'</div>'
      +'<label class="field">Что помогло или мешало? <input type="text" name="note" maxlength="160" autocomplete="off" placeholder="Например, к концу терял равновесие"></label></fieldset>'
      +'<p class="form-error" id="result-error" role="alert"></p><div class="actions"><button class="button" type="submit">Сохранить результат '+icon('check')+'</button></div></form>';
  }
  const isProbe=v=>v==='camera' || v==='sound' || v==='opponent';
  const isBellProbe=()=>location.hash==='#camera/bells' || location.hash.startsWith('#camera/bells/');
  function route() {
    const key=location.hash.slice(1);
    if (key==='bells') return 'routines';
    if (key==='camera/boxing' || isBellProbe()) return 'camera';
    if (key==='check/boxing') return 'check';
    if (key.startsWith('max=') || key.startsWith('max/')) return 'max';
    return key==='auto'?'settings':key==='month'||key==='goal'?'routines':Object.hasOwn(views,key)?key:'today';
  }
  function nav() {
    document.body.dataset.view = view;
    const html = Object.entries(views).filter(([v])=>['today','routines','history'].includes(v)).map(([v,[label,symbol]])=>'<button type="button" data-view="'+v+'" '+(v===(view==='form'?'history':view==='opponent'?'routines':view)?'aria-current="page"':'')+'>'+icon(symbol)+'<span>'+label+'</span></button>').join('');
    for (const n of document.querySelectorAll('.primary-nav,.mobile-nav')) n.innerHTML=html;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
    const settings = document.querySelector('.settings-link');
    settings.innerHTML = icon('settings');
    settings.setAttribute('aria-current',view==='settings'||view==='backup'?'page':'false');
    const link = document.querySelector('.program-link');
    const month = view==='today' && currentMonth(state);
    const week = month && activeDay<month.end && month.days.findLast(day=>day.date<=activeDay)?.week;
    link.hidden = view!=='today' || recording;
    link.innerHTML = icon('calendar')+(week?'Неделя '+week+' из 4':month?'Программа':'Комплексы')+icon('right');
    link.classList.toggle('month-progress',Boolean(month));
  }
  function render(focus=false) {
    closeSound?.();
    closePlanDemo();
    view=route();
    if (recording && (!state || activeDay!==recording.date || state.history.some(h=>h.date===activeDay))) recording=false;
    if (!recording) liftRows=cameraRows=undefined;
    nav();
    if (view==='backup') {
      document.title='Резервная копия · Раунды';
      backupPage(focus);
      return;
    }
    if (view==='sound' || view==='opponent') {
      document.title=views[view][0]+' · Раунды';
      if (view==='sound') soundPage(focus);
      else opponentPage(focus);
      return;
    }
    if (view==='camera') {
      document.title=views.camera[0]+(location.hash==='#camera/boxing'?' · Бокс':isBellProbe()?' · Комплексы':'')+' · Раунды';
      cameraPage(focus);
      return;
    }
    const warning=storageIssue?'<p role="alert" class="status-box">'+esc(storageIssue)+'</p>':'';
    main.innerHTML=warning+(view==='max-test'||view==='max-results'?trialPage():view==='max'?maximumPage():view==='check'?checkPage():view==='settings'?settingsPage():view==='routines'?routinesPage():view==='history'?historyPage():view==='form'?formPage():recording?recordPage():todayPage());
    document.title=(recording?'Результат занятия':views[view][0])+' · Раунды';
    if (recording && liftRows?.length) main.querySelectorAll('.result-row').forEach(reviewSets);
    if (focus) { main.focus({preventScroll:true}); window.scrollTo(0,0); }
    if (view==='check' || view==='max-test') {
      const kind=main.querySelector('#check-start')?.dataset.kind;
      RoundsTrack.preloadCoach(kind || 'strength',kind==='strength').catch(()=>{});
    }
    if (view==='max-test' || view==='max-results') {
      const form=document.getElementById('trial-form');
      if (form) trialSelection(form);
    }
    if (view==='max' && state) {
      if (location.hash.startsWith('#max=')) refreshMaximum(document.getElementById('max-form'));
      if (location.hash.startsWith('#max/')) {
        const field=document.getElementById('max-'+location.hash.slice(5));
        if (field?.dataset.lift) {
          const group=field.closest('details');
          if (group) group.open=true;
          field.focus({preventScroll:true});
          field.select();
          field.scrollIntoView({block:'center'});
        }
      }
    }
    if (location.hash==='#goal' || location.hash==='#month') {
      const month=main.querySelector('.month');
      month.open=true;
      const target=location.hash==='#goal' ? month.querySelector('.goal-picker') : month;
      target.open=true;
      target.querySelector('summary').focus({preventScroll:true});
      target.scrollIntoView({block:'start'});
    }
    if (location.hash==='#bells') {
      const target=main.querySelector('#bell-library');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'start'});
    }
    if (view==='history' && pendingHistoryDate) {
      const entry=document.getElementById('entry-'+pendingHistoryDate);
      pendingHistoryDate=''; entry?.focus({preventScroll:true}); entry?.scrollIntoView({block:'start'});
    }
  }
  function go(v) {
    recording=false;
    if(v==='today') activeDay=localToday();
    if (route()===v) render(true);
    else location.hash=v;
  }
  document.addEventListener('click', e=>{
    document.querySelector('#notice').hidden = true;
    if(e.target.closest('.brand')) { e.preventDefault();go('today');return; }
    const button=e.target.closest('button');
    if (planDemo && e.target.closest('summary') && !planDemo.host.contains(e.target)) closePlanDemo();
    if (!button || button.disabled) return;
    if (button.dataset.demo) { togglePlanDemo(button); return; }
    if(button.dataset.view) { go(button.dataset.view); return; }
    if (button.dataset.days && view==='form') {
      formDays=Number(button.dataset.days);
      for (const b of main.querySelectorAll('[data-days]')) b.setAttribute('aria-pressed',String(b===button));
      main.querySelector('#form-charts').innerHTML=formCharts(M.fitnessReport(state,formDays));
      return;
    }
    if(button.dataset.day || button.dataset.openDate) {
      activeDay=button.dataset.day || button.dataset.openDate;
      recording=false;
      if (view==='today') render(true);
      else location.hash='today';
      return;
    }
    if(button.dataset.shift) {
      const top=button.getBoundingClientRect().top;
      activeDay=M.addDays(activeDay,Number(button.dataset.shift));
      if(activeDay<(state?.start || localToday())) activeDay=state?.start || localToday();
      render();
      const selector='[data-shift="'+button.dataset.shift+'"]';
      const target=main.querySelector(selector);
      if (target) {
        (target.disabled ? main.querySelector('.day[aria-pressed="true"]') : target)?.focus({preventScroll:true});
        window.scrollBy(0,target.getBoundingClientRect().top-top);
      }
      return;
    }
    const a=button.dataset.action;
    if (a==='camera') {
      const enabled=button.getAttribute('aria-checked')!=='true';
      button.setAttribute('aria-checked',String(enabled));
      button.parentElement.lastElementChild.hidden=!enabled;
      button.setAttribute('aria-describedby',enabled?'camera-info camera-privacy':'camera-info');
      return;
    }
    if (button.dataset.max) {
      button.form.elements.pushups.value=button.dataset.max;
      refreshMaximum(button.form,button.form.elements.pushups);
      return;
    }
    if (a==='pace-preview') {
      closePlanDemo();
      RoundsPlayer.measure('boxing',M.paceTest.steps,{preview:true,onResult(){}});
      return;
    }
    if (button.dataset.report) {
      checked=M.lastCheck(state,button.dataset.report,localToday());
      attempt=null;
      go('check');
      return;
    }
    if (button.dataset.check) {
      checkKind=Object.hasOwn(M.checks,button.dataset.check) ? button.dataset.check : null;
      attempt=checked=null;
      go('check');
      return;
    }
    if (a==='copy-progress') { copyProgress(); return; }
    if (a==='discard-bell') {
      if (confirm('Выйти без сохранения результата?')) {bellDraft=undefined;go('today');}
      return;
    }
    if (button.dataset.bellMode && state) {
      if (M.liftTests(state).some(t=>t.embedded && t.date===localToday()) && !state.history.some(h=>h.date===localToday()))
        return show('Сначала закончи занятие с сохранённым максимумом.');
      if (save({...state,bellMode:button.dataset.bellMode,bellChoice:undefined})) {
        render();
        main.querySelector('[data-bell-mode]')?.closest('details').querySelector('summary').focus();
        show('Силовые задания обновлены. Дневник сохранён.');
      }
      return;
    }
    if (button.dataset.bell && state && Object.hasOwn(C.bellComplexes,button.dataset.bell)) {
      const date=localToday(),id=button.dataset.bell;
      const next=M.chooseKind(state,'strength',date);
      if (!next || alreadyTrained()) return show('На сегодня уже есть запись. Открой программу заново.');
      next.bellMode='timed';
      next.bellChoice={date,id};
      if (M.plan(next,date).routine!==id) return show('Замер отложен до восстановления. Выбери рабочий комплекс.');
      if (save(next)) go('today');
      return;
    }
    if (a==='start-bell' && state && view==='today') {
      if (activeDay!==localToday()) return go('today');
      const p=planFor(state,activeDay);
      if (!p.bell || alreadyTrained()) return;
      const task=bellTask(p), moves=task.moves;
      if (moves.some(id=>!state.known.includes(id))) {
        const check=document.getElementById('day-familiar');
        if (!check?.checked) {
          check?.setCustomValidity('Подтверди, что знаком с движениями и весом.');
          check?.reportValidity();
          return;
        }
        if (!save({...state,known:[...new Set([...state.known,...moves])]})) return;
        check.closest('label').remove();
      }
      closePlanDemo();
      const sound=soundCues();
      const run=camera=>RoundsPlayer.bellWorkout(task,sound,result=>{
        bellDraft=result;
        beginRecording(p);
      },camera,p.reduced?undefined:M.bestBell(state.history,task,p.date));
      if (main.querySelector('.camera-toggle[aria-checked=true]'))
        RoundsCamera.setup('Начать разминку',run,moves,null,sound);
      else run();
      return;
    }
    if (button.dataset.workoutKind && state && view==='today') {
      if (activeDay!==localToday()) return go('today');
      if (button.getAttribute('aria-pressed')==='true') return;
      const next=M.chooseKind(state,button.dataset.workoutKind);
      if (next && save(next)) {
        render(true);
        main.querySelector('[data-workout-kind][aria-pressed=true]')?.focus({preventScroll:true});
      }
      return;
    }
    if (a==='toggle-test' || a==='variant') {
      const familiar=document.getElementById('day-familiar')?.checked;
      const camera=main.querySelector('.camera-toggle[aria-checked=true]');
      if (a==='toggle-test') skipTestOn=skipTestOn===activeDay?'':activeDay;
      else keepVariantOn=keepVariantOn===activeDay?'':activeDay;
      render(a==='variant');
      const input=document.getElementById('day-familiar');
      if (input && a==='toggle-test') input.checked=!!familiar;
      if (camera) main.querySelector('.camera-toggle')?.click();
      main.querySelector('[data-action='+a+']')?.focus({preventScroll:true});
      return;
    }
    if ((a==='stop-month' && state?.month) || (a==='auto' && state)) {
      const {month,routine,pendingMoves,dayChoice,...next}=state;
      if (a==='stop-month' && routine) Object.assign(next,{routine,pendingMoves});
      else if (missingGroup(state.known)) {
        location.hash='auto';
        return;
      }
      if (save({...next,books:false})) { go('today'); show('План изменён. Записи в дневнике сохранены.'); }
    }
    else if ((a==='start' || a==='record') && state && activeDay===localToday()) {
      const plan=planFor(state,activeDay);
      if (!plan.blocks.length || state.history.some(h=>h.date===activeDay)) return;
      if (plan.blocks.some(b=>!state.known.includes(b.id))) {
        const check=document.getElementById('day-familiar');
        if (!check?.checked) {
          check?.setCustomValidity('Подтверди, что тебе знакомы движения на сегодня.');
          check?.reportValidity();
          return;
        }
        const known=[...new Set([...state.known,...plan.blocks.map(b=>b.id)])];
        const pendingMoves=Array.isArray(state.pendingMoves) && state.pendingMoves.filter(id=>!known.includes(id));
        if (!save({...state,known,pendingMoves:pendingMoves?.length?pendingMoves:undefined})) return;
        check.closest('label').remove();
      }
      const test=selectedTest(state,plan);
      if (a==='start' && test && !test.saved) return startWithTest(plan,test);
      const actual=test?.saved?measuredPlan(test,test.saved):plan;
      if (a==='start') startWorkout(actual);
      else beginRecording(actual);
    }
    else if (a==='history') { historyFilter='';pendingHistoryDate=view==='check'?'':activeDay;go('history'); }
    else if (Object.hasOwn(views,a)) go(a);
  });
  document.addEventListener('change',e=>{
    if (e.target.matches('[data-series]') && view==='form') {
      const metric=e.target.dataset.series;
      const lines=M.fitnessReport(state,formDays).series[metric];
      const line=lines[e.target.selectedIndex];
      if (!line) return render();
      formSelection.set(metric,line.key);
      e.target.closest('.form-metric').outerHTML=formMetric(metric,lines,true);
      main.querySelector('[data-series="'+metric+'"]').focus({preventScroll:true});
      return;
    }
    if (e.target.matches('#bell-path,#bell-tier')) {
      closePlanDemo();
      const path=main.querySelector('#bell-path').value,tier=main.querySelector('#bell-tier').value;
      const library=main.querySelector('.bell-library');
      library.querySelector('[data-control]').hidden=!!(path || tier);
      let n=0;
      for (const group of library.querySelectorAll('.bell-group')) {
        group.hidden=!!path && group.dataset.path!==path;
        for (const card of group.querySelectorAll('[data-tier]')) {
          card.hidden=!!tier && card.dataset.tier!==tier;
          if (!group.hidden && !card.hidden) n++;
        }
      }
      library.querySelector('#bell-found').textContent=path || tier ? 'Найдено · '+n+' '+plural(n,'комплекс','комплекса','комплексов'):'';
    }
    if (e.target.name==='confirmCamera') fillCameraPairs(e.target.closest('.result-row'));
    if (e.target.matches('#check-start select')) {
      const form=e.target.form;
      closePlanDemo();
      form.querySelector('.check-exercises').innerHTML=testExercises(testVariants(form));
      form.querySelector('input[type=checkbox]').checked=false;
    }
    if (e.target.form?.id==='trial-form') trialSelection(e.target.form);
    if (e.target.id==='day-familiar') e.target.setCustomValidity('');
    if (e.target.id==='extra-set' && state) {
      const extraSet=e.target.checked;
      if (!save({...state,extraSet})) {e.target.checked=!extraSet;return;}
      activeDay=scheduledDate(state);
      render(true);
      const updated=main.querySelector('#extra-set');
      updated?.focus({preventScroll:true});
      const p=M.plan(state,activeDay);
      const added=p.blocks.find(b=>b.sets===3 && byId.get(b.id).sets===2 && b.reps);
      show(!extraSet?'Дополнительный подход отключён.':added?'Три подхода · '+byId.get(added.id).name+'.':'Настройка сохранена. Ближайшее занятие останется без прибавки.');
    }
    if (e.target.name==='effort' || e.target.name==='quality') e.target.setCustomValidity('');
    if (e.target.id==='history-filter') {historyFilter=e.target.value;render();main.querySelector('#history-filter')?.focus();}
  });
  document.addEventListener('invalid',e=>{
    if(e.target.name==='effort' && !e.target.value) e.target.setCustomValidity('Укажи усилие или запас повторов.');
    if(e.target.name==='quality' && !e.target.value) e.target.setCustomValidity('Оцени технику выполнения.');
  },true);
  document.addEventListener('input',e=>{
    if (e.target.form?.id==='bell-form') {
      const invalid=e.target.form.querySelector('[aria-invalid]');
      if (invalid?.name===e.target.name) {
        invalid.removeAttribute('aria-invalid');
        invalid.removeAttribute('aria-describedby');
        document.getElementById('bell-error').textContent='';
      }
      if (bellDraft && (e.target.name==='extra' || e.target.name.startsWith('rep-'))) {
        const t=bellTask(recording);
        const {reps,invalid}=bellTally(t,e.target.form);
        document.getElementById('bell-total').textContent=invalid?'Проверь число повторов':bellAmount(t,reps);
      }
    }
    if (e.target.dataset.lift) refreshMaximum(e.target.form,e.target);
    if (e.target.form?.id==='check-result' && attempt?.kind==='boxing') checkAnswers(e.target.form,attempt);
    if(e.target.name==='sets') {
      const row=e.target.closest('.result-row');
      if(!row) return;
      row.querySelectorAll('[name="counts"],[name="work"],[name="pairs"],[name="effort"],[name="quality"]').forEach(el=>{el.disabled=e.target.value==='0';});
      const hint=row.querySelector('#pairs-hint');
      if (hint) hint.textContent=pairHint(recording.blocks.find(b=>b.id===row.dataset.id),e.target.valueAsNumber);
      if (row.elements.confirmCamera) fillCameraPairs(row);
      reviewSets(row);
    }
  });
  function fillCameraPairs(row) {
    const {pairs,confirmCamera,sets}=row.elements;
    if (!pairs || (pairs.value && pairs.dataset.estimate!==pairs.value)) return;
    const block=recording.blocks.find(b=>b.id==='shadow-boxing');
    const rows=M.pairRounds(block,sets.valueAsNumber).map(set=>cameraRows.find(r=>r.set===set));
    const use=confirmCamera.checked && rows.every(r=>r && r.seen>=90 && !r.unknown && r.pairs);
    pairs.value=pairs.dataset.estimate=use ? rows.map(r=>r.pairs).join(', ') : '';
  }
  function pairHint(block,sets) {
    const rounds=M.pairRounds(block,sets);
    return rounds.length ? 'Считай только '+(rounds.length===1?'раунд ':'раунды ')+rounds.join(', ')+'. '+
      (rounds.length===1?'Укажи число пар.':'Укажи одно число для всех или по числу через запятую.') : '';
  }
  function formError(id,message,field) {
    document.getElementById(id).textContent=message;
    if (field) field.focus();
  }
  function testVariants(form) {
    return {double:form.elements.load?.value==='two',full:form.elements.press?.value==='full'};
  }
  document.addEventListener('submit',e=>{
    const form=e.target;
    if (form.id==='bell-form') {
      e.preventDefault();
      return saveBell(form);
    }
    if (form.id==='trial-form') {
      e.preventDefault();
      return startTrial(form);
    }
    if (form.id==='max-form') {
      e.preventDefault();
      const {next,invalid}=maximumDraft(form);
      if (invalid) {
        const group=invalid.closest('details');
        if (group) group.open=true;
        invalid.setAttribute('aria-invalid','true');
        document.getElementById('error-'+invalid.dataset.lift).textContent='Введи целое число от 1 до 200.';
        formError('max-error','Проверь поле «'+byId.get(invalid.dataset.lift).name+'».',invalid);
        invalid.scrollIntoView({block:'center'});
        return;
      }
      if (save(next)) {
        go('today');
        show('Максимумы сохранены. План обновлён.',2500);
      }
      return;
    }
    if (form.id==='pair-form') {
      e.preventDefault();
      if (!M.bellMode(state)) return;
      const {bellPair,...next}=state;
      if (e.submitter?.value!=='auto') {
        const ids=new FormData(form).getAll('complex');
        next.bellPair={month:state.month,ids};
        if (!M.bellFocus(next).manual) {
          form.querySelector('#pair-error').textContent='Выбери два разных комплекса.';
          form.querySelectorAll('select')[1].focus();
          return;
        }
      }
      if (save(next)) {
        render();
        main.querySelector('#pair-picker summary')?.focus();
        show(next.bellPair?'Основные комплексы выбраны. План обновлён.':'Автоматический выбор восстановлен.');
      }
      return;
    }
    if (form.id==='goal-form') {
      e.preventDefault();
      const goal=form.elements.goal.value;
      if (!state || !Object.hasOwn(C.goals,goal)) return;
      if (save({...state,goal})) {
        keepVariantOn='';
        if (state.month) go('today');
        else go('routines');
        show('Цель программы на месяц — '+C.goals[goal].name.toLowerCase()+'.');
      }
      return;
    }
    if (form.id==='check-start') {
      e.preventDefault();
      if (!currentMonth(state) || !form.reportValidity()) return;
      closePlanDemo();
      const kind=checkKind=form.dataset.kind;
      const steps=M.checkSteps(kind,testVariants(form));
      const date=localToday();
      launch('Начать проверку',camera=>RoundsPlayer.measure(kind,steps,{...soundCues(),camera,onResult(result,interrupted) {
        if (interrupted) show('Проверка прервана. Для точного замера держи приложение открытым.');
        if (result?.rounds.length && route()==='check') {
          attempt={...result,kind,date};
          render(true);
        }
      }}),steps.map(s=>s.id));
      return;
    }
    if (form.id==='check-result') {
      e.preventDefault();
      if (!attempt || !state || !form.reportValidity()) return;
      const {kind,date}=attempt, box=kind==='boxing';
      const {rounds,stopped}=checkAnswers(form,attempt);
      const data=new FormData(form);
      const entry={version:box?M.paceTest.version:M.checkVersion,kind,date,rounds,quality:stopped?'short':data.get('quality'),
        recovered:data.get('recovery')==='yes',after:state.history.some(h=>h.date===date)};
      if (!M.validCheck(entry)) {
        show(box?'Проверь пропуски и усилие. После тяжёлого раунда или потери темпа тест заканчивается.':'Проверь время и результаты подходов. Незавершённый тест можно сохранить как прерванный.');
        return;
      }
      const checks=Array.isArray(state.checks) ? state.checks : [];
      if (save({...state,checks:[...checks,entry]})) {
        checked=entry;
        attempt=null;
        render(true);
      }
      return;
    }
    if (form.id==='month-form') {
      e.preventDefault();
      if (!form.reportValidity() || currentMonth(state)) return;
      const s=state || {start:localToday(),known:[],history:[]};
      if (save(M.startMonth(s))) go('today');
      return;
    }
    if (form.matches('.routine-form')) {
      e.preventDefault();
      const routine=C.routines.find(r=>r.id===form.dataset.routine);
      if (!routine || !form.reportValidity()) return;
      if (!state) return;
      const preview=M.routinePlan(state,routine.id,scheduledDate(state));
      const known=[...new Set([...state.known,...preview.blocks.map(b=>b.id)])];
      const pendingMoves=preview.omitted?.filter(id=>!known.includes(id));
      if (save({...state,known,routine:routine.id,pendingMoves:pendingMoves?.length?pendingMoves:undefined,month:undefined,books:false})) {
        go('today'); show('Комплекс «'+routine.name+'» в плане на '+pretty(scheduledDate(state))+'.');
      }
      return;
    }
    if (form.id!=='settings-form' && form.id!=='result-form') return;
    e.preventDefault();
    if(form.id==='settings-form') {
      const known=new FormData(form).getAll('known').filter(id=>byId.has(id));
      const auto=location.hash==='#auto';
      const active=currentMonth(state);
      const stop=auto || (active && M.monthIds(state).some(id=>state.known.includes(id) && !known.includes(id)));
      const group=missingGroup(known);
      if ((!active || stop) && group) {
        const errors={strength:'Выбери хотя бы одно знакомое силовое упражнение.',sport:'Выбери хотя бы один спортивный раунд без веса.',warmup:'Выбери знакомое движение для разминки.'};
        return formError('settings-error',errors[group],form.querySelector('[value="'+C.items.find(i=>i.group===group).id+'"]'));
      }
      const next={...state,start:state?.start || localToday(),known,history:state?.history || []};
      const current=C.routines.find(r=>r.id===next.routine);
      const lost=current && current.slots.some(slot=>state.known.includes(slot.id) && !known.includes(slot.id));
      if (lost || auto) {
        delete next.routine;
        delete next.pendingMoves;
      }
      if (stop) delete next.month;
      if (!next.month) next.books=false;
      if(save(next)) {
        go('today'); show(auto?'Автоплан включён.':stop?'Программа остановлена. Записи в дневнике сохранены.':'Выбор сохранён.');
      }
      return;
    }
    if (!recording || !state || recording.date!==activeDay || state.history.some(h=>h.date===activeDay)) {go('today');show('Открой сегодняшний план, чтобы записать результат.');return;}
    const p=recording, results=[];
    for(const row of form.querySelectorAll('.result-row')){
      const id=row.dataset.id, item=byId.get(id), sets=Number(row.elements.sets.value), effort=row.elements.effort.value;
      if (!Number.isInteger(sets) || sets<0 || sets>20) return formError('result-error','В первом поле укажи число от 0 до 20.',row.elements.sets);
      if(!sets){results.push({id,sets:0,reps:0,effort:'right'});continue;}
      if(!Object.hasOwn(efforts,effort)) return formError('result-error','Выбери усилие для упражнения «'+item.name+'».',row.elements.effort);
      const quality=row.elements.quality?.value;
      if(row.elements.quality && !Object.hasOwn(techniqueRatings,quality)) return formError('result-error','Оцени технику для упражнения «'+item.name+'».',row.elements.quality);
      if(item.group==='strength'){
        if (row.querySelector('.lift-sets')) {
          reviewSets(row);
          const inputs=[...row.querySelectorAll('[name=liftCount]:enabled')];
          const perSet=inputs.map(input=>M.maximumValue(input.value.trim()));
          if (inputs.length!==sets || perSet.some(n=>!n)) return formError('result-error',
            'Для «'+item.name+'» укажи от 1 до 200 повторов в каждом подходе.',inputs[perSet.findIndex(n=>!n)] || row.elements.sets);
          const result={id,sets,reps:Math.min(...perSet),perSet,effort,quality};
          if (row.elements.confirmLifts?.checked) {
            const confirmed=liftRows.filter(r=>r.id===id).map(RoundsLifting.summary)
              .filter(r=>RoundsLifting.valid(id,[r],perSet));
            if (confirmed.length) result.liftCamera=confirmed;
          }
          results.push(result);
          continue;
        }
        const parts=row.elements.counts.value.trim().split(/[,;\s]+/).map(Number);
        if(![1,sets].includes(parts.length) || !parts.every(n=>Number.isInteger(n) && n>=1 && n<=200)) return formError('result-error','Для «'+item.name+'» введи одно число от 1 до 200 или столько чисел, сколько указано в первом поле.',row.elements.counts);
        const perSet=parts.length===1?Array(sets).fill(parts[0]):parts;
        results.push({id,sets,reps:Math.min(...perSet),perSet,effort,quality});
      }else{
        const work=Number(row.elements.work.value);
        if(!Number.isInteger(work)||work<1||work>1800) return formError('result-error','Укажи время работы в секундах от 1 до 1800.',row.elements.work);
        const result = {id,sets,reps:0,work,effort,quality};
        if (row.elements.confirmCamera?.checked) {
          const records=cameraRows.filter(r=>r.set<=sets);
          if (records.length) result.camera=records;
        }
        const input = row.elements.pairs;
        if (input?.value.trim()) {
          const parts = input.value.trim().split(/[,;\s]+/);
          const block=p.blocks.find(b=>b.id===id);
          const count=M.pairRounds(block,sets).length;
          if (![1,count].includes(parts.length) || !parts.every(n=>/^\d+$/.test(n) && Number.isSafeInteger(Number(n)))) {
            return formError('result-error',pairHint(block,sets)+' Нужны целые числа от нуля.',input);
          }
          result.pairs = parts.length===1 ? Array(count).fill(Number(parts[0])) : parts.map(Number);
        }
        results.push(result);
      }
    }
    if(!results.some(r=>r.sets)) return formError('result-error','Запиши хотя бы один выполненный подход.',form.querySelector('[name="sets"]'));
    if(p.kind==='strength' && p.blocks.some(b=>b.reps) && !results.some(r=>r.sets && byId.get(r.id).group==='strength')) return formError('result-error','Чтобы отметить силовую тренировку, запиши хотя бы один силовой подход.',form.querySelector('.result-row[data-id="'+p.blocks.find(b=>byId.get(b.id).group==='strength').id+'"] [name="sets"]'));
    if (p.kind==='boxing' && !results.some(r=>r.sets && byId.get(r.id).group==='sport')) {
      const first=p.blocks.find(b=>byId.get(b.id).group==='sport');
      return formError('result-error','Для записи бокса укажи хотя бы один выполненный раунд.',form.querySelector('.result-row[data-id="'+first.id+'"] [name="sets"]'));
    }
    const fit=form.elements.fit.value || undefined, note=form.elements.note.value.trim() || undefined;
    const updated={...state,history:[...state.history,{date:activeDay,kind:p.kind,plan:p,results,fit,note}]};
    if (updated.dayChoice?.date===activeDay) delete updated.dayChoice;
    // Another tab can start the month while a previous workout is still running.
    if (p.month!==state.month && p.date===state.month) updated.month=M.addDays(p.date,1);
    if(save(updated)){
      historyFilter='';go('history'); show(p.month?'Результат сохранён.':'Результат сохранён. Следующий план его учтёт.');
    }
  });
  window.addEventListener('hashchange',()=>{
    recording=false;
    if (isProbe(view) && !isProbe(route())) read();
    if (route()!=='check' || location.hash==='#check/boxing') checkKind=attempt=checked=null;
    render(true);
  });
  window.addEventListener('storage',e=>{ if(!isProbe(route()) && (e.key===dbKey || e.key===null)) {read(); render(); show('Дневник обновлён в другой вкладке.');} });
  let renderDate=localToday();
  function resume() {
    if (document.hidden || view==='backup' || isProbe(route()) || recording || attempt || document.querySelector('.workout-player[open]')) return;
    const now=localToday();
    const standalone=navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if ([...main.querySelectorAll('form input[type=checkbox]')].some(input=>input.checked!==input.defaultChecked)) return;
    if (now===renderDate && (!standalone || ['max','max-test','max-results'].includes(view) || (view==='today' && activeDay===now))) return;
    renderDate=activeDay=now;
    read();
    if (view!=='today') window.history.replaceState(null,'','#today');
    render(true);
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{ if(e.persisted) resume(); });
  // Direct checks must not create a diary or roll the month.
  if (!isProbe(route())) read();
  render();
})();
