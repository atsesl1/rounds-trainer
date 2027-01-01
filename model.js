(() => {
  'use strict';

  const dayMs = 86400000;
  const limitSeconds = 30 * 60;
  const transition = 30;
  // Time for footwork per lap. Keep every equipment change at 30 seconds.
  const lineStepSeconds = [60,60,45,40,30,20];
  // Nine full strength sessions give each of the three usual routines three visits.
  const rampSessions = 9;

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
    const tests = new Set(testDates(state,asOf).map(ordinal));
    const forecast = Math.max(ordinal(asOf), due);
    for (const [n, kind] of actual) {
      if (n >= forecast || n >= day) break;
      if (n >= ordinal(state.start) && kind === 'strength') record(n);
    }
    // Future previews assume completion, but missed past sessions never count.
    for (let n = forecast; n < day; n++) {
      const saved = actual.get(n);
      if (saved === 'strength' || (!saved && n >= due && !tests.has(n))) record(n);
    }
    if (day < ordinal(state.start)) return {kind: 'rest', next: state.start, done};
    if (day >= due) {
      return {kind: 'strength', next: keyOf(day + (done % 2 ? 4 : 3)), done, moved: day > due};
    }
    const fromLast = day - last;
    const light = fromLast === 1 || (fromLast === 2 && due - last === 4);
    return {kind: light ? 'light' : 'rest', next: keyOf(due), done};
  }

  function weighted(item) {
    return item.group==='strength' && !globalThis.RoundsCatalog.progressions['knee-pushup'].includes(item.id);
  }

  // With fewer than three clean reps, even one rep cannot leave two in reserve.
  function liftGoal(item,count) {
    return count<3 ? 0 : Math.min(repLimit(item),Math.round(count*0.4));
  }

  function sameLift(block,lift) {
    return block?.liftMax?.date===lift?.date && block?.liftMax?.count===lift?.count;
  }

  function skipLift(schedule,id) {
    return schedule?.profile?.lifts.get(id)?.count<3;
  }

  // The original floor setup opts into the whole ramp. New lift entries act on their own.
  function calibrated(schedule,id) {
    return schedule.profile?.floor || schedule.profile?.lifts.has(id);
  }

  function liftReason(item,count) {
    const goal=liftGoal(item,count);
    return 'Максимум за подход — '+count+(item.side?' на сторону':'')+'. Берём 40%'+
      (goal<Math.round(count*0.4)?' с учётом предела упражнения':'')+' — '+goal+(item.side?' на каждую сторону.':'.');
  }

  // Camera notes can hold progression for this movement only. Look at
  // consecutive comparable attempts, never at an unconfirmed suggestion.
  function liftFocus(history,id) {
    const lifting=globalThis.RoundsLifting;
    if (!lifting?.kind(id)) return;
    const pair=history.filter(h=>h.plan?.blocks.some(b=>b.id===id)).slice(-2);
    if (pair.length!==2) return;
    let first;
    for (const h of pair) {
      const b=h.plan.blocks.find(b=>b.id===id), r=h.results.find(r=>r.id===id);
      if (h.plan.reduced || !r?.liftCamera || !completed(h,b) || !lifting.valid(id,r.liftCamera,r.perSet)) return;
      const focus=lifting.concern(r.liftCamera.flatMap(s=>s.parts));
      if (!focus) return;
      if (!first) first={b,key:focus.key,format:comparisonKey(h,b,r)};
      else if (first.format===comparisonKey(h,b,r) && first.key===focus.key &&
          sameLift(first.b,b.liftMax) && first.b.testDate===b.testDate) {
        return 'Два занятия подряд в подтверждённом разборе — '+focus.title.toLowerCase()+
          (focus.late?' к концу подхода':'')+'. Пока без прибавки. '+focus.tip;
      }
    }
  }

  function strengthDose(item, history, lift) {
    // An earlier streak must not unlock extra reps or a heavier variant after a reset.
    const reset = history.findLast(h=>h.fit==='lighter')?.date;
    const min=lift ? 1 : item.min;
    const focus=liftFocus(history,item.id);
    const review=focus && history.findLast(h=>h.plan?.blocks.some(b=>b.id===item.id));
    let reps = lift ? liftGoal(item,lift.count) : item.min;
    let sets = item.sets;
    let easy = 0;
    let atLimit = false;
    let setback;
    let reason = lift ? liftReason(item,lift.count) : 'Начни с нижней границы диапазона. По результату подберём объём на следующий раз.';
    for (const session of history) {
      if (session.kind !== 'strength') continue;
      const target = session.plan?.blocks?.find(block => block.id === item.id);
      const result = session.results?.find(row => row.id === item.id);
      if (!result && !target) continue;
      // Station visits and fixed minute intervals have a different recovery pattern.
      if (target && (!!target.circuit !== !!item.circuit || !!target.window !== !!item.window)) continue;
      // Recalibration resets the streak, but cannot undo the last difficult attempt.
      if (!sameLift(target,lift)) {
        setback = target && !completed(session,target) ? Math.min(target.reps,result?.reps || 1) : 0;
        continue;
      }
      setback = 0;
      if (session.plan?.reduced && result?.effort !== 'hard') {
        // A planned taper alone is not a new baseline. A missed recovery set is.
        if (target && !metTarget(result,target)) {
          sets = 1;
          reps = Math.min(reps,item.min);
          easy = 0;
          atLimit = false;
          reason = 'В прошлый раз облегчённое задание осталось незавершённым. Пока без прибавки.';
        } else if (reset && session.date > reset) {
          reason = 'После облегчённого занятия возвращаемся к прежнему объёму без прибавки.';
        }
        continue;
      }
      const goal = Math.max(min, Math.min(item.max, target?.reps ?? reps));
      const targetSets = target?.sets ?? sets;
      if (!item.circuit) sets = Math.min(item.sets, targetSets);
      const full = result && result.sets >= targetSets && result.reps >= goal;
      reps = goal;
      if (result?.effort === 'hard') {
        reps = Math.max(min, Math.min(goal, result.reps || goal) - 1);
        easy = 0;
        atLimit = false;
        if (reps < goal) reason = 'В прошлый раз было тяжело. Сегодня повторений меньше.';
        else if (item.circuit) reason = 'Оставь минимальное число повторов и пройди один круг.';
        else if (sets > 1) {
          sets--;
          reason = 'На минимуме повторений было тяжело. Сегодня на один подход меньше.';
        } else reason = 'Это минимальный объём. Можно пропустить упражнение.';
      } else if (session===review) {
        easy=0;
        atLimit=false;
        reason=focus;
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
    if (setback) return {reps:Math.max(1,Math.min(reps,setback-1)),sets:item.circuit?sets:1,
      reason:'В прошлый раз было тяжело или не удалось закончить. Снижаем нагрузку.'};
    return {reps, sets, reason, atLimit};
  }

  function timedBlock(item) {
    const work = item.work || item.seconds || 30;
    const sets = item.sets || 1;
    const rest = item.rest || 0;
    return {id: item.id, sets, reps: 0, work, rest, seconds: work * sets + rest * (sets - 1), reason: ''};
  }

  function spreadReps(block, allowSameTotal=false) {
    const total = block.sets * block.reps;
    const sets = block.sets + 1;
    const next = Math.floor(total / sets) + 1;
    if (next*sets<=1.25*total) return next;
    // A single station can first redistribute its work (1×6 → 2×3 or 3×4 → 4×3).
    return allowSameTotal && total%sets===0 ? total/sets : 0;
  }

  function easySession(h) {
    if (h?.bell) return bellEasy(h);
    return h && !h.plan.reduced && h.fit!=='dislike' && !difficult(h) &&
      h.plan.blocks.every(b=>b.relax || b.id==='march' || b.id==='cross-march' ||
        easyResult(h,b.id));
  }

  function easyResult(h,id) {
    const r = h.results.find(r=>r.id===id);
    return r?.effort==='easy' && (!r.quality || r.quality==='clean');
  }

  function slotBlock(h,slot) {
    const path = globalThis.RoundsCatalog.progressions[slot];
    const match=b=>b.slot ? b.slot===slot : path.includes(b.id);
    const block=h?.plan.blocks.find(match);
    // Keep the actual variant when its normal work was replaced by a measurement.
    const measured=h?.plan.measuredLift;
    return block || (measured && match(measured) ? {id:measured.id,sets:0,reps:0} : undefined);
  }

  function sameTest(b,target) {
    if (b?.maxDate || target?.maxDate) return b?.maxDate===target?.maxDate && b?.maxReps===target?.maxReps;
    return b && (b.testDate===target?.date || (target?.carry && b.testDate===target.carry));
  }

  // Transfer an earned variant only across clean, comparable tests of that movement.
  function carryStrength(schedule,checks) {
    const {targets,check,repeats} = schedule;
    for (const [slot,target] of targets) {
      if (target.maxDate) continue;
      const last = slotBlock(repeats.findLast(h=>!h.plan.reduced),slot);
      if (!last?.testDate || last.testDate===check.date) continue;
      const prior = checks.findLast(c=>c?.kind==='strength' && c.date===last.testDate && validCheck(c) && timedCheck(c));
      const weaker = c=>Math.min(...c.rounds.filter(r=>r.id===target.id).map(r=>r.count));
      if (prior && checkLevel(prior)!=='ease' && weaker(check)>=weaker(prior)) {
        target.carry=prior.date;
        schedule.carried=true;
      }
    }
  }

  // Only one new movement per session. Old records without a technique rating don't unlock it.
  function strengthSlots(template,schedule,byId,rounds) {
    const {targets,repeats,moved,reduced,hold} = schedule;
    const pair = repeats.slice(-2);
    const latest = pair.at(-1);
    const ready = !reduced && !moved && !hold && !schedule.carried && pair.length===2 &&
      pair.every(h=>!h.plan.reduced && !difficult(h) && h.fit!=='dislike' && !beforeRetest(h,schedule));
    const uneven=pair.some(h=>h.results.some(r=>r.quality==='uneven'));
    const slots = template.slots.slice();
    const clean = (h,id)=>h.results.find(r=>r.id===id)?.quality==='clean';
    const paths = globalThis.RoundsCatalog.progressions;
    if (template.id==='minute-stations') {
      const march = 'suitcase-march';
      const practiced = repeats.some(h=>slotBlock(h,march));
      if (!practiced && ready && !uneven && !skipLift(schedule,march) && pair.every(h=>{
        const split = slotBlock(h,'split-squat');
        return split?.sets===2 && easySession(h) && clean(h,split.id);
      })) schedule.change=march;
      if (practiced || schedule.change===march) slots.splice(3,0,{id:march,sets:1,window:60});
    }
    const advance = slot=>{
      const path = paths[slot.id];
      if (!path || !ready || schedule.change || schedule.extraLap) return false;
      const target = targets.get(slot.id);
      const last = slotBlock(latest,slot.id);
      if (!sameTest(last,target) || liftFocus(pair,last.id)) return false;
      const harder=path[path.indexOf(last.id)+1];
      if (!harder || skipLift(schedule,harder)) return false;
      const personal=calibrated(schedule,last.id);
      if (!personal && uneven) return false;
      const movement = {...byId.get(last.id),window:slot.window};
      const needed = personal ? 2 :
        (rounds ? lineStepSeconds.length : setLimit(movement));
      if (last.sets<needed || last.reps<repLimit(movement)) return false;
      return pair.every(h=>{
        const b = slotBlock(h,slot.id);
        return sameTest(b,target) && b.id===last.id && sameLift(b,schedule.profile?.lifts.get(b.id)) &&
          b.testDate===target?.date && b.sets===last.sets &&
          (personal || b.reps===last.reps) && clean(h,b.id) && easyResult(h,b.id);
      });
    };
    // When two stations are ready together, give the calibrated movement first choice.
    const next = (schedule.profile?.floor && slots.find(slot=>slot.id==='knee-pushup' && advance(slot))) || slots.find(advance);
    if (next) schedule.change = next.id;
    return slots.map(slot=>{
      const path = paths[slot.id];
      if (!path) return slot;
      const target = targets.get(slot.id);
      const base = target?.id || slot.id;
      const last = slotBlock(latest,slot.id);
      const current = sameTest(last,target) ? last.id : base;
      const index = path.indexOf(current);
      let id = current;
      const lost = last && latest.results.find(r=>r.id===current)?.quality==='lost';
      if (lost && index>path.indexOf(base)) {
        id = path[index-1];
        schedule.backoff = true;
      } else if (slot===next) {
        id = path[index+1];
      }
      return {...slot,selected:id,switched:id!==current || schedule.change===slot.id};
    });
  }

  function dailyCircuits(schedule, byId) {
    const {repeats,targets,soft,reduced,moved} = schedule;
    const latest = repeats.at(-1);
    if (reduced && !soft || circuitCount(latest)===1) return 1;
    const stages = h=>h?.plan.blocks.filter(b=>b.circuit) || [];
    const same = h=>['deadlift','knee-pushup'].every(slot=>sameTest(slotBlock(h,slot),targets.get(slot)));
    const previous = repeats.findLast(h=>!h.plan.reduced);
    const keepLaps = previous && (same(previous) || (targets.get('knee-pushup')?.maxDate &&
      sameTest(slotBlock(previous,'deadlift'),targets.get('deadlift'))));
    const laps = keepLaps ? Math.max(2,...stages(previous).map(b=>b.sets)) : 2;
    if (soft) return Math.max(1,laps-1);
    const pair = repeats.slice(-2);
    const personal=stages(latest).some(b=>calibrated(schedule,b.id));
    const ready = pair.length===2 && !schedule.carried && pair.every(h=>same(h) && easySession(h) &&
      stages(h).every(b=>b.sets===laps && sameLift(b,schedule.profile?.lifts.get(b.id)) &&
        (!b.reps || b.reps>=4 && spreadReps(b,calibrated(schedule,b.id)) &&
        (!personal || h.results.find(r=>r.id===b.id)?.quality==='clean'))));
    // A calf raise alone cannot unlock an extra round of kettlebells and push-ups.
    const capped = slot=>pair.every(h=>{
      const b=slotBlock(h,slot);
      return b.id===slotBlock(latest,slot).id && b.reps>=repLimit(byId.get(b.id)) &&
        (!calibrated(schedule,b.id) || b.id===globalThis.RoundsCatalog.progressions[slot].at(-1));
    });
    if (!moved && laps<lineStepSeconds.length && ready && !stages(latest).some(b=>liftFocus(pair,b.id)) &&
        ['deadlift','knee-pushup'].some(capped)) {
      schedule.extraLap=true;
      return laps+1;
    }
    return laps;
  }

  function repLimit(item) {
    if (item.window) return Math.min(item.max,Math.floor(item.window / item.secondsPerRep / (item.side ? 2 : 1)));
    return item.id==='pushup' ? 15 : item.max;
  }

  function setLimit(item) {
    return item.window ? 2 : item.id==='bell-row' ? 4 : 3;
  }

  function beforeRetest(h,schedule) {
    const c=schedule.check;
    return c && h.plan.routine!=='minute-stations' && (h.date<c.date || h.date===c.date && c.after);
  }

  function dailyStrengthDose(item, schedule, lift) {
    const {target,id,circuit} = item;
    const personal=calibrated(schedule,id);
    const {repeats,check,limits,reduced,soft,moved} = schedule;
    const at = h=>h?.plan.blocks.find(b=>b.id===id && sameTest(b,target) && sameLift(b,lift));
    const latest = repeats.at(-1);
    // Honour the dose already earned under the old log until the first technique rating.
    const rated = latest?.results.find(r=>r.id===id)?.quality;
    // A successful recovery day must not replace the working weight or earn a bonus.
    const previous = item.switched ? undefined : repeats.findLast(h=>at(h) && (!h.plan.reduced || !completed(h,at(h))));
    const block = at(previous);
    const focus=block && liftFocus(repeats,id);
    const max = repLimit(item);
    const extra = check?.version===2 && schedule.level==='build' && check.rounds.some(r=>r.id===id);
    const base = item.min + Number(['deadlift','bell-row','goblet-squat'].includes(id)) + Number(extra);
    const maxDate = lift?.date || target?.maxDate;
    const returning = schedule.returning && (!maxDate || maxDate<schedule.restartDate);
    const goalReps = lift ? liftGoal(item,lift.count) : target?.goal;
    const start = returning || schedule.backoff && item.switched ? Math.min(item.min,goalReps ?? item.min) :
      lift ? goalReps : item.switched || item.adapted ? item.min : goalReps ?? base;
    let reps = Math.min(max,block?.reps ?? start);
    // A personal start or a variant can occupy fewer laps without cutting the other stations.
    const firstLaps = lift || target?.maxDate && !item.adapted ? 2 : 3;
    const partial = circuit && !reduced && (item.adapted || maxDate) &&
      (personal ? item.sets>firstLaps && !schedule.extraLap && (!block || block.sets<item.sets)
        : item.sets===lineStepSeconds.length);
    const cap = partial ? item.sets : setLimit(item);
    let sets = partial ? Math.min(cap,block?.sets ?? firstLaps) : circuit ? item.sets : Math.min(cap,block?.sets ?? item.sets);
    let reason = lift ? liftReason(item,lift.count) : target?.reason || 'Начни в ровном темпе и запиши чистые повторы.';
    if (returning) reason = 'После перерыва начни с небольшого числа повторов.';
    let increase = 0, addedSet = false;
    const easy = h=>{
      const b = at(h);
      return b && b.testDate===target?.date && b.sets===block.sets && b.reps===block.reps && !h.plan.reduced && !beforeRetest(h,schedule) &&
        !difficult(h) && h.fit!=='dislike' && easyResult(h,id);
    };
    const changed=latest?.plan.blocks.find(b=>b.id===id && !sameLift(b,lift));
    const setback=changed && !completed(latest,changed) ? latest : block && !completed(previous,block) ? previous : null;
    if (setback) {
      const actual = setback.results.find(r=>r.id===id);
      const done = Math.min(reps,actual?.reps || (personal ? item.min : reps));
      reps = Math.max(1,personal ? Math.floor(done*0.8) : done-1);
      if (!circuit && sets>1) sets--;
      reason = 'В прошлый раз было тяжело или не удалось закончить. Снижаем нагрузку.';
    } else if (changed?.liftMax && lift?.count>=Math.max(changed.liftMax.count,changed.reps+2) &&
        schedule.profile.entries.get(id)?.measured && sameTest(changed,target) && rated==='clean' &&
        !reduced && !schedule.returning && !item.switched && !latest.plan.reduced && !difficult(latest) && latest.fit!=='dislike') {
      // A new test resets the streak, not a clean, comparable working dose.
      sets=Math.min(changed.sets,circuit?item.sets:cap);
      reps=Math.min(max,changed.reps+Number(!schedule.addedSet && easyResult(latest,id) && start>changed.reps));
      if (reps>changed.reps) {
        increase=1;
        schedule.raisedReps=true;
      }
      reason='Повторный тест подтвердил нагрузку. '+(reps>changed.reps?'Добавили один повтор за подход.':'Сохрани освоенный объём.');
    } else if (focus && !reduced) {
      sets=Math.min(sets,block.sets);
      reason=focus;
    } else if (block && !reduced && circuit && sets===block.sets+1 && block.sets>=2 && spreadReps(block,personal)) {
      reps = spreadReps(block,personal);
      addedSet = true;
      reason = 'Добавили круг. Распределили повторы заново, чтобы нагрузка росла постепенно.';
    } else if (block && !reduced && !moved && !schedule.carried && !schedule.hold && (!schedule.change || personal) && !schedule.backoff &&
        previous===latest && easy(latest) &&
        (!circuit || sets===block.sets && sets>=2) &&
        (personal ? rated==='clean' : circuit && !rated || easy(repeats.at(-2)))) {
      const next = spreadReps(block,partial || !!item.window);
      if ((!circuit || partial) && next && sets<cap && !schedule.change && !schedule.addedSet && !schedule.raisedReps &&
          (reps>=max || !circuit && (sets<item.sets || !personal && sets<3 && reps>=5)) &&
          (!personal || easy(repeats.at(-2)))) {
        sets++;
        reps = next;
        addedSet = true;
        schedule.addedSet = true;
        reason = circuit ? 'Дважды выполнил задание с запасом. Добавили один круг для этого упражнения и распределили повторы заново.'
          : 'Дважды весь объём дался легко. Добавили подход и распределили повторы заново.';
      } else if (reps<max && (!rated || !schedule.addedSet)) {
        const step = personal && schedule.profile.ramp ? Math.max(1,Math.floor(reps/4)) : 1;
        increase = Math.min(max-reps,step);
        reps += increase;
        if (rated) schedule.raisedReps = true;
        reason = personal ? 'Техника сохранилась, в запасе было 4 повтора или больше. Теперь '+sets+' × '+reps+'.' :
          circuit ? 'Все круги выполнены. Добавили один повтор за круг.' :
          'Дважды весь объём дался легко. Добавили один повтор в каждом подходе.';
      } else reason = 'Сохрани число повторов и ровную технику.';
    } else if (block) {
      reason = 'Сохрани заданный объём. Сравним с результатом этого же упражнения.';
    }
    if (item.switched) reason = schedule.backoff ? 'Техника ухудшилась. Вернись к знакомому варианту с меньшей нагрузкой.'
      : lift ? reason : 'Два занятия выполнены чисто и с запасом. Начни новый вариант с меньшего объёма.';
    const ceiling = limits?.get(id);
    if (ceiling<reps) {
      reps = ceiling;
      if (!circuit) sets = 1;
      increase = 0;
      addedSet = false;
      reason = 'Цель снижена по результату проверки. Оставь повторы в запасе.';
    }
    const goal = reps;
    if (reduced) {
      if (!circuit) sets = soft ? Math.max(1,sets-1) : 1;
      else if (soft && block) sets = Math.min(sets,Math.max(1,block.sets-1));
      if (!soft) reps = Math.min(reps,item.min-Number(!!item.window));
      else if (!block || block.sets===sets) reps = Math.max(1,Math.floor(reps*0.8));
      reason = 'Облегчённое занятие. Сохрани спокойный темп.';
    }
    return {sets,reps,reason,increase,addedSet,goal,liftReview:!!focus && reason===focus};
  }

  function strengthBlock(item, known, byId, history, schedule) {
    let selected = item;
    let lift = schedule?.profile?.lifts.get(item.id);
    const recovery = {sets:1,reps:Math.min(item.min-Number(!!item.window),lift ? liftGoal(item,lift.count) : item.min),
      reason:'Облегчённое занятие. Выполни один подход в спокойном темпе.'};
    let dose = schedule?.daily ? dailyStrengthDose(item,schedule,lift)
      : schedule?.reduced ? recovery : strengthDose(item,history,lift);
    let reason = dose.reason;
    if (dose.atLimit && known?.has(item.harder) && byId.has(item.harder) && !skipLift(schedule,item.harder)) {
      selected = byId.get(item.harder);
      lift = schedule?.profile?.lifts.get(selected.id);
      dose = strengthDose(selected, history,lift);
      reason = 'Базовый вариант дважды дался легко на верхней границе. Следующий знакомый вариант. ' + dose.reason;
    }
    const sets = dose.sets;
    const rest = selected.rest || 0;
    // Leave room for the spoken name and count even for a single repetition.
    const work = selected.window || Math.max(6, dose.reps * (selected.secondsPerRep || 4) * (selected.side ? 2 : 1));
    const block = {id: selected.id, sets, reps: dose.reps, work, rest, seconds: work * sets + rest * (sets - 1), reason};
    if (lift) block.liftMax=lift;
    if (item.slot && item.slot!==selected.id) block.slot=item.slot;
    if (item.switched && schedule.change===item.slot) block.advanced=true;
    if (dose.increase) block.increased = true;
    if (dose.increase>1) block.increase = dose.increase;
    if (dose.addedSet) block.addedSet = true;
    if (dose.liftReview) block.liftReview=true;
    if (item.target?.maxDate) {
      block.maxDate=item.target.maxDate;
      block.maxReps=item.target.maxReps;
    } else if (item.target) {
      block.testDate = item.target.date;
      block.testGoal = dose.goal;
    }
    if (dose.atLimit) block.limit = known && selected.harder
      ? 'Достигнута верхняя граница. Сохрани этот объём или отметь уже освоенный вариант в настройках.'
      : 'Достигнута верхняя граница. Сохрани этот объём.';
    return block;
  }

  function strengthDay(bases, done) {
    const lowerIds = ['goblet-squat', 'deadlift', 'double-deadlift', 'split-squat', 'dumbbell-squat', 'calf-raise', 'pair-squat',
      'staggered-deadlift','pause-squat','pause-split','pair-split','slow-calf'];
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
    return metTarget(result, b) && result.effort !== 'hard' && result.quality!=='lost';
  }

  function comparisonKey(h,b,result) {
    const p=h.plan;
    return [p.routine || (p.month?'month':''),h.kind,b.id,b.sets,b.rest,!!b.circuit,b.window || 0,
      !!b.pace,b.coach || 0,b.response || '',b.scenes ? pairRounds(b).join(',') : '',result.sets].join('/');
  }

  function totalReps(r) {
    return r.perSet?.reduce((a,n)=>a+n,0) ?? r.sets * r.reps;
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
        if (h.bell ? !bellHard(h) && h.bell.quality==='clean' :
          blocks.length && blocks.every(b=>completed(h,b)) && !h.results.some(r=>r.quality==='uneven')) group.comfortable++;
      }
      for (const b of p.blocks) {
        const item = items.get(b.id);
        if (!item || item.group === 'warmup') continue;
        const result = h.results.find(r => r.id === b.id);
        if (!result || (result.sets && !b.reps && !result.work)) continue;
        const volume = !result.sets ? 0 : b.reps ? totalReps(result) : result.sets * result.work;
        const current = {date:h.date, result, volume, block:b, title:p.title};
        const format = comparisonKey(h,b,result);
        const previous = prior.get(format);
        let status;
        if (!result.sets) status = 'skip';
        else if (result.quality==='lost' || result.quality==='uneven') status = 'technique';
        else if (result.effort === 'hard') status = 'hard';
        else if (!metTarget(result,b)) status = 'short';
        else if (p.reduced) status = 'reduced';
        else if (!previous) status = 'first';
        else {
          const change = effort[result.effort] - effort[previous.result.effort];
          if (result.pairs && previous.result.pairs && volume===previous.volume) {
            const total = pairs=>pairs.reduce((a,n)=>a+n,0);
            current.pairChange = total(result.pairs)-total(previous.result.pairs);
          }
          if (current.pairChange) status = current.pairChange>0 && change<=0 ? 'more' : 'changed';
          else if (volume > previous.volume && change <= 0) status = 'more';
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
        if (!p.reduced && status!=='technique' && metTarget(result,b)) prior.set(format,current);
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

  // Timed circuits are measured in real time. They never use estimated seconds
  // per rep or feed single-set maxima. Level 3 is the published home dose.
  const bellMode=s=>s?.books==='daily' && !!s.month && s.bellMode!=='classic';
  const bellLimiters={none:'Остался запас',breath:'Дыхание',grip:'Хват',legs:'Ноги',arms:'Руки',trunk:'Корпус',other:'Другое'};
  function bellTask(id,level=3) {
    const {bellComplexes,benchmark}=globalThis.RoundsCatalog;
    if (!Object.hasOwn(bellComplexes,id) || !Number.isInteger(level) || level<1 || level>5) return;
    const def=bellComplexes[id], pick=(...values)=>values[level-1];
    const rounds=(n,make)=>Array.from({length:n},(_,i)=>make(i,n-i));
    const sets=pick(3,3,4,4,5), reps=level+3;
    let rows;
    switch (id) {
      case benchmark: rows=rounds(5,()=>[10,8,6]); break;
      case 'minotaur': rows=rounds(pick(5,6,7,8,9),(_,n)=>Array(5).fill(n)); break;
      case 'goblet': rows=rounds(pick(3,4,4,4,5),()=>Array(2).fill(pick(6,7,8,9,8))); break;
      case 'eagle': rows=rounds(pick(3,4,5,5,6),()=>[pick(4,5,6,7,7),pick(12,16,20,22,22)]); break;
      case 'humane': rows=rounds(pick(4,5,5,5,6),(_,n)=>[pick(8,12,15,18,18),n,n]); break;
      case 'climb': rows=rounds(5,i=>[pick(4,8,10,12,14)+2*i,pick(5,6,8,9,10)]); break;
      case 'core': rows=rounds(pick(4,5,6,6,7),()=>[pick(6,8,10,12,12),pick(2,3,3,4,4),pick(3,4,5,6,6),pick(2,2,3,3,3)]); break;
      case 'sprint': rows=pick([14,10,6,4],[20,14,10,6],[24,18,12,6],[26,20,14,8],[28,22,16,10]).map(n=>[n,pick(2,3,4,4,5)]); break;
      case 'target': {
        const ladder=pick([1,2,3],[2,3,4],[2,3,5],[2,4,6],[3,5,7]);
        rows=rounds(9,i=>[0,1,2].map(j=>Math.floor(i/3)===j ? ladder[i%3] : 1));
        break;
      }
      case 'byob': rows=rounds(pick(3,4,5,5,6),()=>[pick(6,8,10,12,12),pick(4,5,6,7,7),pick(6,8,10,12,12)]); break;
      case 'support': rows=rounds(sets,()=>[reps+2,reps,reps]); break;
      case 'wave': rows=rounds(sets,i=>[reps+2+i%2*4,reps,reps-1,reps+1]); break;
      case 'double-chain': rows=rounds(sets,()=>[reps,reps+1,reps+2,reps-2,reps*2]); break;
      case 'pause-row': rows=rounds(sets,i=>[reps+2,reps-1,reps-2+i]); break;
      case 'squat-pull': rows=rounds(sets,i=>[reps+1-i%2*2,reps-1+i%2*2,reps+3,reps]); break;
      case 'single-carry': rows=rounds(sets,()=>[reps,reps+2]); break;
      case 'paired-carry': rows=rounds(sets,()=>[reps,reps-1,2*reps+4]); break;
      case 'mixed-carry': rows=rounds(sets,i=>[reps+1,reps,reps+i,reps]); break;
      case 'short-swing': rows=rounds(sets,()=>[reps+2,2*reps]); break;
      case 'swing-wave': rows=rounds(sets,i=>[reps+6-i%2*4,reps-2,reps-1,reps]); break;
      case 'floor': rows=rounds(sets,()=>[reps,reps-2,reps+1]); break;
      case 'stable': rows=rounds(sets,()=>[reps-1,reps,reps+1,reps-2]); break;
      case 'diagonal': rows=rounds(sets,()=>[reps+2,reps,reps,reps-2,reps-1]); break;
      case 'rise': rows=rounds(sets,()=>[reps+2,reps-2]); break;
      case 'turnover': rows=rounds(sets,i=>[reps+8-2*i,reps-2,reps,reps-1+i]); break;
    }
    const sides=def.moves.map(key=>['row','suitcase-march','bird-dog'].includes(key)?2:1);
    const sizes=rows.map(row=>row.reduce((sum,n,j)=>sum+n*sides[j],0));
    return {...def,id,level,rows,sides,sizes,total:sizes.reduce((a,b)=>a+b),limit:def.limit||1200};
  }

  function bellProbe(id=globalThis.RoundsCatalog.benchmark,level=3,round=1) {
    const task=bellTask(id,level);
    if (!task || !Number.isInteger(round) || round<1 || round>task.rows.length) return;
    // Keep the original round number for the picker and voice. The player
    // gets only one row, so it cannot start another lap or carry a rep over.
    const varies=task.rows.some(row=>row.some((n,i)=>n!==task.rows[0][i]));
    const total=task.sizes[round-1];
    return {...task,probe:true,round:varies?round:1,roundCount:varies?task.rows.length:1,
      rows:[task.rows[round-1]],sizes:[total],total,rest:0};
  }

  function bellRest(task,splits) {
    if (!splits.length || splits.length===task.rows.length) return 0;
    if (task.rest!=='match') return (task.rest||0)*1000;
    // Moving Target pairs each work interval with a rest of the same length.
    let start=0;
    for (const end of splits) start=end+(end-start);
    return start-splits.at(-1);
  }

  // Splits include the mandatory recovery. Compare work only, and only
  // when the proportion of each movement is the same as in round one.
  function bellPace(task,splits,roundReps) {
    const varying=task.sizes.some(n=>n!==task.sizes[0]);
    const rows=splits.map((end,i)=>{
      const ms=end-(splits[i-1]||0)-bellRest(task,splits.slice(0,i));
      const count=roundReps?.[i]??task.sizes[i];
      const full=count===task.sizes[i];
      const comparable=full && task.rows[i].every((n,j)=>n*task.sizes[0]===task.rows[0][j]*count);
      return {ms,count,full,comparable};
    });
    const first=rows[0],last=rows.at(-1);
    for (const row of rows) if (row.comparable && first.comparable && first.ms>0) {
      row.delta=Math.round(100*(row.ms*first.count/(first.ms*row.count)-1));
    }
    return {rows,varying,delta:rows.length>1 ? last.delta : undefined};
  }

  function boxingPace(block,result) {
    if (!block || block.id!=='shadow-boxing' || !result || result.sets<2) return;
    const sets=pairRounds(block,result.sets);
    const pairs=result.pairs;
    const report={};
    if (pairs?.length===sets.length && pairs.length>=2) {
      report.pairs={start:sets[0],end:sets.at(-1),first:pairs[0],last:pairs.at(-1)};
    }
    // Unknown cues, incomplete tracking and situational drills are not
    // misses. A round without observations has no guard or reaction score.
    const camera=(result.camera||[]).filter(r=>sets.includes(r?.set) &&
      validCamera(r,r.set) && r.seen>=85 && !r.unknown);
    const compare=(metric,value)=>{
      const measured=camera.filter(r=>value(r)!==undefined);
      if (measured.length<2) return;
      const a=measured[0],b=measured.at(-1);
      report[metric]={start:a.set,end:b.set,first:value(a),last:value(b)};
    };
    const cues=r=>r.ok+r.late+r.guard+r.order;
    compare('reaction',r=>cues(r) && r.reaction ? r.reaction : undefined);
    compare('missed',r=>cues(r) ? [cues(r)-r.ok,cues(r)] : undefined);
    compare('guard',r=>r.returns+r.drops ? [r.returns,r.returns+r.drops] : undefined);
    if (Object.keys(report).length) return report;
  }

  function validBell(h) {
    const p=h.plan, r=h.bell;
    if (!p?.bell || !r || p.kind!=='strength' || !p.daily || !p.month || !p.number ||
        p.blocks.length || p.measuredLift || p.bell.version!==1 || typeof p.routine!=='string') return false;
    const t=bellTask(p.routine,p.bell.level);
    if (!t || p.seconds!==600+t.limit || (t.id===RoundsCatalog.benchmark && (p.bell.level!==3 || p.reduced)) ||
        !Number.isInteger(r.ms) || r.ms<1 || r.ms>t.limit*1000 || !Number.isInteger(r.reps) || r.reps<1 || r.reps>t.total ||
        !Number.isInteger(r.effort) || r.effort<1 || r.effort>10 || !['clean','uneven','lost'].includes(r.quality) ||
        typeof r.limiter!=='string' || !Object.hasOwn(bellLimiters,r.limiter) ||
        !Array.isArray(r.splits) || r.splits.length>t.rows.length) return false;
    // A detected switch ends a time split even if a rep was missed.
    // Only the confirmed volume counts. Old, fully manual laps omit it.
    if (r.roundReps!==undefined && (!Array.isArray(r.roundReps) || r.roundReps.length!==r.splits.length)) return false;
    let reps=0, start=0;
    for (const [i,end] of r.splits.entries()) {
      if (!Number.isInteger(end) || end<=start || end>r.ms) return false;
      const actual=r.roundReps===undefined?t.sizes[i]:r.roundReps[i];
      if (!Number.isInteger(actual) || actual<0 || actual>t.sizes[i]) return false;
      reps+=actual;
      start=end+bellRest(t,r.splits.slice(0,i+1));
    }
    if (r.splits.length===t.rows.length) return r.reps===reps && r.ms===start;
    return r.reps>=reps && r.reps<reps+t.sizes[r.splits.length] && (r.reps===reps || r.ms>start);
  }

  const bellHard=h=>h.bell.effort>=8 || h.bell.quality==='lost' || h.fit==='lighter' ||
    h.bell.reps<bellTask(h.plan.routine,h.plan.bell.level).total;
  const bellEasy=h=>!h.plan.reduced && !bellHard(h) && h.bell.effort<=6 && h.bell.quality==='clean' && h.fit!=='dislike';
  const benchmarkDay=h=>h.plan?.routine===RoundsCatalog.benchmark && h.bell;

  function fullBell(h,task) {
    return h.plan?.routine===task.id && h.plan.bell?.level===task.level && !h.plan.reduced &&
      h.bell?.quality==='clean' && h.bell.reps===task.total && validBell(h);
  }
  function bestBell(history,task,before) {
    if (task.probe) return;
    let best;
    for (const h of history) if (h.date<before && fullBell(h,task) && (!best || h.bell.ms<best.ms)) best=h.bell;
    return best;
  }

  // The split of the fastest full session includes its mandatory pauses.
  // The current lap and pace drift exclude those pauses.
  function bellCheckpoint(task,splits,laps,best) {
    if (task.probe || !splits.length) return;
    const {rows,delta}=bellPace(task,splits);
    const last=rows.at(-1);
    const round=rows.length;
    const check=laps.slice(0,round).some((lap,i)=>lap && (lap.review.length ||
      lap.counts.some((parts,j)=>parts.some(n=>n!==task.rows[i][j]))));
    const diff=best && splits.at(-1)-best.splits[round-1];
    return {round,ms:last.ms,check,delta:check?undefined:delta,diff:check?undefined:diff};
  }

  // Reserve at the cap is a dosing rule for this app, not an athletic norm.
  // Never trade worse form or higher effort for a faster clock.
  function bellStage(id) {
    const path=RoundsCatalog.bellPaths.find(p=>p.ids.includes(id));
    if (!path) return;
    const index=path.ids.indexOf(id);
    return {path,tier:index+1,previous:path.ids[index-1],next:path.ids[index+1]};
  }

  function bellLoad(history,id) {
    let level=2, previous, streak=0, trained=false, ready=false;
    const stage=bellStage(id);
    let why='До первого замера начинаем с сокращённого объёма.';
    for (const h of history) {
      const r=h.bell;
      if (!r) continue;
      if (benchmarkDay(h)) {
        // A retest calibrates unfamiliar complexes. It cannot replace direct
        // evidence from a particular complex or cancel a reduction there.
        if (trained) { previous=h; continue; }
        const before=previous?.bell;
        if (bellHard(h)) {
          level=r.quality==='lost' || r.effort>=9 || r.reps<120 ? 1 : previous ? Math.max(1,Math.min(2,level-1)) : 2;
          why=r.reps<150?'Замер неполный. Уменьшили объём.':'Замер дался тяжело. Уменьшили объём.';
        } else if (r.quality!=='clean' || h.fit==='dislike') {
          level=Math.min(level,2);
          why='Сначала закрепи технику на меньшем объёме.';
        } else if (before?.reps===150 && before.quality==='clean' && before.effort<8 && previous.fit!=='lighter') {
          if (r.effort<=before.effort && (r.ms<=before.ms*.97 || r.ms<=before.ms && r.effort<before.effort)) {
            if (level<5) level++;
            why=level===5?'Замер улучшился. Верхняя ступень для этого веса.':'Замер улучшился без роста усилия. Прибавили одну ступень.';
          } else if (r.ms>before.ms*1.1 && r.effort>before.effort) {
            level=Math.max(1,level-1);
            why='Понадобилось больше времени и сил. Снизили объём.';
          } else why='Сохраняем объём. Для прибавки пройди замер с тем же усилием на 3% быстрее или легче за то же время.';
        } else {
          level=r.ms<=960000 && r.effort<=5 ? 4 : r.ms<=1080000 ? 3 : 2;
          why=level===4?'В замере осталось не меньше 4 минут при небольшом усилии. Увеличили объём.':
            level===3?'В замере ты прошёл пять кругов ровно с запасом не меньше двух минут. Берём полный объём.':
            'В замере до лимита осталось меньше двух минут. Начни с сокращённого объёма.';
        }
        previous=h;
        continue;
      }
      if (!id || h.plan.routine!==id) continue;
      const actual=h.plan.bell.level;
      if (h.plan.reduced && !bellHard(h)) {
        if (!ready) streak=0;
        continue;
      }
      ready=false;
      if (bellHard(h)) {
        level=Math.max(1,(h.plan.reduced ? level : actual)-1);
        trained=!!previous;
        why='Этот комплекс дался тяжело или остался незавершённым. Берём меньший объём.';
        streak=0;
      } else if (!previous) {
        streak=0;
      } else {
        // Old diaries used a shared level. Resume at the dose actually performed.
        if (level!==actual) streak=0;
        level=actual;
        trained=true;
        streak=bellEasy(h) ? streak+1 : 0;
        if (streak>=2 && level>=3) {
          ready=true;
          why=stage?.next?'Готов к новому комплексу «'+RoundsCatalog.bellComplexes[stage.next].name+'». Объём здесь сохраняем.':
            'Освоен четвёртый уровень. Сохраняем объём. В новом цикле приоритет у других направлений.';
        } else if (streak===2) {
          level++;
          streak=0;
          why='Дважды прошёл этот комплекс с чистой техникой и усилием до 6 из 10. Добавили одну ступень.';
        } else if (streak===1) {
          why='Ещё одно полное выполнение с чистой техникой и усилием до 6 из 10 '+(level<3?'увеличит объём.':
            stage?.next?'откроет комплекс «'+RoundsCatalog.bellComplexes[stage.next].name+'».':'закрепит четвёртый уровень.');
        } else why='Повтори свой объём в этом комплексе. Для перехода нужны два лёгких выполнения подряд.';
      }
    }
    if (!trained && stage?.tier>=3 && level>3) {
      level=3;
      why='Первое занятие с более сложными движениями. Начинаем с обычного объёма.';
    }
    return {level,why,previous,ready,trained,streak};
  }

  function bellFocus(state,history=state.history) {
    const {bellPaths}=globalThis.RoundsCatalog;
    const goal=goalOf(state);
    const order=goal==='strength'?[0,2,1,4,3,5]:goal==='endurance'?[0,3,5,4,2,1]:[0,1,2,3,4,5];
    // The two directions are stable within the cycle. Only a confirmed result
    // can earn the next exercise sequence, never a forecast or a camera probe.
    const logs=history.filter(h=>h.bell).sort((a,b)=>a.date.localeCompare(b.date));
    const before=logs.filter(h=>h.date<state.month);
    const prior=before.filter(h=>!benchmarkDay(h));
    const last=path=>prior.findLast(h=>path.ids.includes(h.plan.routine));
    const recent=prior.slice(-12);
    function penalty(path) {
      const h=last(path);
      if (!h) return 0;
      if (h.fit==='dislike') return 12;
      if (bellHard(h) || h.bell.quality!=='clean') return 10;
      const frequent=days=>days.filter(e=>path.ids.includes(e.plan.routine)).length>=3;
      const mastered=h.plan.routine===path.ids.at(-1) && bellLoad(before,h.plan.routine).ready;
      // After all six tracks are mastered, still rotate the two main places.
      return (mastered?4:0)+(frequent(recent)?2:0)+(frequent(prior.slice(-24,-12))?1:0);
    }
    const ranked=order.map(i=>bellPaths[i]).sort((a,b)=>penalty(a)-penalty(b));
    const first=logs.find(benchmarkDay);
    const base=first?bellLoad([first]).level:2;
    const stepping=new Map();
    function current(path) {
      const attempts=logs.filter(h=>!h.plan.reduced && path.ids.includes(h.plan.routine));
      const index=attempts.length ? Math.max(...attempts.map(h=>path.ids.indexOf(h.plan.routine))) :
        base===1?0:base>=4?2:1;
      const id=path.ids[index], next=path.ids[index+1];
      if (!next || !bellLoad(logs,id).ready) return id;
      stepping.set(next,id);
      return next;
    }
    const chosen=state.bellPair;
    const manual=!!state.month && chosen?.month===state.month && Array.isArray(chosen.ids) && chosen.ids.length===2 &&
      chosen.ids[0]!==chosen.ids[1] && chosen.ids.every(id=>bellStage(id));
    const main=manual ? chosen.ids : ranked.slice(0,2).map(current);
    const extras=ranked.filter(path=>!main.some(id=>path.ids.includes(id))).sort((a,b)=>
      Number(last(a)?.fit==='dislike')-Number(last(b)?.fit==='dislike') ||
      (last(a)?.date||'').localeCompare(last(b)?.date||'')).map(current);
    return {main,manual,extras,stepping};
  }

  function bellQueue(state,history,projected) {
    const {benchmark,bellComplexes}=globalThis.RoundsCatalog;
    const {main,extras,stepping}=bellFocus(state,history);
    const actual=history.filter(h=>h.bell);
    const work=actual.filter(h=>h.plan.month===state.month && !benchmarkDay(h));
    let next=actual.findLast(benchmarkDay)?.date, index=work.length, last=work.at(-1)?.plan.routine;
    for (const d of projected || []) if (!d.done && d.kind==='strength') {
      if (d.id===benchmark) next=d.date;
    }
    return (date,due,number)=>{
      const choice=state.bellChoice;
      const selected=choice?.date===date && typeof choice.id==='string' && Object.hasOwn(bellComplexes,choice.id) && choice.id;
      const rested=ordinal(date)-ordinal(due)<7 &&
        !(number===1 && difficult(history.at(-1))) && !(number<=2 && difficult(history.findLast(h=>h.kind==='strength'))) &&
        !recoveryLoad(history,date);
      if (rested && (!next || date>=addDays(next,14)) && (!selected || selected===benchmark)) {
        next=date;
        return benchmark;
      }
      const extra=extras[Math.floor(index/3)%extras.length];
      let id=selected && selected!==benchmark ? selected : main[index%3] || extra;
      if (!selected && last===id) id=extras.find(k=>k!==last && k!==extra);
      if (!rested && !selected && stepping.has(id)) id=stepping.get(id);
      index++;
      last=id;
      return id;
    };
  }

  function bellPlan(day,state,past,month) {
    const control=day.id===RoundsCatalog.benchmark, load=bellLoad(past,day.id);
    const ahead=day.number-month.done, gap=ordinal(day.date)-ordinal(day.due)>=7;
    const fatigue=recoveryLoad(past,day.date);
    const reduced=!control && !!(gap || fatigue || ahead===1 && difficult(past.at(-1)) ||
      ahead<=2 && difficult(past.findLast(h=>h.kind==='strength')));
    const level=control ? 3 : reduced ? (fatigue?.soft ? Math.max(1,load.level-1) : 1) : load.level;
    const task=bellTask(day.id,level);
    const previous=bellStage(day.id)?.previous;
    const promoted=previous && !load.trained && bellLoad(past,previous).ready;
    const why=control ? (load.previous?'Повторный замер. Сохрани те же гири, порядок и амплитуду.':'Первый замер задаст начальную нагрузку. Максимумы заполнять не нужно.') :
      reduced ? (gap?'После перерыва начни с меньшего объёма.':'Учитываем усталость. Сегодня облегчённый комплекс, без прибавки.') :
      promoted?'Дважды легко прошёл «'+RoundsCatalog.bellComplexes[previous].name+'» с чистой техникой. Переходим к новой связке.':load.why;
    return {date:day.date,daily:true,month:state.month,number:day.number,kind:'strength',goal:goalOf(state),
      title:task.name,routine:day.id,bell:{version:1,level},blocks:[],seconds:task.limit+600,minutes:task.limit/60+10,
      transition:0,nextStrength:addDays(day.date,2),reduced,restart:gap,why};
  }

  function monthIds(state,asOf=todayKey()) {
    const {routines, monthBells, boxing} = globalThis.RoundsCatalog;
    const templates = [...boxing,...routines.filter(r=>monthBells.includes(r.id))];
    const ids = new Set(templates.flatMap(r=>r.slots.map(slot=>slot.id)));
    if (state) {
      const past = pastSessions(state,addDays(asOf,1));
      const check = lastCheck(state,'strength',asOf,asOf,past);
      const profile=strengthProfile(state,asOf,past);
      const targets = strengthTargets(check,past,asOf,profile);
      for (const [slot,target] of targets) {
        ids.delete(slot);
        ids.add(target.id);
      }
      for (const h of past) {
        if (h.plan?.daily && h.kind==='strength' && ordinal(asOf)-ordinal(h.date)<28) {
          for (const b of h.plan.blocks) if (b.slot || b.id==='suitcase-march') ids.add(b.id);
        }
      }
      if (profile) for (const [id,lift] of profile.lifts) if (lift.count<3) ids.delete(id);
    }
    return [...ids];
  }

  // Starting or upgrading a program never replaces today's saved workout.
  function startMonth(s, asOf = todayKey()) {
    const free = s.history.some(h=>h.date===asOf) ? addDays(asOf,1) : asOf;
    const {dayChoice,bellChoice,bellPair,...saved}=s;
    return {...saved, books:'daily', month:s.start>free ? s.start : free};
  }

  function openDiary(saved, asOf = todayKey()) {
    const s = saved || {start:asOf, known:[], history:[]};
    if (!s.month && (s.routine || s.books===false)) return s;
    if (!s.month || s.books!=='daily') return startMonth(s,asOf);
    const cycle = monthSchedule(s,asOf);
    if (cycle.done!==cycle.days.length || asOf<cycle.end) return s;
    const {bellPair,...next}=s;
    return {...next,month:cycle.end};
  }

  function goalOf(state) {
    const goal=state?.goal;
    return typeof goal==='string' && Object.hasOwn(globalThis.RoundsCatalog.goals,goal) ? goal : 'general';
  }

  const otherKind=kind=>kind==='boxing'?'strength':'boxing';
  function chooseKind(state,kind,asOf=todayKey()) {
    if (!state?.month || !['boxing','strength'].includes(kind) || state.history.some(h=>h.date===asOf) ||
        liftTests(state,asOf).some(t=>t.date===asOf)) return null;
    const {dayChoice,...original}=state;
    const due=monthSchedule(original,asOf).days.find(d=>d.date===asOf);
    if (!due) return null;
    return kind===due.kind?original:{...original,dayChoice:{date:asOf,kind}};
  }

  // Only saved lessons advance the sequence. A missed day shifts all later dates.
  function monthSchedule(state, asOf = todayKey(), firstKind, projected) {
    if (!state.month) return null;
    const {month,monthBells,boxing} = globalThis.RoundsCatalog;
    const history = pastSessions(state,addDays(asOf,1));
    const prior = history.findLast(h=>h.date<state.month);
    const first = firstKind || (prior && prior.kind!=='strength' ? 'strength' : 'boxing');
    const logged = history.filter(h=>h.plan?.daily && h.plan.month===state.month);
    const chooseBell=bellMode(state) && bellQueue(state,history,projected);
    const pending=liftTests(state,asOf).some(t=>t.embedded && t.date===asOf);
    const goal=globalThis.RoundsCatalog.goals[goalOf(state)];
    const rotation={boxing:goal.box || boxing.map(b=>b.id),strength:goal.bells || monthBells};
    const last={}, count={boxing:0,strength:0};
    let upcoming=first;
    // Test days have their own results and do not consume a lesson or count as a missed day.
    const testDays = new Set((Array.isArray(state.checks) ? state.checks : [])
      .filter(c=>c?.version && !c.after && validCheck(c) && c.date<=asOf).map(c=>c.date));
    for (const date of testDates(state,asOf)) testDays.add(date);
    for (const h of history) testDays.delete(h.date);
    let next = state.month;
    const days = Array.from({length:month.length*7}, (_,i)=>{
      while (testDays.has(next)) next=addDays(next,1);
      const due = next;
      const date = logged[i]?.date || (due<asOf ? (testDays.has(asOf)?addDays(asOf,1):asOf) : due);
      next = addDays(date,1);
      // Changing today must not consume the next drill of the other sport.
      const selected=date===asOf && state.dayChoice?.date===date && state.dayChoice.kind;
      const requested=logged[i]?.kind || selected;
      const kind=requested==='boxing' || requested==='strength' ? requested : upcoming;
      upcoming=otherKind(kind);
      const index=count[kind]++, series=rotation[kind];
      let id = logged[i]?.plan.routine || series[index%series.length];
      // Changing the focus halfway through a cycle must not repeat yesterday's drill of this kind.
      if (!logged[i] && last[kind]===id) id=series.find(key=>key!==id && key!==series[(index+1)%series.length]);
      if (chooseBell && kind==='strength' && !logged[i] && !(pending && date===asOf))
        id=chooseBell(date,due,i-logged.length+1);
      last[kind]=id;
      return {id,kind,date,due,week:Math.floor(i/7)+1,number:i+1,done:!!logged[i]};
    });
    return {days,done:logged.length,end:next,testDays};
  }

  function difficult(session) {
    if (session?.bell) return bellHard(session);
    return session?.fit === 'lighter' || session?.plan?.blocks.some(b => !completed(session, b));
  }

  const checkVersion = 3;
  // Version 4 counts completed instructions. Versions 2 and 3 counted free-paced pairs.
  const paceTest = {
    version:4, ready:5, lead:6, keys:['two','block','four'],
    steps:[6,4,3].map((interval,i)=>({
      id:'shadow-boxing',set:i+1,sets:3,work:120,rest:60,interval,target:108/interval
    }))
  };
  for (const step of paceTest.steps) {
    step.minimum=Math.ceil(step.target*0.9);
    step.events=Array.from({length:step.target},(_,i)=>{
      const key=paceTest.keys[i%paceTest.keys.length];
      return {at:paceTest.lead+i*step.interval,key};
    });
  }
  const sample=paceTest.steps[1];
  paceTest.sample={interval:sample.interval,work:sample.interval*paceTest.keys.length,
    target:paceTest.keys.length,events:paceTest.keys.map((key,i)=>({key,at:i*sample.interval}))};
  const pacedCheck=c=>c?.version===paceTest.version && c.kind==='boxing';

  // No images, landmarks, per-frame timestamps or calibration profiles belong
  // in the diary. A test and a practice round use the same aggregate counters.
  function validCamera(r,set,target) {
    if (!r || r.set!==set || !Number.isInteger(set) || set<1 || set>20) return false;
    const limits={set:20,seen:100,hits:1800,pairs:900,returns:1800,drops:1800,
      ok:36,order:36,guard:36,late:36,unknown:36,reaction:6000};
    if (Object.keys(r).length!==Object.keys(limits).length ||
        !Object.entries(limits).every(([k,max])=>Object.hasOwn(r,k) && Number.isSafeInteger(r[k]) && r[k]>=0 && r[k]<=max)) return false;
    const total=r.ok+r.order+r.guard+r.late+r.unknown;
    return r.pairs*2<=r.hits && r.returns+r.drops<=r.hits && (target===undefined ? total<=12 : total===target);
  }

  function paceOpportunities(step,seconds) {
    return Math.max(0,Math.min(step.target,Math.floor((seconds-paceTest.lead)/step.interval)));
  }

  function pacePassed(step,r) {
    return r.seconds===step.work && r.count>=step.minimum && (r.effort==='easy' || r.effort==='right');
  }

  function paceScore(c) {
    let passed=0, pairs=0;
    for (const r of c.rounds) {
      const step=paceTest.steps[passed];
      if (!pacePassed(step,r)) break;
      passed++;
      // Each cycle has 2 + 2 + 4 punches. A missed cue could be the four-punch one.
      pairs=step.target/3*4-2*(step.target-r.count);
    }
    return {passed,pairs,ratio:c.rounds.every(r=>r.effort==='easy')?0.8:0.7};
  }
  const checks = {
    boxing:{id:'shadow-boxing',title:'Бокс',task:'Бокс по командам'},
    strength:{id:'deadlift',title:'Гири',task:'Силовая выносливость'}
  };
  function checkSteps(kind, variants={}) {
    if (kind==='boxing') return paceTest.steps;
    const ids = [variants.double?'double-deadlift':'deadlift', variants.full?'pushup':'knee-pushup', 'bell-row'];
    const sets = 2;
    return ids.flatMap((id,index)=>Array.from({length:sets},(_,i)=>({
      id, set:i+1, sets, work:45,
      rest:index===ids.length-1 && i===sets-1 ? 60 : 120
    })));
  }

  function recordedSteps(c) {
    return checkSteps(c.kind,{double:c.rounds[0]?.id==='double-deadlift',full:c.rounds[2]?.id==='pushup'});
  }

  // Only for reading the former stop-at-target checks in an existing diary.
  function legacyLimit(id) {
    return id==='shadow-boxing' ? 200 : id==='double-deadlift' ? 8 : 10;
  }

  function timedCheck(c) {
    return pacedCheck(c) || c.version===checkVersion || (c.version===2 && c.kind==='boxing');
  }

  function validCheck(c) {
    if (!c || typeof c.kind!=='string' || !Object.hasOwn(checks,c.kind) || typeof c.date!=='string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(c.date) || todayKey(new Date(c.date+'T12:00:00'))!==c.date ||
        !['clean','lost','short'].includes(c.quality) || typeof c.recovered!=='boolean' ||
        (c.after!==undefined && typeof c.after!=='boolean')) return false;
    const effort = value=>['easy','right','hard'].includes(value);
    if (c.version===undefined) return Number.isInteger(c.seconds) && c.seconds>=1 && c.seconds<=90 && effort(c.effort);
    const paced=pacedCheck(c);
    if ((!paced && ![2,checkVersion].includes(c.version)) || !Array.isArray(c.rounds) || !c.rounds.length) return false;
    const steps = recordedSteps(c);
    if (c.rounds.length>steps.length || (!paced && c.quality!=='short' && c.rounds.length!==steps.length)) return false;
    return c.rounds.every((r,i)=>{
      const step = steps[i];
      if (!paced && r?.camera!==undefined) return false;
      if (paced && r) {
        const total=paceOpportunities(step,r.seconds);
        if (!total || r.count>total) return false;
        if (r.camera!==undefined && (!validCamera(r.camera,i+1,total) || r.camera.ok!==r.count ||
            r.camera.seen<85 || r.camera.unknown)) return false;
        const stopped=!pacePassed(step,r);
        if (stopped && i<c.rounds.length-1) return false;
        if (!stopped && i===c.rounds.length-1 && i<steps.length-1 && c.quality!=='short') return false;
      }
      return r && r.id===step.id && Number.isInteger(r.seconds) && r.seconds>=1 && r.seconds<=step.work &&
        (!timedCheck(c) || r.seconds===step.work || (c.quality==='short' && i===c.rounds.length-1)) &&
        Number.isSafeInteger(r.count) && r.count>=0 && (c.version!==2 || r.count<=legacyLimit(r.id)) && effort(r.effort);
    });
  }

  // Coaching rules for these tasks only. An old single trial never unlocks a higher dose.
  function checkLevel(c) {
    if (!validCheck(c)) return null;
    if (c.quality!=='clean' || !c.recovered) return 'ease';
    if (!c.version) return c.effort==='hard' ? 'ease' : 'base';
    if (c.rounds.some(r=>!r.count || r.effort==='hard')) return 'ease';
    if (pacedCheck(c)) {
      const {passed,ratio}=paceScore(c);
      return !passed ? 'ease' : passed===paceTest.steps.length && ratio===0.8 ? 'build' : 'base';
    }
    if (c.rounds.some(r=>r.effort!=='easy')) return 'base';
    if (!timedCheck(c)) {
      return c.rounds.every(r=>r.count===legacyLimit(r.id) && r.seconds>=r.count*3) ? 'build' : 'base';
    }
    // Compare output over equal intervals. Speed per rep is not a technique score.
    const steady = c.kind==='boxing'
      ? c.rounds.every(r=>r.count>=30 && r.count>=c.rounds[0].count*0.9)
      : c.rounds.every((r,i)=>r.count>=globalThis.RoundsCatalog.items.find(item=>item.id===r.id).min &&
          (i%2===0 || steadyPair(c.rounds[i-1],r)));
    return steady ? 'build' : 'base';
  }

  function lastCheck(state,kind,date,asOf=date,past=[]) {
    let latest;
    for (const c of Array.isArray(state.checks) ? state.checks : []) {
      if (c?.kind===kind && c.date<=date && c.date<=asOf && (!latest || c.date>=latest.date) && validCheck(c)) latest=c;
    }
    if (!latest) return;
    if (ordinal(date)-ordinal(latest.date)<28) return latest;
    // Continue an established exercise across months, never restart an old test after a break.
    if (past.some(h=>h.kind===kind && ordinal(date)-ordinal(h.date)<28 &&
      h.plan?.blocks.some(b=>b.testDate===latest.date))) return latest;
  }

  function steadyPair(first,second) {
    return first.effort==='easy' && second.effort==='easy' && second.count>=first.count*0.9;
  }

  function workingSession(h) {
    return h.kind==='strength' && h.plan?.daily && !h.plan.reduced && h.plan.blocks.some(b=>b.reps) &&
      !h.plan.blocks.some(b=>b.circuit && b.sets===1);
  }

  function diaryDate(value,start,date) {
    return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(ordinal(value)) && keyOf(ordinal(value))===value && value>=start && value<=date;
  }

  function validMaximum(base,start,date) {
    return base && Number.isInteger(base.count) && base.count>=1 && base.count<=200 &&
      diaryDate(base.date,start,date) && (base.after===undefined || typeof base.after==='boolean');
  }

  function maximumValue(value) {
    return /^[1-9]\d{0,2}$/.test(value) && Number(value)<=200 ? Number(value) : 0;
  }

  // A test measures a single clean set with the actual equipment. A side is a full set.
  const testProtocol = {maxSets:5, ready:10, rest:120, limit:limitSeconds,
    warmup:[{id:'march',seconds:120},{id:'cross-march',seconds:120},{id:'march',seconds:60}]};
  const warmupSeconds=testProtocol.warmup.reduce((sum,w)=>sum+w.seconds,0);

  function liftTestSteps(ids) {
    if (!Array.isArray(ids) || !ids.length || ids.length>testProtocol.maxSets || new Set(ids).size!==ids.length) return [];
    const steps=[];
    for (const [index,id] of ids.entries()) {
      const item=globalThis.RoundsCatalog.items.find(i=>i.id===id);
      if (!item || !weighted(item)) return [];
      const number=index+1;
      steps.push({id,number,side:item.side?'right':''});
      if (item.side) steps.push({id,number,side:'left'});
    }
    return steps.length<=testProtocol.maxSets ? steps : [];
  }

  function suggestLiftTest(state,upcoming,date=todayKey()) {
    const profile=strengthProfile(state,date);
    const {items,progressions}=globalThis.RoundsCatalog;
    const all=items.filter(weighted).map(i=>i.id);
    const order=[...new Set([...upcoming,...state.known,...all])].filter(id=>all.includes(id));
    const missing=order.filter(id=>{
      const entry=profile?.entries.get(id);
      return !entry || entry.expired;
    });
    const priority=missing.filter(id=>upcoming.includes(id));
    const targets=priority.length ? priority : missing.length ? missing :
      order.sort((a,b)=>profile.entries.get(a).date.localeCompare(profile.entries.get(b).date));
    // Alternate equipment where possible. Do not prescribe two variants of the same movement.
    const selected=[], paths=Object.values(progressions);
    const bells=id=>items.find(i=>i.id===id).load.includes('гир');
    while (selected.length<4) {
      const candidates=targets.filter(id=>!selected.includes(id) && liftTestSteps([...selected,id]).length &&
        !paths.some(path=>path.includes(id) && selected.some(chosen=>path.includes(chosen))));
      if (!candidates.length) break;
      const last=selected.at(-1);
      selected.push(last && candidates.find(id=>bells(id)!==bells(last)) || candidates[0]);
    }
    return selected;
  }

  function validLiftTest(test,start,date) {
    if (!test || !diaryDate(test.date,start,date) || !Array.isArray(test.rows) || test.rows.length>testProtocol.maxSets) return false;
    if (test.embedded!==undefined && (test.embedded!==true || test.rows.length!==1)) return false;
    const sets=liftTestSteps(test.rows.map(r=>r?.id)).length;
    if (!sets) return false;
    const valid=test.rows.every(row=>{
      const item=globalThis.RoundsCatalog.items.find(i=>i.id===row.id);
      if (test.embedded) {
        const path=typeof row.slot==='string' && globalThis.RoundsCatalog.progressions[row.slot];
        if (!Number.isInteger(row.warmup) || row.warmup<0 || row.warmup>warmupSeconds ||
            (row.finishedAt!==undefined && (!Number.isSafeInteger(row.finishedAt) || row.finishedAt<1)) ||
            (row.slot!==undefined && (!Array.isArray(path) || !path.includes(row.id)))) return false;
      }
      if (row.liftCamera!==undefined && !globalThis.RoundsLifting?.valid(row.id,row.liftCamera,row.counts,true)) return false;
      return Array.isArray(row.counts) && Array.isArray(row.seconds) &&
        row.counts.length===(item.side?2:1) && row.seconds.length===row.counts.length &&
        row.counts.every(n=>Number.isInteger(n) && n>=1 && n<=200) &&
        row.seconds.every(n=>Number.isInteger(n) && n>=1);
    });
    if (!valid) return false;
    const work=test.rows.flatMap(row=>row.seconds).reduce((a,b)=>a+b,0);
    const extra=test.embedded ? test.rows[0].warmup+testProtocol.rest : 0;
    return extra+work+sets*testProtocol.ready+(sets-1)*testProtocol.rest<=testProtocol.limit;
  }

  function liftTests(state,date=todayKey()) {
    return Array.isArray(state?.liftTests) ? state.liftTests.filter(t=>validLiftTest(t,state.start,date)) : [];
  }

  function testDates(state,date) {
    return liftTests(state,date).filter(t=>!t.embedded).map(t=>t.date);
  }

  // Commit a snapshot of the completed movements against the diary from the start of this test.
  function applyLiftTest(state,test,asOf=todayKey()) {
    if (!state || !validLiftTest(test,state.start,asOf)) return null;
    const {date,rows}=test;
    const after=state.history.some(h=>h.date===date);
    const liftMaxima={...state.liftMaxima};
    for (const row of rows) {
      liftMaxima[row.id]={date,count:Math.min(...row.counts),after,measured:true};
    }
    const previous=Array.isArray(state.liftTests) ? state.liftTests : [];
    return {...state,liftMaxima,liftTests:[...previous,test]};
  }

  // A measured movement replaces its normal sets. Only the remaining work gets a
  // fixed audio track. Its first two minutes cover recovery and preparation.
  function workoutTest(state,p,date=todayKey()) {
    if (!state || p.date!==date || p.kind!=='strength' || p.afterTest || !p.blocks.length ||
        state.history.some(h=>h.date===date)) return;
    const tests=liftTests(state,date).filter(t=>t.date===date);
    const saved=tests.find(t=>t.embedded)?.rows[0];
    const {items}=globalThis.RoundsCatalog;
    const catalog=new Map(items.map(item=>[item.id,item]));
    const past=pastSessions(state,date);
    const previous=past.findLast(h=>h.kind==='strength');
    if (!saved && (tests.length || p.reduced || p.restart || difficult(previous) || difficult(past.at(-1)) ||
        p.blocks.some(b=>b.advanced || b.circuit && b.sets===1))) return;
    const entries=strengthProfile(state,date,past)?.entries;
    const candidates=saved ? [saved] : p.blocks.filter(b=>{
      if (!b.reps || !weighted(catalog.get(b.id)) || b.testDate) return false;
      const entry=entries?.get(b.id);
      if (entry && !entry.expired) return false;
      const last=past.findLast(h=>h.results.some(r=>r.id===b.id));
      const result=last?.results.find(r=>r.id===b.id);
      return !result || result.sets && result.effort!=='hard' && (!result.quality || result.quality==='clean');
    });
    for (const {id,slot} of candidates) {
      const blocks=p.blocks.filter((b,i)=>b.id!==id && (i || catalog.get(b.id).group!=='warmup'));
      if (!blocks.some(b=>b.reps || !b.relax && catalog.get(b.id).group==='sport')) continue;
      const main={...p,blocks,afterTest:true};
      main.seconds=workoutPhases(main).reduce((sum,phase)=>sum+phase.seconds,0);
      main.minutes=Math.ceil(main.seconds/60);
      const limit=limitSeconds-main.seconds;
      const sides=catalog.get(id).side?2:1;
      // Do not invite a rushed attempt just to fill the end of a long session.
      const minimum=warmupSeconds+sides*(testProtocol.ready+120)+(sides-1)*testProtocol.rest;
      if (saved ? sessionSeconds({...main,measuredLift:saved})>limitSeconds : limit<minimum) continue;
      return {id,slot,main,limit,saved};
    }
  }

  function sessionSeconds(p) {
    const row=p.measuredLift;
    if (!row) return p.seconds;
    return p.seconds+row.warmup+row.seconds.reduce((a,b)=>a+b+testProtocol.ready,0)+
      (row.seconds.length-1)*testProtocol.rest;
  }

  function applyWorkoutTest(state,plan,row,date=todayKey()) {
    const test=workoutTest(state,plan,date);
    if (!test || test.saved || row?.id!==test.id) return null;
    const measured={...row,slot:test.slot};
    const next=applyLiftTest(state,{date,embedded:true,rows:[measured]},date);
    if (!next || sessionSeconds({...test.main,measuredLift:measured})>limitSeconds) return null;
    return next;
  }

  // Manual entries never occupy a training day. Keep the existing floor record in place.
  function strengthProfile(state,date=todayKey(),past=pastSessions(state,addDays(date,1))) {
    if (!state.maxPushups && !state.liftMaxima) return;
    const entries=new Map(), lifts=new Map();
    const check=lastCheck(state,'strength',date,date,past);
    const timed=state.month && check && timedCheck(check);
    const sessions=past.filter(h=>h.kind==='strength' && h.date<=date && h.plan);
    const recent=sessions.filter(h=>ordinal(date)-ordinal(h.date)<28);
    let first;
    for (const item of globalThis.RoundsCatalog.items) {
      const {id}=item, push=id==='pushup';
      if (!push && !weighted(item)) continue;
      const base=push ? state.maxPushups : state.liftMaxima?.[id];
      if (!validMaximum(base,state.start,date)) continue;
      const {count,date:since,after}=base;
      const attempts=timed && check.date>=since ? check.rounds.filter(r=>r.id===id) : [];
      const tested=push ? !!check && check.date>=since : attempts.length>0 &&
        (count>=3 || checkLevel(check)!=='ease' && attempts.every(r=>r.count>=3));
      const expired=(push || count>=3) && ordinal(date)-ordinal(since)>=28 &&
        !tested &&
        !recent.some(h=>h.plan.blocks.some(b=>push ? b.maxDate===since && b.maxReps===count :
          b.id===id && sameLift(b,base)));
      const entry={date:since,count,after,tested,expired};
      if (base.measured===true) entry.measured=true;
      entries.set(id,entry);
      if (expired) continue;
      if (!first || since<first.date || since===first.date && !after) first=entry;
      if (!push && !tested) lifts.set(id,{date:since,count});
    }
    if (!entries.size) return;
    const done=first ? sessions.filter(h=>(h.date>first.date || !first.after && h.date===first.date) &&
      workingSession(h) && !difficult(h) && h.fit!=='dislike' &&
      h.plan.blocks.every(b=>!b.reps || h.results.find(r=>r.id===b.id)?.quality==='clean')).length : 0;
    const floor=entries.has('pushup') && !entries.get('pushup').expired;
    return {entries,lifts,floor,date:first?.date,after:first?.after,expired:!first,done,ramp:done<rampSessions};
  }

  function weeklyReserve(recent,base) {
    const reserve=new Map();
    for (const h of recent) {
      if (!workingSession(h) || h.date<base.date || (h.date===base.date && base.after)) continue;
      for (const b of h.plan.blocks) {
        if (!b.reps) continue;
        const r=h.results.find(r=>r.id===b.id);
        if (r?.quality && r.sets) reserve.set(h.plan.routine+'/'+(b.slot || b.id),
          r.quality==='clean' && r.effort==='right' && metTarget(r,b));
      }
    }
    return {working:[...reserve.values()].filter(Boolean).length,rated:reserve.size};
  }

  function strengthTargets(check,past,date,profile) {
    const targets=measuredTargets(check,past,date);
    const push=profile?.entries.get('pushup');
    if (!push || push.expired || push.tested) return targets;
    // Entering a maximum cannot bypass a failed or interrupted strength check.
    if (check?.version && checkLevel(check)==='ease' && !past.some(h=>
      (h.date>check.date || !check.after && h.date===check.date) && h.plan?.daily && !difficult(h) &&
      h.results.some(r=>r.quality==='clean' && globalThis.RoundsCatalog.progressions['knee-pushup'].includes(r.id)))) return targets;
    const full=push.count>=4;
    const goal=full ? Math.min(15,Math.round(push.count*0.4)) : 4;
    const reason=full ? 'Максимум за один подход — '+push.count+'. Стартуем с 40% от него, до 15 повторов за круг.'
      : 'Пока максимум от пола меньше четырёх, начни с колен.';
    targets.set('knee-pushup',{id:full?'pushup':'knee-pushup',goal,maxDate:push.date,maxReps:push.count,reason});
    return targets;
  }

  // A test selects the variant and starting dose. Later sessions use that exact variant.
  function measuredTargets(check,past,date) {
    const targets = new Map();
    if (!check || !timedCheck(check) || checkLevel(check)==='ease') return targets;
    for (const [i,slot] of ['deadlift','knee-pushup','bell-row'].entries()) {
      const first=check.rounds[2*i], second=check.rounds[2*i+1];
      const {id} = first;
      const item = globalThis.RoundsCatalog.items.find(i=>i.id===id);
      const weakest = Math.min(first.count,second.count);
      if (id!==slot && weakest<item.min) continue;
      if (ordinal(date)-ordinal(check.date)>=28 && !past.some(h=>h.plan?.daily &&
        ordinal(date)-ordinal(h.date)<28 && h.plan.blocks.some(b=>(b.id===id || b.slot===slot) && b.testDate===check.date))) continue;
      const percent = steadyPair(first,second) ? 50 : 40;
      const max = repLimit(item);
      const raw = weakest*percent/100;
      const goal = Math.min(max,Math.max(1,Math.round(raw)));
      const reason = 'Для плана берём '+percent+'% от '+weakest+(raw>max ? '. Предел — '+max+'.' : '.');
      targets.set(slot,{id,date:check.date,goal,reason});
    }
    return targets;
  }

  // Apply the weaker set to the same movement only, until it has a new diary entry.
  function strengthLimits(check, past, byId) {
    const limits = new Map();
    if (!check?.version) return limits;
    for (const r of check.rounds) {
      const logged = past.some(h=>h.kind==='strength' && (h.date>check.date || (!check.after && h.date===check.date)) &&
        h.results.some(row=>{
          if (!row.sets) return false;
          if (row.id===r.id) return true;
          if (!h.plan?.daily) return false;
          const b=h.plan.blocks.find(block=>block.id===row.id);
          return byId.get(row.id)?.harder===r.id || b?.slot && b.testDate===check.date &&
            globalThis.RoundsCatalog.progressions[b.slot].includes(r.id);
        }));
      if (logged) continue;
      const limit = Math.max(0, r.count - Number(r.effort==='hard'));
      limits.set(r.id,Math.min(limits.get(r.id) ?? limit,limit));
    }
    return limits;
  }

  // Step numbers are stored in the diary. Append new steps without reordering old ones.
  const boxSteps = [
    {sets:3,work:60,rest:60}, {sets:3,work:90,rest:60}, {sets:3,work:120,rest:60},
    {sets:3,work:120,rest:60}, {sets:4,work:120,rest:60}, {sets:5,work:120,rest:60},
    {sets:5,work:120,rest:45}, {sets:6,work:120,rest:45},
    {sets:7,work:120,rest:45}, {sets:7,work:120,rest:40},
    {sets:7,work:120,rest:30}, {sets:8,work:120,rest:30},
  ];

  // Keep the first round for rhythm and leave the two timed accelerations intact.
  function situations(block,goal,date) {
    const topics=goal==='technique' ? ['defence','corner','distance','exchange'] :
      Object.keys(globalThis.RoundsCatalog.coach.scenes);
    let index=Math.floor(ordinal(date)/2);
    return Array.from({length:block.sets},(_,i)=>{
      const set=i+1;
      if (set===1 || (block.coach>=5 && (set===5 || set===7))) return null;
      const active=goal==='reaction' ? set<=7 || block.coach>=5 : goal==='endurance' ? set%4===2 : set%2===0;
      return active ? topics[index++%topics.length] : null;
    });
  }

  function pairRounds(block,sets=block.sets) {
    return Array.from({length:Math.min(block.sets,sets)},(_,i)=>i+1).filter(n=>!block.scenes?.[n-1]);
  }

  // An isolated round uses the real soundtrack, timing and camera. No diary is needed.
  function rivalPlan({scene='defence',response='guided',fast=false}={},date=todayKey()) {
    const {scenes,cues}=globalThis.RoundsCatalog.coach;
    if (!Object.hasOwn(scenes,scene) || !['guided','choice'].includes(response)) throw RangeError('Неизвестный сценарий');
    return {date,kind:'boxing',title:cues[scene],rehearsal:true,seconds:60,minutes:1,transition:0,
      blocks:[{id:'shadow-boxing',work:60,sets:1,rest:0,coach:1,reps:0,
        scenes:[scene],response,rehearsal:fast?'fast':'normal'}]};
  }

  // The screen and offline soundtrack must get exactly the same choices, even after a seek.
  function coachRound(block, set, date) {
    const {rounds,cues,scenes} = globalThis.RoundsCatalog.coach;
    const level = block.coach;
    const basics = ['rhythm','feet','guard','breathe','balance','relax'];
    const [theme,...actions] = rounds[set-1];
    const topic = level===1 ? basics[(set-1)%basics.length] : theme;
    const events = [];
    const cue = (at,key)=>events.push({at,key,text:cues[key]});
    let seed = (ordinal(date)*31 + set*197 + level) >>> 0;
    const pick = n=>{
      seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 4294967296 * n);
    };
    const scene=block.scenes?.[set-1];
    if (set===1 && block.focus) {
      const drill={
        guard:['defend','two','block','two','block'],
        order:['react','two','four','two','block'],
        pace:['rhythm','two','two','two','two']
      }[block.focus];
      for (const [i,at] of [15,39,65,91].entries()) if (at<=block.work-10) cue(at,drill[i+1]);
      return {topic:drill[0],title:cues[drill[0]],events};
    } else if (scene) {
      const moves=scenes[scene];
      const times=block.rehearsal ? (block.rehearsal==='fast' ? [8,16,24,32,40,48] : [12,24,36,48])
        : level>=4 ? [16,36,55,76,100] : [20,45,70,95];
      let last, remaining=moves;
      for (const time of times) {
        if (time>block.work-12) break;
        const at=block.rehearsal ? time : time+pick(7)-3;
        // The minute-long preview shows each available situation before repeating one.
        const options=remaining.filter(move=>move!==last);
        last=options[pick(options.length)];
        if (block.rehearsal) remaining=remaining.length===1 ? moves : remaining.filter(move=>move!==last);
        cue(at,last[0]);
        if (block.response==='guided') cue(at+3,last[1]);
      }
      return {topic:scene,title:cues[scene],response:block.response,events};
    } else if (level===1) {
      const moves = ['two','back','right','two','left','side','two','back'];
      cue(20,moves[set-1]);
      cue(45,basics[set%basics.length]);
      if (block.work>=90) cue(70,moves[(set+2)%moves.length]);
      if (block.work===120) cue(95,basics[(set+2)%basics.length]);
    } else {
      const pool = actions.slice(0,level===6 ? 4 : 3);
      if (set>=7 && level>=3) pool.push('jab','back','slipL','right','three');
      const times = level<4 ? [22,56,94] : [16,36,55,76,100];
      for (const [i,time] of times.entries()) {
        const at = level>=3 ? time+pick(7)-3 : time;
        if (level>=5 && (set===5 || set===7) && i===3) {
          cue(at,'burst');
          cue(at+10,'steady');
        } else {
          const choices = pool.filter(key=>key!==events.at(-1)?.key && !(level===6 && i===1 && key===actions[3]));
          cue(at,level===2 ? pool[i] : level===6 && i===2 ? actions[3] : choices[pick(choices.length)]);
        }
      }
    }
    return {topic,title:cues[topic],events};
  }

  function coachSignal(phase,seconds) {
    const round = phase.coaching;
    if (!round) return null;
    const elapsed = phase.seconds-seconds;
    const cutoff = round.interval ? 0 : 5; // Test cues already reserve the final countdown. The sample has none.
    const last = round.events.findLast(e=>e.at<=elapsed && e.at<phase.seconds-cutoff);
    const event = seconds>cutoff && last && elapsed-last.at<(round.interval || round.response==='choice'?3:last.key==='burst'?10:5) ? last : null;
    // Keep demonstrating between voice cues. A paced test still asks for one response per cue.
    const move = round.interval ? event : last;
    const key = move?.key || (!round.response && !round.interval ? round.topic : '');
    const films = globalThis.RoundsCatalog.coach.films;
    const free=round.response==='choice';
    const incoming=films[key]?.startsWith('rival');
    const waiting=round.response && (!move || (incoming && elapsed-move.at>=3) || (free && !incoming));
    const film = waiting ? films.rivalReady : films[key] || 'stance';
    const title = move && (move.text || globalThis.RoundsCatalog.coach.cues[key]);
    const signal = {text:event && !waiting ? title : '', film, at:move ? move.at+(waiting?3:0) : 0};
    if (waiting && move) signal.demoTitle=globalThis.RoundsCatalog.coach.cues.choice;
    else if (move && !event && (film!=='stance' || round.response)) signal.demoTitle=title;
    if (seconds>cutoff) {
      const soon = round.events.find(e=>e.at>elapsed && e.at<=elapsed+3 && e.at<phase.seconds-cutoff);
      const next=soon && films[soon.key];
      if (next && (next.startsWith('rival') || !free && (next!=='stance' || round.response))) signal.prepare=next;
      else if (free && incoming && !waiting) signal.prepare=films.rivalReady;
    }
    return signal;
  }

  function coachInstruction(phase,seconds) {
    return coachSignal(phase,seconds)?.text || '';
  }

  function practiceIssue(r,block) {
    if (!Array.isArray(r?.camera) || !r.camera.length) return;
    const rows=r.camera.filter(s=>validCamera(s,s?.set) && s.seen>=85 && !s.unknown);
    if (!rows.length || rows.length*2<r.sets) return;
    const sum=k=>rows.reduce((n,s)=>n+s[k],0);
    const cues=sum('ok')+sum('order')+sum('late')+sum('guard');
    if ((sum('drops')>=2 && sum('drops')*5>=sum('returns')+sum('drops')) ||
        (sum('guard') && sum('guard')*5>=cues)) return 'guard';
    if (sum('order') && sum('order')*5>=cues) return 'order';
    if (sum('late') && sum('late')*5>=cues) return 'pace';
    // Measure straight pairs only in prescribed rhythm rounds. An athlete's
    // edited count always takes precedence over the camera's estimate.
    if (belowPace(block,r) && pairRounds(block).every(set=>rows.some(s=>s.set===set))) return 'pace';
  }

  const practiceNotes={
    guard:'При ударе или после серии руки опускались.',
    order:'Порядок ударов расходился с командой.',
    pace:'Было трудно удержать заданный темп.'
  };
  const practiceTasks={
    guard:'Чередуй двойку и блок с ответом. После каждой серии верни руки к лицу.',
    order:'Чередуй двойку и четыре прямых по команде.',
    pace:'Отработай двойки в ровном ритме.'
  };

  function boxingDose(history, schedule, checks) {
    const {check,level,reduced,soft,moved} = schedule;
    const test = check && timedCheck(check) && level!=='ease' ? check : null;
    const score=pacedCheck(test) && paceScore(test);
    const reference = score ? score.pairs : test && Math.min(...test.rounds.map(r=>r.count));
    const guide = (seconds,ratio=score?.ratio || 0.8)=>Math.max(1,Math.min(seconds/2,Math.round(reference*ratio*seconds/120)));
    const id = 'shadow-boxing';
    const shadow = h=>h?.plan.blocks.find(b=>b.id===id);
    const result = h=>h.results.find(r=>r.id===id);
    const boxing = history.filter(h=>h.kind==='boxing' && shadow(h));
    const sessions = boxing.filter(h=>shadow(h).testDate===test?.date && (!check || h.date>=check.date));
    const stepOf = b=>b.testGoal ?? b.boxStep ?? (b.sets<3 ? 1 : b.work===120 ? 3 : b.work===90 ? 2 : 1);
    const start = !test || schedule.returning ? 1 : score ? score.passed : level==='build' ? 3 :
      reference>=20 && reference>=test.rounds[0].count*0.8 ? 2 : 1;
    // A comparable retest carries the last dose, never the streak that earned it.
    let last = sessions.at(-1);
    const prior = shadow(boxing.at(-1));
    if (!last && test && !schedule.returning && prior && stepOf(prior)>start) {
      const old = checks.findLast(c=>c?.kind==='boxing' && c.date===prior.testDate && validCheck(c) && timedCheck(c));
      // Free pairs and cued combinations have different units. Only compare like protocols.
      if (score) {
        const keep=pacedCheck(old) ? reference>=paceScore(old).pairs : score.passed===3;
        if (keep && completed(boxing.at(-1),prior)) last=boxing.at(-1);
      } else if (old ? !pacedCheck(old) && reference>=Math.min(...old.rounds.map(r=>r.count)) :
          !prior.testDate && level==='build') last=boxing.at(-1);
    }
    const previous = shadow(last);
    const carried = previous && !sessions.length;
    let step = previous ? stepOf(previous) : start;
    let coach = previous?.coach || 1;
    const pair = sessions.slice(-2);
    const below = h=>belowPace(shadow(h),result(h));
    const issueFor=h=>practiceIssue(result(h),shadow(h));
    const issue=last && !carried && !last.plan.reduced && issueFor(last);
    const focus=!reduced && issue && pair.length===2 && pair.every(h=>!h.plan.reduced &&
      completed(h,shadow(h)) && issueFor(h)===issue) ? issue : null;
    const ready = pair.length===2 && pair.every(h=>easySession(h) && !below(h) && !issueFor(h) && (shadow(h).coach || 1)===coach &&
      stepOf(shadow(h))===step && shadow(h).sets===boxSteps[step-1].sets && shadow(h).pairs===previous.pairs);
    // A reduced lesson has no pace target. Keep the last working pace across that gap.
    const working = shadow(boxing.findLast(h=>!h.plan.reduced));
    const lastGuide = working?.pairs || working?.pairGuide;
    let pairs = test && (step>=5 && lastGuide ? lastGuide : guide(boxSteps[step-1].work));
    if (score && carried && step>=5) {
      const base=guide(120);
      pairs=Math.max(base,Math.min(pairs,guide(120,level==='build'?0.95:score.ratio)));
    }
    let reason = carried ? 'После повторной проверки сохраняем освоенные раунды и отдых. Дальше учитываем новые записи.'
      : !previous && score && !schedule.returning ? 'В тесте удержан ритм раз в '+spokenTime(paceTest.steps[score.passed-1].interval)+'.'
      : !previous && test && !schedule.returning ? 'В самом медленном раунде проверки — '+pairCount(reference)+'.'
      : 'Для прибавки нужны два полных лёгких занятия по боксу подряд.';
    if (previous && !completed(last,previous)) {
      if (coach>1) coach--;
      else step = Math.max(1,step-1);
      pairs = test && Math.min(pairs,guide(boxSteps[step-1].work));
      reason = 'В прошлый раз было тяжело или не удалось закончить. Снижаем нагрузку.';
    } else if (focus) {
      reason='Камера отметила одну и ту же трудность на двух занятиях подряд. '+practiceNotes[focus]+' Объём прежний. '+practiceTasks[focus];
    } else if (issue) {
      reason='По данным камеры стоит повторить нагрузку без прибавки. '+practiceNotes[issue];
    } else if (ready && !moved && !reduced) {
      // Only raise the pace guide when the athlete actually counted both sessions.
      const current = boxSteps[step-1];
      const ratio = current.sets===4 ? 0.85 : current.sets===8 ? 0.95 : current.sets>=6 ? 0.9 : 0;
      const faster = test && ratio && pair.every(h=>result(h).pairs) && Math.min(pairs+2,guide(120,ratio));
      if (coach===1 && faster>pairs) {
        pairs = faster;
        reason = 'Дважды удержал темп с запасом. Новый ориентир — '+pairCount(pairs)+' за раунд.';
      } else if (step<boxSteps.length) {
        step++;
        if (test && step<=3) pairs = guide(boxSteps[step-1].work);
        reason = step<=3 ? 'Два занятия дались легко. Добавили 30 секунд к каждому раунду.'
          : step===4 ? 'Два занятия дались легко. В приставных шагах добавили ускорения по 15 секунд.'
          : boxSteps[step-1].rest<current.rest ? 'Два занятия дались легко. Отдых между раундами теперь '+spokenTime(boxSteps[step-1].rest)+'.'
          : 'Два занятия дались легко. Добавили один раунд боя с тенью.';
      } else if (pair.every(h=>result(h).quality==='clean')) {
        const {levels} = globalThis.RoundsCatalog.coach;
        if (coach<levels.length) {
          coach++;
          reason = 'Дважды сохранил технику с запасом. Следующая задача — «'+levels[coach-1]+'». Время и отдых прежние.';
        } else reason = 'Сохраняем восемь раундов. Сегодня новая последовательность команд. Следи за равновесием после каждого ответа.';
      } else reason = 'Восемь раундов освоены. Отметь качество техники после двух лёгких занятий, чтобы перейти к заданиям тренера.';
    } else if (last && result(last)?.quality==='uneven') {
      reason = 'В прошлый раз сбивался. Повтори задание без прибавки и следи за стойкой.';
    } else if (last && below(last)) {
      reason = 'В одном из раундов темп был ниже ориентира. Повтори нагрузку без прибавки.';
    }
    const normal = boxSteps[step-1];
    const dose = {...normal};
    if (reduced) {
      if (soft) Object.assign(dose,{sets:Math.min(6,dose.sets-1),rest:60});
      else Object.assign(dose,{sets:1,work:60,rest:60});
      reason = 'Облегчённое занятие. Держи ровный темп без ускорений.';
    }
    const block = {...timedBlock({id,...dose}),reason,coach};
    if (focus) block.focus=focus;
    if (test) {
      block.testDate = test.date;
      block.testGoal = step;
      if (!reduced && coach===1) block.pairs = pairs;
      else if (coach>1) block.pairGuide = pairs;
    } else block.boxStep = step;
    if (!reduced) {
      block.scenes=situations(block,schedule.goal,schedule.date);
      // Don't remove guidance on the same day as a physical or timing increase.
      const keep=previous?.response==='choice' && completed(last,previous) &&
        result(last).quality==='clean' && last.fit!=='lighter' && !below(last);
      const learned=!moved && pair.length===2 && pair.every(h=>shadow(h).response==='guided' &&
        easySession(h) && result(h).quality==='clean' && !below(h)) &&
        step===stepOf(previous) && coach===previous.coach && block.pairs===previous.pairs;
      block.response=!focus && (keep || (learned && !issue)) ? 'choice' : 'guided';
    }
    return {block,pace:step>=4 && !reduced,rounds:normal.sets};
  }

  function belowPace(block,result) {
    return !!block?.pairs && result?.pairs?.some(n=>n<block.pairs || n*block.work<block.pairs*result.work);
  }

  // Count each logged day once, even when several movements were difficult.
  function recoveryLoad(past, date) {
    const start = addDays(date,-7);
    const recent = past.filter(h=>h.plan?.daily && h.date>=start);
    const signals = recent.filter(difficult);
    if (signals.length<2) return null;
    const since = recent.length-1-recent.lastIndexOf(signals.at(-1));
    if (since>=4) return null;
    const requests = signals.filter(h=>h.fit==='lighter').length;
    const hard = signals.filter(h=>h.fit!=='lighter' && (h.bell ? h.bell.effort>=8 || h.bell.quality==='lost' :
      h.results.some(r=>r.effort==='hard' || r.quality==='lost'))).length;
    const missed = signals.length-requests-hard;
    const summary = [
      hard && spokenCount(hard,'тяжёлое занятие','тяжёлых занятия','тяжёлых занятий'),
      missed && spokenCount(missed,'неполное занятие','неполных занятия','неполных занятий'),
      requests && spokenCount(requests,'отметка','отметки','отметок')+' «Хочу легче»',
    ].filter(Boolean).join(', ');
    return {summary,soft:since>=2};
  }

  // Two adjacent calendar windows. A day counts once, even if several exercises were hard.
  function weekStats(entries) {
    const stats={sessions:entries.length,hard:entries.filter(difficult).length,rated:0,clean:0,
      rounds:0,scenes:0,boxingSeconds:0,counted:0,rate:null,lifts:new Map()};
    let pairs=0,seconds=0;
    for (const h of entries) {
      if (h.bell) {
        stats.rated++;
        if (h.bell.quality==='clean') stats.clean++;
        stats.circuits=(stats.circuits||0)+1;
      }
      for (const b of h.plan.blocks) {
        const r=h.results.find(row=>row.id===b.id);
        if (!r?.sets || (!b.reps && b.id!=='shadow-boxing')) continue;
        if (r.quality) {
          stats.rated++;
          if (r.quality==='clean') stats.clean++;
        }
        if (r.liftCamera && globalThis.RoundsLifting?.valid(r.id,r.liftCamera,r.perSet)) {
          const camera=stats.liftCamera ??= {sets:0,reps:0,flagged:0};
          camera.sets+=r.liftCamera.length;
          for (const {parts} of r.liftCamera) {
            for (const p of parts) {
              camera.reps+=p.count;
              camera.flagged+=p.issues.length;
            }
          }
        }
        if (b.id==='shadow-boxing') {
          stats.rounds+=r.sets;
          if (r.work) stats.boxingSeconds+=r.sets*r.work;
          stats.scenes+=b.scenes?.slice(0,r.sets).filter(Boolean).length || 0;
          for (const s of r.camera || []) {
            if (!validCamera(s,s?.set) || s.seen<85) continue;
            const camera=stats.camera ??= {rounds:0,ok:0,cues:0,unknown:0,hits:0};
            camera.rounds++;
            camera.ok+=s.ok;
            camera.cues+=s.ok+s.late+s.order+s.guard;
            camera.unknown+=s.unknown;
            camera.hits+=s.hits;
          }
          if (!h.plan.reduced && r.work && r.pairs?.length && r.pairs.length===pairRounds(b,r.sets).length) {
            pairs+=r.pairs.reduce((sum,n)=>sum+n,0);
            seconds+=r.pairs.length*r.work;
            stats.counted+=r.pairs.length;
          }
        } else if (!h.plan.reduced && r.quality==='clean' && r.sets===b.sets) {
          const key=comparisonKey(h,b,r);
          stats.lifts.set(key,{id:b.id,date:h.date,sets:r.sets,reps:totalReps(r),circuit:b.circuit});
        }
      }
    }
    if (seconds) stats.rate=pairs*60/seconds;
    return stats;
  }

  // The monthly headline always covers the last 30 days. Changing the plot
  // window must not move this comparison or write a new diary entry.
  function fitnessReport(state,days=30,asOf=todayKey()) {
    if (![30,90,180].includes(days)) days=30;
    const start=addDays(asOf,1-days), month=addDays(asOf,-29), prior=addDays(month,-30);
    const history=pastSessions(state||{},addDays(asOf,1)).filter(h=>h.date>=(days===30?prior:start) &&
      (h.bell || h.results.some(r=>r.sets)));
    const summary=entries=>({
      sessions:entries.length,
      bells:entries.filter(h=>h.bell).length,
      rounds:entries.reduce((sum,h)=>sum+(h.results.find(r=>r.id==='shadow-boxing')?.sets||0),0),
      hard:entries.filter(h=>h.bell?h.bell.effort>=8:h.results.some(r=>r.sets && r.effort==='hard')).length,
    });
    const monthly={start:month,priorStart:prior,
      current:summary(history.filter(h=>h.date>=month)),
      prior:state?.start<=prior ? summary(history.filter(h=>h.date>=prior && h.date<month)) : null};
    const series={control:[],complex:[],strength:[],pace:[],reaction:[],guard:[]};
    function record(group,params,date,value,details) {
      const key=JSON.stringify(params);
      let line=series[group].find(item=>item.key===key);
      if (!line) series[group].push(line={key,...params,points:[]});
      // Multiple tests in a day describe one day, never a trend by themselves.
      const point={date,value,...details}, i=line.points.findIndex(p=>p.date===date);
      if (i<0) line.points.push(point);
      else line.points[i]=point;
    }
    const benchmark=globalThis.RoundsCatalog.benchmark;
    for (const h of history) {
      const {date,plan:p,bell}=h;
      if (date<start || !p || p.reduced) continue;
      if (bell) {
        const id=p.routine,level=p.bell.level,task=bellTask(id,level);
        if (!fullBell(h,task)) continue;
        const {delta}=bellPace(task,bell.splits,bell.roundReps);
        record(id===benchmark?'control':'complex',{id,level},date,Math.ceil(bell.ms/1000),
          {effort:bell.effort,delta});
        continue;
      }
      const block=p.blocks.find(b=>b.id==='shadow-boxing');
      const result=h.results.find(r=>r.id==='shadow-boxing');
      if (!block || !result?.work || !result.sets) continue;
      const sets=pairRounds(block,result.sets);
      if (!sets.length) continue;
      const params={work:result.work,sets,coach:block.coach||0,focus:block.focus||'',pace:!!block.pace};
      if (result.pairs?.length===sets.length) {
        const total=result.pairs.reduce((n,x)=>n+x,0);
        record('pace',params,date,Math.round(600*total/(sets.length*result.work))/10,{total});
      }
      let cues=0,delay=0,returns=0,checks=0;
      for (const r of result.camera||[]) {
        if (!sets.includes(r.set) || !validCamera(r,r.set) || r.seen<85 || r.unknown) continue;
        const count=r.ok+r.guard+r.late+r.order;
        if (count && r.reaction) {
          delay+=r.reaction*count;
          cues+=count;
        }
        returns+=r.returns;
        checks+=r.returns+r.drops;
      }
      if (cues) record('reaction',params,date,Math.round(delay/cues/10)/100,{cues});
      if (checks) record('guard',params,date,Math.round(100*returns/checks),{returns,checks});
    }
    for (const test of liftTests(state,asOf)) if (test.date>=start) {
      for (const row of test.rows) record('strength',{id:row.id},test.date,Math.min(...row.counts));
    }
    // A one-set maximum and a timed 45-second effort are different measures.
    const manual={...state?.liftMaxima,pushup:state?.maxPushups};
    for (const item of globalThis.RoundsCatalog.items) {
      const {id}=item,max=manual[id];
      if ((id==='pushup' || weighted(item)) && validMaximum(max,start,asOf) && !max.measured)
        record('strength',{id},max.date,max.count,{manual:true});
    }
    for (const check of Array.isArray(state?.checks)?state.checks:[]) {
      if (check?.kind!=='strength' || check.date<start || check.date>asOf || check.quality!=='clean' ||
          check.version!==checkVersion || !validCheck(check)) continue;
      for (const [i,r] of check.rounds.entries()) if (i%2===0)
        record('strength',{id:r.id,work:r.seconds},check.date,r.count);
    }
    for (const group of Object.values(series)) {
      for (const line of group) line.points.sort((a,b)=>a.date.localeCompare(b.date));
      group.sort((a,b)=>Number(b.points.length>1)-Number(a.points.length>1) ||
        b.points.at(-1).date.localeCompare(a.points.at(-1).date));
    }
    return {days,start,asOf,monthly,series};
  }

  function weekReport(state,asOf=todayKey()) {
    const start=addDays(asOf,-6), priorStart=addDays(start,-7), next=addDays(asOf,1);
    const past=pastSessions(state,next).filter(h=>h.plan?.daily && h.date>=priorStart);
    const recent=past.filter(h=>h.date>=start);
    const current=weekStats(recent), previous=weekStats(past.filter(h=>h.date<start));
    const lifts=[...current.lifts].map(([key,row])=>({...row,previous:previous.lifts.get(key)}))
      .sort((a,b)=>Number(!!b.previous)-Number(!!a.previous) || b.date.localeCompare(a.date));
    const goal=goalOf(state);
    const profile=strengthProfile(state,asOf);
    if (profile && !profile.expired) Object.assign(profile,weeklyReserve(recent,profile));
    const days=[];
    if (state.month) {
      for (let i=0;i<7;i++) {
        const day=plan(state,addDays(next,i),asOf);
        if (day.daily) days.push(day);
      }
    }
    const latest=recent.at(-1), fatigue=recoveryLoad(recent,next);
    const nextDay=state.month && !state.history.some(h=>h.date===asOf) ? plan(state,asOf,asOf) : null;
    const first=nextDay?.daily ? nextDay : days[0];
    const ratings=recent.flatMap(h=>h.results.filter(r=>r.sets && r.quality));
    const concern=ratings.findLast(r=>r.quality!=='clean' && ratings.findLast(row=>row.id===r.id)===r);
    const lastBox=recent.findLast(h=>h.kind==='boxing');
    const shadow=lastBox?.plan.blocks.find(b=>b.id==='shadow-boxing');
    const lastResult=lastBox?.results.find(r=>r.id==='shadow-boxing');
    const topic=globalThis.RoundsCatalog.goals[goal];
    const upcoming=nextDay?.daily ? [nextDay,...days] : days;
    const box=upcoming.find(p=>p.kind==='boxing')?.blocks.find(b=>b.id==='shadow-boxing');
    const liftReview=upcoming.flatMap(p=>p.blocks).find(b=>b.liftReview);
    let advice=topic.tip;
    let reason=bellMode(state) && topic.timed || topic.detail;
    if (first?.reduced || fatigue) {
      advice=fatigue?.soft && !difficult(latest) ? 'Возвращай объём постепенно.' : 'Начни с облегчённого занятия.';
      reason=first?.reduced ? first.why : 'За семь дней — '+fatigue.summary+'.';
    } else if (!latest) {
      reason='Пока ориентируемся на твою цель. Запиши результат занятия, усилие и технику, чтобы получить персональный совет.';
    } else if (concern) {
      const item=globalThis.RoundsCatalog.items.find(i=>i.id===concern.id);
      advice=concern.id==='shadow-boxing' ? 'Сначала отработай защиту в спокойном темпе.' : 'Проверь технику перед прибавкой.';
      reason='В упражнении «'+item.name+'» '+(concern.quality==='lost'?'техника ухудшилась.':'были сбои.')+
        ' Повтори движение с контролем и снова оцени технику.';
    } else if (liftReview) {
      const item=globalThis.RoundsCatalog.items.find(i=>i.id===liftReview.id);
      advice='Повтори «'+item.name+'» без прибавки.';
      reason=liftReview.reason;
    } else if (box?.focus) {
      advice={guard:'Верни руки в защиту после серии.',order:'Отработай порядок прямых ударов.',pace:'Повтори двойки в ровном темпе.'}[box.focus];
      reason=box.reason;
    } else if (belowPace(shadow,lastResult)) {
      advice='Удержи ровный темп без ускорения.';
      reason='В бою с тенью хотя бы один раунд оказался ниже ориентира. Запиши пары в каждом ровном раунде.';
    } else if (latest.fit==='dislike') {
      advice='Проверь, подходит ли тебе цель программы.';
      reason='Последнее занятие ты отметил как «Не моё». Выбор цели меняет частоту комплексов.';
    } else if (current.hard) {
      advice=bellMode(state)?'Оставь запас сил к концу занятия.':'Сохраняй запас и отмечай, как дался каждый подход.';
      reason='На этой неделе были трудности. Сравни следующее выполнение с последней записью того же упражнения.';
    } else if (box?.response==='choice' && shadow?.response==='guided') {
      advice='В бою с тенью выбери ответ на действие соперника сам.';
      reason='Два занятия с подсказками дались легко, техника сохранилась. Тренер назовёт ситуацию и оставит решение тебе.';
    } else if (first?.bell || latest?.bell && bellMode(state)) {
      const workout=upcoming.find(p=>p.bell);
      const last=recent.findLast(h=>h.bell);
      if (workout?.routine===RoundsCatalog.benchmark) {
        advice='Пройди пять кругов с двумя гирями по 12 кг.';
        reason='Для сравнения замеров сохраняй порядок движений, вес и минуту отдыха между кругами.';
      } else if (last && last.bell.quality!=='clean') {
        advice='Сначала закрепи технику в спокойном темпе.';
        reason='В комплексе «'+last.plan.title+'» были сбои. Время с разной техникой не сравниваем.';
      } else if (last && !['none','other'].includes(last.bell.limiter)) {
        const key=last.bell.limiter;
        advice={
          grip:'Дай кистям отдохнуть между движениями.',
          breath:'Начни первый круг в более спокойном темпе.',
          legs:'Следи за глубиной приседа к концу круга.',
          arms:'Оставь запас для последних повторов.',
          trunk:'Следи за положением корпуса при смене движений.'
        }[key];
        reason='В комплексе «'+last.plan.title+'» ты отметил ограничение «'+bellLimiters[key]+'». Если нужна пауза, поставь гири на пол. Время продолжит идти.';
      } else if (workout) {
        advice='Сохрани ровную технику до конца комплекса «'+workout.title+'».';
        reason=workout.why;
      }
    } else if (recent.length>=2 && recent.slice(-2).every(easySession)) {
      const strength=upcoming.find(p=>p.kind==='strength');
      const lift=!strength?.reduced && (strength?.blocks.find(b=>b.advanced || b.addedSet) ||
        strength?.blocks.find(b=>b.maxDate && b.increased) || strength?.blocks.find(b=>b.increased));
      reason='Два последних занятия дались легко. ';
      if (lift && (goal==='strength' || goal==='general')) {
        const item=globalThis.RoundsCatalog.items.find(i=>i.id===lift.id);
        advice='Сохрани технику в упражнении «'+item.name+'».';
        const change=lift.advanced?'новый вариант':lift.addedSet?(lift.circuit?'больше кругов':'больше подходов'):'больше повторов';
        reason+='На ближайшей силовой тренировке '+change+' — '+lift.sets+' × '+lift.reps+(item.side?' на сторону':'')+'.';
      } else if (box?.response && shadow && (box.sets>shadow.sets || box.work>shadow.work) && goal!=='strength') {
        advice='Сохрани ровный темп до конца последнего раунда.';
        reason+='В следующем бою с тенью объём вырастет с '+shadow.sets+' × '+shadow.work+' с до '+box.sets+' × '+box.work+' с.';
      } else {
        reason+=profile && !profile.expired ?
          'Для прибавки в силовом упражнении выполни все подходы чисто с запасом от четырёх повторов.' :
          'Для прибавки в конкретном упражнении нужны два лёгких выполнения одного задания.';
      }
    }
    return {start,asOf,priorStart,next,end:addDays(asOf,7),current,previous,lifts,goal,days,advice,reason,profile};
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

  function bookDay(state, date, past, byId, month, asOf) {
    const day = month.days.find(d=>d.date===date);
    if (!day) {
      const next = month.days.find(d=>d.date>date && d.kind==='strength')?.date || month.end;
      if (month.testDays.has(date)) return {date,month:state.month,kind:'rest',title:'День проверки',checkDay:true,
        blocks:[],seconds:0,minutes:0,nextStrength:next,transition,why:'Проверка записана отдельно. Очередное занятие сохранено в программе.'};
      return {date,month:state.month,kind:'rest',title:'Занятие перенесено',blocks:[],seconds:0,minutes:0,
        nextStrength:next,transition,missed:true,why:'В этот день нет записи. Следующее занятие сдвинулось вместе с расписанием.'};
    }
    if (Object.hasOwn(RoundsCatalog.bellComplexes,day.id)) return bellPlan(day,state,past,month);
    const box = day.kind==='boxing';
    const previous = past.findLast(h=>h.kind===day.kind);
    const ahead = day.number - month.done - 1;
    const lighter = ahead===0 && past.at(-1)?.fit==='lighter';
    const tired = (ahead===0 && difficult(past.at(-1))) ||
      (ahead<=1 && previous?.plan?.blocks.some(b=>!completed(previous,b)));
    const moved = day.due<date;
    const pause = ordinal(date)-ordinal(day.due)>=7;
    // Future previews must not age out today's results just because they are at the end of the calendar.
    const reference = date<asOf ? date : asOf;
    const check = lastCheck(state,day.kind,reference,asOf,past);
    const level = checkLevel(check);
    const pending = check && (!previous || previous.date<check.date || (check.after && previous.date===check.date));
    const ease = pending && level==='ease' && !month.days.some(d=>d.kind===day.kind && !d.done && d.date<date);
    const limits = !box && check && ordinal(date)-ordinal(check.date)<28 ? strengthLimits(check,past,byId) : null;
    const slots = limits?.size ? globalThis.RoundsCatalog.routines.find(r=>r.id===day.id).slots : [];
    const limited = slots.some(({id})=>{
      const variant = byId.get(id).harder;
      return limits.get(id)<byId.get(id).min || (variant && limits.get(variant)<byId.get(variant).min);
    });
    const fatigue = recoveryLoad(past,date);
    const urgent = lighter || tired || pause || ease || limited;
    const reduced = !!(urgent || fatigue);
    const soft = !urgent && fatigue?.soft;
    // The next cycle carries earned volume. A week away starts a new training history.
    const cutoff = addDays(reference,-27);
    const recent = pause ? [] : past.filter(h=>h.plan?.daily && h.date>=cutoff);
    const restart = recent.findLastIndex(h=>h.plan.restart);
    const history = restart<0 ? recent : recent.slice(restart);
    const resetStrength = !box && level==='ease' && check?.version && day.id!=='minute-stations';
    const repeats = history.filter(h=>h.plan.routine===day.id &&
      (!resetStrength || h.date>check.date || (!check.after && h.date===check.date)));
    const next = addDays(date,box ? 1 : 2);
    const returning = pause || (restart>=0 && (!check || check.date<history[0].date));
    const schedule = {next,reduced,soft,repeats,moved,box,daily:true,level,check,limits,returning,
      restartDate:pause ? date : recent[restart]?.date,hold:state.keepVariantOn===date,
      goal:goalOf(state),date};
    if (box) schedule.shadow = boxingDose(history,schedule,state.checks);
    else {
      const profile = strengthProfile(state,reference,past);
      if (profile && !profile.expired) schedule.profile = profile;
      schedule.targets = strengthTargets(check,past,reference,schedule.profile);
      if (!returning) carryStrength(schedule,state.checks);
    }
    const card = buildRoutine(day.id,date,byId,past,schedule);
    if (pause) card.restart = true;
    const gains = card.blocks.filter(b=>b.increased);
    const push = card.blocks.find(b=>b.maxDate);
    const newLift=card.blocks.find(b=>b.liftMax && !repeats.some(h=>
      h.plan.blocks.some(old=>old.id===b.id && sameLift(old,b.liftMax))));
    const personal=card.blocks.some(b=>calibrated(schedule,b.id));
    const addition = card.blocks.find(b=>b.addedSet);
    const variant = card.blocks.find(b=>b.advanced);
    let note = 'Запиши повторы и усилие. Сравним их при следующем выполнении этого комплекса.';
    if (lighter) note = lighterNote;
    else if (ease || limited) note = 'По результату проверки снижаем объём на это занятие. По одному подходу или раунду, без ускорений.';
    else if (pause) note = 'После перерыва возвращаемся постепенно. Сегодня по одному подходу или раунду.';
    else if (fatigue) note = 'За 7 дней — '+fatigue.summary+'. '+(soft ? 'Возвращаем часть объёма после двух полных занятий.'
      : 'Разгрузка — '+(box?'по одному раунду без ускорений.':'по одному подходу или кругу.'));
    else if (tired) note = [previous,past.at(-1)].some(h=>h?.results.some(r=>r.quality==='lost')) ?
      'В прошлый раз техника ухудшилась. Сегодня один подход или раунд в спокойном темпе.' :
      'В прошлый раз было тяжело или часть задания осталась незаконченной. Сегодня по одному подходу или раунду.';
    else if (box) note = schedule.shadow.block.reason;
    else if (schedule.backoff) note = 'Техника ухудшилась. Вернись к более простому варианту и сохрани запас повторов.';
    else if (variant) note = 'Дважды выполнил задание чисто и с запасом. Добавили упражнение «'+byId.get(variant.id).name+'».'+
      (variant.circuit && card.blocks.some(b=>b.circuit && b.sets>variant.sets) ? ' Выполни его только в кругах 1–'+variant.sets+'.' : '');
    else if (schedule.hold) note = 'Сегодня повтори знакомый вариант. Запиши, как он дался.';
    else if (schedule.carried) note = 'Повторная проверка подтвердила результат. Сохраняем освоенную нагрузку. Для прибавки нужны две новые записи.';
    else if (addition) note = addition.circuit ? addition.reason :
      'Добавили подход в упражнении «'+byId.get(addition.id).name+'». Теперь '+addition.sets+' × '+addition.reps+'.';
    else if (card.blocks.some(b=>b.circuit && b.sets===1)) note = 'В прошлый раз круг дался тяжело или остался незавершённым. Выполни один круг.';
    else if (push && !repeats.some(h=>h.plan.blocks.some(b=>sameTest(b,push))))
      note = 'При максимуме '+push.maxReps+' начни с '+push.sets+' × '+push.reps+(push.id==='pushup'?' от пола.':' с колен.')+' Оставь 2–3 повтора в запасе.';
    else if (newLift) note = byId.get(newLift.id).name+' — '+newLift.sets+' × '+newLift.reps+
      (byId.get(newLift.id).side?' на сторону':'')+'. Максимум — '+newLift.liftMax.count+'. Оставь 2–3 повтора в запасе.';
    else if (gains.length && personal) {
      const b=gains.find(b=>b.maxDate) || gains[0];
      note = 'В запасе было 4 повтора или больше. '+byId.get(b.id).name+' — теперь '+b.sets+' × '+b.reps+(byId.get(b.id).side?' на сторону':'')+'.';
    }
    else if (gains.length) note = 'Добавили по одному повтору '+(card.blocks.some(b=>b.circuit)?'за круг':'в каждом подходе')+' — '+gains.map(b=>byId.get(b.id).name.toLowerCase()).join(', ')+'.';
    else if (repeats.at(-1)?.results.some(r=>r.quality==='uneven')) note = 'В прошлый раз иногда сбивался. Повтори упражнение без прибавки, контролируй технику.';
    else if (personal) note = 'В последнем подходе каждого упражнения оставь 2–3 чистых повтора в запасе. Запиши, сколько ещё смог бы сделать.';
    else if (card.blocks.some(b=>b.testDate)) note = 'Вариант и объём взяты из твоей проверки и дневника. Запиши чистые повторы в каждом подходе и оцени усилие.';
    for (const {id} of slots) {
      if (limits.get(id)===0) note+=' Пропускаем упражнение «'+byId.get(id).name+'».';
    }
    if (card.omitted) note=(card.blocks.some(b=>b.reps) ? note+' ' : '')+omissionNote(card.omitted,byId);
    return {...card,kind:day.kind,daily:true,month:state.month,number:day.number,goal:schedule.goal,
      why:(moved ? 'Пропущенное занятие перенесено. ' : '')+note};
  }

  function omissionNote(ids,byId) {
    return 'Максимум меньше трёх повторов. Пока пропускаем '+ids.map(id=>'«'+byId.get(id).name+'»').join(', ')+'.';
  }

  function buildRoutine(routineId, date, byId, past, schedule) {
    const catalog = globalThis.RoundsCatalog;
    const template = (schedule.box ? catalog.boxing : catalog.routines)?.find(r => r.id === routineId);
    if (!template) return null;
    const blocks = [], omitted=[];
    const shadow = schedule.shadow;
    const rounds = template.circuit && (schedule.daily ? dailyCircuits(schedule,byId) :
      schedule.reduced ? 1 : circuitCount(past.findLast(h => h.plan?.routine === routineId)));
    const slots = schedule.daily && !schedule.box ? strengthSlots(template,schedule,byId,rounds) : template.slots;
    for (const [index, slot] of slots.entries()) {
      const target = schedule.targets?.get(slot.id);
      const id = slot.selected || target?.id || slot.id;
      if (skipLift(schedule,id)) { omitted.push(id); continue; }
      if (schedule.limits?.get(id)===0) continue;
      if (shadow && id==='shadow-boxing') {
        blocks.push(shadow.block);
        continue;
      }
      const base = byId.get(id);
      if (!base) return null;
      const item = {...base,...slot,id,target};
      if (schedule.goal==='strength' && slot.id==='bell-row') item.rest=120;
      if (slot.selected) {
        item.slot = slot.id;
        item.adapted = id!==(target?.id || slot.id);
        if (item.adapted) item.max=base.max;
      }
      if (rounds && index > 0) Object.assign(item, {circuit:true, sets:rounds, rest:0});
      if (schedule.daily && item.circuit && id==='line-step') item.work = lineStepSeconds[rounds-1];
      // Trade accessory footwork for more shadow boxing, keeping the warm-up and cool-down.
      if (shadow?.rounds>=8 && (id==='turn-shift' || id==='boxer-step')) item.sets=1;
      if (shadow && (id==='stance-slide' || id==='lateral-shuffle')) {
        item.work = Math.min(item.work,shadow.rounds>=7 ? 60 : shadow.block.work);
        item.pace = shadow.pace;
      }
      if (schedule.reduced && !schedule.soft) {
        item.sets = 1;
        if (schedule.box && item.group==='sport') {
          item.work = Math.min(item.work,60);
          item.pace = false;
        }
      }
      const block = item.group === 'strength' ? strengthBlock(item, null, byId, past, schedule) : timedBlock(item);
      if (item.circuit) block.circuit = true;
      if (item.window) block.window = item.window;
      if (item.pace) block.pace = true;
      if (item.group === 'warmup' && index > 0) block.relax = true;
      blocks.push(block);
    }
    const seconds = workoutPhases({blocks, transition, date, reduced:schedule.reduced}).reduce((sum, phase) => sum + phase.seconds, 0);
    if (!blocks.length || seconds > limitSeconds) return null;
    let why = schedule.moved ? 'Предыдущая силовая осталась без записи. Комплекс перенесён на этот день.'
      : 'В силовые дни дневник повторяет выбранный комплекс и учитывает результаты прошлых подходов.';
    if (rounds === 1) why = 'В прошлый раз часть круга далась тяжело или осталась незаконченной. Поэтому в плане один круг.';
    if (schedule.reduced) why = lighterNote;
    if (omitted.length) why+=' '+omissionNote(omitted,byId);
    let title = template.name;
    if (routineId==='bell-circuit' && blocks.some(b=>b.id==='double-deadlift' || b.id==='staggered-deadlift')) title='Круг с двумя гирями и гантелями';
    if (routineId==='box-tempo' && !blocks.some(b=>b.pace)) title='Ровный шаг и бой с тенью';
    return {date, kind: 'strength', routine: template.id, title, why, reduced:!!schedule.reduced,...(omitted.length?{omitted}:{}),
      nextStrength: schedule.next, minutes: Math.ceil(seconds / 60), seconds, transition, blocks};
  }

  function routinePlan(state, routineId, date = todayKey(), asOf = todayKey()) {
    const past = pastSessions(state, date);
    const schedule = routine(state, date, asOf, past);
    // A selected complex runs outside the monthly test schedule.
    schedule.profile=strengthProfile({...state,month:undefined},date<asOf?date:asOf,past);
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
    // Keep today's other sets identical on reload. The newly measured movement
    // was selected without an active maximum and is removed by workoutTest.
    if (date===asOf && state.liftTests?.length) {
      const row=liftTests(state,asOf).find(t=>t.embedded && t.date===date)?.rows[0];
      const entry=row && state.liftMaxima?.[row.id];
      if (entry?.measured && entry.date===date) {
        state={...state,liftMaxima:{...state.liftMaxima}};
        delete state.liftMaxima[row.id];
      }
    }
    const past = pastSessions(state, date);
    const items = globalThis.RoundsCatalog.items;
    const byId = new Map(items.map(item => [item.id, item]));
    if (state.month && date>=state.month && !saved) {
      const month = monthSchedule(state,asOf);
      if (date<month.end) return bookDay(state,date,past,byId,month,asOf);
      const length = month.days.length;
      const cycle = {...state,month:addDays(month.end,length*Math.floor((ordinal(date)-ordinal(month.end))/length))};
      return bookDay(cycle,date,past,byId,monthSchedule(cycle,asOf,otherKind(month.days.at(-1).kind),month.days),asOf);
    }
    const schedule = routine(state, date, asOf, past);
    const {kind: planned, next, done, moved} = schedule;
    if (!saved && testDates(state,asOf).includes(date)) {
      return {date,kind:'rest',title:'Тест максимумов',checkDay:true,blocks:[],seconds:0,minutes:0,transition,
        nextStrength:planned==='strength'?addDays(date,1):next,why:'Результаты теста сохранены отдельно.'};
    }
    const kind = saved?.kind || planned;
    const known = new Set(state.known || []);
    const lighter = kind === 'strength' && wantsLighter(past);
    if (kind==='strength') schedule.profile=strengthProfile(state,date<asOf?date:asOf,past);
    if (lighter) schedule.reduced = true;
    if (kind === 'strength' && state.routine) {
      const named = buildRoutine(state.routine, date, byId, past, schedule);
      // A previously omitted movement still needs the normal pre-workout confirmation.
      const pending=Array.isArray(state.pendingMoves) ? state.pendingMoves : [];
      if (named && named.blocks.every(block => known.has(block.id) || pending.includes(block.id))) return named;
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
    // Dropping a base exercise must not promote the heavier option to a base.
    const modifiers = new Set(strengths.map(item => item.harder));
    const omitted=strengths.filter(item=>!modifiers.has(item.id) && skipLift(schedule,item.id)).map(item=>item.id);
    const bases = strengths.filter(item => !modifiers.has(item.id) && !omitted.includes(item.id));
    let currentKind = kind === 'strength' && !bases.length ? 'light' : kind;
    const recovery = currentKind === 'light' ? recoverySports(state, date, bases.length ? asOf : date, past, sports) : [];
    if (currentKind === 'light' && !recovery.length) currentKind = 'rest';
    const timed = item => timedBlock(lighter ? {...item,sets:1} : item);
    if (currentKind !== 'rest' && warmup) include(timed(warmup));
    if (currentKind === 'strength') {
      for (const item of strengthDay(bases, done)) include(strengthBlock(item, known, byId, past, schedule));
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
        !liftFocus(past,b.id) && bases.some(item=>item.id===b.id && item.sets===2));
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
    if (omitted.length) why = (currentKind===kind ? why+' ' : '')+omissionNote(omitted,byId);
    if (extraSet) why += ' Добавлен третий подход в упражнении «'+byId.get(extraSet.id).name+'».';
    return {date, kind: currentKind, title: titles[currentKind], why, reduced:lighter, nextStrength: next,...(omitted.length?{omitted}:{}),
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
      if (block.coach && !plan.reduced) {
        phase.coaching = coachRound(block,set,plan.date);
        const before = phases.at(-1);
        if (before && before.kind!=='work') {
          before.nextTopic=phase.coaching.topic;
          if (phase.coaching.response) before.nextResponse=phase.coaching.response;
        }
      }
      if (circuit) {
        phase.circuit = true;
        phase.sets = laps;
      }
      if (block.relax) phase.relax = true;
      if (block.pace) phase.pace = true;
      phases.push(phase);
      if (!circuit && set < sets && rest > 0) phases.push({kind:'rest', id, set, sets, seconds:rest});
    }
    // The diary keeps one row per movement. Only the timer revisits the stations.
    const stations = plan.blocks.filter(b => b.circuit);
    const laps = Math.max(0,...stations.map(b=>b.sets));
    for (const block of plan.blocks) {
      if (block.circuit) continue;
      for (let set = 1; set <= block.sets; set++) addSet(block, set);
    }
    if (stations.length) {
      for (let lap = 1; lap <= laps; lap++) {
        for (const station of stations) if (lap<=station.sets) addSet(station, lap);
      }
    }
    if (plan.afterTest && phases.length) {
      const {id,set,sets}=phases[0];
      phases.unshift({kind:'rest',id,set,sets,seconds:testProtocol.rest-transition,prepare:transition},
        {kind:'transition',id,set,sets,seconds:transition,afterTest:true});
    }
    return phases;
  }

  function playerPhases(plan) {
    const phases = workoutPhases(plan);
    // A circuit may have no dedicated rest at all. Share the existing change
    // interval with the review, keeping every work start and the total intact.
    if (plan.liftBreaks) {
      for (let i=phases.length-1;i>0;i--) {
        const change=phases[i],prev=phases[i-1];
        if (change.kind!=='transition' || change.seconds!==30 || prev.kind!=='work' ||
            !globalThis.RoundsLifting?.kind(prev.id)) continue;
        change.seconds=15;
        phases.splice(i,0,{kind:'rest',id:prev.id,set:prev.set,sets:prev.sets,seconds:15,between:true});
      }
    }
    // Older plans can start with a round, with no preceding warm-up or transition.
    const first = phases[0];
    if (first?.kind==='work' && globalThis.RoundsCatalog.items.find(item => item.id === first.id)?.group === 'sport') {
      const {coaching,...round} = first;
      phases.unshift({...round, kind: 'ready', seconds: 5});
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

  function pairCount(n) {
    return spokenCount(n,'пара','пары','пар');
  }

  function sideInstruction(phase, item, seconds = phase?.seconds, cueChange = true) {
    if (phase?.kind !== 'work' || !item?.sideCues) return '';
    const {first, second, change} = item.sideCues;
    if (seconds > phase.seconds / 2) return first;
    return cueChange ? change + ' ' + second : second;
  }

  // One 15-second change per short footwork round, two in a two-minute round.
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
    return phase?.afterTest || isRound(phase) || isRound(next) ? countWords[seconds] : '';
  }

  function phaseAnnouncement(phase, item, block, seconds = phase?.seconds) {
    if (!phase) return 'Тренировка завершена.';
    const cues=globalThis.RoundsCatalog.coach?.cues;
    const topic = phase.nextTopic ? ' Дальше — '+cues[phase.nextTopic]+'.'+
      (phase.nextResponse?' '+cues[phase.nextResponse]+'.':'') : '';
    if (phase.kind === 'rest') return 'Отдых. ' + spokenTime(seconds+(phase.prepare || 0)) + '.' + topic;

    const preparing = phase.kind === 'transition';
    let dose = block.reps > 0
      ? spokenCount(block.reps, 'повторение', 'повторения', 'повторений') + (item.side ? ' на каждую сторону' : '')
      : spokenTime(preparing ? block.work : seconds);
    if (block.window) dose += '. На подход ' + spokenTime(block.window);
    if (block.pairs && !phase.coaching?.response) dose += '. Ориентир — ' + pairCount(block.pairs);
    if (preparing) return 'Дальше — ' + item.name + '. ' + dose + '. ' +
      (item.cue && phase.set===1 ? item.cue+'. ' : '') + 'На подготовку ' + spokenTime(seconds) + '.' + topic;

    const stage = phase.circuit ? 'Круг ' + phase.set + ' из ' + phase.sets
      : phase.relax ? 'Расслабление' : item.group === 'warmup' ? 'Разминка'
      : (item.group === 'sport' ? 'Раунд ' : 'Подход ') + phase.set + ' из ' + phase.sets;
    const target = block.reps > 0 && seconds < phase.seconds ? 'Цель подхода — ' + dose : dose;
    const instruction = coachInstruction(phase,seconds) || phase.coaching?.title || paceInstruction(phase, seconds) || sideInstruction(phase, item, seconds, false) || item.roundCues?.[(phase.set - 1) % item.roundCues.length];
    return stage + '. ' + item.name + '. ' + (instruction ? instruction + ' ' : '') + target + '.';
  }

  globalThis.RoundsModel = {spokenCount, bellTask, bellProbe, bellRest, bellPace, bestBell, bellCheckpoint, boxingPace, bellLoad, bellStage, bellFocus, validBell, bellMode, bellLimiters, todayKey, addDays, openDiary, startMonth, chooseKind, plan, routinePlan, monthIds, monthSchedule, week, progress, weekReport, fitnessReport, strengthProfile, rampSessions, weighted, liftGoal, maximumValue, validMaximum, testProtocol, liftTestSteps, suggestLiftTest, liftTests, applyLiftTest, validLiftTest, workoutTest, applyWorkoutTest, sessionSeconds, checks, checkVersion, checkSteps, paceTest, pacedCheck, paceScore, pacePassed, paceOpportunities, timedCheck, validCamera, validCheck, checkLevel, lastCheck, workoutPhases, playerPhases, phaseAnnouncement, sideInstruction, roundCountdown, pairCount, paceChanges, paceInstruction, rivalPlan, coachRound, coachInstruction, coachSignal, goalOf, pairRounds, maxBoxStep:boxSteps.length, maxDailyCircuits:lineStepSeconds.length};
})();
