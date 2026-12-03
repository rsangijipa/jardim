(function () {
  if (window.parent === window) return;
  const send = (type, fields = {}) => window.parent.postMessage({ type, ...fields }, location.origin);
  const root = document.documentElement;
  const warm = new URLSearchParams(location.search).has('gardenWarm');

  function ready() {
    if (warm) window.JardimEstudo?.setParked(true);
    send('jardim:portal-ready');
  }

  if (root.dataset.gardenReady === 'manual') {
    if (root.dataset.gardenSceneReady === 'true') ready();
    else document.addEventListener('jardim:scene-ready', ready, { once: true });
  } else if (window.JardimEstudo) {
    if (root.dataset.gardenRendererReady === 'true') ready();
    else document.addEventListener('jardim:renderer-ready', ready, { once: true });
  } else {
    document.addEventListener('DOMContentLoaded', ready, { once: true });
  }

  let navigation;
  function buildNavigation() {
    navigation = document.createElement('nav');
    navigation.className = 'garden-study-neighbors';
    navigation.setAttribute('aria-label', 'Estudos vizinhos');
    for (const [direction, label] of [['previous', '← Anterior'], ['next', 'Próximo →']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.dataset.direction = direction;
      button.onclick = () => send('jardim:portal-goto', { direction });
      navigation.append(button);
    }
    document.body.append(navigation);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== location.origin) return;
    if (event.data?.type === 'jardim:portal-park') window.JardimEstudo?.setParked(true);
    if (event.data?.type === 'jardim:portal-dispose') {
      window.JardimEstudo?.setParked(true);
      return;
    }
    if (event.data?.type !== 'jardim:portal-activate') return;
    window.JardimEstudo?.setParked(false);
    if (!navigation) buildNavigation();
    for (const button of navigation.querySelectorAll('button')) {
      const name = event.data[button.dataset.direction];
      if (typeof name === 'string') {
        button.title = name;
        button.setAttribute('aria-label', button.textContent + ' · ' + name);
      }
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') send('jardim:portal-exit');
  });
})();
