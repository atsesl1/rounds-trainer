if ('serviceWorker' in navigator && isSecureContext && location.protocol !== 'file:') {
  const hadController = Boolean(navigator.serviceWorker.controller);
  let interacted = false;
  function onInteraction() { interacted = true; }
  for (const type of ['pointerdown', 'keydown', 'input']) {
    window.addEventListener(type, onInteraction, { capture: true, once: true });
  }
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !interacted) location.reload();
  });
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then(reg => {
    function applyAtStart() {
      if (hadController && !interacted && reg.waiting) reg.waiting.postMessage('rounds:use-installed-update');
    }
    applyAtStart();
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'installed') applyAtStart();
      });
    });
  }).catch(error => console.warn('Офлайн-режим пока недоступен.', error));
}
