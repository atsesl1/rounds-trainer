(() => {
  'use strict';

  // All distances use the visible torso length. The preview is mirrored, the
  // detector is not. A rehearsal determines which arm leads in this stance.
  function pose(points,width,height) {
    if (!points || points.length!==9 || !points.every(([x,y,v],i)=>
      x>.015 && x<.985 && y>.015 && y<.985 && v>=(i===3 || i===4 ? .25 : .45))) return null;
    const p=points.map(([x,y])=>[x*width,y*height]);
    const length=Math.hypot(p[1][0]+p[2][0]-p[7][0]-p[8][0],p[1][1]+p[2][1]-p[7][1]-p[8][1])/2;
    if (length<height*.13 || length<45) return null;
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])/length;
    return [1,2].map(i=>{
      const shoulder=p[i],elbow=p[i+2],wrist=p[i+4];
      const d=distance(shoulder,wrist),u=distance(shoulder,elbow),v=distance(elbow,wrist);
      const cosine=(u*u+v*v-d*d)/(2*u*v);
      return {d,x:Math.abs(wrist[0]-shoulder[0])/length,h:(wrist[1]-p[0][1])/length,
        face:distance(wrist,p[0]),angle:points[i+2][2]<.5 ? 0 : Math.acos(Math.min(1,Math.max(-1,cosine)))*180/Math.PI};
    });
  }

  const raised=a=>a.h<.36 && a.h>-.32 && a.face<.72;
  function movements(base) {
    let candidate, held, last=-1, lastEvent=-1;
    return (t,arms)=>{
      if (t-last>.21) candidate=held=null;
      if (!arms) { candidate=null; return {t,seen:false}; }
      last=t;
      const punches=arms.map((a,i)=>a.h<.4 && a.h>-.6 && a.d>Math.max(.43,base[i].d+.083) &&
        a.x>base[i].x+.055 && a.angle>Math.max(65,base[i].angle+14));
      const cover=arms.every((a,i)=>a.h<Math.min(.1,base[i].h-.055) && a.face<.45);
      const home=arms.every((a,i)=>raised(a) && a.d<base[i].d+.105);
      if (punches[0] && punches[1]) { candidate=null; return {t,seen:false}; }
      const key=punches[0]?0:punches[1]?1:cover?2:null;
      const frame={t,seen:true,home:home && key===null,low:arms.some(a=>a.h>.42)};
      if (key===null) {
        candidate=null;
        if (held===2 || (held!=null && arms[held].d<base[held].d+.06)) held=null;
        return frame;
      }
      const exposed=key!==2 && arms[1-key].h>.48;
      if (candidate?.key!==key) candidate={key,t,exposed};
      else if (!exposed) candidate.exposed=false;
      // Reject a lone tracking spike and the same extended arm across frames.
      if (held!==key && t-candidate.t>=(key===2 ? .11 : .036) && t-lastEvent>=.115) {
        frame.move={...candidate};
        lastEvent=t;
        held=key;
      }
      return frame;
    };
  }

  function calibration() {
    let samples=[], base, detect, start, lead, second, last=-1;
    function observe(t,arms) {
      if (!arms) return 'frame';
      if (t-last>.3) { samples=[]; lead=second=undefined; }
      last=t;
      if (!base) {
        if (!arms.every(a=>raised(a) && a.d<.72 && a.angle<110)) {
          samples=[];
          return 'stance';
        }
        if (!samples.length) start=t;
        samples.push(arms);
        if (t-start<.6 || samples.length<6) return 'stance';
        base=[0,1].map(i=>Object.fromEntries(['x','d','h','angle'].map(k=>
          [k,samples.map(s=>s[i][k]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]])));
        detect=movements(base);
        start=t;
      }
      const f=detect(t,arms);
      if (f.move && f.move.key!==2) {
        if (lead==null || lead===f.move.key || t-start>3.5) {
          lead=f.move.key; second=false; start=t;
        } else second=true;
      }
      if (second && f.home && t-start<=3.5) return {base,lead};
      if (t-start>5) return 'angle';
      return second?'return':lead==null?'double':'rear';
    }
    return observe;
  }

  // Judge only the hands in a fixed answer. Free choices, steps and slips
  // have no prescribed punch sequence and never count as missed commands.
  const patterns={jab:'F',stepJab:'F',angle:'F',doubleJab:'FF',two:'FR',reply:'FR',
    escape:'FR',returnL:'FR',returnR:'FR',three:'FRF',four:'FRFR',cover:'B',
    guardSide:'B',parry:'BF',block:'BFR'};
  const interval=5;
  const events=['jab','doubleJab','two','cover','parry','block','three','four'].map((key,i)=>({key,at:i*interval}));
  const probe={events,interval,work:events.length*interval};

  function coverage(frames,from,to) {
    if (to<=from) return {percent:0,gap:0};
    let last=from, gap=0, seen=0;
    for (const f of frames) {
      if (!f.seen) continue;
      const span=f.t-last;
      gap=Math.max(gap,span);
      seen+=Math.min(.14,span);
      last=f.t;
    }
    return {percent:Math.min(100,Math.round(100*seen/(to-from))),gap:Math.max(gap,to-last)};
  }

  function windowAt(frames,at,until) {
    const section=frames.filter(f=>f.t>=at && f.t<until);
    const {percent,gap}=coverage(section,at,until);
    const moves=section.filter(f=>f.move && f.move.t>=at);
    return {section,moves,clear:percent>=82 && gap<=.24,actual:moves.map(f=>f.action).join('')};
  }
  function judge({section,moves,clear,actual},key,until,strict) {
    const expected=patterns[key];
    if (!clear || !moves.length) return 'unknown';
    if (expected.startsWith('B') && !actual.includes('B')) return 'unknown';
    const index=strict?0:actual.indexOf(expected);
    if (index<0 || (strict && actual!==expected)) {
      // A sequence still in progress at the bell is a timing issue.
      if (expected.startsWith(actual) && moves.at(-1).t>until-.5) return 'late';
      return 'order';
    }
    const last=moves[index+expected.length-1];
    if (moves.slice(index,index+expected.length).some(f=>f.move.exposed)) return 'guard';
    const end=section.find(f=>f.t>last.t && f.home);
    if (!end) return last.t>until-.75?'late':'guard';
    return 'ok';
  }

  function round(profile,task,seconds) {
    const detect=movements(profile.base), frames=[];
    const cues=task?.response==='choice'?[]:task?.events.filter(e=>patterns[e.key]) || [];
    function add(t,arms,points,w,h) {
      if (t<0 || t>=seconds || (frames.length && t<=frames.at(-1).t)) return;
      const f=detect(t,arms);
      if (f.move) f.action=f.move.key===2?'B':f.move.key===profile.lead?'F':'R';
      // Only a camera check supplies landmarks for a temporary replay.
      if (points && f.seen) {
        f.p=points.map(([x,y])=>[x*w,y*h]);
        f.x=Math.max(...arms.map(a=>a.d));
      }
      frames.push(f);
    }
    // Keep diagnostic sequences out of finish() and the diary's aggregate rows.
    function review(stop=seconds) {
      const observed=frames.filter(f=>f.t<stop);
      const moves=observed.filter(f=>f.move);
      const rows=[];
      function describe(at,until,key,partial=false) {
        const view=windowAt(observed,at,until);
        const {actual,clear,section,moves}=view;
        const last=moves.at(-1);
        const home=last && section.find(f=>f.t>last.t && f.home);
        const exposed=moves.some(f=>f.move.exposed);
        const verdict=partial?'partial':!clear?'gap':!last?'empty':key?judge(view,key,until,true):'free';
        const end=last && Math.max(last.t+1.1,home?.t || 0);
        const clip=clear && last ? section.filter(f=>f.p && f.t>=moves[0].move.t-.35 && f.t<=end) : [];
        rows.push({at:key?at:moves[0].move.t,key,actual,verdict,returned:!!home,exposed,clip});
      }
      if (cues.length) {
        for (const {key,at} of cues) {
          if (at>=stop) break;
          const end=at+task.interval;
          describe(at,Math.min(stop,end),key,stop<end);
        }
      } else {
        // A pause between actions separates free combinations. Never bridge
        // a tracking gap and report two unrelated punches as a pair.
        let start,last,seen,cutoff=0;
        for (const f of observed) {
          if (!f.seen) continue;
          const gap=f.t-seen>.24;
          if (last && (gap || f.t-last.t>=1.6)) {
            describe(start,Math.min(f.t,last.t+1.1));
            last=null;
          }
          if (gap) cutoff=f.t;
          seen=f.t;
          if (f.move) {
            if (!last) start=Math.max(cutoff,f.move.t-.35);
            last=f;
          }
        }
        if (last) describe(start,Math.min(stop,last.t+1.1));
      }
      const count=action=>moves.filter(f=>f.action===action).length;
      const {percent,gap}=coverage(observed,0,stop);
      return {lead:profile.lead,seen:percent,interrupted:gap>.24,
        front:count('F'),rear:count('R'),blocks:count('B'),rows};
    }
    function finish(set,stop=seconds) {
      const strict=!!task?.interval;
      if (strict && stop<seconds) {
        const last=cues.findLast(e=>e.at+task.interval<=stop);
        if (last) stop=last.at+task.interval;
      }
      const observed=stop<seconds ? frames.filter(f=>f.t<stop) : frames;
      const stats={set,seen:coverage(observed,0,stop).percent,hits:0,pairs:0,returns:0,drops:0,
        ok:0,late:0,order:0,guard:0,unknown:0,reaction:0};
      let delay=0,reacted=0;
      for (const e of cues) {
        const to=strict?e.at+task.interval:Math.min(seconds,e.at+5);
        if (to>stop) continue;
        const verdict=judge(windowAt(observed,e.at,to),e.key,to,strict);
        stats[verdict]++;
        if (verdict!=='unknown') {
          const start=observed.find(f=>f.move && f.move.t>=e.at);
          delay+=start.move.t-e.at;
          reacted++;
        }
      }
      if (reacted) stats.reaction=Math.round(delay*1000/reacted);
      let front=-2, strike, last=-1;
      for (const f of observed) {
        if (!f.seen) continue;
        if (f.t-last>.24) { strike=null; front=-2; }
        last=f.t;
        if (f.action && f.action!=='B') {
          stats.hits++;
          if (f.action==='R' && f.t-front<1.6) stats.pairs++;
          front=f.action==='F'?f.t:-2;
          if (f.move.exposed) { stats.drops++; strike=null; }
          else strike=f.t;
        } else if (strike!=null && (f.home || f.t-strike>1.1)) {
          if (f.home) stats.returns++;
          else if (f.low) stats.drops++;
          strike=null;
        }
      }
      return stats;
    }
    return {add,finish,review};
  }

  const misses=r=>r.late+r.guard+r.order;
  const total=r=>r.ok+misses(r)+r.unknown;
  function flag(r) {
    if (r.seen<85) return 'unclear';
    if (r.guard || r.drops>=2 && r.drops*5>=r.returns+r.drops) return 'guard';
    if (r.order) return 'order';
    if (r.late) return 'pace';
    if (r.unknown) return 'unclear';
    return r.returns || r.ok?'good':'unclear';
  }
  globalThis.RoundsBoxing={pose,calibration,round,misses,total,flag,probe};
})();
