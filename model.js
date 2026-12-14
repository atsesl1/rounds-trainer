(() => {
  'use strict';

  const dayMs = 86400000;
  const limitSeconds = 30 * 60;
  const transition = 30;

  function todayKey(date = new Date()) {
    const pad = n => String(n).padStart(2, '0');
    return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
  }

  // Calendar arithmetic is independent of the length of local DST days.
  const ordinal = key => Date.parse(key + 'T00:00:00Z') / dayMs;
  const keyOf = n => new Date(n * dayMs).toISOString().slice(0, 10);
  const addDays = (key, n) => keyOf(ordinal(key) + n);

  function routine(state, date, asOf, history) {
    const day = ordinal(date);
    let due = ordinal(state.start);
    let done = 0;
    let last = null;
    const record = n => {
      last = n;
      done++;
      due = n + (done % 2 ? 3 : 4);
    };
    const actual = new Map(history.map(entry => [ordinal(entry.date), entry.kind]));
    const forecast = Math.max(ordinal(asOf), due);
    for (const [n, kind] of actual) {
      if (n >= forecast || n >= day) break;
      if (n >= ordinal(state.start) && kind === 'strength') record(n);
    }
    // Future previews assume completion, but missed past sessions never count.
    for (let n = forecast; n < day; n++) {
      const saved = actual.get(n);
      if (saved === 'strength' || (!saved && n >= due)) record(n);
    }
    if (day < ordinal(state.start)) return {kind: 'rest', next: state.start, done};
    if (day >= due) {
      return {kind: 'strength', next: keyOf(day + (done % 2 ? 4 : 3)), done, moved: day > due};
    }
    const fromLast = day - last;
    const light = fromLast === 1 || (fromLast === 2 && due - last === 4);
    return {kind: light ? 'light' : 'rest', next: keyOf(due), done};
  }

  function strengthDose(item, history) {
    // An earlier streak must not unlock extra reps or a heavier variant after a reset.
    const reset = history.findLast(h=>h.fit==='lighter')?.date;
    let reps = item.min;
    let sets = item.sets;
    let easy = 0;
    let atLimit = false;
    let reason = 'Начни с нижней границы диапазона. По результату подберём объём на следующий раз.';
    for (const session of history) {
      if (session.kind !== 'strength') continue;
      const target = session.plan?.blocks?.find(block => block.id === item.id);
      const result = session.results?.find(row => row.id === item.id);
      if (!result && !target) continue;
      // Station visits and fixed minute intervals have a different recovery pattern.
      if (target && (!!target.circuit !== !!item.circuit || !!target.window !== !!item.window)) continue;
      if (session.plan?.reduced && result?.effort !== 'hard') {
        // A planned taper alone is not a new baseline. A missed recovery set is.
        if (target && !metTarget(result,target)) {
          sets = 1;
          reps = item.min;
          easy = 0;
          atLimit = false;
          reason = 'В прошлый раз облегчённое задание осталось незавершённым. Пока без прибавки.';
        } else if (reset && session.date > reset) {
          reason = 'После облегчённого занятия возвращаемся к прежнему объёму без прибавки.';
        }
        continue;
      }
      const goal = Math.max(item.min, Math.min(item.max, target?.reps ?? reps));
      const targetSets = target?.sets ?? sets;
      if (!item.circuit) sets = Math.min(item.sets, targetSets);
      const full = result && result.sets >= targetSets && result.reps >= goal;
      reps = goal;
      if (result?.effort === 'hard') {
        reps = Math.max(item.min, Math.min(goal, result.reps || goal) - 1);
        easy = 0;
        atLimit = false;
        if (reps < goal) reason = 'В прошлый раз было тяжело. Сегодня повторений меньше.';
        else if (item.circuit) reason = 'Оставь минимальное число повторов и пройди один круг.';
        else if (sets > 1) {
          sets--;
          reason = 'На минимуме повторений было тяжело. Сегодня на один подход меньше.';
        } else reason = 'Это минимальный объём. Можно пропустить упражнение.';
      } else if (item.circuit && (targetSets === 1 || item.sets === 1)) {
        // Change just the lap count. A recovery lap does not earn extra reps.
        easy = 0;
        atLimit = false;
        reason = 'Сохрани число повторов за круг. Для прибавки нужны два лёгких занятия по два круга.';
      } else if (result?.effort === 'easy' && full && (!reset || session.date > reset)) {
        easy++;
        if (easy >= 2) {
          atLimit = goal >= item.max && sets >= item.sets;
          reps = Math.min(item.max, goal + 1);
          easy = 0;
          if (goal >= item.max && sets < item.sets) {
            sets++;
            reason = 'Две лёгкие тренировки подряд. Возвращаем один подход к обычному объёму.';
          } else reason = atLimit ? 'Две лёгкие тренировки на верхней границе диапазона.'
            : 'Дважды весь объём дался легко. Добавлено одно повторение на подход.';
        } else {
          reason = 'Весь объём дался легко. Повтори его ещё раз перед прибавкой.';
        }
      } else {
        easy = 0;
        atLimit = false;
        reason = full ? 'Прошлая нагрузка подошла. Сохрани число повторений.'
          : 'Повтори тот же объём. Для прибавки нужны два полностью выполненных лёгких занятия.';
      }
    }
    return {reps, sets, reason, atLimit};
  }

  function timedBlock(item) {
    const work = item.work || item.seconds || 30;
    const sets = item.sets || 1;
    const rest = item.rest || 0;
    return {id: item.id, sets, reps: 0, work, rest, seconds: work * sets + rest * (sets - 1), reason: ''};
  }

  function programDose(item, history, schedule) {
    if (schedule.reduced) {
      return {sets:1, reps:item.window ? item.min - 1 : item.min,
        reason:'Облегчённое занятие. Выполни один подход в спокойном темпе.'};
    }
    const previous = schedule.repeat;
    const target = previous?.plan.blocks.find(b => b.id === item.id);
    const result = previous?.results.find(r => r.id === item.id);
    // At the second circuit compare the same exercise to the first circuit
    // in this month. Older diary entries must not award a second increase.
    if (item.circuit && target && result && result.effort !== 'hard') {
      const increased = item.sets === 2 && target.sets === 2 && !schedule.moved &&
        !difficult(previous) && result.effort === 'easy' && target.reps < item.max;
      return {sets:item.sets, reps:target.reps + Number(increased), increased,
        reason:increased ? 'Оба круга выполнены. Добавлен один повтор в каждом круге.'
          : 'Сохрани прежнее число повторов за круг.'};
    }
    return strengthDose(item, history);
  }

  function strengthBlock(item, known, byId, history, schedule) {
    let selected = item;
    let dose = schedule ? programDose(item, history, schedule) : strengthDose(item, history);
    let reason = dose.reason;
    if (dose.atLimit && known?.has(item.harder) && byId.has(item.harder)) {
      selected = byId.get(item.harder);
      dose = strengthDose(selected, history);
      reason = 'Базовый вариант дважды дался легко на верхней границе. Следующий знакомый вариант. ' + dose.reason;
    }
    const sets = dose.sets;
    const rest = selected.rest || 0;
    const work = selected.window || dose.reps * (selected.secondsPerRep || 4) * (selected.side ? 2 : 1);
    const block = {id: selected.id, sets, reps: dose.reps, work, rest, seconds: work * sets + rest * (sets - 1), reason};
    if (dose.increased) block.increased = true;
    if (dose.atLimit) block.limit = known && selected.harder
      ? 'Достигнута верхняя граница. Сохрани этот объём или отметь уже освоенный вариант в настройках.'
      : 'Достигнута верхняя граница. Сохрани этот объём.';
    return block;
  }

  function strengthDay(bases, done) {
    const lowerIds = ['goblet-squat', 'deadlift', 'double-deadlift', 'split-squat', 'dumbbell-squat', 'calf-raise', 'pair-squat'];
    const lower = bases.filter(item => lowerIds.includes(item.id));
    const upper = bases.filter(item => !lowerIds.includes(item.id));
    if (!lower.length || !upper.length) {
      if (bases.length <= 3) return bases;
      return [0, 1, 2].map(n => bases[(done * 3 + n) % bases.length]);
    }
    // Alternate squat/hinge and row/push. The light dumbbell exercise appears on both days.
    const main = [lower[done % lower.length]];
    if (upper.length <= 2) return main.concat(upper);
    const assist = upper.find(item => item.id === 'lateral-raise');
    const lifts = upper.filter(item => item !== assist);
    main.push(lifts[done % lifts.length], assist || lifts[(done + 2) % lifts.length]);
    return main;
  }

  function pastSessions(state, date) {
    return (state.history || []).filter(entry => entry.date < date).sort((a, b) => a.date.localeCompare(b.date));
  }

  function metTarget(result, b) {
    return result && result.sets >= b.sets &&
      (b.reps ? result.reps >= b.reps : result.work >= b.work);
  }

  function completed(session, b) {
    const result = session.results.find(row => row.id === b.id);
    return metTarget(result, b) && result.effort !== 'hard';
  }

  // Compare saved work in the same setting. A smaller week is not a decline.
  function progress(history, asOf = todayKey()) {
    const start = addDays(asOf, -27);
    const sessions = [], routines = new Map(), exercises = new Map(), prior = new Map();
    const items = new Map(globalThis.RoundsCatalog.items.map(i => [i.id, i]));
    const effort = {easy:0, right:1, hard:2};
    for (const h of pastSessions({history}, addDays(asOf, 1))) {
      const recent = h.date >= start;
      if (recent) sessions.push(h);
      const p = h.plan;
      if (!p) continue;
      const key = p.routine || (p.month ? 'month-' : '') + h.kind;
      if (recent) {
        if (!routines.has(key)) routines.set(key, {title:p.title, entries:[], comfortable:0});
        const group = routines.get(key);
        group.entries.push(h);
        const blocks = p.blocks.filter(b=>items.get(b.id)?.group!=='warmup');
        if (blocks.length && blocks.every(b=>completed(h,b))) group.comfortable++;
      }
      for (const b of p.blocks) {
        const item = items.get(b.id);
        if (!item || item.group === 'warmup') continue;
        const result = h.results.find(r => r.id === b.id);
        if (!result || (result.sets && !b.reps && !result.work)) continue;
        const volume = !result.sets ? 0 : b.reps
          ? result.perSet?.reduce((a,n)=>a+n,0) ?? result.sets * result.reps
          : result.sets * result.work;
        const current = {date:h.date, result, volume, block:b, title:p.title};
        const format = [key,h.kind,b.id,b.sets,b.rest,!!b.circuit,b.window || 0,!!b.pace,result.sets].join('/');
        const previous = prior.get(format);
        let status;
        if (!result.sets) status = 'skip';
        else if (result.effort === 'hard') status = 'hard';
        else if (!metTarget(result,b)) status = 'short';
        else if (p.reduced) status = 'reduced';
        else if (!previous) status = 'first';
        else {
          const change = effort[result.effort] - effort[previous.result.effort];
          if (volume > previous.volume && change <= 0) status = 'more';
          else if (volume === previous.volume && change < 0) status = 'easier';
          else if (volume === previous.volume && !change) status = 'steady';
          else status = 'changed';
        }
        if (recent) {
          // Keep the last comparison visible through the monthly taper.
          const last = exercises.get(b.id);
          const beforeTaper = status==='reduced' ? last?.beforeTaper || last : undefined;
          exercises.set(b.id, {id:b.id, status, current, previous:p.reduced ? undefined : previous, beforeTaper});
        }
        if (!p.reduced && metTarget(result,b)) prior.set(format,current);
      }
    }
    for (const group of routines.values()) {
      const {entries,comfortable} = group;
      group.fits = comfortable === entries.length && entries.at(-1).fit === 'good' &&
        entries.filter(h=>h.fit==='good').length >= 2 && !entries.some(h=>h.fit && h.fit!=='good');
    }
    return {start, sessions:sessions.reverse(), exercises:[...exercises.values()].sort((a,b)=>b.current.date.localeCompare(a.current.date)),
      routines:[...routines.values()].sort((a,b)=>b.entries.at(-1).date.localeCompare(a.entries.at(-1).date))};
  }

  function circuitCount(previous) {
    return previous?.plan.blocks.some(b => b.circuit && !completed(previous, b)) ? 1 : 2;
  }

  function monthIds() {
    const {routines, month} = globalThis.RoundsCatalog;
    const ids = new Set(month.flatMap(w => w.ids));
    return [...new Set(routines.filter(r => ids.has(r.id)).flatMap(r => r.slots.map(slot => slot.id)))];
  }

  // An old automatic plan has no preference. A deliberate opt-out survives updates.
  function openDiary(saved, asOf = todayKey()) {
    const s = saved || {start:asOf, known:[], history:[]};
    if (!s.month && (s.routine || s.books === false)) return s;
    if (s.month) {
      const current = s.books ? s : {...s, books:true};
      const cycle = monthSchedule(current,asOf);
      if (cycle.done < cycle.days.length || asOf < cycle.end) return current;
      // Older versions could log automatic workouts after a completed month.
      if (!s.history.some(h=>h.date>=cycle.end && h.date<=asOf)) return {...current,month:cycle.end};
    }
    const history = pastSessions(s,addDays(asOf,1));
    const mains = history.filter(h=>h.kind==='strength');
    const last = mains.at(-1);
    const due = last?.plan?.nextStrength || (last ? addDays(last.date,mains.length%2 ? 3 : 4) : s.start);
    const free = history.at(-1)?.date === asOf ? addDays(asOf,1) : asOf;
    return {...s,books:true,month:due>free ? due : free};
  }

  // Keep the existing 3/4-day cadence. Only saved main workouts move the
  // sequence forward. The optional technique day fits in the longer gap.
  function monthSchedule(state, asOf = todayKey()) {
    // The default program can be viewed before confirming the day's movements.
    if (!state.month || (!state.books && !monthIds().every(id => state.known.includes(id)))) return null;
    const history = pastSessions(state, addDays(asOf, 1));
    const prior = history.filter(h => h.kind === 'strength' && h.date < state.month).length;
    const logged = history.filter(h => h.kind === 'strength' && h.plan?.month === state.month);
    let next = state.month;
    const days = globalThis.RoundsCatalog.month.flatMap(w => w.ids).map((id, i) => {
      const due = next;
      const date = logged[i]?.date || (due < asOf ? asOf : due);
      const gap = (prior + i) % 2 ? 4 : 3;
      next = addDays(date, gap);
      return {id, date, due, week:Math.floor(i / 2) + 1, number:i + 1,
        light:gap === 4 ? addDays(date, 2) : null, done:!!logged[i]};
    });
    return {days, done:logged.length, end:next};
  }

  function difficult(session) {
    return session?.fit === 'lighter' || session?.plan?.blocks.some(b => !completed(session, b));
  }

  // A light practice day between main sessions must not consume this request.
  function wantsLighter(past) {
    for (let i=past.length-1; i>=0; i--) {
      if (past[i].fit === 'lighter') return true;
      if (past[i].kind === 'strength') break;
    }
    return false;
  }

  const lighterNote = 'Ты выбрал «Хочу легче». Сегодня по одному подходу, кругу или раунду без прибавки повторов.';

  function bookDay(state, date, past, byId, month) {
    const day = month.days.find(d => d.date === date);
    const light = month.days.find(d => d.light === date);
    const next = month.days.find(d => d.date > date)?.date || month.end;
    const previous = past.findLast(h => h.kind === 'strength');
    const tired = difficult(previous) || difficult(past.at(-1));
    const info = {month:state.month, date, nextStrength:next, transition};
    if (day) {
      const moved = day.due < date;
      const lighter = wantsLighter(past);
      const reduced = lighter || day.week === 4 || !!tired || ordinal(date) - ordinal(day.due) >= 7;
      const repeat = past.findLast(h => h.plan?.month === state.month && h.plan.routine === day.id);
      const card = buildRoutine(day.id, date, byId, past, {next, reduced, repeat, moved});
      card.month = state.month;
      card.number = day.number;
      card.reduced = reduced;
      const gains = card.blocks.filter(b => b.increased).map(b => byId.get(b.id).name.toLowerCase());
      let note = 'Работай в указанном объёме. После занятия отметь фактические повторы и усилие.';
      if (lighter) note = lighterNote;
      else if (day.week === 4) note = 'Заключительная неделя. Оставляем по одному подходу и раунду. Работай спокойно, без прибавки.';
      else if (reduced) note = (tired ? 'В прошлый раз было тяжело или часть задания осталась незаконченной.' : 'После перерыва возвращаемся постепенно.') + ' Сегодня по одному подходу или кругу.';
      else if (gains.length) note = 'В прошлый раз эти упражнения дались легко. Добавлено по одному повтору за круг — ' + gains.join(', ') + '.';
      else if (card.blocks.some(b => b.circuit && b.sets === 1)) note = 'В прошлый раз круг дался тяжело или остался незавершённым. Выполни один круг.';
      else if (repeat) note = 'Сравни оба круга с первой неделей. Сохрани число повторов и амплитуду движений.';
      card.why = (moved ? 'Занятие перенесено без сокращения отдыха. ' : '') + note;
      return card;
    }
    if (light) {
      const last = past.findLast(h => h.plan?.month === state.month && h.kind === 'light');
      const step = last?.plan.blocks.find(b => b.id === 'stance-slide');
      const easy = last?.results.find(r => r.id === 'stance-slide')?.effort === 'easy';
      const reduced = light.week === 4 || !!tired || !!difficult(last);
      const work = reduced ? 30 : Math.min(60, (step?.work || 30) + (easy ? 15 : 0));
      const blocks = [['march',60], ['stance-rock',45], ['stance-slide',work], ['turn-shift',45], ['loose-march',60]]
        .map(([id, seconds]) => timedBlock({...byId.get(id), sets:id === 'stance-slide' ? 2 : 1, work:seconds}));
      blocks.at(-1).relax = true;
      const seconds = workoutPhases({blocks, transition}).reduce((n, p) => n + p.seconds, 0);
      const why = reduced ? 'Сегодня короткие раунды по 30 секунд. Сохраняй свободный шаг.'
        : work > (step?.work || 30) ? 'В прошлый раз приставной шаг дался легко. В каждом раунде добавлено 15 секунд.'
        : 'Перенеси вес с ноги на ногу, затем добавь шаг и поворот. Следи за равновесием.';
      return {...info, kind:'light', title:'Шаг и равновесие', reduced, why, blocks, seconds, minutes:Math.ceil(seconds / 60)};
    }
    const missed = month.days.some(d => d.due === date && d.date > date);
    return {...info, kind:'rest', title:'День отдыха', blocks:[], seconds:0, minutes:0, missed,
      why:missed ? 'Занятие без записи сдвинулось на следующий свободный день.' : 'Между занятиями оставлен день для восстановления.'};
  }

  function buildRoutine(routineId, date, byId, past, schedule) {
    const template = globalThis.RoundsCatalog.routines?.find(r => r.id === routineId);
    if (!template) return null;
    const blocks = [];
    const rounds = template.circuit && (schedule.reduced ? 1 : circuitCount(past.findLast(h => h.plan?.routine === routineId)));
    for (const [index, slot] of template.slots.entries()) {
      const base = byId.get(slot.id);
      if (!base) return null;
      const item = {...base, ...slot};
      if (rounds && index > 0) Object.assign(item, {circuit:true, sets:rounds, rest:0});
      if (schedule.reduced) item.sets = 1;
      const block = item.group === 'strength' ? strengthBlock(item, null, byId, past, schedule) : timedBlock(item);
      if (item.circuit) block.circuit = true;
      if (item.window) block.window = item.window;
      if (item.pace) block.pace = true;
      if (item.group === 'warmup' && index > 0) block.relax = true;
      blocks.push(block);
    }
    const seconds = workoutPhases({blocks, transition}).reduce((sum, phase) => sum + phase.seconds, 0);
    if (!blocks.length || seconds > limitSeconds) return null;
    let why = schedule.moved ? 'Предыдущая силовая осталась без записи. Комплекс перенесён на этот день.'
      : 'В силовые дни дневник повторяет выбранный комплекс и учитывает результаты прошлых подходов.';
    if (rounds === 1) why = 'В прошлый раз часть круга далась тяжело или осталась незаконченной. Поэтому в плане один круг.';
    if (schedule.reduced) why = lighterNote;
    return {date, kind: 'strength', routine: template.id, title: template.name, why, reduced:!!schedule.reduced,
      nextStrength: schedule.next, minutes: Math.ceil(seconds / 60), seconds, transition, blocks};
  }

  function routinePlan(state, routineId, date = todayKey(), asOf = todayKey()) {
    const past = pastSessions(state, date);
    const schedule = routine(state, date, asOf, past);
    const byId = new Map(globalThis.RoundsCatalog.items.map(item => [item.id, item]));
    return buildRoutine(routineId, date, byId, past, {...schedule,reduced:wantsLighter(past)});
  }

  function recoverySports(state, date, asOf, past, sports) {
    const options = sports.filter(item => item.id !== 'shadow-rope');
    const previous = past.at(-1), yesterday = addDays(date, -1);
    // At most two recovery days follow a main workout. For previews use the
    // same preceding plan that will be saved, including any named routine.
    const blocks = previous?.date === yesterday ? previous.plan?.blocks || previous.results
      : date > asOf ? plan(state, yesterday, asOf).blocks : [];
    const fresh = options.filter(item => !blocks?.some(b => b.id === item.id));
    const choices = fresh.length ? fresh : options.filter(item => item.id !== 'boxer-step');
    return choices.length === 1 && choices[0].id === 'boxer-step' ? [] : choices;
  }

  function plan(state, date = todayKey(), asOf = todayKey()) {
    const saved = state.history?.find(entry => entry.date === date);
    if (saved?.plan) return saved.plan;
    const past = pastSessions(state, date);
    const schedule = routine(state, date, asOf, past);
    const {kind: planned, next, done, moved} = schedule;
    const kind = saved?.kind || planned;
    const items = globalThis.RoundsCatalog.items;
    const byId = new Map(items.map(item => [item.id, item]));
    if (state.books && state.month && date >= asOf && date < state.month && !saved) {
      return {date, month:state.month, kind:'rest', title:'День отдыха', blocks:[], seconds:0, minutes:0,
        nextStrength:state.month, transition, why:'Первый урок начнётся в ближайший свободный силовой день.'};
    }
    if (state.month && date >= state.month) {
      const month = monthSchedule(state, asOf);
      if (month && date < month.end) return bookDay(state, date, past, byId, month);
      if (month && state.books) {
        // Future previews after the last rest day follow another four-week cycle.
        const cycle = {...state,month:addDays(month.end,28*Math.floor((ordinal(date)-ordinal(month.end))/28))};
        return bookDay(cycle,date,past,byId,monthSchedule(cycle,asOf));
      }
    }
    const known = new Set(state.known || []);
    const lighter = kind === 'strength' && wantsLighter(past);
    if (lighter) schedule.reduced = true;
    if (kind === 'strength' && state.routine) {
      const named = buildRoutine(state.routine, date, byId, past, schedule);
      if (named && named.blocks.every(block => known.has(block.id))) return named;
    }
    const active = items.filter(item => known.has(item.id));
    const warmup = active.find(item => item.group === 'warmup');
    const sports = active.filter(item => item.group === 'sport');
    const blocks = [];
    let seconds = 0;
    const include = block => {
      const extra = block.seconds + (blocks.length ? transition : 0);
      if (seconds + extra > limitSeconds || blocks.some(b => b.id === block.id)) return;
      blocks.push(block);
      seconds += extra;
    };
    const strengths = active.filter(item => item.group === 'strength');
    const modifiers = new Set(strengths.map(item => item.harder));
    const bases = strengths.filter(item => !modifiers.has(item.id));
    let currentKind = kind === 'strength' && !bases.length ? 'light' : kind;
    const recovery = currentKind === 'light' ? recoverySports(state, date, bases.length ? asOf : date, past, sports) : [];
    if (currentKind === 'light' && !recovery.length) currentKind = 'rest';
    const timed = item => timedBlock(lighter ? {...item,sets:1} : item);
    if (currentKind !== 'rest' && warmup) include(timed(warmup));
    if (currentKind === 'strength') {
      for (const item of strengthDay(bases, done)) include(strengthBlock(item, known, byId, past, lighter ? schedule : null));
      if (sports.length) include(timed(sports[done % sports.length]));
    } else if (currentKind === 'light') {
      for (let i = 0; i < Math.min(2, recovery.length); i++) {
        include(timedBlock(recovery[(Math.max(0, done - 1) + i) % recovery.length]));
      }
    }
    // Expand only a normal auto workout, after fitting all exercises including the final round.
    const lastMain = past.findLast(h=>h.kind==='strength');
    let extraSet;
    if (state.extraSet === true && currentKind==='strength' && !lighter &&
        !lastMain?.plan?.reduced && !difficult(lastMain) && !difficult(past.at(-1))) {
      extraSet = blocks.find(b=>b.reps && b.sets===2 && seconds+b.work+b.rest<=limitSeconds &&
        bases.some(item=>item.id===b.id && item.sets===2));
      if (extraSet) {
        extraSet.sets++;
        extraSet.seconds += extraSet.work + extraSet.rest;
        seconds += extraSet.work + extraSet.rest;
        extraSet.reason = 'В автоплане включён дополнительный подход. Число повторов подбирается по дневнику.';
      }
    }
    const titles = {strength: 'Силовая тренировка', light: 'Восстановление', rest: 'День отдыха'};
    let why;
    if (kind === 'light' && currentKind === 'rest') why = 'Сегодня можно отдохнуть. Для восстановления без прыжков выбери другие знакомые движения в настройках.';
    else if (currentKind !== kind) why = 'Выбери знакомое силовое упражнение в настройках, чтобы добавить его в план.';
    else if (date < state.start) why = 'Недельный план начнётся в выбранный день.';
    else if (kind === 'strength') why = moved ? 'Предыдущая силовая осталась без записи. Она перенесена на этот день.'
      : 'Силовой день. Знакомые упражнения повторяются, чтобы сравнить результаты при одном и том же весе.';
    else if (kind === 'light') why = 'Спокойное движение без отягощений между основными занятиями. Восстановление можно пропустить, расписание не изменится.';
    else why = 'В плане свободный день для восстановления.';
    if (lighter && currentKind === 'strength') why = lighterNote;
    if (extraSet) why += ' Добавлен третий подход в упражнении «'+byId.get(extraSet.id).name+'».';
    return {date, kind: currentKind, title: titles[currentKind], why, reduced:lighter, nextStrength: next,
      minutes: Math.ceil(seconds / 60), seconds, transition, blocks};
  }

  function week(state, date = todayKey(), asOf = todayKey()) {
    const weekday = new Date(ordinal(date) * dayMs).getUTCDay();
    const monday = addDays(date, -((weekday + 6) % 7));
    return Array.from({length: 7}, (_, i) => plan(state, addDays(monday, i), asOf));
  }

  function workoutPhases(plan) {
    const phases = [];
    function addSet(block, set) {
      const {id, sets, work, rest, circuit} = block;
      if (phases.length && (set === 1 || circuit) && plan.transition > 0) {
        phases.push({kind:'transition', id, set, sets, seconds:plan.transition});
      }
      const phase = {kind:'work', id, set, sets, seconds:work};
      if (circuit) phase.circuit = true;
      if (block.relax) phase.relax = true;
      if (block.pace) phase.pace = true;
      phases.push(phase);
      if (!circuit && set < sets && rest > 0) phases.push({kind:'rest', id, set, sets, seconds:rest});
    }
    // The diary keeps one row per movement. Only the timer revisits the stations.
    const stations = plan.blocks.filter(b => b.circuit);
    for (const block of plan.blocks) {
      if (block.circuit) continue;
      for (let set = 1; set <= block.sets; set++) addSet(block, set);
    }
    if (stations.length) {
      for (let lap = 1; lap <= stations[0].sets; lap++) {
        for (const station of stations) addSet(station, lap);
      }
    }
    return phases;
  }

  function playerPhases(plan) {
    const phases = workoutPhases(plan);
    // Older plans can start with a round, with no preceding warm-up or transition.
    const first = phases[0];
    if (first && globalThis.RoundsCatalog.items.find(item => item.id === first.id)?.group === 'sport') {
      phases.unshift({...first, kind: 'ready', seconds: 5});
    }
    return phases;
  }

  const russianPlural = new Intl.PluralRules('ru');
  function spokenCount(n, one, few, many) {
    const forms = {one, few, many};
    return n + ' ' + forms[russianPlural.select(n)];
  }

  function spokenTime(seconds) {
    const n = Math.ceil(seconds);
    if (n >= 60 && n % 60 === 0) return spokenCount(n / 60, 'минута', 'минуты', 'минут');
    return spokenCount(n, 'секунда', 'секунды', 'секунд');
  }

  function sideInstruction(phase, item, seconds = phase?.seconds, cueChange = true) {
    if (phase?.kind !== 'work' || !item?.sideCues) return '';
    const {first, second, change} = item.sideCues;
    if (seconds > phase.seconds / 2) return first;
    return cueChange ? change + ' ' + second : second;
  }

  // Two 15-second changes of pace in a two-minute footwork round.
  const paceChanges = [
    {at:30, clip:'faster', text:'Чуть быстрее на 15 секунд'},
    {at:45, clip:'steady', text:'Спокойный шаг'},
    {at:75, clip:'faster', text:'Чуть быстрее на 15 секунд'},
    {at:90, clip:'steady', text:'Спокойный шаг'},
  ];
  function paceInstruction(phase, seconds) {
    if (!phase.pace) return '';
    const elapsed = phase.seconds - seconds;
    return paceChanges.findLast(change => elapsed >= change.at)?.text || 'Спокойный шаг';
  }

  const countWords = ['', 'Один', 'Два', 'Три', 'Четыре', 'Пять'];
  function roundCountdown(phase, next, seconds, itemsById) {
    if (seconds < 1 || seconds > 5) return '';
    const isRound = p => p?.kind === 'work' && itemsById.get(p.id)?.group === 'sport';
    return isRound(phase) || isRound(next) ? countWords[seconds] : '';
  }

  function phaseAnnouncement(phase, item, block, seconds = phase?.seconds) {
    if (!phase) return 'Тренировка завершена.';
    if (phase.kind === 'rest') return 'Отдых. ' + spokenTime(seconds) + '.';

    const preparing = phase.kind === 'transition';
    let dose = block.reps > 0
      ? spokenCount(block.reps, 'повторение', 'повторения', 'повторений') + (item.side ? ' на каждую сторону' : '')
      : spokenTime(preparing ? block.work : seconds);
    if (block.window) dose += '. На подход ' + spokenTime(block.window);
    if (preparing) return 'Дальше — ' + item.name + '. ' + dose + '. На подготовку ' + spokenTime(seconds) + '.';

    const stage = phase.circuit ? 'Круг ' + phase.set + ' из ' + phase.sets
      : phase.relax ? 'Расслабление' : item.group === 'warmup' ? 'Разминка'
      : (item.group === 'sport' ? 'Раунд ' : 'Подход ') + phase.set + ' из ' + phase.sets;
    const target = block.reps > 0 && seconds < phase.seconds ? 'Цель подхода — ' + dose : dose;
    const instruction = paceInstruction(phase, seconds) || sideInstruction(phase, item, seconds, false) || item.roundCues?.[(phase.set - 1) % item.roundCues.length];
    return stage + '. ' + item.name + '. ' + (instruction ? instruction + ' ' : '') + target + '.';
  }

  globalThis.RoundsModel = {todayKey, addDays, openDiary, plan, routinePlan, monthIds, monthSchedule, week, progress, workoutPhases, playerPhases, phaseAnnouncement, sideInstruction, roundCountdown, paceChanges, paceInstruction};
})();
