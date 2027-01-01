(() => {
  'use strict';

  const sampleRate = 24000, bytesPerSample = 2, chimeSeconds = 0.18;
  const coachKey='rounds.coaches.v1';
  const defaults={mode:'separate',strength:'A',boxing:'B',all:'A'};
  let choices;
  function coaches() {
    if (!choices) {
      choices={...defaults};
      try {
        const saved=JSON.parse(localStorage.getItem(coachKey));
        if (saved?.mode==='all') choices.mode='all';
        for (const key of ['strength','boxing','all']) {
          if (['A','B'].includes(saved?.[key])) choices[key]=saved[key];
        }
      } catch { /* Storage is optional. */ }
    }
    return {...choices};
  }
  function chooseCoach(field,value) {
    const valid=field==='mode' ? ['separate','all'].includes(value) :
      ['strength','boxing','all'].includes(field) && ['A','B'].includes(value);
    if (!valid) return false;
    choices={...coaches(),[field]:value};
    return saveCoaches();
  }
  function saveCoaches() {
    try { localStorage.setItem(coachKey,JSON.stringify(coaches())); return true; }
    catch { return false; } // The choice still works for this page.
  }
  function speaker(boxing) {
    const current=coaches();
    return current.mode==='all' ? current.all : boxing ? current.boxing : current.strength;
  }

  // A mixed workout keeps its day's coach, including camera feedback and recovery.
  function boxingWorkout(plan) {
    if (plan.kind==='boxing' || plan.kind==='strength') return plan.kind==='boxing';
    const groups=plan.blocks.map(b=>RoundsCatalog.items.find(i=>i.id===b.id)?.group);
    return groups.includes('sport') && !groups.includes('strength');
  }
  const workoutCoach=plan=>speaker(boxingWorkout(plan));

  const loading=new Map();
  function once(key,read) {
    if (!loading.has(key)) loading.set(key,read().catch(error=>{loading.delete(key);throw error;}));
    return loading.get(key);
  }
  async function read(file,bytes) {
    const response=await fetch('./'+file,bytes ? {headers:{Range:'bytes=0-'+(bytes-1)}} : undefined);
    if (!response.ok) throw Error('Не удалось загрузить голос тренировки.');
    return file.endsWith('.json') ? response.json() : response.blob();
  }

  const voiceIndex=()=>once('index',()=>read('coach-ru.json'));
  async function loadVoice(brief,selection) {
    const index=await voiceIndex();
    // The local source tree has a single PCM. Published builds can load
    // just the strength feedback and reuse it in the full timer later.
    if (brief && !index.lifts) return preload();
    const entries=Object.entries(brief?index.lifts:index.clips).filter(([key])=>!selection || selection.has(key));
    // The check is first in the published file. Pages can send just that range.
    // An installed app may return the entire cached file with the same offsets.
    const bytes=selection && Math.max(...entries.map(([, [start,length]])=>start+length))*bytesPerSample;
    const [pcm,extra]=await Promise.all([
      read(brief?'coach-lift.pcm':'coach-ru.pcm',bytes),
      !brief && index.lifts ? preload(true) : null
    ]);
    if (index.sampleRate !== sampleRate || pcm.size % bytesPerSample !== 0) throw Error('Неподдерживаемый формат голоса.');
    return unpack(pcm,entries,extra);
  }
  function unpack(pcm,entries,extra) {
    const voice = new Map(extra);
    for (const [key, [start, length]] of entries) {
      if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(length) || length <= 0 ||
          (start + length) * bytesPerSample > pcm.size) throw Error('Повреждена запись подсказки: ' + key);
      voice.set(key, pcm.slice(start * bytesPerSample, (start + length) * bytesPerSample));
    }
    return voice;
  }

  function preload(brief=false) {
    return once(brief?'lifts':'full',()=>loadVoice(brief));
  }

  function phaseClips(phase, block, item) {
    if (phase.kind === 'ready') return [];
    if (phase.kind === 'rest') return ['rest', 'time:' + (phase.seconds+(phase.prepare || 0))];
    const name = 'name:' + item.id;
    const dose = block.reps ? ['reps:' + block.reps] : ['time:' + block.work];
    if (block.pairs && !phase.coaching?.response) dose.push('target','pairs:' + block.pairs);
    if (item.side && block.reps) dose.push('per-side');
    if (block.window) dose.push('time:' + block.window);
    if (phase.kind === 'transition') {
      if (item.cue && phase.set===1) dose.push('cue:'+item.id);
      return ['next', name, ...dose, 'prepare', 'time:' + phase.seconds];
    }

    const clips = [];
    if (phase.circuit) clips.push('circuit:' + phase.set);
    else if (item.group === 'warmup') clips.push(phase.relax ? 'relax' : 'warmup');
    else {
      clips.push((item.group === 'sport' ? 'round:' : 'set:') + phase.set);
      if (phase.sets > 1) clips.push('of:' + phase.sets);
    }
    clips.push(name);
    if (phase.coaching) clips.push('coach:' + phase.coaching.topic);
    if (phase.pace) clips.push('steady');
    if (item.sideCues) clips.push('first:' + item.id);
    if (item.roundCues) clips.push('lead:' + ((phase.set - 1) % item.roundCues.length));
    return [...clips, ...dose];
  }

  // Shared lines already have two takes in the original file. Only fetch the
  // additional recordings when this speaker needs a line from the other sport.
  async function additional(coach,keys) {
    const alternatives=(await voiceIndex()).alternates?.[coach];
    if (!alternatives || (keys && !keys.some(k=>Object.hasOwn(alternatives,k)))) return null;
    return once(coach,async()=>unpack(await read('coach-'+coach.toLowerCase()+'.pcm'),Object.entries(alternatives)));
  }
  // Live tests and timed circuits need the first instruction as soon as the user starts.
  async function preloadCoach(kind,brief=false) {
    const boxing=kind==='boxing', coach=speaker(boxing);
    const alternate=coach!==(boxing?'B':'A');
    await Promise.all([preload(brief && !boxing && !alternate),alternate && additional(coach)]);
  }
  async function recording(base,keys,coach) {
    const [voice,extra]=await Promise.all([base,additional(coach,keys)]);
    return key=>extra?.get(key) || (coach==='B' && voice.get('box:'+key)) || voice.get(key);
  }

  function announcement(phase,block,item,seconds) {
    if (!phase) return ['finish'];
    const keys=phaseClips(phase,block,item);
    if (seconds<phase.seconds) {
      // Repeating after a pause must not give an old duration or the wrong side.
      if (phase.kind==='rest') return ['rest'];
      if (phase.kind==='transition') keys.splice(keys.indexOf('prepare'));
      if (phase.kind==='work') {
        const resume=['name:'+item.id];
        if (block.reps) resume.push('reps:'+block.reps);
        if (item.sideCues) resume.push((seconds>phase.seconds/2?'first:':'second:')+item.id);
        return resume;
      }
    }
    if (phase.nextTopic) keys.push('next','coach:'+phase.nextTopic);
    if (phase.nextResponse) keys.push('coach:'+phase.nextResponse);
    return keys;
  }

  function timeline(plan) {
    const model = globalThis.RoundsModel;
    const items = new Map(globalThis.RoundsCatalog.items.map(item => [item.id, item]));
    const blocks = new Map(plan.blocks.map(block => [block.id, block]));
    const phases = model.playerPhases(plan);
    if (!phases.length) throw Error('В плане нет упражнений.');
    const cues = [];
    let at = 0;
    for (const [index, phase] of phases.entries()) {
      if (!Number.isSafeInteger(phase.seconds) || phase.seconds <= 0 || at + phase.seconds > 1805)
        throw Error('Проверь длительность тренировки.');
      const item = items.get(phase.id), block = blocks.get(phase.id);
      const boundary = {at, tone: phase.kind === 'work' ? 784 : 523, clips:announcement(phase, block, item)};
      cues.push(boundary);
      for (const event of phase.coaching?.events || []) {
        cues.push({at:at+event.at, clips:['coach:'+event.key]});
      }
      if (phase.kind === 'work' && item.sideCues) {
        cues.push({at:at + phase.seconds / 2, clips:['change:' + item.id, 'second:' + item.id]});
      }
      if (phase.pace) {
        for (const {at:offset, clip} of model.paceChanges) {
          if (offset >= phase.seconds) break;
          cues.push({at:at + offset, clips:clip === 'faster' ? [clip, 'time:15'] : [clip]});
        }
      }
      for (let seconds = Math.min(5, phase.seconds); seconds >= 1; seconds--) {
        if (!model.roundCountdown(phase, phases[index + 1], seconds, items)) break;
        const time = at + phase.seconds - seconds;
        const clips = ['count:' + seconds];
        if (time === at) boundary.clips = clips;
        else cues.push({at:time, clips});
      }
      at += phase.seconds;
    }
    cues.push({at, tone:988, clips:['finish']});
    cues.sort((a, b) => a.at - b.at);
    return {phases, cues, workoutSeconds:at};
  }

  // The entire check, including the silences, plays on the media clock while iOS sleeps.
  const countdown=(end,prefix='')=>[5,4,3,2,1].map(n=>({
    at:end-n, clips:[prefix+'count:'+n], label:'Отсчёт · '+n
  }));
  const boxingAt=32, duration=60;
  const soundCheck={
    kind:'sound', title:'Проверка голосов', workoutSeconds:duration, boxingAt,
    cues:[
      {at:0, tone:523, clips:['test:ready'], label:'Заблокируй экран'},
      {at:5, clips:['bell:right'], label:'Правая рука'},
      {at:14, clips:['bell:left'], label:'Смена руки'},
      ...countdown(27),
      {at:27, tone:523, clips:['rest','time:5'], label:'Отдых'},
      {at:boxingAt, tone:784, clips:['round:1'], label:'Первый раунд'},
      {at:35, clips:['coach:jab'], label:'Джеб'},
      {at:40, clips:['coach:two'], label:'Пробей двойку'},
      {at:45, clips:['coach:block'], label:'Блок и двойка'},
      ...countdown(55,'box:'),
      {at:55, tone:523, clips:['box:rest','box:time:5'], label:'Отдых'},
      {at:duration-chimeSeconds, tone:988, clips:[], label:'Финиш'}
    ]
  };
  soundCheck.keys=new Set(soundCheck.cues.flatMap(cue=>cue.clips));

  function checkVoice() {
    return loading.get('lifts') || once('sound',()=>loadVoice(true,soundCheck.keys));
  }

  function tone(frequency) {
    const samples = new Int16Array(Math.round(sampleRate * chimeSeconds));
    for (let i = 0; i < samples.length; i++) {
      const t = i / sampleRate;
      const envelope = Math.min(1, t / 0.01) * Math.exp(-t * 26);
      samples[i] = Math.round(6800 * envelope * Math.sin(2 * Math.PI * frequency * t));
    }
    return new Blob([samples]);
  }

  function wavHeader(bytes) {
    const data = new ArrayBuffer(44), view = new DataView(data);
    const id = (offset, chars) => {
      for (let i = 0; i < chars.length; i++) view.setUint8(offset + i, chars.charCodeAt(i));
    };
    id(0, 'RIFF'); view.setUint32(4, bytes + 36, true); id(8, 'WAVE'); id(12, 'fmt ');
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * bytesPerSample, true);
    view.setUint16(32, bytesPerSample, true); view.setUint16(34, 16, true);
    id(36, 'data'); view.setUint32(40, bytes, true);
    return data;
  }

  function render(cues, voice) {
    // Share recording and silence slices instead of allocating a full workout in JS memory.
    const second = new Blob([new Uint8Array(sampleRate * bytesPerSample)]);
    const tones = new Map([523, 784, 988].map(hz => [hz, tone(hz)]));
    const parts = [];
    let written = 0;
    function padTo(sample) {
      let gap = sample - written;
      while (gap >= sampleRate) { parts.push(second); gap -= sampleRate; }
      if (gap > 0) parts.push(second.slice(0, gap * bytesPerSample));
      written = sample;
    }
    for (const [i, cue] of cues.entries()) {
      const next = cues[i + 1]?.at ?? Infinity;
      padTo(Math.round(cue.at * sampleRate));
      const clips = cue.tone ? [tones.get(cue.tone)] : [];
      if (voice) for (const key of cue.clips) {
        const clip = voice(key);
        if (!clip) throw Error('Отсутствует запись подсказки: ' + key);
        clips.push(clip);
      }
      for (const [j, clip] of clips.entries()) {
        const pause = j ? Math.round(0.055 * sampleRate) : 0;
        const samples = clip.size / bytesPerSample;
        // A new timed cue takes precedence over any optional trailing words.
        if (written + pause + samples > Math.round(next * sampleRate)) break;
        if (pause) padTo(written + pause);
        parts.push(clip);
        written += samples;
      }
    }
    return new Blob([wavHeader(written * bytesPerSample), ...parts], {type:'audio/wav'});
  }

  async function prepare(plan, {voiceEnabled = true, signal, coach} = {}) {
    signal?.throwIfAborted();
    const check=plan.kind===soundCheck.kind;
    const {phases, cues, workoutSeconds} = check ? soundCheck : timeline(plan);
    let voice;
    if (check) {
      const comparison=await checkVoice();
      voice=key=>comparison.get(key);
    } else if (voiceEnabled) {
      const selected=coach || workoutCoach(plan);
      voice=await recording(preload(),cues.flatMap(c=>c.clips),selected);
    }
    signal?.throwIfAborted();
    return {blob:render(cues, voice), phases, workoutSeconds};
  }

  async function clipsFor(context,keys,recordings,boxing=false) {
    const coach=speaker(boxing);
    const lifts=!recordings && coach==='A' && (await voiceIndex()).lifts;
    const voice=recordings || preload(!!lifts && keys.every(k=>Object.hasOwn(lifts,k)));
    const clipFor=await recording(voice,keys,coach);
    const buffers=new Map();
    await Promise.all(keys.map(async key=>{
      const clip=typeof key==='number' ? tone(key) : clipFor(key);
      if (!clip) throw Error('Отсутствует запись подсказки: '+key);
      const samples=new Int16Array(await clip.arrayBuffer());
      const buffer=context.createBuffer(1,samples.length,sampleRate);
      const channel=buffer.getChannelData(0);
      for (let i=0;i<samples.length;i++) channel[i]=samples[i]/32768;
      buffers.set(key,buffer);
    }));
    function play(key,at) {
      const node=context.createBufferSource();
      node.buffer=buffers.get(key);
      node.connect(context.destination);
      node.start(at);
      return node;
    }
    play.duration=key=>buffers.get(key).duration;
    return play;
  }

  // Only use recorded advice in the quiet part of a rest, after the next
  // assignment and before the countdown. Seeking must also stop queued clips.
  async function restVoice(context,reportPairs=false,weighted=false,boxing=true,mainBoxing=boxing && !weighted) {
    const prompts={guard:'coach:guard',order:'coach:react',pace:'coach:steady'};
    const keys=boxing ? Object.values(prompts) : [];
    if (boxing && reportPairs) {
      for (let i=1;i<=8;i++) keys.push('round:'+i,'of:'+i,'lift:'+i);
      keys.push('lift:total');
      for (let i=1;i<=60;i++) keys.push('pairs:'+i);
    }
    const clips=await preload(weighted && !boxing && speaker(mainBoxing)==='A');
    if (weighted) {
      for (let i=1;i<=20;i++) keys.push('reps:'+i);
      keys.push('rest','per-side','time:120',...[...clips.keys()].filter(k=>k.startsWith('lift:')));
    }
    const play=await clipsFor(context,[...new Set(keys)],clips,mainBoxing);
    let nodes=[];
    function stop() { for (const node of nodes) node.stop(); nodes=[]; }
    function schedule(words,seconds) {
      if (words.reduce((time,key)=>time+play.duration(key)+.12,0)>seconds) return false;
      stop();
      let at=context.currentTime;
      for (const key of words) {
        nodes.push(play(key,at));
        at+=play.duration(key)+.12;
      }
      return true;
    }
    function advise(issue,row,seconds=Infinity,commands=false) {
      stop();
      if (context.state!=='running') return;
      const tip=Object.hasOwn(prompts,issue)?[prompts[issue]]:[];
      if (reportPairs && row?.seen>=90 && row.set<=8 && !row.unknown) {
        const total=row.ok+row.late+row.guard+row.order;
        if (commands && row.ok>0 && total<=8 &&
            schedule(['round:'+row.set,'lift:total','lift:'+row.ok,'of:'+total,...tip],seconds)) return;
        if (!commands && issue==='good' && row.pairs && row.pairs<=60)
          return schedule(['round:'+row.set,'pairs:'+row.pairs],seconds);
      }
      if (tip.length) schedule(tip,seconds);
    }
    function number(n) {
      const rest=n%100;
      return [n-rest,rest>20?rest-rest%10:0,rest>20?rest%10:rest].filter(Boolean).map(k=>'lift:'+k);
    }
    function lift({parts},seconds,test=false) {
      if (!weighted || context.state!=='running') return false;
      const words=test ? ['rest'] : [];
      if (test && seconds>=120) words.push('time:120');
      const uncertain=parts.find(p=>p.reason);
      if (uncertain) words.push(uncertain.reason==='small'?'lift:small':'lift:gap');
      else {
        const {count}=parts[0], focus=RoundsLifting.concern(parts);
        words.push('lift:total');
        if (parts.length===2 && count!==parts[1].count) {
          words.push('lift:right',...number(count),'lift:left',...number(parts[1].count));
        } else {
          words.push(...(count<=20 ? ['reps:'+count] : number(count)));
          if (parts.length===2) words.push('per-side');
        }
        if (focus) {
          const n=parts.reduce((sum,p)=>sum+p.issues.length,0);
          words.push(...number(n),'lift:review','lift:'+focus.key);
        }
        if (test) words.push('lift:confirm');
      }
      return schedule(words,seconds);
    }
    return {advise,lift,stop};
  }

  // Schedule recorded commands on the same audio clock the test reads for video.
  async function paceVoice(context,keys=RoundsModel.paceTest.keys) {
    const play=await clipsFor(context,['pace:rest','pace:last','pace:log','pace:stop','count:1','count:2','count:3','count:4','count:5',
      ...RoundsModel.paceTest.steps.map(s=>'pace:'+s.set),...keys.map(k=>'coach:'+k),523,784,988],undefined,true);
    function round(step,at) {
      const end=at+step.work;
      const cues=step.events.map(event=>play('coach:'+event.key,at+event.at));
      if (!step.set) return ()=>cues.forEach(node=>node.stop());
      for (let i=1;i<=RoundsModel.paceTest.ready;i++) {
        play('count:'+i,at-i);
        play('count:'+i,end-i);
      }
      play(784,at);
      play('pace:'+step.set,at+0.24);
      play(523,end);
      play(step.set===step.sets?'pace:last':'pace:rest',end+0.24);
    }
    return {play,round};
  }

  globalThis.RoundsTrack = {prepare, preload, preloadCoach, paceVoice, restVoice, clipsFor, boxingWorkout, workoutCoach,
    coaches, chooseCoach, saveCoaches, announcement, soundCheck};
})();
