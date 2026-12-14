(() => {
  'use strict';
  const C = globalThis.RoundsCatalog, M = globalThis.RoundsModel;
  const main = document.querySelector('#main');
  if (!C || !M) {
    main.textContent = 'Не удалось загрузить план. Обнови страницу, чтобы повторить.';
    return;
  }
  const byId = new Map(C.items.map(item => [item.id, item]));
  const dbKey = 'rounds.diary.v1';
  const kinds = {strength:'Силовая',light:'Лёгкая',rest:'Отдых'};
  const efforts = {easy:'Легко',right:'В самый раз',hard:'Тяжело'};
  const fits = {good:'Подходит',lighter:'Хочу легче',dislike:'Не моё'};
  const views = {today:['Сегодня','home'],routines:['Программа','calendar'],history:['Дневник','chart'],settings:['Настройки','settings']};
  const paths = {
    home:'<path d="m3 10 9-7 9 7v10H15v-7H9v7H3z"/>',
    chart:'<path d="M4 20h17M6 16v-5m6 5V4m6 12V8"/>',
    dumbbell:'<rect x="4" y="5" width="4" height="14" rx="1"/><rect x="16" y="5" width="4" height="14" rx="1"/><path d="M8 12h8M1.5 9v6m21-6v6"/>',
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    history:'<path d="M3 11a9 9 0 1 1 2.4 7m-2.6-12v5h5m5-4v5l3 2"/>',
    settings:'<path d="M3 6h7m5 0h6M3 17h3m5 0h10"/><circle cx="12.5" cy="6" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',
    left:'<path d="m15 6-6 6 6 6"/>',
    right:'<path d="m9 6 6 6-6 6"/>',
    down:'<path d="m6 9 6 6 6-6"/>',
    play:'<path d="m8 4 12 8-12 8V4Z"/>',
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
  const inRange = (n,low,high) => Number.isInteger(n) && n>=low && n<=high;
  function validResult(row) {
    if (!row || !byId.has(row.id) || !inRange(row.sets,0,20) || !inRange(row.reps,0,200) ||
        typeof row.effort!=='string' || !Object.hasOwn(efforts,row.effort)) return false;
    if (row.work!==undefined && !inRange(row.work,1,1800)) return false;
    if (row.perSet!==undefined && (!Array.isArray(row.perSet) || row.perSet.length!==row.sets ||
        !row.perSet.every(n=>inRange(n,1,200)) || (row.sets && Math.min(...row.perSet)!==row.reps))) return false;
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
    if (p===undefined) return true;
    if (!p || p.date!==h.date || p.kind!==h.kind || !validKey(p.nextStrength) ||
        (p.month!==undefined && (!validKey(p.month) || p.month>p.date)) ||
        (p.number!==undefined && !inRange(p.number,1,8)) ||
        (p.reduced!==undefined && typeof p.reduced!=='boolean') ||
        typeof p.title!=='string' || typeof p.why!=='string' || !inRange(p.minutes,0,30) ||
        !inRange(p.seconds,0,1800) || !inRange(p.transition,0,1800) || !Array.isArray(p.blocks) ||
        p.blocks.length!==ids.size) return false;
    return p.blocks.every(b=>b && ids.delete(b.id) && inRange(b.sets,1,20) && inRange(b.reps,0,200) &&
      inRange(b.work,1,1800) && inRange(b.rest,0,1800) && inRange(b.seconds,1,1800) &&
      ['pace','circuit','relax','increased'].every(key=>b[key]===undefined || typeof b[key]==='boolean') &&
      (!b.circuit || b.sets<=2) && (b.window===undefined || b.window===b.work) &&
      typeof b.reason==='string' && (b.limit===undefined || typeof b.limit==='string'));
  }
  function read() {
    try {
      rawState = localStorage.getItem(dbKey);
      const saved = rawState===null ? null : JSON.parse(rawState);
      if (rawState!==null && (!saved || !validKey(saved.start) || !Array.isArray(saved.known) || saved.known.length>byId.size ||
          (saved.books!==undefined && typeof saved.books!=='boolean') ||
          (saved.extraSet!==undefined && typeof saved.extraSet!=='boolean') ||
          (saved.month!==undefined && (!validKey(saved.month) || saved.month<saved.start)) ||
          !saved.known.every(id=>byId.has(id)) || !Array.isArray(saved.history) ||
          !saved.history.every(h=>validSession(h) && h.date>=saved.start) ||
          new Set(saved.history.map(h=>h.date)).size!==saved.history.length)) throw Error();
      state = M.openDiary(saved); storageIssue = '';
      if (state!==saved) save(state);
    } catch { state = null; storageIssue = 'Браузер не открыл сохранённый дневник. Проверь доступ к хранилищу и обнови страницу. Существующие записи сохранены без изменений.'; }
  }
  function save(next) {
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
  function show(message) {
    const n = document.querySelector('#notice'); n.hidden = false; n.textContent = message;
    clearTimeout(toastTimer); toastTimer = setTimeout(()=>{n.hidden = true;},7000);
  }
  function sourceLink(source) {
    return '<a href="'+esc(source.url)+'" target="_blank" rel="noopener noreferrer">'+esc(source.title)+' ↗</a>';
  }
  function references(refs) {
    return refs.map(([book, pages]) => '<p class="subtle">'+esc(C.books[book])+' · '+esc(pages)+'</p>').join('');
  }
  function dose(item,b) {
    if (b.circuit) return (b.reps ? b.reps+' повт.' : length(b.work))+' за круг';
    if (item.group==='strength') {
      const reps = b.reps+' повт.'+(item.side?' на сторону':'');
      if (b.window && item.side) return b.reps+' повт. за '+length(b.window/2)+' на каждую сторону';
      return b.window ? reps+' за '+length(b.window) : b.sets+' × '+reps;
    }
    const time=length(b.work || item.work || b.seconds);
    if (item.group==='sport') return b.sets+' '+plural(b.sets,'раунд','раунда','раундов')+' по '+time;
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
    const start = document.querySelector('.start-bar');
    const bottom = start && getComputedStyle(start).position==='fixed' ? start : document.querySelector('.mobile-nav');
    const edge = bottom.getBoundingClientRect();
    const available = edge.height ? edge.top : innerHeight;
    const top = card.getBoundingClientRect().top - 8;
    const overflow = host.getBoundingClientRect().bottom + 8 - available;
    if (top < 0 || overflow > 0) window.scrollBy(0, Math.min(Math.max(overflow,0), top));
  }
  function clock(seconds) {
    return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  }
  function blockHtml(b,index,date) {
    const item = byId.get(b.id);
    if (!item) return '';
    const prev = state && lastResult(item.id,date);
    const previous = prev ? '<p><strong>В прошлый раз, '+pretty(prev.date)+'.</strong> '+esc(resultDose(prev.result,item))+' · '+efforts[prev.result.effort]+'.</p>' : '';
    const source = item.refs ? references(item.refs) : '<a href="'+esc(item.demo)+'" target="_blank" rel="noopener noreferrer">Источник с демонстрацией<span class="sr-only"> в новой вкладке</span></a>';
    const count = (b.circuit || b.sets===1 ? '' : b.sets+' × ')+(b.reps?b.reps+' повт.':clock(b.work));
    const extra = [item.side?'На сторону':'', b.window?'за '+length(b.window/(item.side?2:1)):'', b.relax?'Расслабление':''].filter(Boolean).join(' ');
    return '<div class="exercise-card"><button type="button" class="block-row" data-demo="'+esc(item.id)+'" aria-expanded="false" aria-label="Показать технику · '+esc(item.name)+' · '+esc(count+' '+extra)+'">'
      + '<span class="row-index">'+String(index+1).padStart(2,'0')+'</span><span class="block-title">'+esc(item.name)+(extra?'<small>'+esc(cap(extra))+'</small>':'')+'</span>'
      + '<span class="row-dose">'+esc(count)+'</span><span class="row-play">'+icon('play','demo-play')+icon('down','demo-collapse')+'</span></button>'
      + '<div class="plan-technique" hidden><div class="clip"></div><p class="clip-load">'+esc(item.load)+' · '+esc(dose(item,b))+'</p><p>'+esc(item.tip)+'</p>'
      + '<details class="sources"><summary>Зачем это упражнение '+icon('down')+'</summary><p>'+esc(item.why)+'</p>'+previous
      + (b.reason?'<p>'+esc(b.reason)+'</p>':'')+(b.limit&&typeof b.limit==='string'?'<p>'+esc(b.limit)+'</p>':'')
      + (b.rest&&b.sets>1?'<p>Отдых между '+(item.group==='sport'?'раундами':'подходами')+' — '+length(b.rest)+'.</p>':'')
      + source+'</details></div></div>';
  }
  function exerciseList(p) {
    const items = p.blocks.map((block, index) => {
      let heading = '';
      if (!index || (index===1 && byId.get(p.blocks[0].id).group==='warmup')) {
        const warmup = !index && byId.get(block.id).group==='warmup';
        const title = warmup?'Разминка':block.circuit?(block.sets===1?'Один круг':'Два круга'):'Основная часть';
        const hint = warmup?'Один раз':block.circuit?'По очереди':'По порядку';
        heading = '<div class="list-heading"><strong>'+title+'</strong><span>'+hint+'</span></div>';
      }
      return heading+blockHtml(block, index, p.date);
    });
    return '<div class="block-list">'+items.join('')+'</div>';
  }
  function methodCard(p) {
    const routine=C.routines.find(r=>r.id===p.routine);
    if (p.month && !routine) return '<aside class="method-card"><span class="method-icon">'+icon('book')+'</span><h2>Программа на месяц</h2><p>'+esc(p.why)+'</p>'
      +(p.kind==='light'?'<p>Сначала переноси вес на месте, затем добавь шаг по Денисову и поворот по Иванову. Занятие можно пропустить, даты основных тренировок сохранятся.</p>':'')
      +'<a href="#routines">Расписание на четыре недели '+icon('right')+'</a></aside>';
    if (routine) return '<aside class="method-card"><span class="method-icon">'+icon('book')+'</span><h2>Методика комплекса</h2>'+routineMethod(routine)+(p.month?'':'<p>'+esc(p.why)+'</p>')+'</aside>';
    return '<aside class="method-card"><span class="method-icon">'+icon('book')+'</span><h2>Почему такой план</h2><p>'+esc(p.why)+'</p><details class="sources"><summary>Методика и источники '+icon('down')+'</summary><p>'+esc(C.sources.modern.note)+' '+sourceLink(C.sources.modern)+'</p><p>'+esc(C.sources.historic.note)+' '+sourceLink(C.sources.historic)+'</p><p>План начинается с двух силовых занятий в неделю. После каждого есть дни для лёгкого движения и восстановления. Длительность раундов и правило прибавки повторов подобраны для домашнего занятия с этим инвентарём.</p></details></aside>';
  }
  function routineMethod(r) {
    if (r.refs) {
      return '<p>'+esc(r.method)+'</p><p>'+esc(r.strength)+'</p>'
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
    if (!s.known.length && !s.history.length) return localToday();
    const p=M.plan(s,localToday());
    return p.kind==='strength' && !s.history.some(h=>h.date===p.date) ? p.date : p.nextStrength;
  }
  function currentMonth(s) {
    const month = s && M.monthSchedule(s);
    return month && localToday()<month.end ? month : null;
  }
  function nextLesson(month,from,history) {
    return month.days.flatMap(d=>[d.date,d.light]).find(d=>d && d>=from && !history.some(h=>h.date===d)) || month.end;
  }
  function monthCard(s, active, date) {
    const ids = M.monthIds();
    const missing = ids.filter(id=>!s.known.includes(id));
    const preview = active ? s : {...s, known:ids, month:date};
    const forecast = active || M.monthSchedule(preview);
    const now = localToday();
    const resume = C.routines.find(r=>r.id===s.routine)?.name;
    const progress = active ? '<span aria-hidden="true" class="month-meter">'+active.days.map(day=>'<i class="'+(day.done?'logged':day.number===active.done+1?'upcoming':'')+'"></i>').join('')+'</span>' : '';
    const status = active ? 'Записано '+active.done+' из 8 основных занятий' : '4 недели · 8 основных и 4 лёгких занятия';
    const dates = pretty(forecast.days[0].date)+' — '+pretty(M.addDays(forecast.end,-1));
    function row(day, light) {
      const key = light ? day.light : day.date;
      const name = light ? 'Шаг и равновесие' : C.routines.find(r=>r.id===day.id).name;
      const logged = day.done && (!light || s.history.some(h=>h.date===key && h.plan?.month===s.month));
      const label = logged ? 'Записано' : key===now ? 'Сегодня' : key<now ? 'Пропущено' : '';
      const kind = (light ? 'Лёгкое занятие' : '№ '+day.number)+' · '+length(M.plan(preview,key,now).seconds);
      const content = '<span class="month-date">'+esc(dateFmt(key,{day:'numeric',month:'short'}))+'</span>'
        +'<span><strong>'+esc(name)+'</strong><span class="dose">'+kind+(label?' · '+label:'')+'</span></span>';
      if (!active) return '<div class="month-row">'+content+'</div>';
      return '<button type="button" class="month-row '+(light?'month-light':'month-day')+'" data-open-date="'+key+'" '+(key===now?'aria-current="date"':'')+'>'+content+icon(logged?'check':'right')+'</button>';
    }
    const weeks = C.month.map((week,i)=>{
      const days = forecast.days.filter(day=>day.week===i+1);
      const finished = active && days.every(day=>day.done && (!day.light || day.light<now || s.history.some(h=>h.date===day.light)));
      const lessons = days.map(day=>row(day,false)+(day.light?row(day,true):'')).join('');
      return '<details class="month-week" '+(finished?'':'open')+'><summary>Неделя '+(i+1)+' · '+esc(week.focus)+'<span class="chev">'+icon('down')+'</span></summary>'+lessons+'</details>';
    }).join('');
    const confirm = missing.length ? '<details class="sources"><summary>Проверить движения ('+missing.length+') '+icon('down')+'</summary>'
      +missing.map(id=>'<div class="option-row"><span>'+esc(byId.get(id).name)+'</span>'+previewButton(byId.get(id))+'<div class="plan-technique" hidden></div></div>').join('')+'</details>'
      +'<label class="choice routine-confirm"><input type="checkbox" name="familiar" required><span>Мне знакомы эти движения, включая присед с двумя гирями по 12 кг. Добавить их в мой список.</span></label>' : '';
    const form = '<form id="month-form">'+confirm+'<button type="submit" class="button">Начать программу '+icon('arrow')+'</button></form>';
    return '<details class="month" '+(active?'open':'')+'><summary class="routine-head"><span><strong>Бокс и гири на месяц</strong><span class="routine-focus">'+dates+'</span>'+progress+'<span class="dose">'+status+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
      +'<div class="month-body">'
      +(active?weeks:'<p>Между занятиями есть дни отдыха. Если пропустишь основное занятие, расписание сдвинется.</p>'+form)
      +'<details class="sources"><summary>Как меняется нагрузка '+icon('down')+'</summary>'
      +'<p>Пропуск основного занятия сдвигает расписание. Продолжительность тренировок зависит от записей в дневнике.</p>'
      +'<p>Записывай повторы, время и усилие. Если оба круга на первой неделе выполнены без отметок «Тяжело», на третьей добавим по одному повтору к лёгким упражнениям в пределах диапазона. После переноса прибавку пропустим.</p>'
      +'<p>На лёгком занятии приставной шаг растёт с 30 до 45 и затем до 60 секунд за раунд, если в прошлый раз всё выполнено и шаг дался легко. После тяжёлой или неполной тренировки уменьшим нагрузку. Четвёртая неделя облегчённая.</p>'
      +'<p>Расписание и правила прибавки адаптированы для дома. Из пособий взяты принципы планирования и самоконтроля.</p>'+references(C.monthRefs)+'</details>'
      +(active?'':weeks)+'<p class="subtle">После четвёртой недели начнётся новый цикл. Результаты останутся в дневнике.</p>'
      +(active?'<button class="text-btn" type="button" data-action="stop-month">'+(resume?'Вернуться к комплексу «'+esc(resume)+'»':'Перейти на автоплан')+'</button>':'')+'</div></details>';
  }
  function routinesPage() {
    const s=state || {start:localToday(),known:[],history:[]};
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
        + '<div class="routine-body">'+routineMethod(r)+'<h3 class="routine-subtitle">Порядок упражнений</h3>'+exerciseList(p)
        + (chosen?'':'<form class="routine-form" data-routine="'+esc(r.id)+'">'+confirm+'<button class="button" type="submit">'+(active?'Выбрать вместо программы':'Выбрать комплекс')+' '+icon('check')+'</button></form>')+'</div></details>';
    }
    const group = (title, routines) => '<section class="routine-group"><h2>'+title+'</h2><div class="routine-list">'+routines.map(routineCard).join('')+'</div></section>';
    return '<div class="page-head"><h1 class="view-title">Программа</h1>'
      +(!active && s.month?'<p class="subtle">Месяц завершён. Ты записал все восемь основных занятий.</p>':'')
      + (selected?'<p class="subtle">Ближайшее занятие с комплексом «'+esc(selected.name)+'» — '+pretty(date)+'.</p>':active?'':'<p class="subtle">Выбери программу на месяц или один комплекс для силовых дней.</p>')+'</div>'
      + (state?weekPanel(s):'') + monthCard(s, active, date)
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
      const before=p.date<s.start,done=s.history.some(h=>h.date===p.date), missed=p.missed || (!before && p.date<now && !done && p.kind==='strength');
      const label=before?'До старта':done?'Записано':missed?'Пропуск':kinds[p.kind];
      const symbol=before?'':done?icon('check'):missed?'Проп.':p.kind==='rest'?'':p.kind==='light'?'Лёгк.':'Сила';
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
  function todayPage() {
    const s = state || M.openDiary(null), now = localToday(), p = M.plan(s,activeDay);
    const logged = s.history.some(h=>h.date===activeDay);
    const canStart = state && activeDay===now && !logged && p.blocks.length>0;
    const month = currentMonth(s);
    const date = (activeDay===now?'Сегодня, ':cap(dateFmt(activeDay,{weekday:'long'}))+', ')+pretty(activeDay);
    const auto = state && !p.routine && !p.month && !s.routine && !month;
    const program = p.month ? 'Бокс и гири на месяц' : auto ? 'Автоплан' : '';
    const doneToday = month && logged && activeDay===now;
    const meta = [logged?'Записано':program,date,!doneToday && p.seconds && length(p.seconds)].filter(Boolean).join('\u00a0· ');
    const note = p.month && p.routine ? '<p class="plan-note"><strong>Занятие '+p.number+' из 8.</strong> '+esc(p.why)+'</p>'
      : p.reduced && !p.month ? '<p class="plan-note">'+esc(p.why)+'</p>' : '';
    let next = '';
    if (month && (doneToday || (activeDay>=now && p.kind!=='strength'))) {
      const nextDate = activeDay<month.end ? nextLesson(month,M.addDays(activeDay,1),s.history) : p.nextStrength;
      const lesson = M.plan(s,nextDate,now);
      const label = lesson.kind==='light' ? 'По желанию' : nextDate===s.month && !program ? 'Бокс и гири на месяц' : 'Следующий урок';
      next = '<button type="button" class="month-row next-lesson" data-open-date="'+nextDate+'"><span><span class="dose">'+label+'&nbsp;· '+pretty(nextDate).replace(' ','&nbsp;')+'</span><strong>'+esc(lesson.title)+'</strong></span>'+icon('right')+'</button>';
    }
    const workout = p.blocks.length ? equipment(p.blocks)+exerciseList(p)
      +'<p class="transition-note">'+icon('clock')+'<span>На смену упражнения — '+length(p.transition)+'. Начинай, когда увидишь «Работа».</span></p>'
      : next ? '' : '<p class="status-box">Следующая силовая тренировка — '+pretty(p.nextStrength)+'.</p>';
    let actions = '';
    if (canStart) {
      RoundsPlayer.prime(p);
      const unseen = p.blocks.filter(b=>!s.known.includes(b.id));
      const familiar = unseen.length ? '<label class="choice day-confirm"><input type="checkbox" required id="day-familiar"><span>Мне знакомы эти движения'+(unseen.some(b=>b.id==='pair-squat')?', включая присед с двумя гирями по 12 кг':'')+'</span></label>' : '';
      actions = '<div class="start-bar">'+familiar+'<button type="button" class="button" data-action="start">'+icon('play')+'Начать тренировку</button></div>'
        +'<button type="button" class="text-btn" data-action="record">Записать результат '+icon('right')+'</button>';
    } else if (logged) {
      actions = '<button type="button" class="text-btn" data-action="history">Посмотреть запись '+icon('right')+'</button>';
    } else if (activeDay!==now) {
      actions = '<button type="button" class="text-btn" data-action="today">'+icon('left')+'К плану на сегодня</button>';
    }
    const recovery = p.kind==='light' && !logged ? '<p class="subtle recovery-note">Можно пропустить.'+(next?'':' Следующая силовая тренировка — '+pretty(p.nextStrength)+'.')+'</p>' : '';
    const volume = auto ? '<label class="choice auto-volume"><input type="checkbox" id="extra-set" '+(s.extraSet?'checked':'')+'>'
      +'<span><strong>Ещё один силовой подход</strong><span class="dose">В одном упражнении автоплана, если позволяет время. После тяжёлого или неполного занятия прибавку пропустим.</span></span></label>' : '';
    const books = auto ? '<div><a class="text-btn" href="#month">Открыть программу по книгам '+icon('right')+'</a></div>' : '';
    const title = doneToday ? 'На сегодня всё' : p.title;
    const body = doneToday ? '<p>'+esc(p.title)+'&nbsp;· '+length(p.seconds)+'</p>'+next+actions+'<details class="sources"><summary>План занятия '+icon('down')+'</summary>'+workout+methodCard(p)+'</details>'
      : recovery+workout+next+actions+volume+books+note;
    return '<section class="workout"><p class="dateline">'+esc(meta)+'</p><h1>'+esc(title)+'</h1>'+body+'</section>'
      + weekPanel(s)+(doneToday?'':methodCard(p));
  }
  function missingGroup(known) {
    return ['strength','sport','warmup'].find(group=>!known.some(id=>byId.get(id).group===group));
  }
  function settingsPage() {
    const auto=location.hash==='#auto';
    const monthly=!auto && currentMonth(state);
    const known = new Set(state?.known || ['march']);
    const routine = C.routines.find(r=>r.id===state?.routine);
    const groups = [['strength','Силовые упражнения'],['sport','Спортивные раунды без веса'],['warmup','Разминка']];
    const hint = monthly ? 'Отметь знакомые движения. Остальные можно подтвердить перед занятием.' : 'Отметь хотя бы одно движение для разминки, одно силовое упражнение и один спортивный раунд.';
    return '<div class="page-head"><h1 class="view-title">'+(auto?'Настроить автоплан':'Настройки')+'</h1><p class="subtle">'+hint+'</p>'
      +(monthly?'<p class="subtle">Если убрать знакомое движение из программы на месяц, программа остановится. Записи останутся в дневнике.</p>':!auto && routine?'<p class="subtle">Если убрать движение из комплекса «'+esc(routine.name)+'», в силовые дни вернётся чередование тренировок А и Б.</p>':'')+'</div><div class="content-grid"><form id="settings-form" class="panel">'+groups.map(([group,title])=>'<fieldset class="options-list"><legend>'+title+'</legend>'+C.items.filter(i=>i.group===group).map(i=>'<div class="option-row"><label class="option-pick"><input type="checkbox" name="known" value="'+i.id+'" '+(known.has(i.id)?'checked':'')+'><span><strong>'+esc(i.name)+'</strong><span class="dose">'+esc(i.load)+'</span></span></label>'+previewButton(i)+'<div class="plan-technique" hidden></div></div>').join('')+'</fieldset>').join('')+'<p class="form-error" id="settings-error" role="alert"></p><div class="actions"><button class="button" type="submit">'+(auto?'Включить автоплан':'Сохранить выбор')+' '+icon('arrow')+'</button></div></form><aside class="method-card"><span class="method-icon">'+icon('weight')+'</span><h2>Твой инвентарь</h2><p>Две гири по 12 кг<br>Две гантели по 2 кг</p><p>Занятие занимает до 30 минут вместе с разминкой и перерывами. На старте в неделе две силовые тренировки.</p><p class="subtle">Выбор и дневник хранятся в этом браузере.</p></aside></div>';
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
    const fact = ({date,result}) => shortDate(date)+' · '+resultDose(result,item)+(result.sets?' · '+efforts[result.effort]:'');
    let change;
    if (status==='more') {
      const gain = current.volume-previous.volume;
      change = current.block.reps ? 'На '+gain+' '+plural(gain,'повтор','повтора','повторов')+' больше'+(item.side?' на сторону':'')
        : 'На '+length(gain)+' дольше за все раунды';
    } else if (status==='hard') {
      change = previous?.result.effort==='hard' ? 'Дважды тяжело. Попробуй меньший объём.' : 'Было тяжело. Пока без прибавки.';
    } else {
      change = {easier:'Тот же объём дался легче', steady:'Тот же объём и усилие', changed:'Объём или усилие изменились',
        short:'Выполнена часть плана. Цель — '+dose(item,current.block), skip:'Пропуск без оценки нагрузки',
        reduced:'Облегчённое занятие', first:'Пока нет пары для сравнения'}[status];
    }
    return '<div class="progress-item"><strong>'+esc(item.name)+'</strong><span class="dose">'+esc(current.title)+'</span><p class="delta">'+esc(change)+'</p>'
      +(previous?'<span class="dose">'+esc(fact(previous))+'</span>':'')
      +'<span class="dose">'+esc(fact(current))+'</span></div>';
  }
  function routineSummary({title,entries,comfortable}) {
    const votes = Object.entries(fits).map(([v,n])=>{
      const count = entries.filter(h=>h.fit===v).length;
      return count ? '«'+n+'» — '+count : '';
    }).filter(Boolean);
    const hard = entries.filter(h=>h.results.some(r=>r.sets && r.effort==='hard' && byId.get(r.id).group!=='warmup')).length;
    return '<div class="progress-item"><strong>'+esc(title)+'</strong>'
      +'<span class="dose">По плану без отметок «Тяжело» — '+comfortable+' из '+entries.length+'</span>'
      +(hard?'<span class="dose">С отметкой «Тяжело» — '+hard+'</span>':'')
      +(votes.length?'<p>'+votes.join(' · ')+'</p>':'')
      +(entries.at(-1).fit==='dislike'?'<a class="text-btn" href="#routines">Посмотреть другие комплексы '+icon('right')+'</a>':'')+'</div>';
  }
  function progressPanel(history) {
    const {sessions, exercises, routines, start} = M.progress(history);
    if (!sessions.length) return '<p class="plan-note">За последние четыре недели записей нет. Прошлые занятия остались в дневнике.</p>';
    const adjust = exercises.filter(e=>['hard','short'].includes(e.status));
    const gains = exercises.map(e=>e.beforeTaper || e).filter(e=>['more','easier'].includes(e.status));
    const rest = exercises.filter(e=>!adjust.includes(e) && !gains.includes(e.beforeTaper || e));
    const extra = [...adjust.slice(1),...gains.slice(1),...rest];
    const detail = (title,rows,renderRow) => rows.length ? '<details class="sources"><summary>'+title+icon('down')+'</summary>'+rows.map(renderRow).join('')+'</details>' : '';
    const latest = sessions[0];
    const rated = routines.find(r=>r.fits);
    return '<section class="progress"><h2>Итоги за 4 недели</h2>'
      +'<p class="routine-focus">'+shortDate(start)+' — '+shortDate(localToday())+'&nbsp;· '+sessions.length+' '+plural(sessions.length,'занятие','занятия','занятий')+'</p>'
      +(latest.fit==='lighter'?'<p class="subtle">По твоей просьбе следующее основное занятие будет облегчённым.</p>':'')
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
      +'<p class="subtle">Сравниваем последний результат с предыдущим выполненным заданием в том же комплексе, с тем же числом подходов и отдыхом. Прошлая запись может быть старше четырёх недель.</p>'
      +'<p class="subtle">Считаем повторы или время. Отмечаем, если сделал больше без роста усилия или тот же объём дался легче. Разминку и разгрузку в сравнение не включаем.</p>'
      +'<p class="subtle">Выделяем комплекс, если ты выбрал «Подходит» хотя бы дважды, включая последний раз, без других оценок за период. При этом на каждом занятии нужно выполнить все основные упражнения без отметок «Тяжело».</p></details>'
      +'<button type="button" class="text-btn" data-action="copy-progress">Скопировать сводку без заметок '+icon('right')+'</button>'
      +'<label class="field" hidden id="manual-copy">Выдели и скопируй сводку<textarea readonly></textarea></label></section>';
  }
  async function copyProgress() {
    const {sessions,start} = M.progress(state.history);
    const text = ['Раунды · '+start+' — '+localToday(), ...sessions.map(h=>{
      const title = h.plan?.title || kinds[h.kind];
      const rows = h.results.filter(r=>byId.get(r.id).group!=='warmup').map(r=>{
        const i=byId.get(r.id);
        return i.name+' ('+i.load+') — '+resultDose(r,i)+(r.sets?' · '+efforts[r.effort]:'');
      });
      return [h.date+' · '+title+(h.plan?.reduced?' · Облегчённое':'')+(h.fit?' · '+fits[h.fit]:''),...rows].join('\n');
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
    const date = month ? nextLesson(month,now,history) : scheduledDate(state);
    const next = M.plan(state,date);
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
    return '<section class="next-workout"><h2>'+esc(next.title)+'</h2><p class="routine-focus">План на '+(date===now?'сегодня':pretty(date))+' · '+length(next.seconds)+'</p>'
      +(comparisons?'<p class="subtle">Результат за '+pretty(previous.date)+' и план на '+pretty(date)+'</p>'+comparisons:'')
      +'<p class="subtle">'+esc(next.why)+'</p><button type="button" class="text-btn" data-open-date="'+date+'">Открыть план '+icon('right')+'</button></section>';
  }
  function historyPage() {
    const history = (state?.history || []).filter(h=>h.date<=localToday()).sort((a,b)=>b.date.localeCompare(a.date));
    const head = '<div class="page-head"><h1 class="view-title">Дневник</h1></div>';
    if (!history.length) return head+'<div class="empty-state"><h2>Пока нет записей</h2><p>После занятия нажми «Записать результат». Здесь появятся повторы, время и твоя оценка нагрузки.</p><button class="button" type="button" data-action="today">К плану на сегодня '+icon('arrow')+'</button></div>';
    const used = new Set(history.flatMap(h=>h.results.map(r=>r.id)));
    if (!used.has(historyFilter)) historyFilter='';
    const shown = history.filter(h=>!historyFilter || h.results.some(r=>r.id===historyFilter));
    return head+progressPanel(history)+nextWorkout(history)+'<div class="history-tools"><h2>Прошлые занятия · '+history.length+'</h2><label class="field">Упражнение<select id="history-filter"><option value="">Все упражнения</option>'+C.items.filter(i=>used.has(i.id)).map(i=>'<option value="'+i.id+'" '+(i.id===historyFilter?'selected':'')+'>'+esc(i.name)+'</option>').join('')+'</select></label></div>'
      +'<div class="history-cards">'+shown.map((h,index)=>{
        const title = h.plan?.title || kinds[h.kind];
        const date = cap(dateFmt(h.date,{weekday:'short',day:'numeric',month:'long',year:'numeric'}));
        const expanded = historyFilter || (pendingHistoryDate ? pendingHistoryDate===h.date : index===0);
        const results = h.results.filter(r=>!historyFilter || r.id===historyFilter).map(r=>{
          const i=byId.get(r.id);
          return '<div class="history-row"><div><strong>'+esc(i.name)+'</strong><span class="dose">'+esc(i.load)+'</span></div>'
            +'<div class="history-value">'+esc(resultDose(r,i))+(r.sets?'<span class="dose">'+efforts[r.effort]+'</span>':'')+'</div></div>';
        }).join('');
        return '<details class="history-card" '+(expanded?'open':'')+'><summary class="routine-head" id="entry-'+h.date+'"><span><strong>'+esc(title)+'</strong>'
          +'<span class="dose">'+date+(h.plan?.number?' · Занятие '+h.plan.number+' из 8':'')+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
          +(h.fit || h.note ? '<div class="entry-feedback">'+(h.fit?'<strong>'+fits[h.fit]+'</strong>':'')+(h.note?'<p>'+esc(h.note)+'</p>':'')+'</div>':'')
          +results+'<button class="text-btn" type="button" data-open-date="'+h.date+'">План этого занятия '+icon('right')+'</button></details>';
      }).join('')+'</div>';
  }
  function lastResult(id,date) {
    return state.history.filter(h=>h.date<date).sort((a,b)=>b.date.localeCompare(a.date)).map(h=>({date:h.date,result:h.results.find(r=>r.id===id && r.sets>0)})).find(x=>x.result);
  }

  function beginRecording(plan) {
    if (!state || plan.date < state.start || state.history.some(h=>h.date===plan.date)) {
      go('today');
      show('Проверь дневник перед записью результата.');
      return;
    }
    if (route() !== 'today') window.history.replaceState(null, '', '#today');
    activeDay = plan.date;
    recording = plan;
    render(true);
  }

  function startWorkout(plan) {
    closePlanDemo();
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

    async function enableSound() {
      if (released) return false;
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      try {
        audio ??= new Context();
        if (audio.state !== 'running') await audio.resume();
        return !released && ring({kind:'work'});
      } catch { return false; }
    }

    function onVisibility() {
      if (!document.hidden && audio && audio.state !== 'running') audio.resume().catch(()=>{});
    }

    globalThis.RoundsPlayer.open(plan, {
      onRecord: state ? () => beginRecording(plan) : undefined,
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
    });
  }

  function recordPage() {
    const p = recording;
    const check = C.routines.find(r=>r.id===p.routine)?.check;
    return '<div class="page-head"><button type="button" class="text-btn" data-action="today">'+icon('left')+'К плану</button><h1 class="view-title">Результат занятия</h1><p class="subtle">'+pretty(activeDay)+' · '+kinds[p.kind]+'. Укажи фактическую нагрузку и выбери, как далось каждое выполненное упражнение. Чтобы пропустить упражнение, укажи 0 в первом поле.</p>'
      +(check?'<p class="plan-note"><strong>'+esc(p.title)+'.</strong> '+esc(check)+'</p>':'')
      +'</div><form id="result-form" class="panel log-panel">'+p.blocks.map(b=>{
      const i=byId.get(b.id), strength=i.group==='strength',last=lastResult(i.id,activeDay);
      const setsLabel = b.circuit ? 'Кругов' : i.group==='sport' ? 'Раундов' : 'Подходов';
      const unit = b.circuit ? 'Секунд за круг' : i.group==='sport' ? 'Секунд в раунде' : 'Секунд в подходе';
      const countsLabel = b.circuit ? 'Повторы по кругам' : 'Повторы по подходам'+(i.side?' на сторону':'');
      return '<fieldset class="result-row" data-id="'+i.id+'"><legend>'+esc(i.name)+'</legend><p class="subtle">'+esc(i.load)+' · В плане: '+esc(dose(i,b))+'</p>'+(last?'<p class="last-result">В прошлый раз, '+pretty(last.date)+': '+esc(resultDose(last.result,i))+', '+efforts[last.result.effort].toLowerCase()+'.</p>':'')+'<div class="form-grid"><label class="field">'+setsLabel+'<input type="number" inputmode="numeric" name="sets" min="0" max="20" required value="'+b.sets+'"></label><label class="field">'+(strength?countsLabel:unit)+(strength?'<input type="text" name="counts" required value="'+Array(b.sets).fill(b.reps).join(', ')+'" aria-describedby="hint-'+i.id+'">':'<input type="number" inputmode="numeric" name="work" min="1" max="1800" value="'+b.work+'" required>')+'</label><label class="field">Усилие<select name="effort" required><option value="">Как далось?</option>'+Object.entries(efforts).map(([v,n])=>'<option value="'+v+'">'+n+'</option>').join('')+'</select></label></div>'+(strength?'<p class="subtle input-hint" id="hint-'+i.id+'">Одно число для всех '+(b.circuit?'кругов':'подходов')+' или повторы через запятую.</p>':'')+'</fieldset>';
    }).join('')+'<fieldset class="options-list workout-fit"><legend>Как тебе занятие?</legend>'
      +'<p class="subtle" id="fit-hint">Можно пропустить. Если выберешь «Хочу легче», на следующем основном занятии будет по одному подходу или раунду.</p>'
      +'<div class="fit-choices">'+Object.entries({...fits,'':'Без оценки'}).map(([v,n])=>'<label><input type="radio" name="fit" value="'+v+'" '+(v?'':'checked')+' aria-describedby="fit-hint">'+n+'</label>').join('')+'</div>'
      +'<label class="field">Что помогло или мешало? <input type="text" name="note" maxlength="160" autocomplete="off" placeholder="Например, к концу терял равновесие"></label></fieldset>'
      +'<p class="form-error" id="result-error" role="alert"></p><div class="actions"><button class="button" type="submit">Сохранить результат '+icon('check')+'</button></div></form>';
  }
  function route() { const key=location.hash.slice(1); return key==='auto'?'settings':key==='month'?'routines':Object.hasOwn(views,key)?key:'today'; }
  function nav() {
    document.body.dataset.view = view;
    const html = Object.entries(views).filter(([v])=>v!=='settings').map(([v,[label,symbol]])=>'<button type="button" data-view="'+v+'" '+(v===view?'aria-current="page"':'')+'>'+icon(symbol)+'<span>'+label+'</span></button>').join('');
    for (const n of document.querySelectorAll('.primary-nav,.mobile-nav')) n.innerHTML=html;
    document.querySelector('meta[name=theme-color]').content = getComputedStyle(document.body).backgroundColor;
    const settings = document.querySelector('.settings-link');
    settings.innerHTML = icon('settings');
    settings.setAttribute('aria-current',view==='settings'?'page':'false');
    const link = document.querySelector('.program-link');
    const month = currentMonth(state);
    const week = month && activeDay<month.end && month.days.findLast(day=>day.date<=activeDay)?.week;
    link.hidden = view!=='today' || recording;
    link.innerHTML = icon('calendar')+(week?'Неделя '+week+' из 4':month?'Программа':'Комплексы')+icon('right');
    link.classList.toggle('month-progress',Boolean(month));
  }
  function render(focus=false) {
    closePlanDemo();
    view=route();
    if (recording && (!state || activeDay!==recording.date || state.history.some(h=>h.date===activeDay))) recording=false;
    nav();
    const warning=storageIssue?'<p role="alert" class="status-box">'+esc(storageIssue)+'</p>':'';
    main.innerHTML=warning+(view==='settings'?settingsPage():view==='routines'?routinesPage():view==='history'?historyPage():recording?recordPage():todayPage());
    document.title=(recording?'Результат занятия':views[view][0])+' · Раунды';
    if (focus) { main.focus({preventScroll:true}); window.scrollTo(0,0); }
    if (location.hash==='#month') {
      const month=main.querySelector('.month');
      month.open=true;
      month.querySelector('summary').focus({preventScroll:true});
      month.scrollIntoView({block:'start'});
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
    if (a==='copy-progress') { copyProgress(); return; }
    if ((a==='stop-month' && state?.month) || (a==='auto' && state)) {
      const {month,routine,...next}=state;
      if (a==='stop-month' && routine) next.routine=routine;
      else if (missingGroup(state.known)) {
        location.hash='auto';
        return;
      }
      if (save({...next,books:false})) { go('today'); show('План изменён. Записи в дневнике сохранены.'); }
    }
    else if ((a==='start' || a==='record') && state && activeDay===localToday()) {
      const plan=M.plan(state,activeDay);
      if (!plan.blocks.length || state.history.some(h=>h.date===activeDay)) return;
      if (plan.blocks.some(b=>!state.known.includes(b.id))) {
        const check=document.getElementById('day-familiar');
        if (!check?.checked) {
          check?.setCustomValidity('Подтверди, что тебе знакомы движения на сегодня.');
          check?.reportValidity();
          return;
        }
        const known=[...new Set([...state.known,...plan.blocks.map(b=>b.id)])];
        if (!save({...state,known})) return;
        check.closest('label').remove();
      }
      if (a==='start') startWorkout(plan);
      else beginRecording(plan);
    }
    else if (a==='history') { historyFilter='';pendingHistoryDate=activeDay;go('history'); }
    else if (Object.hasOwn(views,a)) go(a);
  });
  document.addEventListener('change',e=>{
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
    if (e.target.name==='effort') e.target.setCustomValidity('');
    if (e.target.id==='history-filter') {historyFilter=e.target.value;render();main.querySelector('#history-filter')?.focus();}
  });
  document.addEventListener('invalid',e=>{
    if(e.target.name==='effort' && !e.target.value) e.target.setCustomValidity('Выбери, как далось упражнение.');
  },true);
  document.addEventListener('input',e=>{
    if(e.target.name==='sets') {
      const row=e.target.closest('.result-row');
      if(!row) return;
      row.querySelectorAll('[name="counts"],[name="work"],[name="effort"]').forEach(el=>{el.disabled=e.target.value==='0';});
    }
  });
  function formError(id,message,field) {
    document.getElementById(id).textContent=message;
    if (field) field.focus();
  }
  document.addEventListener('submit',e=>{
    const form=e.target;
    if (form.id==='month-form') {
      e.preventDefault();
      if (!form.reportValidity() || currentMonth(state)) return;
      const s=state || {start:localToday(),known:[],history:[]};
      const month=scheduledDate(s);
      const known=[...new Set([...s.known,...M.monthIds()])];
      if (save({...s,month,known,books:true})) go('today');
      return;
    }
    if (form.matches('.routine-form')) {
      e.preventDefault();
      const routine=C.routines.find(r=>r.id===form.dataset.routine);
      if (!routine || !form.reportValidity()) return;
      const known=[...new Set([...(state?.known || []),...routine.slots.map(slot=>slot.id)])];
      if (save({...state,start:state?.start || localToday(),known,routine:routine.id,month:undefined,books:false,history:state?.history || []})) {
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
      const stop=auto || (active && M.monthIds().some(id=>state.known.includes(id) && !known.includes(id)));
      const group=missingGroup(known);
      if ((!active || stop) && group) {
        const errors={strength:'Выбери хотя бы одно знакомое силовое упражнение.',sport:'Выбери хотя бы один спортивный раунд без веса.',warmup:'Выбери знакомое движение для разминки.'};
        return formError('settings-error',errors[group],form.querySelector('[value="'+C.items.find(i=>i.group===group).id+'"]'));
      }
      const next={...state,start:state?.start || localToday(),known,history:state?.history || []};
      const current=C.routines.find(r=>r.id===next.routine);
      const lost=current && !current.slots.every(slot=>known.includes(slot.id));
      if (lost || auto) delete next.routine;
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
      if(item.group==='strength'){
        const parts=row.elements.counts.value.trim().split(/[,;\s]+/).map(Number);
        if(![1,sets].includes(parts.length) || !parts.every(n=>Number.isInteger(n) && n>=1 && n<=200)) return formError('result-error','Для «'+item.name+'» введи одно число от 1 до 200 или столько чисел, сколько указано в первом поле.',row.elements.counts);
        const perSet=parts.length===1?Array(sets).fill(parts[0]):parts;
        results.push({id,sets,reps:Math.min(...perSet),perSet,effort});
      }else{
        const work=Number(row.elements.work.value);
        if(!Number.isInteger(work)||work<1||work>1800) return formError('result-error','Укажи время работы в секундах от 1 до 1800.',row.elements.work);
        results.push({id,sets,reps:0,work,effort});
      }
    }
    if(!results.some(r=>r.sets)) return formError('result-error','Запиши хотя бы один выполненный подход.',form.querySelector('[name="sets"]'));
    if(p.kind==='strength' && !results.some(r=>r.sets && byId.get(r.id).group==='strength')) return formError('result-error','Чтобы отметить силовую тренировку, запиши хотя бы один силовой подход.',form.querySelector('.result-row[data-id="'+p.blocks.find(b=>byId.get(b.id).group==='strength').id+'"] [name="sets"]'));
    const fit=form.elements.fit.value || undefined, note=form.elements.note.value.trim() || undefined;
    const updated={...state,history:[...state.history,{date:activeDay,kind:p.kind,plan:p,results,fit,note}]};
    // Another tab can start the month while a previous workout is still running.
    if (p.month!==state.month && p.date<=state.month && state.month<p.nextStrength) updated.month=p.nextStrength;
    if(save(updated)){
      historyFilter='';go('history'); show(p.month?'Результат сохранён.':'Результат сохранён. Следующий план его учтёт.');
    }
  });
  window.addEventListener('hashchange',()=>{recording=false;render(true);});
  window.addEventListener('storage',e=>{ if(e.key===dbKey || e.key===null) {read(); render(); show('Дневник обновлён в другой вкладке.');} });
  let renderDate=localToday();
  function resume() {
    if (document.hidden || recording || document.querySelector('.workout-player[open]')) return;
    const now=localToday();
    const standalone=navigator.standalone || matchMedia('(display-mode: standalone)').matches;
    if ([...main.querySelectorAll('form input[type=checkbox]')].some(input=>input.checked!==input.defaultChecked)) return;
    if (now===renderDate && (!standalone || (view==='today' && activeDay===now))) return;
    renderDate=activeDay=now;
    read();
    if (view!=='today') window.history.replaceState(null,'','#today');
    render(true);
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{ if(e.persisted) resume(); });
  read();render();
})();
