import './style.css';
import { isGardenShortcut } from './utils/keyboard';
import * as THREE from 'three';
import { GardenFinish } from './scene/GardenFinish';
import { StudyPreviews } from './scene/StudyPreviews';
import { GardenWalker } from './engine/GardenWalker';
import { GardenBase, type TimeOfDay } from './scene/GardenBase';
import { WaterPond } from './components/WaterPond';
import { buildComponentCatalog } from './scene/ComponentRegistry';
import { GardenHUD } from './ui/GardenHUD';
import { createSoftGlowTexture } from './utils/proceduralTextures';
import { getTerrainHeight, mulberry32, POND_CENTER_X, POND_CENTER_Z, ORIGINAL_LAKE_SCALE, pondShoreRadius } from './utils/noise';
import { LODStreamingManager } from './engine/LODStreamingManager';
import { createAllLODModules } from './modules/GardenLODModules';
import type { GardenComponentMeta } from './types/garden';

const canvas = document.getElementById('garden-canvas') as HTMLCanvasElement;
const hudRoot = document.getElementById('hud') as HTMLElement;
const loaderEl = document.getElementById('garden-loader') as HTMLElement;
const loaderTitle = document.getElementById('loader-title') as HTMLElement;
const loaderStatus = document.getElementById('loader-status') as HTMLElement;
const loaderBarFill = document.getElementById('loader-bar-fill') as HTMLElement;

function setLoader(visible: boolean, title = 'Jardim Botânico 3D', status = '', progress = 100, isPortal = false): void {
  loaderTitle.textContent = title;
  loaderStatus.textContent = status;
  loaderBarFill.style.width = `${progress}%`;
  loaderEl.classList.toggle('portal-loading', isPortal);
  loaderEl.classList.toggle('hidden', !visible);
}

setLoader(true, 'Jardim Botânico 3D', 'Inicializando terreno, céu e reflexos do lago…', 45, false);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const qualityRatios = [1, 1.25, 1.75];
const grassDensities = [0.45, 0.7, 1];
const maxQuality = matchMedia('(pointer: coarse)').matches ? 1 : 2;
let quality = maxQuality;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityRatios[quality]));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const finish = new GardenFinish();
let sceneCalls = 0;

const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.04, 260);
const OVERVIEW_POS = new THREE.Vector3(1.8, 7.6, 16.2);
const OVERVIEW_TARGET = new THREE.Vector3(0.0, 1.3, -1.2);
const WALK_START = new THREE.Vector3(1.0, 0, 12.1);
const WALK_LOOK = new THREE.Vector3(-2.1, 1.2, 1.5);
const walker = new GardenWalker(camera, canvas, () => {
  if (!activePortal && nearby) enterPortal(nearby);
});
walker.place(WALK_START, WALK_LOOK);

// 1. Realistic Garden Base
setLoader(true, 'Jardim Botânico 3D', 'Construindo terreno, céu e vegetação…', 20, false);
const gardenBase = new GardenBase(scene, renderer, maxQuality === 2 ? camera : undefined);
gardenBase.setGrassDensity(grassDensities[quality]);
gardenBase.setShadowResolution([512, 1024, 2048][quality]);

// 2. Always-on Central Pond Ecosystem
setLoader(true, 'Jardim Botânico 3D', 'Preparando lago e reflexos…', 45, false);
const pond = new WaterPond(gardenBase.sunDir, renderer);
pond.group.userData.componentId = 'lago';
scene.add(pond.group);
gardenBase.bindShadows(pond.group);

// 3. Distance-Based LOD & Lazy GPU Streaming Manager for all 20 botanical/structure modules
setLoader(true, 'Jardim Botânico 3D', 'Registrando 20 módulos botânicos LOD…', 70, false);
const lodManager = new LODStreamingManager((object) => gardenBase.bindShadows(object));
for (const mod of createAllLODModules()) {
  lodManager.register(mod);
}
scene.add(lodManager.root);
setLoader(true, 'Jardim Botânico 3D', 'Finalizando primeiro quadro…', 90, false);

// Ambient sunlit pollen motes (animated on GPU)
const rng = mulberry32(2026);
const moteCount = 140;
const motePos = new Float32Array(moteCount * 3);
const motePhase = new Float32Array(moteCount);
for (let i = 0; i < moteCount; i++) {
  motePos[i * 3] = (rng() - 0.5) * 24;
  motePos[i * 3 + 1] = 0.4 + rng() * 5.2;
  motePos[i * 3 + 2] = (rng() - 0.5) * 24;
  motePhase[i] = i * 0.73;
}
const moteGeo = new THREE.BufferGeometry();
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
moteGeo.setAttribute('aPhase', new THREE.BufferAttribute(motePhase, 1));
const moteUniforms = {
  uMoteTime: { value: 0 },
  uMoteWind: { value: 1 },
};
const moteMat = new THREE.PointsMaterial({
  size: 0.06,
  map: createSoftGlowTexture(64),
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  color: 0xfff3c4,
});
moteMat.onBeforeCompile = (shader) => {
  shader.uniforms.uMoteTime = moteUniforms.uMoteTime;
  shader.uniforms.uMoteWind = moteUniforms.uMoteWind;
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float aPhase;
      uniform float uMoteTime;
      uniform float uMoteWind;`
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed.x = mod(transformed.x + uMoteTime * 0.08 * uMoteWind + sin(uMoteTime * 0.4 + aPhase) * 0.35 + 12.0, 24.0) - 12.0;
      transformed.y = 0.35 + mod(transformed.y + cos(uMoteTime * 0.55 + aPhase * 0.7) * 0.25 - 0.35, 4.8);`
    );
};
moteMat.customProgramCacheKey = () => 'pollen-motes';
const motes = new THREE.Points(moteGeo, moteMat);
scene.add(motes);

// Portal Overlay for 100%-faithful original HTML components
const portalOverlay = document.createElement('div');
portalOverlay.id = 'portal-overlay';
const portalBackBtn = document.createElement('button');
portalBackBtn.id = 'portal-back-btn';
portalBackBtn.type = 'button';
portalBackBtn.textContent = '← Voltar ao Jardim (Esc)';
const retryPortalBtn = document.createElement('button');
retryPortalBtn.type = 'button';
retryPortalBtn.className = 'hud-btn';
retryPortalBtn.textContent = 'Tentar novamente';
retryPortalBtn.hidden = true;
loaderStatus.parentElement?.appendChild(retryPortalBtn);
portalBackBtn.hidden = true;
document.body.append(portalOverlay, portalBackBtn);

type PortalPhase = 'approaching' | 'waiting' | 'visible' | 'failed';
interface StudyFrame {
  meta: GardenComponentMeta;
  element: HTMLIFrameElement;
  url: string;
  ready: boolean;
  started: number;
  readyAt?: number;
  expires: number;
}
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const returnPosition = new THREE.Vector3();
const returnTarget = new THREE.Vector3();
let activePortal: GardenComponentMeta | null = null;
let portalPhase: PortalPhase | null = null;
let displayed: StudyFrame | null = null;
let staged: StudyFrame | null = null;
let portalTrigger: HTMLElement | null = null;
let timeOfDay: TimeOfDay = 'manha';
let nearby: GardenComponentMeta | null = null;
let lastHandoff = { id: '', warm: false, readyMs: 0, openMs: 0 };
let requestedAt = 0;
let wasWarm = false;
let retireTimer = 0;

function frameCamera(meta: GardenComponentMeta): { position: THREE.Vector3; target: THREE.Vector3 } {
  const target = meta.position.clone().add(meta.targetOffset);
  const position = meta.position.clone().add(meta.cameraOffset);
  if (innerWidth < 600 && meta.id !== 'lago') position.lerp(target, -0.18);
  position.y = Math.max(position.y, getTerrainHeight(position.x, position.z) + 0.14);
  return { position, target };
}

function studyUrl(meta: GardenComponentMeta): string {
  const url = new URL(meta.entryUrl, location.href);
  url.searchParams.set('gardenTime', timeOfDay);
  url.searchParams.set('gardenWarm', '1');
  if (meta.id === 'lago') {
    const { position, target } = frameCamera(meta);
    const relative = (v: THREE.Vector3) =>
      [v.x - POND_CENTER_X, v.y, v.z - POND_CENTER_Z].map((value) => value * ORIGINAL_LAKE_SCALE);
    url.searchParams.set('gardenView', [...relative(position), ...relative(target)].map((v) => v.toFixed(3)).join(','));
    const ambient = { manha: 'garden', 'meio-dia': 'day', dourada: 'sunset', crepusculo: 'dawn' };
    url.searchParams.set('gardenLight', ambient[timeOfDay]);
  }
  return url.href;
}

function removeFrame(slot: StudyFrame | null): void {
  if (!slot) return;
  clearTimeout(slot.expires);
  slot.element.remove();
}

function stage(meta: GardenComponentMeta): StudyFrame {
  const url = studyUrl(meta);
  if (staged?.url === url) return staged;
  removeFrame(staged);
  const frame = document.createElement('iframe');
  frame.className = 'garden-study-frame';
  frame.title = meta.name;
  frame.allow = 'autoplay; fullscreen';
  frame.inert = true;
  frame.src = url;
  const slot: StudyFrame = { meta, element: frame, url, ready: false, started: performance.now(), expires: 0 };
  staged = slot;
  portalOverlay.append(frame);
  slot.expires = window.setTimeout(() => {
    if (staged !== slot || slot.ready) return;
    removeFrame(slot);
    staged = null;
    if (activePortal?.id !== meta.id) return;
    portalPhase = displayed ? 'visible' : 'failed';
    if (displayed) activePortal = displayed.meta;
    setLoader(true, meta.name, 'O estudo não respondeu. Tente abrir novamente.', 0, true);
    retryPortalBtn.hidden = false;
    if (displayed) {
      retryPortalBtn.onclick = () => enterPortal(meta);
    }
    syncRenderLoop();
  }, 25000);
  return slot;
}

function neighbor(meta: GardenComponentMeta, offset: -1 | 1): GardenComponentMeta {
  const i = studyRoute.indexOf(meta);
  return studyRoute[(i + offset + studyRoute.length) % studyRoute.length];
}

function revealPortal(): void {
  if (!staged?.ready || portalPhase !== 'waiting' || activePortal?.id !== staged.meta.id) return;
  const next = staged;
  const previous = displayed;
  staged = null;
  displayed = next;
  portalPhase = 'visible';
  next.element.id = 'portal-iframe';
  next.element.inert = false;
  next.element.classList.add('ready');
  const meta = next.meta;
  next.element.contentWindow?.postMessage({
    type: 'jardim:portal-activate',
    previous: neighbor(meta, -1).name,
    next: neighbor(meta, 1).name,
  }, location.origin);
  lastHandoff = {
    id: meta.id,
    warm: wasWarm,
    readyMs: Math.round((next.readyAt ?? performance.now()) - next.started),
    openMs: Math.round(performance.now() - requestedAt),
  };
  setLoader(false);
  syncRenderLoop();

  if (previous) {
    previous.element.inert = true;
    previous.element.removeAttribute('id');
    previous.element.contentWindow?.postMessage({ type: 'jardim:portal-park' }, location.origin);
  }
  retireTimer = window.setTimeout(() => {
    removeFrame(previous);
    retireTimer = 0;
    if (displayed === next && portalPhase === 'visible') stage(neighbor(meta, 1));
  }, reduceMotion.matches ? 0 : 310);
}

function completeApproach(): void {
  if (!activePortal || portalPhase !== 'approaching') return;
  portalPhase = 'waiting';
  if (staged?.ready) revealPortal();
  else setLoader(true, activePortal.name, 'Abrindo o estudo…', 45, true);
  syncRenderLoop();
}

function enterPortal(meta: GardenComponentMeta): void {
  if (portalPhase === 'visible' && activePortal?.id === meta.id) return;
  const switching = displayed !== null;
  if (!activePortal) {
    portalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    returnPosition.copy(camera.position);
    returnTarget.copy(walker.target);
  }
  // A crossfade may still own its outgoing frame. Retire it before starting another load.
  clearTimeout(retireTimer);
  retireTimer = 0;
  for (const frame of portalOverlay.querySelectorAll('iframe')) {
    if (frame !== displayed?.element && frame !== staged?.element) frame.remove();
  }
  activePortal = meta;
  portalPhase = switching ? 'waiting' : 'approaching';
  requestedAt = performance.now();
  const incoming = stage(meta);
  wasWarm = incoming.ready;
  walker.setEnabled(false);
  canvas.inert = true;
  hudRoot.inert = true;
  hudRoot.style.opacity = '0';
  interactionHint.hidden = true;
  contactRing.visible = false;
  retryPortalBtn.hidden = true;
  retryPortalBtn.onclick = () => activePortal && enterPortal(activePortal);
  if (firstFrameRendered) setLoader(false);
  portalBackBtn.hidden = false;
  portalBackBtn.focus();

  if (switching) {
    if (incoming.ready) revealPortal();
    else setLoader(true, meta.name, 'Abrindo o estudo…', 45, true);
  } else {
    const { position, target } = frameCamera(meta);
    lodManager.prioritize(meta.id);
    flyTo(position, target);
    if (wasWarm) flightDuration = Math.min(flightDuration, 0.85);
  }
  syncRenderLoop();
}

function exitPortal(): void {
  if (!activePortal) return;
  const outgoing = displayed;
  activePortal = null;
  portalPhase = null;
  displayed = null;
  removeFrame(staged);
  staged = null;
  clearTimeout(retireTimer);
  retireTimer = 0;
  for (const frame of portalOverlay.querySelectorAll('iframe')) {
    if (frame !== outgoing?.element) frame.remove();
  }
  if (outgoing) {
    outgoing.element.inert = true;
    outgoing.element.removeAttribute('id');
    outgoing.element.classList.remove('ready');
    outgoing.element.contentWindow?.postMessage({ type: 'jardim:portal-park' }, location.origin);
    window.setTimeout(() => removeFrame(outgoing), reduceMotion.matches ? 0 : 310);
  }
  flying = false;
  lodManager.prioritize(null);
  nearby = null;
  nearbySince = performance.now();
  walker.place(returnPosition, returnTarget);
  walker.setEnabled(true);
  retryPortalBtn.hidden = true;
  setLoader(contextLost, 'Jardim Botânico 3D', 'Aguardando recuperação do vídeo…', 0);
  portalBackBtn.hidden = true;
  canvas.inert = false;
  hudRoot.inert = false;
  hudRoot.style.opacity = '';
  if (portalTrigger?.isConnected) portalTrigger.focus();
  portalTrigger = null;
  syncRenderLoop();
}

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin) return;
  const message = event.data;
  if (staged && event.source === staged.element.contentWindow && message?.type === 'jardim:portal-ready') {
    clearTimeout(staged.expires);
    staged.ready = true;
    staged.readyAt = performance.now();
    revealPortal();
    return;
  }
  if (!displayed || event.source !== displayed.element.contentWindow) return;
  if (message?.type === 'jardim:portal-exit') exitPortal();
  if (message?.type === 'jardim:portal-goto' && portalPhase === 'visible') {
    if (message.direction === 'previous') enterPortal(neighbor(displayed.meta, -1));
    if (message.direction === 'next') enterPortal(neighbor(displayed.meta, 1));
  }
});

portalBackBtn.addEventListener('click', exitPortal);

let windStrength = 1.0;
let flying = false;
const flyFromPos = new THREE.Vector3();
const flyToPos = new THREE.Vector3();
const flyFromTarget = new THREE.Vector3();
const flyToTarget = new THREE.Vector3();
let flyT = 0;
let flightDuration = 1;
let flightLift = 0;

function flyTo(pos: THREE.Vector3, target: THREE.Vector3): void {
  flyFromPos.copy(camera.position);
  flyFromTarget.copy(walker.target);
  flyToPos.copy(pos);
  flyToTarget.copy(target);
  const distance = flyFromPos.distanceTo(pos);
  flightDuration = reduceMotion.matches ? 0 : THREE.MathUtils.clamp(0.45 + distance * 0.057, 0.5, 1.55);
  flightLift = Math.min(distance * 0.075, 0.9);
  flyT = 0;
  flying = true;
}


// HUD & Component Catalog (all 21 distinct studies)
const catalog = buildComponentCatalog();
const previewPlates = new StudyPreviews(catalog);
scene.add(previewPlates.root);
const componentsById = new Map(catalog.map((meta) => [meta.id, meta]));
// The walk winds through nearby specimens before crossing to the next area.
const remaining = catalog.filter((meta) => meta.id !== 'lago');
const studyRoute = [componentsById.get('lago')!];
while (remaining.length) {
  const current = studyRoute[studyRoute.length - 1];
  remaining.sort((a, b) => a.position.distanceToSquared(current.position) - b.position.distanceToSquared(current.position));
  studyRoute.push(remaining.shift()!);
}

const interactionHint = document.createElement('button');
interactionHint.type = 'button';
interactionHint.className = 'garden-nearby';
interactionHint.hidden = true;
interactionHint.onclick = () => { if (nearby && !activePortal) enterPortal(nearby); };
document.body.append(interactionHint);
let nearbySince = 0;
let lastProximity = -Infinity;

const contactRing = new THREE.Mesh(
  new THREE.RingGeometry(0.87, 1, 54).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xd9ebad, transparent: true, opacity: 0.78, depthWrite: false }),
);
contactRing.visible = false;
scene.add(contactRing);

function distanceFromStudy(meta: GardenComponentMeta): number {
  const dx = camera.position.x - meta.position.x;
  const dz = camera.position.z - meta.position.z;
  const distance = Math.hypot(dx, dz);
  if (meta.id === 'lago') return Math.abs(distance - pondShoreRadius(Math.atan2(dz, dx)));
  return distance;
}

function updateProximity(now: number): void {
  if (activePortal || flying || now - lastProximity < 100) return;
  lastProximity = now;
  let closest = nearby && distanceFromStudy(nearby) <= 3.4 ? nearby : null;
  let nearestDistance = closest ? distanceFromStudy(closest) - 0.30 : 3.0;
  for (const meta of catalog) {
    const distance = distanceFromStudy(meta);
    if (distance >= nearestDistance) continue;
    closest = meta;
    nearestDistance = distance;
  }
  if (closest !== nearby) {
    nearby = closest;
    nearbySince = now;
    if (staged && staged.meta !== closest) {
      removeFrame(staged);
      staged = null;
    }
    walker.setNearby(Boolean(closest));
    interactionHint.hidden = !closest;
    if (closest) {
      interactionHint.textContent = `${closest.name} · Clique ou E para abrir`;
      lodManager.prioritize(closest.id);
    }
    contactRing.visible = Boolean(closest && closest.id !== 'lago');
    if (contactRing.visible && closest) {
      const { x, z } = closest.position;
      contactRing.position.set(x, getTerrainHeight(x, z) + 0.09, z);
      contactRing.scale.setScalar(closest.id === 'estufa' ? 2.5 : (closest.pinHeight ?? 1) > 2.2 ? 1.25 : 0.66);
    }
  }
  if (nearby && !staged && now - nearbySince > 260) stage(nearby);
}

const hud = new GardenHUD(hudRoot, catalog, {
  onSelectComponent: (meta) => {
    const t = meta.position.clone().add(meta.targetOffset);
    const p = meta.position.clone().add(meta.cameraOffset);
    lodManager.prioritize(meta.id);
    flyTo(p, t);
  },
  onEnterComponent: (meta) => {
    enterPortal(meta);
  },
  onResetOverview: () => {
    lodManager.prioritize(null);
    flyTo(OVERVIEW_POS, OVERVIEW_TARGET);
  },
  onTimeChange: (preset) => {
    timeOfDay = preset;
    removeFrame(staged);
    staged = null;
    gardenBase.setTimeOfDay(preset);
  },
  onWindChange: (w) => {
    windStrength = w;
  },
});

// Raycast click / double-click on 3D meshes in the garden
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let downPos = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
});

function pickComponentAt(clientX: number, clientY: number): GardenComponentMeta | null {
  if (document.pointerLockElement === canvas) pointer.set(0, 0);
  else pointer.set((clientX / innerWidth) * 2 - 1, -(clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects([...lodManager.getPickableObjects(), ...previewPlates.getPickable(), pond.group], true);
  for (const hit of hits) {
    if (hit.object.name === 'PondWater') {
      const dx = hit.point.x - POND_CENTER_X;
      const dz = hit.point.z - POND_CENTER_Z;
      if (Math.hypot(dx, dz) > pondShoreRadius(Math.atan2(dz, dx)) + 0.2) continue;
    }
    let obj: THREE.Object3D | null = hit.object;
    while (obj) {
      const cid = obj.userData?.componentId;
      if (typeof cid === 'string') {
        return componentsById.get(cid) ?? null;
      }
      obj = obj.parent;
    }
  }
  return null;
}

canvas.addEventListener('click', (event) => {
  if (activePortal || (document.pointerLockElement !== canvas && Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y) > 5)) return;
  const selected = pickComponentAt(event.clientX, event.clientY);
  if (!selected) return;
  hud.select(selected, false);
  enterPortal(selected);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activePortal) {
    exitPortal();
    return;
  }
  if (activePortal || !isGardenShortcut(e) || e.repeat) return;
  if (e.code === 'KeyE' && nearby) {
    enterPortal(nearby);
    return;
  }
  if (e.key === 'h' || e.key === 'H') hud.toggleZen();
  if (e.key === 'r' || e.key === 'R') {
    hud.clearSelection();
    lodManager.prioritize(null);
    flyTo(OVERVIEW_POS, OVERVIEW_TARGET);
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  gardenBase.resizeShadows();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Expose diagnostics and navigation hooks for verification.
(window as unknown as Record<string, unknown>).__JARDIM__ = {
  componentCount: catalog.length,
  getLODStats: () => lodManager.getStats(),
  isHighRes: (id: string) => lodManager.isHighRes(id),
  getGPUMemory: () => ({
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    calls: sceneCalls,
  }),
  selectById: (id: string) => {
    const found = componentsById.get(id);
    if (found) hud.select(found);
    return Boolean(found);
  },
  enterById: (id: string) => {
    const found = componentsById.get(id);
    if (found) enterPortal(found);
    return Boolean(found);
  },
  exitPortal,
  isPortalOpen: () => Boolean(activePortal),
  getPortalStats: () => ({
    live: portalOverlay.querySelectorAll('iframe').length,
    displayed: displayed?.meta.id ?? null,
    preloaded: staged?.ready ? staged.meta.id : null,
    staging: staged?.meta.id ?? null,
    nearby: nearby?.id ?? null,
    lastHandoff: { ...lastHandoff },
  }),
  getCameraPosition: () => camera.position.toArray(),
  // Diagnóstico: meshes visíveis agrupadas pelo filho direto da cena (ajuda a achar o gargalo de draw calls).
  getDrawBreakdown: () => {
    const byGroup: Record<string, number> = {};
    let total = 0;
    scene.traverseVisible((object) => {
      if (!(object as THREE.Mesh).isMesh && !(object as THREE.Points).isPoints) return;
      total++;
      // Sobe até o ancestral mais próximo com nome/componentId, para separar grama, terreno, árvores etc.
      let top: THREE.Object3D = object;
      while (top.parent && top.parent !== scene && !top.name && !top.userData.componentId) top = top.parent;
      const key = top.name || top.userData.componentId || `${object.type}:${object.parent?.type ?? '?'}`;
      byGroup[key] = (byGroup[key] ?? 0) + 1;
    });
    return { total, byGroup: Object.fromEntries(Object.entries(byGroup).sort((a, b) => b[1] - a[1]).slice(0, 15)) };
  },
  resetOverview: () => {
    hud.clearSelection();
    lodManager.prioritize(null);
    flyTo(OVERVIEW_POS, OVERVIEW_TARGET);
  },
};

let frameRequest: number | null = null;
let lastFrame: number | null = null;
let elapsed = 0;
let telemetryTimer = 0;
let lastReflection = -Infinity;
let lastPins = -Infinity;
let recoverySamples = 0;
let qualityTimer = 0;
let smoothedFrame = 16.7;
let firstFrameRendered = false;
let contextLost = false;

function syncRenderLoop(): void {
  const paused = portalPhase === 'visible' || portalPhase === 'waiting' || portalPhase === 'failed' || document.hidden || contextLost;
  if (paused) {
    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    frameRequest = null;
    lastFrame = null;
  } else if (frameRequest === null) {
    lastReflection = -Infinity;
    frameRequest = requestAnimationFrame(animate);
  }
}

function animate(timestamp: number): void {
  frameRequest = requestAnimationFrame(animate);
  const frameMs = lastFrame === null ? 16.7 : timestamp - lastFrame;
  lastFrame = timestamp;
  const dt = Math.min(frameMs / 1000, 0.05);
  elapsed += dt;
  qualityTimer += dt;
  smoothedFrame += (Math.min(frameMs, 100) - smoothedFrame) * 0.06;
  if (qualityTimer >= 3) {
    recoverySamples = smoothedFrame < 17.5 ? recoverySamples + 1 : 0;
    const next = smoothedFrame > 24 ? Math.max(0, quality - 1) :
      recoverySamples >= 3 ? Math.min(maxQuality, quality + 1) : quality;
    if (next !== quality) {
      quality = next;
      recoverySamples = 0;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityRatios[quality]));
      gardenBase.setGrassDensity(grassDensities[quality]);
      gardenBase.setShadowResolution([512, 1024, 2048][quality]);
      pond.setReflectionResolution(quality === 0 ? 256 : 512);
      lastReflection = -Infinity;
    }
    qualityTimer = 0;
  }

  if (flying) {
    flyT = flightDuration === 0 ? 1 : Math.min(1, flyT + Math.min(frameMs / 1000, 0.12) / flightDuration);
    const ease = flyT ** 3 * (10 + flyT * (-15 + 6 * flyT));
    camera.position.lerpVectors(flyFromPos, flyToPos, ease);
    camera.position.y += Math.sin(ease * Math.PI) * flightLift;
    camera.position.y = Math.max(camera.position.y, getTerrainHeight(camera.position.x, camera.position.z) + 0.14);
    walker.target.lerpVectors(flyFromTarget, flyToTarget, ease);
    camera.lookAt(walker.target);
    if (flyT >= 1) {
      flying = false;
      walker.face(walker.target);
    }
  } else if (!activePortal) {
    walker.update(dt);
  }
  updateProximity(timestamp);
  gardenBase.update(elapsed, windStrength);
  camera.updateMatrixWorld();
  gardenBase.updateShadows();
  pond.update(dt, elapsed, windStrength);
  lodManager.update(camera.position, dt, elapsed, windStrength);
  previewPlates.update(camera, elapsed, Boolean(activePortal));

  moteUniforms.uMoteTime.value = elapsed;
  moteUniforms.uMoteWind.value = windStrength;

  // Update world matrices and shadow maps in the main pass before the first reflection.
  if (firstFrameRendered && elapsed - lastReflection >= (quality === 0 ? 1 / 12 : 1 / 24)) {
    pond.renderReflection(renderer, scene, camera);
    lastReflection = elapsed;
  }
  sceneCalls = finish.render(renderer, scene, camera, quality === 2);
  if (!flying) completeApproach();

  if (!firstFrameRendered) {
    firstFrameRendered = true;
    if (!activePortal) setLoader(false);
  }
  if (elapsed - lastPins >= 1 / 30) {
    hud.updatePins(camera, window.innerWidth, window.innerHeight);
    lastPins = elapsed;
  }

  telemetryTimer += dt;
  if (telemetryTimer > 0.15) {
    telemetryTimer = 0;
    const stats = lodManager.getStats();
    hud.updateTelemetry(
      lodManager.getHighResIds(),
      stats.total,
      sceneCalls,
      renderer.info.memory.geometries,
      renderer.info.memory.textures
    );
  }
}

const reticle = document.createElement('div');
reticle.className = 'garden-reticle';
reticle.setAttribute('aria-hidden', 'true');
document.body.append(reticle);
document.addEventListener('pointerlockchange', () => {
  reticle.classList.toggle('visible', document.pointerLockElement === canvas && !activePortal);
});

document.addEventListener('visibilitychange', syncRenderLoop);
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  syncRenderLoop();
  if (!activePortal) setLoader(true, 'Jardim Botânico 3D', 'Aguardando recuperação do vídeo…', 0);
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  if (!activePortal) setLoader(false);
  syncRenderLoop();
});
syncRenderLoop();
