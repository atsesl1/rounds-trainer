(() => {
  'use strict';

  let descriptionId = 0;
  function create(host, item, phaseTime) {
    const base = './technique/' + encodeURIComponent(item.id);
    const boxing = item.id === 'shadow-boxing';
    const practice = boxing && host.classList.contains('clip');
    host.innerHTML = '<button type="button" class="technique-frame"><video muted playsinline preload="none" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>'
      + '<span class="technique-action" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 3h3v10H4zm5 0h3v10H9z"/></svg>'
      + '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v5h5M3 8a7.2 7.2 0 1 1 1.3 6.5"/></svg>'
      + '<span></span></span></button>'
      + (practice ? '<div class="boxing-steps" role="group" aria-label="Стоп-кадры связки"></div>'
        + '<div class="boxing-hint">Нажми на слово для стоп-кадра</div>'
        : boxing ? '<div class="boxing-steps" aria-hidden="true"></div>' : '')
      + '<p class="technique-description sr-only"></p>';
    const button = host.querySelector('button');
    let video = host.querySelector('video'), queued = null;
    const caption = host.querySelector('.technique-action span'), description = host.querySelector('p');
    const strip = host.querySelector('.boxing-steps');
    button.classList.toggle('is-boxing', boxing);
    description.id = 'movement-description-' + (++descriptionId);
    description.textContent = item.tip;
    button.setAttribute('aria-describedby', description.id);
    video.poster = base + '.jpg';
    video.muted = true;
    let closed = false, request = 0, source = base + '.mp4', name = item.name, tip = item.tip;
    let signal = null, stopped = false, replay = false, replayUntil = 0;
    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const position = () => Math.max(0, phaseTime() - signal.at);
    const movie = film => './technique/box-' + film + '.mp4';
    let steps = [], active = -1;
    const instruction = () => steps.length ? steps.map(([,word])=>word).join(', ') + '. ' + tip : tip;

    function showSteps(film) {
      steps = RoundsCatalog.coach.steps[film] || [];
      active = -1;
      strip.innerHTML = steps.map(([,word])=>practice
        ? '<span><button type="button">'+word+'</button></span>'
        : '<span>'+word+'</span>').join('');
      if (practice) {
        const {frames} = RoundsCatalog.coach.practice[film];
        strip.querySelectorAll('button').forEach((step,i) => {
          step.onclick = () => {
            if (video.error) return;
            ++request;
            stopped = true;
            video.pause();
            // Seek inside the selected frame, away from rounding at its edge.
            video.currentTime = (frames[i] + .5)/30;
            markStep(video.currentTime);
            label('Смотреть дальше', 'Продолжить');
          };
        });
      }
      description.textContent = instruction();
    }

    function markStep(time) {
      if (!steps.length) return;
      // The regular preview contains two 90-frame pairs.
      const frame = Math.floor(time*30 + .001) % 90;
      const next = video.ended || time<0 || time>=video.duration ? -1 : steps.findIndex(([end])=>frame<end);
      if (next === active) return;
      const previous = strip.children[active], current = strip.children[next];
      previous?.classList.remove('current');
      current?.classList.add('current');
      if (practice) {
        previous?.firstElementChild?.removeAttribute('aria-current');
        current?.firstElementChild?.setAttribute('aria-current','step');
      }
      active = next;
    }

    // A timed instruction overrides this loop. Each specific answer plays once.
    video.loop = !reduced() && (practice || (!!phaseTime && (item.group==='sport' || item.group==='warmup')));
    if (practice) {
      const options = document.createElement('div');
      options.className = 'boxing-practice';
      options.setAttribute('role','group');
      options.setAttribute('aria-label','Варианты двойки');
      for (const [film, {title}] of Object.entries(RoundsCatalog.coach.practice)) {
        const choice = document.createElement('button');
        choice.type = 'button';
        choice.textContent = title;
        choice.setAttribute('aria-pressed',String(film==='two'));
        choice.onclick = () => {
          for (const b of options.children) b.setAttribute('aria-pressed',String(b===choice));
          source = film==='two' ? base+'.mp4' : movie(film);
          name = RoundsCatalog.coach.cues[film];
          stopped = false;
          showSteps(film);
          if (video.readyState) video.currentTime = 0;
          play();
        };
        options.append(choice);
      }
      host.append(options);
    }

    function label(text, short = text) {
      if (button.getAttribute('aria-label') === text + ' · ' + name) return;
      button.classList.toggle('is-playing', text === 'Остановить показ');
      button.classList.toggle('is-replay', !!signal && text === 'Повторить показ');
      caption.textContent = short;
      button.setAttribute('aria-label', text + ' · ' + name);
    }

    function failed() {
      if (closed) return;
      description.classList.remove('sr-only');
      description.textContent = 'Не удалось открыть ролик. ' + instruction();
      label('Повторить загрузку', 'Повторить');
    }

    function play(automatic = false) {
      if (closed || (automatic && (document.hidden || stopped || reduced()))) return;
      if (boxing && !signal && !steps.length) showSteps('two');
      const owner = ++request;
      if (video.getAttribute('src') !== source || video.error) video.src = source;
      if (video.ended && (!signal || replay)) video.currentTime = 0;
      label(!video.paused && video.readyState >= 2 ? 'Остановить показ' : 'Загрузка…');
      video.play().catch(error => {
        if (closed || owner !== request || error.name === 'AbortError') return;
        if (error.name === 'NotAllowedError') {
          stopped = true;
          label('Смотреть технику', 'Смотреть');
        }
        else failed();
      });
    }

    // The workout clock owns the cue. A seek or a return from the lock screen may
    // land in the middle of a combination or after its one and only repetition.
    function align() {
      if (!signal || stopped || replay || signal.film === 'stance' || !Number.isFinite(video.duration) || !video.duration) return;
      const offset = position();
      const target = signal.loop ? offset % video.duration : Math.min(offset, video.duration);
      const delta = Math.abs(video.currentTime - target);
      if (!video.seeking && delta > .12 && (!signal.loop || video.duration - delta > .12)) video.currentTime = target;
      if (!signal.loop && offset >= video.duration) {
        if (!video.paused) video.pause();
        markStep(-1);
        label('Повторить показ', 'Повторить');
        return false;
      }
    }

    function release(v) {
      v.onloadedmetadata = v.onplaying = v.onpause = v.onended = v.onerror = v.ontimeupdate = null;
      v.pause();
      v.removeAttribute('src');
      v.load();
    }

    // Let WebKit buffer one action while the opponent is being described. The
    // detached element is never played or shown until its own cue is active.
    function prepare(film) {
      const url = film && !stopped && !reduced() ? movie(film) : null;
      if (queued && queued.getAttribute('src') === url) return;
      if (queued) { release(queued); queued = null; }
      if (!url) return;
      queued = video.cloneNode(false);
      queued.loop = false;
      queued.muted = true;
      queued.preload = 'auto';
      queued.src = url;
      queued.load();
    }

    function sync(next, title) {
      if (closed || document.hidden) return;
      // Let a requested replay finish during the quiet gap. A new cue always wins.
      if (replay && !video.paused && !next.text && next.film === 'stance' &&
          position() >= video.duration && phaseTime() < replayUntil) return;
      const changed = signal?.film !== next.film || (next.film !== 'stance' && signal.at !== next.at);
      signal = next;
      if (changed) {
        ++request;
        replay = false;
        source = movie(next.film);
        name = next.film === 'stance' ? 'Боксёрская стойка' : title;
        tip = name + '. Оранжевая перчатка на левой руке, синяя на правой.';
        showSteps(next.film);
        description.classList.add('sr-only');
        if (queued && queued.getAttribute('src') === source && !queued.error) {
          video.replaceWith(queued);
          release(video);
          video = queued;
          queued = null;
          listen();
        }
        video.loop = next.loop && !reduced();
        if (stopped || reduced()) {
          // Do not leave a frozen frame of the previous command on screen.
          if (video.hasAttribute('src')) { video.removeAttribute('src'); video.load(); }
          label('Смотреть технику', 'Смотреть');
        } else play(true);
      } else if (!stopped && !replay && !video.error && align() !== false && video.paused) {
        play(true);
      }
      prepare(next.prepare);
    }

    function listen() {
      // Follow the displayed frame, including a manual replay, pause or seek.
      const v = video;
      let callback;
      function follow(_, frame) {
        callback = undefined;
        if (closed || v !== video || v.paused || !steps.length) return;
        markStep(frame.mediaTime);
        callback = v.requestVideoFrameCallback(follow);
      }
      if (boxing) v.ontimeupdate = () => {
        if (!v.requestVideoFrameCallback || v.paused) markStep(v.currentTime);
      };
      video.onloadedmetadata = align;
      video.onplaying = () => {
        if (align() === false) return;
        if (steps.length) {
          markStep(v.currentTime);
          if (v.requestVideoFrameCallback && callback===undefined) callback = v.requestVideoFrameCallback(follow);
        }
        description.textContent = instruction();
        description.classList.add('sr-only');
        label('Остановить показ');
      };
      video.onpause = () => {
        if (signal && !signal.loop && !replay && position() >= video.duration) return;
        if (video.paused && !video.ended && !video.error && video.hasAttribute('src')) label('Смотреть дальше', practice ? 'Продолжить' : 'Смотреть');
      };
      video.onended = () => {
        markStep(video.currentTime);
        label('Повторить показ', 'Повторить');
      };
      video.onerror = () => { if (video.error) failed(); };
    }
    listen();
    button.onclick = () => {
      stopped = !video.paused && !video.ended;
      if (stopped) video.pause();
      else {
        replay = !!signal && (video.ended || reduced() || (!signal.loop && position() >= video.duration));
        replayUntil = replay && video.readyState ? phaseTime() + video.duration : 0;
        if (replay && video.readyState) video.currentTime = 0;
        play();
      }
    };
    label('Смотреть технику', 'Смотреть');

    function close() {
      closed = true;
      release(video);
      if (queued) release(queued);
      host.replaceChildren();
    }
    return {play, sync, pause: () => video.pause(), close};
  }
  globalThis.RoundsTechnique = {create};
})();
