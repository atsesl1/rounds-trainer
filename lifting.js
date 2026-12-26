(() => {
  'use strict';

  // These are projected landmarks, not a reconstruction of weight, load or joint safety.
  // Signals are scaled to the visible travel of each movement. A return to the
  // starting position completes a rep. A short movement still needs review.
  const groups={
    squat:['goblet-squat','pair-squat','pause-squat'],
    half:['dumbbell-squat'],
    split:['split-squat','pair-split','pause-split'],
    hinge:['deadlift','double-deadlift','staggered-deadlift'],
    row:['row','pause-row'],
    pull:['bell-row'],
    press:['floor-press','slow-press'],
    raise:['lateral-raise'],
    curl:['hammer-curl'],
    march:['suitcase-march','slow-march','hold-march'],
    heel:['calf-raise','slow-calf']
  };
  const kinds=new Map(Object.entries(groups).flatMap(([group,ids])=>ids.map(id=>[id,group])));
  const kind=id=>kinds.get(id);
  const review=new WeakMap(); // Only during this review, never attached to a diary row.
  const mean=(a,b)=>(a+b)/2;
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function angle(a,b,c) {
    const x=distance(a,b), y=distance(b,c);
    if (Math.min(x,y)<3) return NaN;
    const cosine=(x*x+y*y-distance(a,c)**2)/(2*x*y);
    return Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI;
  }
  function body(points,w,h) {
    if (points?.length!==17 || !(w>0 && h>0)) return;
    const p=points.map(([x,y,v])=>[x*w,y*h,x*w>=2 && (1-x)*w>=2 && y*h>=2 && (1-y)*h>=2 ? v : 0]);
    const scale=mean(distance(p[1],p[7]),distance(p[2],p[8]));
    if (!(scale>=30)) return;
    return {p,scale};
  }
  function fits(points,w,h) {
    const frame=body(points,w,h);
    return !!frame && frame.p.slice(0,13).every(p=>p[2]>=.55);
  }

  const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
  function signal(group,frame,side,ground) {
    const {p,scale}=frame;
    // Anatomical left/right, before mirroring the preview.
    function sample(i) {
      const [s,e,r,b,k,a,f,g]=[1,3,5,7,9,11,13,15].map(n=>p[n+i]);
      const value=(x,...parts)=>({x,visibility:Math.min(...parts.map(j=>j[2]))});
      switch (group) {
        case 'squat': return value((163-angle(b,k,a))/52,b,k,a);
        case 'half': return value((166-angle(b,k,a))/31,b,k,a);
        case 'split': return value((148-angle(b,k,a))/68,b,k,a);
        case 'hinge': return value((angle(s,b,k)-76)/92,s,b,k);
        case 'press': return value(((s[1]-r[1])/scale-.28)/.64,s,r,b);
        case 'curl': return value((170-angle(s,e,r))/120,s,e,r);
        case 'raise': return value((angle(b,s,e)-20)/67,s,e,b);
        case 'row': return value(((b[1]-e[1])/scale+.16)/.90,b,s,e,r);
        case 'pull': return value(((b[1]-r[1])/scale+.78)/.87,b,s,r);
        case 'march': return value(k[1],b,k,a);
        case 'heel': return value((g[1]-f[1])/scale,s,b,a,f,g);
      }
    }
    const l=sample(0),r=sample(1);
    if (group==='row' || group==='split' || group==='pull') {
      // Both legs bend in a split squat. The front knee can be occluded at
      // the bottom. For single-arm rows only the cued arm may score.
      const legOrArm=group==='row' && side ? (side==='right'?r:l) : l.visibility>r.visibility?l:r;
      return legOrArm.visibility>=.65 ? legOrArm.x : null;
    }
    if (Math.min(l.visibility,r.visibility)<.55) return null;
    const x=mean(l.x,r.x);
    if (group==='march') return Math.abs(l.x-r.x)/scale/.44;
    if (group==='press' && Math.abs(p[1][1]-p[7][1])>.55*scale) return null;
    if (group!=='heel') return x;

    // A heel lift is tiny. Require agreement with hip travel and foot angle
    // relative to the first three frames with feet on the floor.
    const hip=mean(p[7][1],p[8][1]), heel=mean(p[13][1],p[14][1]);
    if (ground.length<3) {
      ground.push({hip,heel,x});
      if (ground.length<3) return 0;
    }
    const base=key=>median(ground.map(frame=>frame[key]));
    const toes=(x-base('x'))/.10, rise=(base('hip')-hip)/scale/.135, feet=(base('heel')-heel)/scale/.10;
    if (Math.abs(toes-rise)>.62 || Math.abs(feet-rise)>.85) return null;
    // At a distance even a complete rise can be only a few noisy pixels.
    // Require a visible change in all three measurements for prefill.
    frame.clearHeel=Math.min(l.visibility,r.visibility)>=.75 &&
      Math.min(toes*.10,rise*.135,feet*.10)*scale>=5;
    return (2*rise+toes+feet)/4;
  }

  // Use sustained travel near the peak. One noisy frame cannot create or
  // erase a hold. Times use the workout clock, independent of capture FPS.
  function held(frames) {
    const high=frames.map(f=>f.x).filter(x=>x>.72).sort((a,b)=>a-b);
    const threshold=high[Math.floor(high.length*.8)]*.87;
    let start,prev,duration=0;
    for (const {t,x} of frames) {
      if (!(x>.72 && x>=threshold)) continue;
      if (start==null || t-prev>.28) start=t;
      duration=Math.max(duration,t-start);
      prev=t;
    }
    return duration;
  }

  function counter(id,side,practice) {
    const group=kind(id), phases=RoundsCatalog.strengthSteps[id];
    const duration=phases.at(-1)[0], pause=phases.length===3;
    const issues=[], samples=[], ground=[], clips=new Map();
    let count=0, last, lastValid, start, home, armed=false, movement=[], peak=-Infinity;
    let high, sustained=false, covered=0, frames=0, lost=false, overflow=false;
    let heelFrames=0, small=false;
    function reset() {
      if (peak>.44) lost=true;
      start=home=high=undefined;
      peak=-Infinity;
      movement=[];
      heelFrames=0;
      samples.length=0;
      armed=sustained=false;
    }
    function complete(t) {
      if (count>=200) { overflow=true; return; }
      count++;
      if (group==='heel' && heelFrames<3) small=true;
      const span=t-movement[0].t;
      const lowering=t-(movement.find(f=>f.x>.8)?.t ?? t);
      const issue=!sustained ? 'partial' : pause && held(movement)<1.6 ? 'pause' :
        id==='slow-press' && lowering<1.6 ? 'lower' : span<duration*.43 ? 'tempo' : '';
      if (issue) issues.push([count,issue]);
      // In a camera check the user can also inspect a missed technique flag.
      if (issue || practice) clips.set(count,movement);
    }
    function add(t,frame) {
      if (!Number.isFinite(t) || t<0 || t<=last) return;
      const x=frame && signal(group,frame,side,ground);
      const gap=t-last, previous=last;
      frames++;
      last=t;
      if (t-lastValid>.32) reset();
      if (!Number.isFinite(x)) return;
      if (lastValid!=null) {
        if (t-lastValid>.55) lost=true;
        if (gap<=.32 && previous===lastValid) covered+=gap;
      } else if (t>.6) lost=true;
      lastValid=t;
      samples.push(x);
      if (samples.length>3) samples.shift();
      const v=median(samples);
      if (!armed) {
        if (v<.23) {
          start ??= t;
          if (t-start>=.13) armed=true;
        } else start=undefined;
        return;
      }
      if (!movement.length && v<=.25) return;
      // Bound the temporary skeleton trace even if no return is detected.
      if (movement.length>=320 || (movement.length && t-movement[0].t>16)) {
        reset();
        return;
      }
      movement.push({t,x:v,p:frame.p.map(([x,y,visibility])=>visibility>=.55?[Math.round(x),Math.round(y)]:null)});
      if (frame.clearHeel) heelFrames++;
      peak=Math.max(peak,v);
      if (v>.73) {
        high ??= t;
        if (t-high>=.10) sustained=true;
      } else high=undefined;
      // Feet travel only a few pixels. Require a second low sample but
      // tolerate a small residual offset against the standing reference.
      const threshold=group==='heel' ? .30 : .21;
      if (v>=threshold) { home=undefined; return; }
      home ??= t;
      // On slower devices two consecutive low samples may already span
      // enough time. Don't demand a third frame after the signal.
      const settled=gap>=.095 && gap<=.25 && x<threshold && samples.at(-2)<threshold;
      if (!settled && t-home<(group==='heel' ? .055 : .09)) return;
      if (home-movement[0].t>.30 && peak>.44) complete(home);
      peak=-Infinity;
      reset();
      armed=true;
    }
    function finish(expected=0) {
      const observed=Math.max(expected,last || 0);
      const seen=observed ? Math.min(100,Math.floor(100*covered/observed+1e-8)) : 0;
      const reason=overflow?'limit':!count?'missing':small?'small':
        lost || seen<85 || frames<observed*7 || observed-lastValid>.6?'gap':peak>.44?'unfinished':'';
      const result={count,seen,issues,reason};
      if (clips.size) review.set(result,clips);
      return result;
    }
    return {add,finish,reset,count:()=>count};
  }

  function round({id,set,seconds,side,practice=false}) {
    if (!kinds.has(id)) return;
    const both=!side && RoundsCatalog.items.find(i=>i.id===id).side;
    const parts=(both ? ['right','left'] : [side]).map(s=>counter(id,s,practice));
    let current=0;
    return {
      add(t,points,w,h) {
        if (seconds && t>seconds) return;
        current=both && t>=seconds/2 ? 1 : 0;
        parts[current].add(current?t-seconds/2:t,body(points,w,h));
      },
      live:()=>({count:parts[current].count(),side:both?(current?'left':'right'):side}),
      reset:()=>parts[current].reset(),
      finish:(stop=seconds)=>({id,set,parts:parts.map(part=>part.finish(both?seconds/2:stop))})
    };
  }

  // Timed circuits have no per-exercise clock. Track two adjacent movements
  // only. Each needs its own starting pose, excursion and return. A plan is
  // never evidence that a rep happened. Side 0 is anatomical right.
  function geometry({p,scale}) {
    const y=(a,b)=>(a[1]-b[1])/scale;
    const visible=(...joints)=>Math.min(...joints.map(j=>j[2]))>=.55;
    const limbs=[1,0].map(i=>{
      const [s,e,r,b,k,a]=[1,3,5,7,9,11].map(n=>p[n+i]);
      return {
        arm:visible(s,e,r,b), leg:visible(b,k,a), torso:visible(s,b,k),
        up:y(b,s), hand:y(r,b), reach:y(r,s), elbow:y(e,b),
        flex:angle(s,e,r), hip:angle(s,b,k), knee:angle(b,k,a),
        length:Math.abs(a[0]-b[0])/scale, height:y(a,b),
        raised:visible(p[0],s,r) && y(p[0],r)>.04 && y(s,r)>.30,
        confidence:Math.min(s[2],e[2],r[2],b[2])
      };
    });
    const [r,l]=limbs, arm=r.confidence>l.confidence?r:l;
    const legs=limbs.filter(m=>m.leg);
    const knee=legs.length===2?mean(r.knee,l.knee):legs[0]?.knee;
    const tilt=mean(r.up,l.up);
    return {limbs,arm,legs,tilt,knee,step:Math.abs(y(p[9],p[10])),foot:Math.abs(y(p[11],p[12])),
      gesture:tilt>.8 && knee>135 && r.raised && l.raised};
  }

  // -1 at home, 0 between positions, 1 at the far end. Missing or
  // incompatible views break a trajectory instead of joining two half reps.
  function position(id,side,{limbs,arm,legs,tilt,knee,step,foot}) {
    const pose=(home,peak)=>home?-1:peak?1:0;
    const {hand,flex}=arm;
    const hip=limbs.every(a=>a.torso)?mean(limbs[0].hip,limbs[1].hip):arm.hip;
    switch (id) {
      case 'double-deadlift':
        if (arm.arm && arm.torso && flex>125 && hand>-.2 && tilt>.18)
          return pose(hip<112 && hand>.4,hip>148 && tilt>.83 && hand<.4);
        break;
      case 'goblet-squat': case 'goblet-hold': case 'pair-squat': {
        const rack=id==='pair-squat' ? hand>-.2 && flex>120 && tilt>.78 : hand<-.25 && flex<125;
        if (arm.arm && rack && tilt>.52 && legs.length)
          return pose(knee>149,knee<130);
        break;
      }
      case 'row': case 'bell-row': {
        const a=id==='row'?limbs[side]:arm;
        if (!a.arm || tilt<.18 || tilt>.87 || !limbs.some(m=>m.torso && m.hip<134)) break;
        if (id==='row') return pose(a.elbow>-.08 && a.hand>.3,a.elbow<-.38 && a.hand<.26 && a.flex<128);
        return pose(a.hand>.54,a.hand<.12 && a.flex<118);
      }
      case 'swing':
        if (arm.arm && arm.torso && flex>124 && tilt>.2)
          return pose(hand>.05 && hip<138,hand<-.48 && hip>142 && tilt>.78);
        break;
      case 'farmer-march': case 'suitcase-march':
        if (legs.length===2 && tilt>.76 && arm.arm && hand>-.25)
          return pose(step<.14 && foot<.20,step>.21 && foot>.21);
        break;
      case 'pushup':
        if (tilt<.53 && arm.arm && legs.some(m=>m.length>.75 && m.knee>135 && m.hip>135))
          return pose(flex>132 && arm.reach>.82,flex<110 && arm.reach<.75);
        break;
      case 'bird-dog': {
        if (tilt>.52 || !legs.length) break;
        const extended=limbs.findIndex((a,i)=>{
          const leg=limbs[1-i];
          return a.arm && a.reach<.35 && leg.leg && leg.knee>134 && leg.length>.82 && leg.height<.55;
        });
        if (extended!==-1) return extended+1;
        return pose(limbs.every(a=>a.reach>.65) && knee<113,false);
      }
      case 'step-burpee':
        if (arm.arm && legs.length)
          return pose(tilt>.82 && knee>139,tilt<.42 && arm.reach>.7 && legs.some(m=>m.length>1 && m.knee>135));
        break;
    }
  }

  function excursion(id,side) {
    let last,previous,since,armed=false,start,peak,hold=0;
    function reset() {
      previous=peak=start=undefined;
      armed=false;
      hold=0;
    }
    function add(t,g) {
      const value=g && position(id,side,g);
      if (t-last>.46 || t-start>18) reset();
      if (value==null) return;
      last=t;
      if (value!==previous) {
        since=t;
        previous=value;
      }
      if (value!==-1 && armed) start ??= t;
      // Two or more consistent frames at each turn, independent of FPS.
      if (t-since<.045) return;
      if (value===-1) {
        const rep=peak && since-start>=(id.endsWith('-march')?.22:.35) ?
          {start,side:id==='bird-dog'?peak-1:side,short:id==='goblet-hold' && hold<1.6} : null;
        peak=start=undefined;
        hold=0;
        armed=true;
        return rep;
      }
      if (armed && value>0) {
        peak ??= value;
        hold=Math.max(hold,t-since);
      }
    }
    return {add,reset};
  }

  function circuit(task,lap,carry=false) {
    const targets=task.rows[lap], ids=task.moves;
    const counts=task.sides.map(n=>Array(n).fill(0));
    const review=new Set();
    const changes=task.probe?[]:null;
    let move=0,side=0,current,ahead,last,missing,unseen=false,raised,canSkip=false,nextLap,firstLoss;
    const done=()=>move===ids.length;
    const both=()=>task.sides[move]===2 && ids[move]!=='bird-dog';
    const changeArm=()=>both() && side===0;
    function prepare() {
      if (done()) return;
      current=excursion(ids[move],side);
      // A suitcase carry has the same footwork on both sides. Cue the
      // switch at the quota, without claiming to see which hand holds it.
      if (changeArm()) ahead=ids[move]==='row'?excursion('row',1):null;
      else if (move+1<ids.length) ahead=excursion(ids[move+1],0);
      else ahead=!task.rest && lap+1<task.rows.length?excursion(ids[0],0):null;
    }
    function advance(via='count') {
      changes?.push({move,side,at:last,via});
      if (changeArm()) side=1;
      else {move++;side=0;}
      prepare();
    }
    function credit(rep) {
      const row=counts[move], i=rep.side;
      if (row[i]>=targets[move]) return;
      row[i]++;
      if (rep.short) review.add(move);
      if (ids[move]==='bird-dog') {
        if (row.every(n=>n===targets[move])) advance();
        else side=row[1-i]<targets[move]?1-i:i;
      } else if (row[i]===targets[move]) advance();
    }
    function reset() {
      current.reset();
      ahead?.reset();
      raised=undefined;
      canSkip=false;
    }
    function add(t,points,w,h) {
      if (done() || !Number.isFinite(t) || t<0 || t<=last) return;
      if (t-last>.35) reset();
      last=t;
      const frame=body(points,w,h), g=frame && geometry(frame);
      const was=unseen;
      if (!g || !g.arm.arm || !g.limbs.some(m=>m.torso)) {
        missing ??= t;
        if (t-missing>=1.5) {
          unseen=true;
          firstLoss ??= missing;
        }
        raised=undefined;
        current.add(t);
        ahead?.add(t);
        return was!==unseen;
      }
      missing=undefined;
      unseen=false;
      // A deliberate two-hand signal can rescue the last missed rep.
      // Latch until both hands come down so a long gesture advances once.
      if (g.gesture) {
        if (canSkip) {
          raised ??= t;
          if (t-raised>=2) {
            reset();
            advance('gesture');
            return true;
          }
        }
        current.reset();
        ahead?.reset();
        return was!==unseen;
      }
      if (g.limbs.every(m=>!m.raised && m.reach>0)) canSkip=true;
      raised=undefined;
      const rep=current.add(t,g);
      if (rep) {
        ahead?.reset();
        credit(rep);
        return true;
      }
      const following=ahead?.add(t,g);
      if (following) {
        advance('movement');
        if (done()) nextLap=following.start;
        else credit(following);
        return true;
      }
      return was!==unseen;
    }
    prepare();
    if (carry) credit({side:0});
    return {add,reset,live:()=>({move,side,done:done(),unseen,nextLap,review:[...review],counts:counts.map(c=>[...c]),
      ...(changes && {changes:[...changes],firstLoss})})};
  }


  const issues={
    partial:['Короткая амплитуда','Сохрани одинаковый размах движения.'],
    pause:['Короткая пауза','Удерживай паузу две секунды.'],
    lower:['Быстрое опускание','Опускай гантели три секунды.'],
    tempo:['Быстрый темп','Сверь темп с показом упражнения.']
  };
  const score=parts=>Math.min(...parts.map(p=>p.count));

  // Avoid keeping a replay alive through the in-memory diary after saving.
  const summary=({set,parts})=>({set,parts:parts.map(p=>p && {...p})});

  // Only an explicit confirmation with unchanged counts may carry observations
  // into the diary. Never persist traces, incomplete sets or unreliable views.
  function valid(id,rows,counts,test=false) {
    if (!kinds.has(id) || !Array.isArray(counts) || !Array.isArray(rows) ||
        !rows.length || rows.length>(test?1:counts.length)) return false;
    const size=RoundsCatalog.items.find(i=>i.id===id).side?2:1;
    const partOk=p=>p && Object.keys(p).length===4 && p.reason==='' && Number.isInteger(p.count) &&
      p.count>=1 && p.count<=200 && Number.isInteger(p.seen) && p.seen>=85 && p.seen<=100 &&
      Array.isArray(p.issues) && p.issues.length<=p.count && p.issues.every((pair,i)=>
        Array.isArray(pair) && pair.length===2 && Number.isInteger(pair[0]) &&
        pair[0]>(i?p.issues[i-1][0]:0) && pair[0]<=p.count &&
        typeof pair[1]==='string' && Object.hasOwn(issues,pair[1]) &&
        (pair[1]!=='lower' || id==='slow-press') &&
        (pair[1]!=='pause' || RoundsCatalog.strengthSteps[id].length===3));
    return rows.every((r,i)=>r && Object.keys(r).length===2 && Number.isInteger(r.set) &&
      r.set>(i?rows[i-1].set:0) && Array.isArray(r.parts) && r.parts.length===size && r.parts.every(partOk) &&
      (test ? r.set===1 && counts.length===size && r.parts.every((p,j)=>p.count===counts[j]) :
        score(r.parts)===counts[r.set-1]));
  }

  function concern(parts) {
    const flags=parts.flatMap(p=>p.reason?[]:p.issues);
    if (!flags.length) return;
    const counts=new Map();
    for (const [,key] of flags) counts.set(key,(counts.get(key)||0)+1);
    const [key,n]=[...counts].sort((a,b)=>b[1]-a[1])[0];
    const late=n>=2 && parts.every(p=>p.issues.every(([i])=>i>p.count/2));
    return {key,n,late,title:issues[key][0],tip:issues[key][1]};
  }

  globalThis.RoundsLifting={kind,fits,round,circuit,score,summary,valid,issues,concern,clip:(part,n)=>review.get(part)?.get(n)};
})();
