(() => {
  'use strict';

  let descriptionId = 0;
  function create(host, item) {
    const base = './technique/' + encodeURIComponent(item.id);
    host.innerHTML = '<button type="button" class="technique-frame"><video muted playsinline preload="none" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>'
      + '<span class="technique-action" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 3h3v10H4zm5 0h3v10H9z"/></svg><span></span></span></button><p class="technique-description sr-only"></p>';
    const button = host.querySelector('button'), video = host.querySelector('video');
    const caption = host.querySelector('.technique-action span'), description = host.querySelector('p');
    description.id = 'movement-description-' + (++descriptionId);
    description.textContent = item.tip;
    button.setAttribute('aria-describedby', description.id);
    video.poster = base + '.jpg';
    video.muted = true;
    let closed = false;

    function label(text, short = text) {
      button.classList.toggle('is-playing', text === 'Остановить показ');
      caption.textContent = short;
      button.setAttribute('aria-label', text + ' · ' + item.name);
    }

    function failed() {
      if (closed) return;
      description.classList.remove('sr-only');
      description.textContent = 'Не удалось открыть ролик. ' + item.tip;
      label('Повторить загрузку', 'Повторить');
    }

    function play(automatic = false) {
      if (closed || (automatic && (document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches))) return;
      if (!video.hasAttribute('src') || video.error) video.src = base + '.mp4';
      if (video.ended) video.currentTime = 0;
      label('Загрузка…');
      video.play().catch(error => {
        if (closed || error.name === 'AbortError') return;
        if (error.name === 'NotAllowedError') label('Смотреть технику', 'Смотреть');
        else failed();
      });
    }

    video.onplaying = () => {
      description.textContent = item.tip;
      description.classList.add('sr-only');
      label('Остановить показ');
    };
    video.onpause = () => { if (!video.ended && !video.error) label('Смотреть дальше', 'Смотреть'); };
    video.onended = () => label('Повторить показ', 'Повторить');
    video.onerror = failed;
    button.onclick = () => { if (video.paused || video.ended) play(); else video.pause(); };
    label('Смотреть технику', 'Смотреть');

    function close() {
      closed = true;
      video.onplaying = video.onpause = video.onended = video.onerror = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
      host.replaceChildren();
    }
    return {play, pause: () => video.pause(), close};
  }
  globalThis.RoundsTechnique = {create};
})();
