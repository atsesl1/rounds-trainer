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
  const labels = {strength:'Силовой блок',sport:'Спортивный раунд',warmup:'Разминка'};
  const efforts = {easy:'Легко',right:'В самый раз',hard:'Тяжело'};
  const views = {today:['Сегодня','calendar'],routines:['Комплексы','layers'],history:['История','history'],settings:['Настройки','settings']};
  const paths = {
    calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',
    history:'<path d="M3 11a9 9 0 1 1 2.4 7m-2.6-12v5h5m5-4v5l3 2"/>',
    settings:'<path d="M3 6h7m5 0h6M3 17h3m5 0h10"/><circle cx="12.5" cy="6" r="2.5"/><circle cx="8.5" cy="17" r="2.5"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    layers:'<path d="m3 8 9-5 9 5-9 5-9-5Zm0 5 9 5 9-5m-18 5 9 5 9-5"/>',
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
      if (rawState===null) { state = null; storageIssue = ''; return; }
      const saved = JSON.parse(rawState);
      if (!saved || !validKey(saved.start) || !Array.isArray(saved.known) || saved.known.length>byId.size ||
          (saved.month!==undefined && (!validKey(saved.month) || saved.month<saved.start)) ||
          !saved.known.every(id=>byId.has(id)) || !Array.isArray(saved.history) ||
          !saved.history.every(h=>validSession(h) && h.date>=saved.start) ||
          new Set(saved.history.map(h=>h.date)).size!==saved.history.length) throw Error();
      state = saved; storageIssue = '';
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
  function example() {
    const ids = ['march','goblet-squat','deadlift','row','lateral-raise','boxer-step'].filter(id=>byId.has(id));
    return {start:localToday(),known:ids,history:[]};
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
  function closePlanDemo() {
    if (!planDemo) return;
    const {button, host, clip} = planDemo;
    clip.close();
    host.hidden = true;
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-label','Показать технику · '+byId.get(button.dataset.demo).name);
    planDemo = null;
  }
  function togglePlanDemo(button) {
    const closing = planDemo?.button === button;
    closePlanDemo();
    if (closing) return;
    const card = button.closest('.exercise-card, .option-row');
    const details = card.querySelector('details.block');
    if (details) details.open = false;
    const item = byId.get(button.dataset.demo), host = card.querySelector('.plan-technique');
    const clip = RoundsTechnique.create(host, item);
    host.hidden = false;
    planDemo = {button, host, clip};
    button.setAttribute('aria-expanded','true');
    button.setAttribute('aria-label','Скрыть технику · '+item.name);
    clip.play();
    // Reveal the expanded clip above the fixed phone navigation, even from the last visible row.
    const nav = document.querySelector('.mobile-nav').getBoundingClientRect();
    const bottom = (nav.height ? nav.top : innerHeight) - 8;
    const overflow = host.getBoundingClientRect().bottom - bottom;
    if (overflow > 0) window.scrollBy(0, Math.min(overflow, Math.max(0, card.getBoundingClientRect().top - 8)));
  }
  function blockHtml(b,index,date) {
    const item = byId.get(b.id);
    if (!item) return '';
    const prev = state && lastResult(item.id,date);
    const previous = prev ? '<p><strong>В прошлый раз, '+pretty(prev.date)+'.</strong> '+esc(resultDose(prev.result,item))+' · '+efforts[prev.result.effort]+'.</p>' : '';
    const source = item.refs ? references(item.refs) : '<a href="'+esc(item.demo)+'" target="_blank" rel="noopener noreferrer">Источник с демонстрацией<span class="sr-only"> в новой вкладке</span></a>';
    const label = b.relax ? 'Расслабление' : labels[item.group];
    return '<div class="exercise-card">'+previewButton(item)+'<details class="block"><summary class="block-row"><span class="block-main">'
      + '<span class="small-label">'+String(index+1).padStart(2,'0')+' · '+label+'</span><span class="block-title">'+esc(item.name)+'</span>'
      + '<span class="dose">'+esc(dose(item,b))+' · '+esc(item.load)+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
      + '<div class="block-body"><p>'+esc(item.tip)+'</p><p><strong>Зачем в плане.</strong> '+esc(item.why)+'</p>'+previous
      + (b.reason?'<p>'+esc(b.reason)+'</p>':'')+(b.limit&&typeof b.limit==='string'?'<p>'+esc(b.limit)+'</p>':'')
      + (b.rest&&b.sets>1?'<p>Отдых между '+(item.group==='sport'?'раундами':'подходами')+' — '+length(b.rest)+'.</p>':'')
      + source+'</div></details><div class="plan-technique" hidden></div></div>';
  }
  function exerciseList(p) {
    const items = p.blocks.map((block, index) => {
      let note = '';
      if (block.circuit && !p.blocks[index - 1]?.circuit) {
        note = '<p class="plan-note">'+(block.sets === 1
          ? 'Сегодня один круг. Пройди упражнения ниже по одному разу.'
          : 'Два круга. Пройди упражнения ниже по одному разу, затем повтори их в том же порядке.')+'</p>';
      }
      return note+blockHtml(block, index, p.date);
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
  function monthCard(s, active, date) {
    const ids = M.monthIds();
    const missing = ids.filter(id=>!s.known.includes(id));
    const preview = active ? s : {...s, known:ids, month:date};
    const forecast = active || M.monthSchedule(preview);
    const now = localToday();
    const resume = C.routines.find(r=>r.id===s.routine)?.name;
    const title = active ? 'Программа на месяц' : 'Бокс и гири на месяц';
    const status = active ? 'Записано '+active.done+' из 8 основных занятий' : '4 недели · 8 основных и 4 лёгких занятия';
    const dates = pretty(forecast.days[0].date)+' — '+pretty(M.addDays(forecast.end,-1));
    function row(day, light) {
      const key = light ? day.light : day.date;
      const name = light ? 'Шаг и равновесие' : C.routines.find(r=>r.id===day.id).name;
      const logged = day.done && (!light || s.history.some(h=>h.date===key && h.plan?.month===s.month));
      const label = logged ? 'Записано' : key===now ? 'Сегодня' : key<now ? 'Пропущено' : '';
      const kind = (light ? 'Лёгкое' : '№ '+day.number)+' · '+M.plan(preview,key,now).minutes+' мин';
      const content = '<span class="month-date">'+esc(dateFmt(key,{day:'numeric',month:'short'}))+'</span>'
        +'<span><strong>'+esc(name)+'</strong><span class="dose">'+kind+(label?' · '+label:'')+'</span></span>';
      if (!active) return '<div class="month-row">'+content+'</div>';
      return '<button type="button" class="month-row '+(light?'month-light':'month-day')+'" data-open-date="'+key+'">'+content+icon('right')+'</button>';
    }
    const weeks = C.month.map((week,i)=>{
      const lessons = forecast.days.filter(day=>day.week===i+1).map(day=>row(day,false)+(day.light?row(day,true):'')).join('');
      return '<section class="month-week"><h3>Неделя '+(i+1)+' · '+esc(week.focus)+'</h3>'+lessons+'</section>';
    }).join('');
    const confirm = missing.length ? '<details class="sources"><summary>Проверить движения ('+missing.length+') '+icon('down')+'</summary>'
      +missing.map(id=>'<div class="option-row"><span>'+esc(byId.get(id).name)+'</span>'+previewButton(byId.get(id))+'<div class="plan-technique" hidden></div></div>').join('')+'</details>'
      +'<label class="choice routine-confirm"><input type="checkbox" name="familiar" required><span>Мне знакомы эти движения, включая присед с двумя гирями по 12 кг. Добавить их в мой список.</span></label>' : '';
    const form = '<form id="month-form">'+confirm+'<button type="submit" class="button">Начать программу '+icon('arrow')+'</button></form>';
    return '<details class="month" '+(active?'open':'')+'><summary class="routine-head"><span><strong>'+title+'</strong><span class="routine-focus">'+status+'</span><span class="dose">'+dates+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
      +'<div class="month-body"><p>Между занятиями есть дни отдыха. Пропуск основного занятия сдвигает расписание. Время тренировок уточняется по дневнику.</p>'
      +(active?'':form)
      +'<details class="sources"><summary>Как меняется нагрузка '+icon('down')+'</summary>'
      +'<p>Записывай повторы, время и усилие. Если оба круга на первой неделе выполнены без отметок «Тяжело», на третьей добавим по одному повтору к лёгким упражнениям в пределах диапазона. После переноса прибавку пропустим.</p>'
      +'<p>На лёгком занятии приставной шаг растёт с 30 до 45 и затем до 60 секунд за раунд, если в прошлый раз всё выполнено и шаг дался легко. После тяжёлой или неполной тренировки уменьшим нагрузку. Четвёртая неделя облегчённая.</p>'
      +'<p>Расписание и правила прибавки адаптированы для дома. Из пособий взяты принципы планирования и самоконтроля.</p>'+references(C.monthRefs)+'</details>'
      +weeks+'<p class="subtle">После программы вернётся '+(resume?'комплекс «'+esc(resume)+'»':'чередование тренировок А и Б')+'. Записи останутся в дневнике.</p>'
      +(active?'<button class="text-btn" type="button" data-action="stop-month">Выйти из программы</button>':'')+'</div></details>';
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
      const confirm=missing.length?'<label class="choice routine-confirm"><input type="checkbox" name="familiar" required><span>Мне знакомы эти движения, их можно добавить в план: '+esc(missing.join(', ').toLocaleLowerCase('ru-RU'))+'.</span></label>':'';
      const focus = r.focus ? '<span class="routine-focus">'+esc(r.focus)+'</span>' : '';
      const circuit = p.blocks.find(b=>b.circuit);
      const format = circuit ? (circuit.sets===1 ? '1 круг' : '2 круга') : roundCount(p);
      return '<details class="routine"><summary class="routine-head"><span><strong>'+esc(r.name)+'</strong>'+focus
        + '<span class="dose">'+length(p.seconds)+' · '+format+(chosen?' · Выбран':'')+'</span></span><span class="chev">'+icon('down')+'</span></summary>'
        + '<div class="routine-body">'+routineMethod(r)+'<h3 class="routine-subtitle">Порядок упражнений</h3>'+exerciseList(p)
        + (chosen?'':'<form class="routine-form" data-routine="'+esc(r.id)+'">'+confirm+'<button class="button" type="submit">'+(active?'Выбрать вместо программы':'Выбрать комплекс')+' '+icon('check')+'</button></form>')+'</div></details>';
    }
    const group = (title, routines) => '<section class="routine-group"><h2>'+title+'</h2><div class="routine-list">'+routines.map(routineCard).join('')+'</div></section>';
    return '<div class="page-head"><h1 class="view-title">Комплексы</h1><p class="subtle">Выбери программу на месяц или один комплекс для силовых дней.</p>'
      +(!active && s.month?'<p class="subtle">Месяц завершён. Ты записал все восемь основных занятий.</p>':'')
      + (selected?'<p class="subtle">Ближайшее занятие с комплексом «'+esc(selected.name)+'» — '+pretty(date)+'.</p>':'')+'</div>'
      + monthCard(s, active, date)
      + group('По пособиям о боксе и гирях', C.routines.filter(r=>r.refs))
      + group('Другие комплексы', C.routines.filter(r=>!r.refs))
      + (selected?'<button class="text-btn" type="button" data-action="auto">Вернуться к чередованию тренировок А и Б '+icon('right')+'</button>':'');
  }
  function weekPanel(s) {
    const week = M.week(s,activeDay);
    const first = week[0].date, last = week[6].date, now=localToday();
    const range = dateFmt(first,{day:'numeric',month:first.slice(0,7)===last.slice(0,7)?undefined:'short'})+'–'+pretty(last);
    return '<section class="week-panel" aria-label="Расписание на неделю"><div class="section-line"><h2>Твоя неделя</h2><div class="week-controls"><button class="icon-button" type="button" aria-label="Предыдущая неделя" data-shift="-7" '+(first<=s.start?'disabled':'')+'>'+icon('left')+'</button><span>'+range+'</span><button class="icon-button" type="button" aria-label="Следующая неделя" data-shift="7">'+icon('right')+'</button></div></div><div class="week-grid">'+week.map(p=>{
      const before=p.date<s.start,done=s.history.some(h=>h.date===p.date), missed=p.missed || (!before && p.date<now && !done && p.kind==='strength');
      const label=before?'До старта':done?'Записано':missed?'Пропуск':kinds[p.kind];
      const short=before?'':done?'Готово':missed?'Пропуск':({strength:'Сила',light:'Легко',rest:'Отдых'})[p.kind];
      return '<button class="day" type="button" data-day="'+p.date+'" data-kind="'+(before?'before':p.kind)+'" aria-pressed="'+(p.date===activeDay)+'" aria-label="'+esc(pretty(p.date)+', '+label+(p.date===now?', сегодня':''))+'" '+(before?'disabled':'')+'><span class="dow">'+dateFmt(p.date,{weekday:'short'})+'</span><span class="day-num">'+Number(p.date.slice(-2))+'</span><span class="day-kind"><i class="day-dot"></i><span>'+label+'</span><span class="day-short">'+short+'</span></span></button>';
    }).join('')+'</div></section>';
  }
  function todayPage() {
    const s = state || example(), now = localToday(), p = M.plan(s,activeDay);
    const logged = s.history.find(h=>h.date===activeDay);
    const title = p.routine || p.month ? p.title : {strength:'Силовая тренировка',light:'Лёгкие раунды',rest:'День отдыха'}[p.kind];
    const action = !state ? ['settings','Выбрать свои упражнения'] : logged ? ['history','Посмотреть запись'] : activeDay===now && p.kind!=='rest' ? ['record','Записать результат'] : ['today','К плану на сегодня'];
    const actionVisible = action[0]!=='today' || now!==activeDay;
    const canStart = activeDay===now && !logged && p.blocks.length>0;
    let buttons = actionVisible ? '<button type="button" class="cta" data-action="'+action[0]+'">'+action[1]+' '+icon('arrow')+'</button>' : '';
    if (canStart) {
      RoundsPlayer.prime(p);
      buttons = '<div class="workout-actions"><button type="button" class="cta" data-action="start">'+icon('play')+'Начать тренировку</button>'+
        '<button type="button" class="text-btn" data-action="'+action[0]+'">'+action[1]+'</button></div>';
    }
    const selectedLoads = p.blocks.map(b=>byId.get(b.id)?.load || '').join(' ');
    const weights = [selectedLoads.includes('гир')?'гири':'',selectedLoads.includes('гантел')?'гантели':''].filter(Boolean);
    const strengthDesc = weights.length ? cap(weights.join(' и '))+' · спортивные раунды' : 'Работа с весом тела и спортивные раунды';
    const focus = C.routines.find(r=>r.id===p.routine)?.focus;
    const desc = p.routine ? esc(focus || roundCount(p)+' без веса и силовые упражнения') : p.kind==='strength'?strengthDesc:p.kind==='light'?'Координация и передвижения без веса':'Время для восстановления';
    const meta = p.kind==='rest'?'Следующая силовая — '+pretty(p.nextStrength):'<span>'+icon('clock')+' '+p.minutes+' мин</span><span>'+icon('layers')+' '+p.blocks.length+' '+plural(p.blocks.length,'упражнение','упражнения','упражнений')+'</span>';
    const note = p.month && p.blocks.length ? '<p class="plan-note">'+esc(p.why)+'</p>' : '';
    const workout = p.blocks.length?note+exerciseList(p)+'<p class="subtle transition-note">Время включает отдых. На переход между упражнениями отведено '+length(p.transition)+'.</p>':'<p class="status-box">Сегодня можно отдохнуть. Следующая силовая — '+pretty(p.nextStrength)+'.</p>';
    const month = currentMonth(s);
    const number = p.month===s.month && p.number;
    const progress = month ? '<a class="month-progress" href="#routines"><span>'+(number?'Неделя '+Math.ceil(number/2)+' · Занятие '+number+' из 8':'Программа на месяц · '+month.done+' из 8')+'</span><span>Расписание '+icon('right')+'</span></a>' : '';
    return '<div class="dateline">'+icon('calendar')+cap(dateFmt(activeDay,{weekday:'long',day:'numeric',month:'long',year:'numeric'}))+'</div><section class="hero"><img class="hero-photo" src="kettlebells.jpg" alt="" fetchpriority="high"><div class="hero-copy"><span class="eyebrow">'+(!state?'Пример занятия':logged?'Занятие записано':activeDay===now?'План на сегодня':'План на '+pretty(activeDay))+'</span><h1>'+esc(title)+'</h1><p class="hero-desc">'+desc+'</p><div class="hero-info">'+meta+'</div>'+buttons+'</div></section>'+progress+weekPanel(s)+'<div class="content-grid"><section class="workout"><div class="section-line"><h2>'+(p.kind==='rest'?'Восстановление':'План занятия')+'</h2>'+(!logged && !month?'<a class="text-btn" href="#routines">Выбрать комплекс '+icon('right')+'</a>':'')+'</div>'+workout+'</section>'+methodCard(p)+'</div>';
  }
  function settingsPage() {
    const known = new Set(state?.known || ['march']);
    const routine = C.routines.find(r=>r.id===state?.routine);
    const groups = [['strength','Силовые упражнения'],['sport','Спортивные раунды без веса'],['warmup','Разминка']];
    return '<div class="page-head"><h1 class="view-title">'+(state?'Настройки':'Твои упражнения')+'</h1><p class="subtle">Отметь знакомые движения: хотя бы одно для разминки, одно силовое и один спортивный раунд.</p>'+(currentMonth(state)?'<p class="subtle">Если убрать движение из программы на месяц, программа остановится. Записи останутся в дневнике.</p>':routine?'<p class="subtle">Если убрать движение из комплекса «'+esc(routine.name)+'», в силовые дни вернётся чередование тренировок А и Б.</p>':'')+'</div><div class="content-grid"><form id="settings-form" class="panel">'+groups.map(([group,title])=>'<fieldset class="options-list"><legend>'+title+'</legend>'+C.items.filter(i=>i.group===group).map(i=>'<div class="option-row"><label class="option-pick"><input type="checkbox" name="known" value="'+i.id+'" '+(known.has(i.id)?'checked':'')+'><span><strong>'+esc(i.name)+'</strong><span class="dose">'+esc(i.load)+'</span></span></label>'+previewButton(i)+'<div class="plan-technique" hidden></div></div>').join('')+'</fieldset>').join('')+'<p class="form-error" id="settings-error" role="alert"></p><div class="actions"><button class="button" type="submit">'+(state?'Сохранить выбор':'Составить мой план')+' '+icon('arrow')+'</button></div></form><aside class="method-card"><span class="method-icon">'+icon('weight')+'</span><h2>Твой инвентарь</h2><p>Две гири по 12 кг<br>Две гантели по 2 кг</p><p>Занятие занимает до 30 минут вместе с разминкой и перерывами. На старте в неделе две силовые тренировки.</p><p class="subtle">Выбор и дневник хранятся в этом браузере.</p></aside></div>';
  }
  function resultDose(r,item) {
    if (!r.sets) return 'Пропущено';
    if (item.group!=='strength') return dose(item,r);
    const counts = r.perSet || Array(r.sets).fill(r.reps);
    return (counts.every(n=>n===counts[0])?r.sets+' × '+counts[0]:counts.join(' / '))+' повт.'+(item.side?' на сторону':'');
  }
  function nextMonthWorkout() {
    const month = currentMonth(state);
    if (!month) return '';
    const now = localToday();
    const date = month.days.flatMap(d=>[d.date,d.light]).find(d=>d && d>=now && !state.history.some(h=>h.date===d));
    if (!date) return '<p class="plan-note">Все основные занятия записаны. <a href="#routines">Посмотреть программу</a></p>';
    const next = M.plan(state,date);
    return '<aside class="plan-note"><strong>Дальше · '+pretty(date)+'</strong>'
      +'<p>'+esc(next.title)+' · '+length(next.seconds)+'</p><p>'+esc(next.why)+'</p>'
      +'<button type="button" class="text-btn" data-open-date="'+date+'">Открыть план '+icon('right')+'</button></aside>';
  }
  function historyPage() {
    const history = (state?.history || []).slice().sort((a,b)=>b.date.localeCompare(a.date));
    const head = '<div class="page-head"><h1 class="view-title">История тренировок</h1><p class="subtle">Сравни подходы и повторы с тем же весом и при похожем усилии.</p></div>';
    if (!history.length) return head+'<div class="panel empty-state"><span class="method-icon">'+icon('history')+'</span><h2>Первая запись ещё впереди</h2><p>После занятия открой сегодняшний план и нажми «Записать результат».</p><button class="button" type="button" data-action="today">К плану на сегодня '+icon('arrow')+'</button></div>';
    const used = new Set(history.flatMap(h=>h.results.map(r=>r.id)));
    if (!used.has(historyFilter)) historyFilter='';
    const shown = history.filter(h=>!historyFilter || h.results.some(r=>r.id===historyFilter));
    return head+nextMonthWorkout()+'<div class="history-tools"><label class="field">Упражнение<select id="history-filter"><option value="">Все упражнения</option>'+C.items.filter(i=>used.has(i.id)).map(i=>'<option value="'+i.id+'" '+(i.id===historyFilter?'selected':'')+'>'+esc(i.name)+'</option>').join('')+'</select></label></div><div class="history-cards">'+shown.map(h=>'<article class="history-card" id="entry-'+h.date+'" tabindex="-1"><div class="section-line"><h2>'+cap(dateFmt(h.date,{weekday:'short',day:'numeric',month:'long',year:'numeric'}))+'</h2><span class="tag">'+kinds[h.kind]+'</span></div>'
      +(h.plan?.routine || h.plan?.month?'<p class="subtle">'+esc(h.plan.title)+(h.plan.number?' · Занятие '+h.plan.number+' из 8':'')+'</p>':'')
      +h.results.filter(r=>!historyFilter || r.id===historyFilter).map(r=>{const i=byId.get(r.id);return '<div class="history-row"><div><strong>'+esc(i.name)+'</strong><span class="dose">'+esc(i.load)+'</span></div><div class="history-value">'+esc(resultDose(r,i))+(r.sets?'<span class="dose">'+efforts[r.effort]+'</span>':'')+'</div></div>';}).join('')+'<button class="text-btn" type="button" data-open-date="'+h.date+'">План этого занятия '+icon('right')+'</button></article>').join('')+'</div>';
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

  function startWorkout() {
    closePlanDemo();
    const plan = M.plan(state || example(), activeDay);
    if (!plan.blocks.length || state?.history.some(h=>h.date===plan.date)) return;
    let audio, screenLock, running = false, released = false, lockRequest = 0;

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

    async function updateScreenLock() {
      const request = ++lockRequest;
      try {
        if (!running || document.hidden) {
          const previous = screenLock;
          screenLock = null;
          await previous?.release();
        } else if (navigator.wakeLock && (!screenLock || screenLock.released)) {
          const lock = await navigator.wakeLock.request('screen');
          if (request === lockRequest) screenLock = lock;
          else await lock.release();
        }
      } catch { /* The phone may reserve screen control for power saving. */ }
    }
    function onVisibility() {
      updateScreenLock();
      if (running && !document.hidden && audio && audio.state !== 'running') audio.resume().catch(()=>{});
    }

    globalThis.RoundsPlayer.open(plan, {
      onRecord: state ? () => beginRecording(plan) : undefined,
      onGesture: enableSound,
      onPhase: ring,
      onActive(active) {
        running = active;
        if (active) document.addEventListener('visibilitychange', onVisibility);
        else document.removeEventListener('visibilitychange', onVisibility);
        updateScreenLock();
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
    }).join('')+'<p class="form-error" id="result-error" role="alert"></p><div class="actions"><button class="button" type="submit">Сохранить результат '+icon('check')+'</button></div></form>';
  }
  function route() { const key=location.hash.slice(1); return Object.hasOwn(views,key)?key:'today'; }
  function nav() {
    const html = Object.entries(views).map(([v,[label,symbol]])=>'<button type="button" data-view="'+v+'" '+(v===view?'aria-current="page"':'')+'>'+icon(symbol)+'<span>'+label+'</span></button>').join('');
    for (const n of document.querySelectorAll('.primary-nav,.mobile-nav')) n.innerHTML=html;
  }
  function render(focus=false) {
    closePlanDemo();
    view=route(); nav();
    if (recording && (!state || activeDay!==recording.date || state.history.some(h=>h.date===activeDay))) recording=false;
    const warning=storageIssue?'<p role="alert" class="status-box">'+esc(storageIssue)+'</p>':'';
    main.innerHTML=warning+(view==='settings'?settingsPage():view==='routines'?routinesPage():view==='history'?historyPage():recording?recordPage():todayPage());
    document.title=(recording?'Результат занятия':views[view][0])+' · Раунды';
    if (focus) { main.focus({preventScroll:true}); window.scrollTo(0,0); }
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
    if(e.target.closest('.brand')) { e.preventDefault();go('today');return; }
    const button=e.target.closest('button');
    if (planDemo && e.target.closest('summary')) closePlanDemo();
    if (!button || button.disabled) return;
    if (button.dataset.demo) { togglePlanDemo(button); return; }
    if(button.dataset.view) { go(button.dataset.view); return; }
    if(button.dataset.openDate) { activeDay=button.dataset.openDate; recording=false; location.hash='today'; return; }
    if(button.dataset.day || button.dataset.shift) {
      const current=window.scrollY;
      activeDay=button.dataset.day || M.addDays(activeDay,Number(button.dataset.shift));
      if(activeDay<(state?.start || localToday())) activeDay=state?.start || localToday();
      render();
      const selector=button.dataset.shift?'[data-shift="'+button.dataset.shift+'"]':'[data-day="'+activeDay+'"]';
      const target=main.querySelector(selector);
      if (target&&!target.disabled) target.focus({preventScroll:true});
      window.scrollTo(0,current); return;
    }
    const a=button.dataset.action;
    if (a==='stop-month' && state?.month) {
      const {month,...next}=state;
      if (save(next)) { go('routines'); show('Программа остановлена. Записи в дневнике сохранены.'); }
    }
    else if (a==='auto' && state) {
      const {routine,...next}=state;
      if (save(next)) { go('today'); show('В силовые дни снова чередуются тренировки А и Б.'); }
    }
    else if (a==='start' && activeDay===localToday()) startWorkout();
    else if (a==='record' && state && activeDay===localToday()) beginRecording(M.plan(state,activeDay));
    else if (a==='history') { historyFilter='';pendingHistoryDate=activeDay;go('history'); }
    else if (Object.hasOwn(views,a)) go(a);
  });
  document.addEventListener('change',e=>{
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
      if (save({...s,month,known})) {
        activeDay=month;
        location.hash='today';
      }
      return;
    }
    if (form.matches('.routine-form')) {
      e.preventDefault();
      const routine=C.routines.find(r=>r.id===form.dataset.routine);
      if (!routine || !form.reportValidity()) return;
      const known=[...new Set([...(state?.known || []),...routine.slots.map(slot=>slot.id)])];
      if (save({...state,start:state?.start || localToday(),known,routine:routine.id,month:undefined,history:state?.history || []})) {
        go('today'); show('Комплекс «'+routine.name+'» в плане на '+pretty(scheduledDate(state))+'.');
      }
      return;
    }
    if (form.id!=='settings-form' && form.id!=='result-form') return;
    e.preventDefault();
    if(form.id==='settings-form') {
      const known=new FormData(form).getAll('known').filter(id=>byId.has(id));
      for(const [group,error] of [['strength','Выбери хотя бы одно знакомое силовое упражнение.'],['sport','Выбери хотя бы один спортивный раунд без веса.'],['warmup','Выбери знакомое движение для разминки.']]) {
        if(!known.some(id=>byId.get(id).group===group)) { formError('settings-error',error,form.querySelector('[value="'+C.items.find(i=>i.group===group).id+'"]'));return; }
      }
      const next={...state,start:state?.start || localToday(),known,history:state?.history || []};
      const current=C.routines.find(r=>r.id===next.routine);
      const lost=current && !current.slots.every(slot=>known.includes(slot.id));
      if (lost) delete next.routine;
      const stop=currentMonth(state) && M.monthIds().some(id=>!known.includes(id));
      if (stop) delete next.month;
      if(save(next)) {
        go('today'); show(stop?'Одно из движений убрано. Программа остановлена, дневник сохранён.':lost && !next.month?'Выбор сохранён. В силовые дни снова чередуются тренировки А и Б.':'План составлен по твоему выбору.');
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
    const updated={...state,history:[...state.history,{date:activeDay,kind:p.kind,plan:p,results}]};
    // Another tab can start the month while a previous workout is still running.
    if (p.month!==state.month && p.date<=state.month && state.month<p.nextStrength) updated.month=p.nextStrength;
    if(save(updated)){
      historyFilter='';go('history'); show(p.month?'Результат сохранён.':'Результат сохранён. Следующий план его учтёт.');
    }
  });
  window.addEventListener('hashchange',()=>{recording=false;render(true);});
  window.addEventListener('storage',e=>{ if(e.key===dbKey || e.key===null) {read(); render(); show('Дневник обновлён в другой вкладке.');} });
  let renderDate=localToday();
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden && renderDate!==localToday()){renderDate=localToday();if(!recording){activeDay=renderDate;render();}}
  });
  read();render();
})();
