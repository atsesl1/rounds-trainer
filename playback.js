(() => {
  'use strict';

  // Keep the plan shown on the home screen ready for Safari's user-initiated play().
  let cached;
  function prepare(plan, voiceEnabled) {
    const coach=voiceEnabled && plan.kind!=='sound' ? RoundsTrack.workoutCoach?.(plan) : undefined;
    const key = JSON.stringify([voiceEnabled, coach, plan.kind, plan.date, plan.reduced, plan.transition, plan.afterTest, plan.liftBreaks, plan.blocks]);
    if (cached?.key === key) return cached;
    const entry = {key};
    cached = entry;
    entry.promise = RoundsTrack.prepare(plan, {voiceEnabled,coach}).then(track => {
      entry.track = track;
      return track;
    }).catch(error => {
      if (cached === entry) cached = null;
      throw error;
    });
    return entry;
  }

  // Safari can treat Web Audio and the workout soundtrack differently. Use
  // the same media session category for both and restore it on exit.
  function playbackSession() {
    try {
      const session=navigator.audioSession;
      if (!session) return;
      const previous=session.type;
      session.type='playback';
      return ()=>{
        try { session.type=previous; } catch { /* The OS may already have released it. */ }
      };
    } catch { /* Playback is also possible with the default category. */ }
  }

  function open(plan, container, onChange, onTime) {
    const audio = document.createElement('audio');
    audio.preload = 'auto';
    container.append(audio);
    let state = 'idle', url = '', generation = 0, pendingSeek = null;
    let hasSession = false, restoreSession;
    const session = navigator.mediaSession;
    const position = () => pendingSeek ?? audio.currentTime;

    function change(next) {
      if (next === state || state === 'closed') return;
      state = next;
      if (hasSession && session) {
        try {
          session.playbackState = next === 'running' ? 'playing' : next === 'ended' ? 'none' : 'paused';
        } catch { /* Native transport controls are optional. */ }
      }
      onChange(next);
    }

    function action(name, handler) {
      try { session?.setActionHandler(name, handler); } catch { /* Optional OS control. */ }
    }

    function seek(seconds) {
      if (!Number.isFinite(seconds) || !Number.isFinite(audio.duration)) return;
      audio.currentTime = Math.max(0, Math.min(audio.duration, seconds));
    }

    function useSession() {
      if (hasSession) return;
      hasSession = true;
      restoreSession=playbackSession();
      try {
        if (session && window.MediaMetadata) {
          session.metadata = new MediaMetadata({title: plan.title, artist: 'Раунды',
            artwork: [{src: new URL('icon-192.png', document.baseURI).href, sizes:'192x192', type:'image/png'}]});
        }
      } catch { /* Playback is independent of the Lock Screen artwork. */ }
      action('play', play);
      action('pause', () => audio.pause());
      action('seekto', details => seek(details.seekTime));
    }

    async function play() {
      if (!url || (state !== 'ready' && state !== 'paused')) return;
      const owner = generation;
      useSession();
      change('starting');
      try {
        await audio.play();
        if (owner === generation && state === 'starting' && !audio.paused) change('running');
      } catch (error) {
        if (owner !== generation || state !== 'starting') return;
        if (error.name === 'AbortError') change('paused');
        else change(error.name === 'NotAllowedError' ? 'ready' : 'error');
      }
    }

    function load(voiceEnabled, start, from) {
      const owner = ++generation;
      pendingSeek = from;
      change('loading');
      audio.pause();
      function install(track) {
        if (owner !== generation) return;
        // The spoken ending is longer than the chime-only ending.
        if (from >= track.workoutSeconds) { change('ended'); return; }
        const old = url;
        url = URL.createObjectURL(track.blob);
        audio.src = url;
        audio.load();
        if (old) URL.revokeObjectURL(old);
        if (from) audio.currentTime = from;
        change(start ? 'ready' : 'paused');
        if (start) play();
      }
      const failed = () => { if (owner === generation) change('error'); };
      try {
        const entry = prepare(plan, voiceEnabled);
        if (entry.track) install(entry.track);
        else entry.promise.then(install).catch(failed);
      } catch { failed(); }
    }

    function sync() {
      // Events may be delayed while iOS suspends the page. Read the actual media state on return.
      if (!['running', 'paused'].includes(state)) return;
      if (audio.ended || (Number.isFinite(audio.duration) && audio.currentTime >= audio.duration)) change('ended');
      else if (audio.paused) change('paused');
      else change('running');
    }

    audio.onloadedmetadata = () => {
      if (pendingSeek !== null && state !== 'loading') {
        const target = Math.min(pendingSeek, audio.duration);
        if (Number.isFinite(target) && Math.abs(audio.currentTime - target) > 0.4) audio.currentTime = target;
        pendingSeek = null;
      }
      onTime();
    };
    audio.onplaying = () => {
      if (!audio.paused && (state === 'starting' || state === 'paused')) change('running');
    };
    audio.onpause = () => {
      if (audio.paused && !audio.ended && (state === 'running' || state === 'starting')) change('paused');
    };
    audio.onended = () => { if (audio.ended) change('ended'); };
    audio.onerror = () => { if (audio.error && state !== 'loading') change('error'); };
    audio.ontimeupdate = onTime;
    audio.onseeked = () => { sync(); onTime(); };

    function close() {
      generation++;
      state = 'closed';
      audio.onloadedmetadata = audio.onplaying = audio.onpause = audio.onended = null;
      audio.onerror = audio.ontimeupdate = audio.onseeked = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio.remove();
      if (url) URL.revokeObjectURL(url);
      if (hasSession) {
        for (const name of ['play', 'pause', 'seekto']) action(name, null);
        if (session) {
          try { session.metadata = null; session.playbackState = 'none'; } catch { /* Optional OS controls. */ }
        }
        restoreSession?.();
      }
    }
    return {load, play, pause: () => audio.pause(), seek, position, sync, close};
  }

  function screenLock(onChange) {
    let active = false, away = false, wanted = false, closed = false;
    let generation = 0, lock;

    async function release(sentinel) {
      try { await sentinel?.release(); } catch { /* iOS may have released it already. */ }
    }

    async function request(owner) {
      let sentinel;
      try {
        sentinel = await navigator.wakeLock.request('screen');
      } catch {
        if (owner === generation) onChange('unavailable');
        return;
      }
      // A late grant belongs to the old visibility or playback state.
      if (owner !== generation) return release(sentinel);
      if (sentinel.released) return onChange('unavailable');
      lock = sentinel;
      sentinel.addEventListener('release', () => {
        if (lock !== sentinel) return;
        lock = null;
        // Wait for a real resume or visibility change before asking again.
        onChange('unavailable');
      }, {once:true});
      onChange('active');
    }

    function sync() {
      const next = active && !away && !document.hidden;
      if (next === wanted) return;
      wanted = next;
      generation++;
      if (wanted) return request(generation);
      const previous = lock;
      lock = null;
      release(previous);
      onChange('off');
    }
    function page(event) {
      away = event.type === 'pagehide';
      sync();
    }
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('pagehide', page);
    window.addEventListener('pageshow', page);
    return {
      setActive(value) {
        if (closed) return;
        active = value;
        sync();
      },
      close() {
        closed = true;
        active = false;
        document.removeEventListener('visibilitychange', sync);
        window.removeEventListener('pagehide', page);
        window.removeEventListener('pageshow', page);
        sync();
      },
    };
  }

  globalThis.RoundsPlayback = {
    available: /^https?:$/.test(location.protocol),
    prime(plan, voiceEnabled) { prepare(plan, voiceEnabled).promise.catch(() => {}); },
    open, screenLock, playbackSession,
  };
})();
