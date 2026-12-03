(function () {
  const params = new URLSearchParams(location.search);
  const id = document.currentScript?.dataset.study;
  if (!id || window.parent === window || !params.has('gardenTime')) return;

  const looks = {
    manha:       { sky: 0xc8ddcd, sun: 0xffefd3, fill: 0x526446, ground: '#17241b', exposure: 1.00 },
    'meio-dia':  { sky: 0xd5e4e8, sun: 0xfff6e5, fill: 0x627457, ground: '#1f2d22', exposure: 1.04 },
    dourada:     { sky: 0xe9bd96, sun: 0xffca87, fill: 0x68583b, ground: '#2e271c', exposure: 0.97 },
    crepusculo:  { sky: 0x8c91af, sun: 0xf2a476, fill: 0x3e4849, ground: '#1b212a', exposure: 0.87 },
  };
  const groups = {
    lago: ['water', 1.3], estufa: ['glass', 1.32], 'ipe-rosa': ['canopy', 1.4],
    'tronco-musgo': ['woodland', 1.25], 'cartografia-casca': ['woodland', 1.32],
    'galho-seco': ['woodland', 1.38], pinha: ['woodland', 1.26],
    bougainvillea: ['canopy', 1.38], hibiscus: ['bed', 1.34], ixora: ['bed', 1.25],
    'folhagem-reticulada': ['bed', 1.38], coleus: ['bed', 1.38], suculenta: ['stone', 1.32],
    'materiais-naturais': ['stone', 1.22], orquidea: ['woodland', 1.30], cosmos: ['meadow', 1.44],
    'flor-rosa': ['water', 1.32], 'folha-contraluz': ['canopy', 1.38], 'folha-atlas': ['canopy', 1.4],
    cogumelo: ['woodland', 1.25], orvalho: ['meadow', 1.27],
    'casa-arvore': ['woodland', 1.32], 'rocha-sulcos': ['stone', 1.32],
  };
  const [setting, preferredDpr] = groups[id] || ['bed', 1.3];
  const surfaces = {
    water: 0x587d77, glass: 0x899986, canopy: 0x657a57, woodland: 0x4e614a,
    bed: 0x6c7954, stone: 0x8b8069, meadow: 0x70865e,
  };
  const time = params.get('gardenTime');
  const look = Object.hasOwn(looks, time) ? looks[time] : looks.manha;
  const root = document.documentElement;
  root.dataset.gardenStudy = setting;
  root.dataset.gardenTime = Object.hasOwn(looks, time) ? time : 'manha';
  root.style.setProperty('--garden-study-ground', look.ground);

  const compact = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 520;
  const maxPixels = compact ? 1300000 : 3700000;
  const maxDpr = compact ? Math.min(1.10, preferredDpr) : preferredDpr;
  const attached = new WeakSet();
  const prepared = new WeakSet();
  let reported = false;
  let parked = false;

  // Pause requestAnimationFrame loops inside parked study iframes so inactive studies consume zero GPU/CPU.
  const nativeRAF = window.requestAnimationFrame.bind(window);
  const pendingRAF = [];
  window.requestAnimationFrame = (cb) => {
    if (parked) {
      pendingRAF.push(cb);
      return 0;
    }
    return nativeRAF(cb);
  };
  function flushParkedRAF() {
    while (pendingRAF.length && !parked) {
      const cb = pendingRAF.shift();
      if (typeof cb === 'function') nativeRAF(cb);
    }
  }

  function pixelRatio(requested = 1, width = innerWidth, height = innerHeight) {
    return Math.min(requested, maxDpr, Math.sqrt(maxPixels / Math.max(1, width * height)));
  }

  function blend(color, tint, strength) {
    if (color?.isColor) color.lerp(color.clone().setHex(tint), strength);
  }

  function prepare(scene, camera, renderer) {
    if (!scene?.isScene || !camera?.isPerspectiveCamera || prepared.has(scene)) return;
    prepared.add(scene);
    // The lake already imports its own matching weather preset from the garden.
    if (id === 'lago') return;
    let lit = false;
    scene.traverse((object) => {
      if (object.isHemisphereLight) {
        lit = true;
        blend(object.color, look.sky, 0.24);
        blend(object.groundColor, look.fill, 0.28);
      } else if (object.isDirectionalLight || object.isSpotLight) {
        lit = true;
        blend(object.color, look.sun, 0.23);
      } else if (object.isAmbientLight) {
        lit = true;
        blend(object.color, look.sky, 0.16);
      }
    });
    if (!lit) return;
    blend(scene.background, surfaces[setting], 0.19);
    blend(scene.fog?.color, look.sky, 0.14);
    if (Number.isFinite(renderer.toneMappingExposure)) renderer.toneMappingExposure *= look.exposure;
  }

  function firstFrame(renderer) {
    if (reported || renderer.getRenderTarget?.()) return;
    const canvas = renderer.domElement;
    if (!canvas || canvas.width < canvas.clientWidth * 0.45 || canvas.height < canvas.clientHeight * 0.45) return;
    reported = true;
    root.dataset.gardenRendererReady = 'true';
    document.dispatchEvent(new Event('jardim:renderer-ready'));
  }

  function attach(renderer) {
    if (!renderer || attached.has(renderer)) return renderer;
    attached.add(renderer);
    if (renderer.setPixelRatio) {
      const set = renderer.setPixelRatio.bind(renderer);
      renderer.setPixelRatio = (value) => set(pixelRatio(value));
    }
    if (typeof renderer.clear === 'function') {
      const clear = renderer.clear.bind(renderer);
      renderer.clear = (...args) => { if (!parked) clear(...args); };
    }
    for (const method of ['render', 'renderAsync']) {
      if (typeof renderer[method] !== 'function') continue;
      const render = renderer[method].bind(renderer);
      renderer[method] = (scene, camera, ...args) => {
        // A warm iframe keeps its first image and releases its render budget until activated.
        if (parked) return method === 'renderAsync' ? Promise.resolve() : undefined;
        prepare(scene, camera, renderer);
        const result = render(scene, camera, ...args);
        if (!reported && result?.then) {
          void result.then(() => firstFrame(renderer), () => {});
        } else {
          firstFrame(renderer);
        }
        return result;
      };
    }
    return renderer;
  }

  window.JardimEstudo = {
    attach,
    pixelRatio,
    setParked: (value) => {
      parked = Boolean(value);
      if (!parked) flushParkedRAF();
    },
  };
})();
