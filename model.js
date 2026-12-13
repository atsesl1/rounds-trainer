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
      } else if (result?.effort === 'easy' && full) {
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

  function strengthBlock(item, known, byId, history) {
    let selected = item;
    let dose = strengthDose(item, history);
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

  function circuitCount(previous) {
    if (!previous) return 2;
    const complete = previous.plan.blocks.filter(b => b.circuit).every(b => {
      const result = previous.results.find(row => row.id === b.id);
      return result && result.effort !== 'hard' && result.sets >= b.sets &&
        (b.reps ? result.reps >= b.reps : result.work >= b.work);
    });
    return complete ? 2 : 1;
  }

  function buildRoutine(routineId, date, byId, past, schedule) {
    const template = globalThis.RoundsCatalog.routines?.find(r => r.id === routineId);
    if (!template) return null;
    const blocks = [];
    const rounds = template.circuit && circuitCount(past.findLast(h => h.plan?.routine === routineId));
    for (const [index, slot] of template.slots.entries()) {
      const base = byId.get(slot.id);
      if (!base) return null;
      const item = {...base, ...slot};
      if (rounds && index > 0) Object.assign(item, {circuit:true, sets:rounds, rest:0});
      const block = item.group === 'strength' ? strengthBlock(item, null, byId, past) : timedBlock(item);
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
    return {date, kind: 'strength', routine: template.id, title: template.name, why,
      nextStrength: schedule.next, minutes: Math.ceil(seconds / 60), seconds, transition, blocks};
  }

  function routinePlan(state, routineId, date = todayKey(), asOf = todayKey()) {
    const past = pastSessions(state, date);
    const schedule = routine(state, date, asOf, past);
    const byId = new Map(globalThis.RoundsCatalog.items.map(item => [item.id, item]));
    return buildRoutine(routineId, date, byId, past, schedule);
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
    const known = new Set(state.known || []);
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
    const currentKind = kind === 'strength' && !bases.length ? 'light' : kind;
    if (currentKind !== 'rest' && warmup) include(timedBlock(warmup));
    if (currentKind === 'strength') {
      for (const item of strengthDay(bases, done)) include(strengthBlock(item, known, byId, past));
      if (sports.length) include(timedBlock(sports[done % sports.length]));
    } else if (currentKind === 'light') {
      for (let i = 0; i < Math.min(2, sports.length); i++) {
        include(timedBlock(sports[(Math.max(0, done - 1) + i) % sports.length]));
      }
    }
    const titles = {strength: 'Силовая тренировка', light: 'Лёгкое движение', rest: 'День отдыха'};
    let why;
    if (currentKind !== kind) why = 'Выбери знакомое силовое упражнение в настройках, чтобы добавить его в план.';
    else if (date < state.start) why = 'Недельный план начнётся в выбранный день.';
    else if (kind === 'strength') why = moved ? 'Предыдущая силовая осталась без записи. Она перенесена на этот день.'
      : 'Силовой день. Знакомые упражнения повторяются, чтобы сравнить результаты при одном и том же весе.';
    else if (kind === 'light') why = 'Между силовыми занятиями — спокойное движение без отягощений.';
    else why = 'В плане свободный день для восстановления.';
    return {date, kind: currentKind, title: titles[currentKind], why, nextStrength: next,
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

  globalThis.RoundsModel = {todayKey, addDays, plan, routinePlan, week, workoutPhases, playerPhases, phaseAnnouncement, sideInstruction, roundCountdown, paceChanges, paceInstruction};
})();
