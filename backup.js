(() => {
  'use strict';
  const C=globalThis.RoundsCatalog, M=globalThis.RoundsModel;
  // Do not export arbitrary origin storage, cached media or device permissions.
  const keys=['rounds.coaches.v1','rounds.voice.enabled','rounds.diary.v1'];
  const snapshot=storage=>keys.map(key=>storage.getItem(key));
  const sizeLimit=16*1024*1024;
  const object=value=>!!value && typeof value==='object' && !Array.isArray(value);
  function validPreferences(c) {
    return object(c) && Object.keys(c).length===4 && ['separate','all'].includes(c.mode) &&
      ['all','boxing','strength'].every(k=>['A','B'].includes(c[k]));
  }
  function validProfile(s,today) {
    const date=d=>typeof d==='string' && /^\d{4}-\d\d-\d\d$/.test(d) && d>=s.start &&
      d<=today && M.todayKey(new Date(d+'T12:00:00'))===d;
    const maximum=r=>M.validMaximum(r,s.start,today) && (r.measured===undefined || typeof r.measured==='boolean');
    const bell=id=>typeof id==='string' && Object.hasOwn(C.bellComplexes,id);
    if (s.start>today || s.month>M.addDays(today,1) || s.history.some(h=>h.date>today) ||
        s.goal!==undefined && s.goal!==M.goalOf(s) ||
        s.routine!==undefined && !C.routines.some(r=>r.id===s.routine) ||
        s.bellMode!==undefined && !['timed','classic'].includes(s.bellMode) ||
        s.pendingMoves!==undefined && !(Array.isArray(s.pendingMoves) && s.pendingMoves.every(id=>C.items.some(m=>m.id===id))) ||
        s.dayChoice!==undefined && !(date(s.dayChoice?.date) && ['boxing','strength'].includes(s.dayChoice.kind)) ||
        s.bellChoice!==undefined && !(date(s.bellChoice?.date) && bell(s.bellChoice.id)) ||
        s.bellPair!==undefined && !((date(s.bellPair?.month) || s.bellPair?.month===M.addDays(today,1)) && M.bellFocus({...s,month:s.bellPair.month},[]).manual) ||
        s.maxPushups!==undefined && !maximum(s.maxPushups) ||
        s.liftMaxima!==undefined && !(object(s.liftMaxima) && Object.entries(s.liftMaxima).every(([id,r])=>
          C.items.some(item=>item.id===id && M.weighted(item)) && maximum(r))) ||
        s.checks!==undefined && !(Array.isArray(s.checks) && s.checks.every(c=>M.validCheck(c) && date(c.date))) ||
        s.liftTests!==undefined && !(Array.isArray(s.liftTests) && s.liftTests.every(t=>M.validLiftTest(t,s.start,today)))) return false;
    return true;
  }
  function create(diary,coaches,voiceEnabled) {
    return JSON.stringify({format:'rounds',version:1,createdAt:new Date().toISOString(),diary,coaches,voiceEnabled});
  }
  function parse(text,validDiary,today=M.todayKey()) {
    if (text.length>sizeLimit) throw Error('size');
    const data=JSON.parse(text,(key,value)=>{
      if (['__proto__','constructor','prototype'].includes(key) ||
          typeof value==='number' && !Number.isFinite(value)) throw Error('invalid');
      return value;
    });
    if (data?.format!=='rounds' || data.version!==1 || typeof data.createdAt!=='string' ||
        new Date(data.createdAt).toISOString()!==data.createdAt || !validPreferences(data.coaches) ||
        typeof data.voiceEnabled!=='boolean' || !validDiary(data.diary) || !validProfile(data.diary,today)) throw Error('invalid');
    // Check that the calendar can open without writing to local storage.
    M.plan(M.openDiary(data.diary,today),today,today);
    return data;
  }
  function replace(storage,previous,data) {
    if (snapshot(storage).some((value,i)=>value!==previous[i])) return false;
    const values=[JSON.stringify(data.coaches),data.voiceEnabled?'on':'off',JSON.stringify(data.diary)];
    const changed=[];
    try {
      // The largest key is written last. A failed setItem leaves that key intact.
      for (let i=0;i<keys.length;i++) if (previous[i]!==values[i]) {
        storage.setItem(keys[i],values[i]);
        changed.push(i);
      }
    } catch (error) {
      for (const i of changed.reverse()) {
        if (previous[i]===null) storage.removeItem(keys[i]);
        else storage.setItem(keys[i],previous[i]);
      }
      throw error;
    }
    return true;
  }
  globalThis.RoundsBackup={create,parse,snapshot,replace,sizeLimit};
})();
