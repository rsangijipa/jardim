import './style.css';
import { isGardenShortcut } from './utils/keyboard';
import * as THREE from 'three';
import { GardenFinish } from './scene/GardenFinish';
import { StudyPreviews } from './scene/StudyPreviews';
import { GardenWalker } from './engine/GardenWalker';
import { GardenBase } from './scene/GardenBase';
import { WaterPond } from './components/WaterPond';
import { buildComponentCatalog } from './scene/ComponentRegistry';
import { GardenHUD } from './ui/GardenHUD';
import { createSoftGlowTexture } from './utils/proceduralTextures';
import { getTerrainHeight, mulberry32, POND_CENTER_X, POND_CENTER_Z, pondShoreRadius } from './utils/noise';
import { LODStreamingManager } from './engine/LODStreamingManager';
import { createAllLODModules } from './modules/GardenLODModules';
import { StudyLifecycleManager, clampCameraAboveTerrain } from './engine/StudyLifecycleManager';
import { WeatherSystem } from './environment/WeatherSystem';
import { AmbientLife } from './environment/AmbientLife';
import { GardenAudio } from './environment/GardenAudio';
import type { GardenComponentMeta, QualityProfile, TimeOfDay, WeatherState } from './types/garden';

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

setLoader(true, 'Jardim Botânico 3D', 'Inicializando motor 3D…', 15, false);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const PROFILE_INDEX: Record<QualityProfile, number> = {
  economico: 0,
  equilibrado: 1,
  alto: 2,
  cinematografico: 3,
};
const QUALITY_NAMES: QualityProfile[] = ['economico', 'equilibrado', 'alto', 'cinematografico'];
const qualityRatios = [1.0, 1.25, 1.5, 1.75];
const grassDensities = [0.4, 0.65, 0.9, 1.0];
const shadowResolutions = [512, 1024, 1536, 2048];
const reflectionResolutions = [256, 384, 512, 512];
const maxQuality = matchMedia('(pointer: coarse)').matches ? 1 : 3;
let quality = 1;
let qualityMode: QualityProfile | 'auto' = 'auto';

renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityRatios[quality]));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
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
  if (!lifecycle.activePortal && nearby) enterPortal(nearby);
});
walker.place(WALK_START, WALK_LOOK);

// 1. Realistic Garden Base
setLoader(true, 'Jardim Botânico 3D', 'Construindo terreno, céu e vegetação…', 25, false);
const gardenBase = new GardenBase(scene, renderer, maxQuality >= 2 ? camera : undefined);

// 2. Always-on Central Pond Ecosystem
setLoader(true, 'Jardim Botânico 3D', 'Preparando lago e reflexos…', 45, false);
const pond = new WaterPond(gardenBase.sunDir, renderer);
pond.group.userData.componentId = 'lago';
scene.add(pond.group);
gardenBase.bindShadows(pond.group);

// 3. Weather, Ambient Life & Spatial Audio
const weatherSystem = new WeatherSystem(750);
scene.add(weatherSystem.group);
const ambientLife = new AmbientLife();
scene.add(ambientLife.group);
const gardenAudio = new GardenAudio();

// 4. Distance-Based LOD & Lazy GPU Streaming Manager
setLoader(true, 'Jardim Botânico 3D', 'Registrando 21 módulos botânicos LOD…', 70, false);
const lodManager = new LODStreamingManager(
  (object) => gardenBase.bindShadows(object),
  (object) => renderer.compileAsync(object, camera, scene)
);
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

// Portal Overlay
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

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let timeOfDay: TimeOfDay = 'manha';
let weather: WeatherState = 'limpo';
let windStrength = 1.0;
let nearby: GardenComponentMeta | null = null;
let nearbySince = 0;
let lastProximity = -Infinity;
let firstFrameRendered = false;
let contextLost = false;
let lastReflection = -Infinity;

function applyQualityLevel(next: number): void {
  quality = THREE.MathUtils.clamp(next, 0, maxQuality);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityRatios[quality]));
  gardenBase.setGrassDensity(grassDensities[quality]);
  gardenBase.setShadowResolution(shadowResolutions[quality]);
  pond.setReflectionResolution(reflectionResolutions[quality]);
  weatherSystem.setDensity(grassDensities[quality]);
  ambientLife.setDensity(grassDensities[quality]);
  lastReflection = -Infinity;
  lifecycle.broadcastQuality(QUALITY_NAMES[quality]);
}

// Catalog & Route
const catalog = buildComponentCatalog();
const previewPlates = new StudyPreviews(catalog);
scene.add(previewPlates.root);
const componentsById = new Map(catalog.map((meta) => [meta.id, meta]));
const remaining = catalog.filter((meta) => meta.id !== 'lago');
const studyRoute = [componentsById.get('lago')!];
while (remaining.length) {
  const current = studyRoute[studyRoute.length - 1];
  remaining.sort((a, b) => a.position.distanceToSquared(current.position) - b.position.distanceToSquared(current.position));
  studyRoute.push(remaining.shift()!);
}

function frameCamera(meta: GardenComponentMeta): { position: THREE.Vector3; target: THREE.Vector3 } {
  const target = meta.position.clone().add(meta.targetOffset);
  const position = meta.position.clone().add(meta.cameraOffset);
  if (innerWidth < 600 && meta.id !== 'lago') position.lerp(target, -0.18);
  clampCameraAboveTerrain(position, 0.14);
  return { position, target };
}

const lifecycle = new StudyLifecycleManager(portalOverlay, studyRoute, {
  onPhaseChange: () => syncRenderLoop(),
  onShowLoader: (visible, title, status, progress, isPortal) => setLoader(visible, title, status, progress, isPortal),
  onRetryButton: (visible, handler) => {
    retryPortalBtn.hidden = !visible;
    if (handler) retryPortalBtn.onclick = handler;
  },
  onEnterRequested: (meta, switching, wasWarm) => {
    stopGuidedTour();
    hud.markVisited(meta.id);
    gardenAudio.setPortalMuted(true);
    walker.setEnabled(false);
    canvas.inert = true;
    hudRoot.inert = true;
    hudRoot.style.opacity = '0';
    interactionHint.hidden = true;
    contactRing.visible = false;
    if (firstFrameRendered) setLoader(false);
    portalBackBtn.hidden = false;
    portalBackBtn.focus();

    if (!switching) {
      const { position, target } = frameCamera(meta);
      lodManager.prioritize(meta.id);
      flyTo(position, target);
      if (wasWarm) flightDuration = Math.min(flightDuration, 0.85);
    }
  },
  onExitRequested: (returnPos, returnTarget, trigger) => {
    flying = false;
    lodManager.prioritize(null);
    nearby = null;
    nearbySince = performance.now();
    walker.place(returnPos, returnTarget);
    walker.setEnabled(true);
    gardenAudio.setPortalMuted(false);
    setLoader(contextLost, 'Jardim Botânico 3D', 'Aguardando recuperação do vídeo…', 0);
    portalBackBtn.hidden = true;
    canvas.inert = false;
    hudRoot.inert = false;
    hudRoot.style.opacity = '';
    if (trigger?.isConnected) trigger.focus();
  },
  getReturnPose: () => ({ position: camera.position, target: walker.target }),
  getEnvironment: () => ({ timeOfDay, weather, windStrength, quality: QUALITY_NAMES[quality] }),
  frameCamera,
});

applyQualityLevel(quality);

function enterPortal(meta: GardenComponentMeta): void {
  lifecycle.enter(meta);
}

function exitPortal(): void {
  lifecycle.exit();
}

portalBackBtn.addEventListener('click', exitPortal);

// Camera Flight & Guided Tour
let flying = false;
const flyFromPos = new THREE.Vector3();
const flyToPos = new THREE.Vector3();
const flyFromTarget = new THREE.Vector3();
const flyToTarget = new THREE.Vector3();
let flyT = 0;
let flightDuration = 1;
let flightLift = 0;

let guidedTour = false;
let tourIndex = 0;
let tourPause = 0;

function stopGuidedTour(): void {
  if (!guidedTour) return;
  guidedTour = false;
  hud.syncGuidedTour(false);
}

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

const interactionHint = document.createElement('button');
interactionHint.type = 'button';
interactionHint.className = 'garden-nearby';
interactionHint.hidden = true;
interactionHint.onclick = () => { if (nearby && !lifecycle.activePortal) enterPortal(nearby); };
document.body.append(interactionHint);

const contactRing = new THREE.Mesh(
  new THREE.RingGeometry(0.87, 1, 54).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0xd9ebad, transparent: true, opacity: 0.78, depthWrite: false })
);
contactRing.visible = false;
scene.add(contactRing);

function distanceFromStudy(meta: GardenComponentMeta): number {
  const dx = camera.position.x - meta.position.x;
  const dz = camera.position.z - meta.position.z;
  const distance = Math.hypot(dx, dz);
  if (meta.id === 'lago') return Math.abs(distance - pondShoreRadius(Math.atan2(dz, dx)));
  if (meta.id === 'casa-arvore' || meta.id === 'estufa') return Math.max(0, distance - 1.55);
  return distance;
}

function updateProximity(now: number): void {
  if (lifecycle.activePortal || flying || now - lastProximity < 100) return;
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
    lifecycle.clearStaged(closest);
    walker.setNearby(Boolean(closest));
    interactionHint.hidden = !closest;
    if (closest) {
      interactionHint.textContent = `${closest.name} (${closest.species}) · Explorar [E]`;
      lodManager.prioritize(closest.id);
    }
    contactRing.visible = Boolean(closest && closest.id !== 'lago');
    if (contactRing.visible && closest) {
      const { x, z } = closest.position;
      contactRing.position.set(x, getTerrainHeight(x, z) + 0.09, z);
      contactRing.scale.setScalar(closest.id === 'estufa' ? 2.5 : (closest.pinHeight ?? 1) > 2.2 ? 1.25 : 0.66);
    }
  }
  if (nearby && !lifecycle.staged && lifecycle.canSpeculativelyPreload() && now - nearbySince > 260) {
    lifecycle.stage(nearby);
  }
}

const hud = new GardenHUD(hudRoot, catalog, {
  onSelectComponent: (meta) => {
    stopGuidedTour();
    const { position, target } = frameCamera(meta);
    lodManager.prioritize(meta.id);
    flyTo(position, target);
  },
  onEnterComponent: (meta) => enterPortal(meta),
  onResetOverview: () => {
    stopGuidedTour();
    lodManager.prioritize(null);
    flyTo(OVERVIEW_POS, OVERVIEW_TARGET);
  },
  onTimeChange: (preset) => {
    timeOfDay = preset;
    lifecycle.clearStaged();
    gardenBase.setTimeOfDay(timeOfDay, weather);
    ambientLife.setAtmosphere(timeOfDay, weather);
    gardenAudio.setAtmosphere(timeOfDay, weather);
    renderer.shadowMap.needsUpdate = true;
    lifecycle.broadcastEnvironment();
  },
  onWeatherChange: (nextWeather) => {
    weather = nextWeather;
    lifecycle.clearStaged();
    gardenBase.setTimeOfDay(timeOfDay, weather);
    weatherSystem.setWeather(weather);
    ambientLife.setAtmosphere(timeOfDay, weather);
    gardenAudio.setAtmosphere(timeOfDay, weather);
    renderer.shadowMap.needsUpdate = true;
    lifecycle.broadcastEnvironment();
  },
  onWindChange: (w) => {
    windStrength = w;
    lifecycle.broadcastEnvironment();
  },
  onQualityChange: (profile) => {
    qualityMode = profile;
    if (profile !== 'auto') {
      applyQualityLevel(PROFILE_INDEX[profile]);
    }
  },
  onAudioToggle: (enabled) => {
    void gardenAudio.setEnabled(enabled);
  },
  onAudioVolume: (vol) => {
    gardenAudio.setVolume(vol);
  },
  onToggleGuidedTour: () => {
    guidedTour = !guidedTour;
    if (guidedTour) {
      tourIndex = 0;
      tourPause = 0;
      const first = studyRoute[tourIndex];
      const { position, target } = frameCamera(first);
      lodManager.prioritize(first.id);
      hud.select(first, false);
      flyTo(position, target);
    }
    return guidedTour;
  },
});

// Raycast click on 3D meshes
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
  if (lifecycle.activePortal || (document.pointerLockElement !== canvas && Math.hypot(event.clientX - downPos.x, event.clientY - downPos.y) > 5)) return;
  const selected = pickComponentAt(event.clientX, event.clientY);
  if (!selected) return;
  hud.select(selected, false);
  enterPortal(selected);
});

canvas.addEventListener('dblclick', (event) => {
  if (lifecycle.activePortal || document.pointerLockElement === canvas) return;
  if (pickComponentAt(event.clientX, event.clientY)) return;
  pointer.set((event.clientX / innerWidth) * 2 - 1, -(event.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObject(gardenBase.terrainMesh, false);
  if (hits.length > 0) {
    stopGuidedTour();
    flying = false;
    walker.walkTo(hits[0].point);
  }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && lifecycle.activePortal) {
    exitPortal();
    return;
  }
  if (lifecycle.activePortal || !isGardenShortcut(e) || e.repeat) return;
  if (e.code === 'KeyE' && nearby) {
    enterPortal(nearby);
    return;
  }
  if (e.key === 'm' || e.key === 'M') {
    hud.toggleMap();
    return;
  }
  if (e.key === 'h' || e.key === 'H') hud.toggleZen();
  if (e.key === 'r' || e.key === 'R') {
    stopGuidedTour();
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
  isPortalOpen: () => Boolean(lifecycle.activePortal),
  getPortalStats: () => ({
    live: lifecycle.getLiveFrameCount(),
    displayed: lifecycle.displayed?.meta.id ?? null,
    preloaded: lifecycle.staged?.ready ? lifecycle.staged.meta.id : null,
    staging: lifecycle.staged?.meta.id ?? null,
    nearby: nearby?.id ?? null,
    lastHandoff: { ...lifecycle.lastHandoff },
  }),
  getCameraPosition: () => camera.position.toArray(),
  getDrawBreakdown: () => {
    const byGroup: Record<string, number> = {};
    let total = 0;
    scene.traverseVisible((object) => {
      if (!(object as THREE.Mesh).isMesh && !(object as THREE.Points).isPoints) return;
      total++;
      let top: THREE.Object3D = object;
      while (top.parent && top.parent !== scene && !top.name && !top.userData.componentId) top = top.parent;
      const key = top.name || top.userData.componentId || `${object.type}:${object.parent?.type ?? '?'}`;
      byGroup[key] = (byGroup[key] ?? 0) + 1;
    });
    return { total, byGroup: Object.fromEntries(Object.entries(byGroup).sort((a, b) => b[1] - a[1]).slice(0, 15)) };
  },
  resetOverview: () => {
    stopGuidedTour();
    hud.clearSelection();
    lodManager.prioritize(null);
    flyTo(OVERVIEW_POS, OVERVIEW_TARGET);
  },
};

let frameRequest: number | null = null;
let lastFrame: number | null = null;
let elapsed = 0;
let telemetryTimer = 0;
let lastPins = -Infinity;
let recoverySamples = 0;
let qualityTimer = 0;
let smoothedFrame = 16.7;
const lookDir = new THREE.Vector3();
const lastReflPos = new THREE.Vector3(Infinity, Infinity, Infinity);
const lastReflQuat = new THREE.Quaternion();
const lastShadowPos = new THREE.Vector3(Infinity, Infinity, Infinity);
const lastShadowQuat = new THREE.Quaternion();
let lastShadowUpdate = -Infinity;
let lastLodVersion = -1;
const reflectionExclusions = [
  ...gardenBase.getReflectionExclusions(),
  ambientLife.group,
  weatherSystem.group,
  motes,
];

function syncRenderLoop(): void {
  const paused =
    lifecycle.phase === 'visible' ||
    lifecycle.phase === 'waiting' ||
    lifecycle.phase === 'failed' ||
    document.hidden ||
    contextLost;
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

  if (qualityMode === 'auto' && qualityTimer >= 2) {
    recoverySamples = smoothedFrame < 17.5 ? recoverySamples + 1 : 0;
    const next = smoothedFrame > 24 ? Math.max(0, quality - 1) :
      recoverySamples >= 2 ? Math.min(maxQuality, quality + 1) : quality;
    if (next !== quality) {
      recoverySamples = 0;
      applyQualityLevel(next);
    }
    qualityTimer = 0;
  }

  if (flying) {
    flyT = flightDuration === 0 ? 1 : Math.min(1, flyT + Math.min(frameMs / 1000, 0.12) / flightDuration);
    const ease = flyT ** 3 * (10 + flyT * (-15 + 6 * flyT));
    camera.position.lerpVectors(flyFromPos, flyToPos, ease);
    camera.position.y += Math.sin(ease * Math.PI) * flightLift;
    clampCameraAboveTerrain(camera.position, 0.14);
    walker.target.lerpVectors(flyFromTarget, flyToTarget, ease);
    camera.lookAt(walker.target);
    if (flyT >= 1) {
      flying = false;
      walker.face(walker.target);
    }
  } else if (!lifecycle.activePortal) {
    walker.update(Math.min(frameMs / 1000, 0.1));
    if (guidedTour) {
      tourPause += dt;
      if (tourPause >= 3.2) {
        tourPause = 0;
        tourIndex = (tourIndex + 1) % studyRoute.length;
        const nextStudy = studyRoute[tourIndex];
        const { position, target } = frameCamera(nextStudy);
        lodManager.prioritize(nextStudy.id);
        hud.select(nextStudy, false);
        flyTo(position, target);
      }
    }
  }

  updateProximity(timestamp);
  gardenBase.update(elapsed, windStrength);
  camera.updateMatrixWorld();
  gardenBase.updateShadows();
  pond.update(dt, elapsed, windStrength);
  weatherSystem.update(elapsed, windStrength, camera.position);
  ambientLife.update(elapsed);
  gardenAudio.update(dt, camera.position, windStrength);
  lodManager.update(camera.position, dt, elapsed, windStrength);
  previewPlates.update(camera, elapsed, Boolean(lifecycle.activePortal));

  moteUniforms.uMoteTime.value = elapsed;
  moteUniforms.uMoteWind.value = windStrength;

  const camMoved =
    camera.position.distanceToSquared(lastReflPos) > 1e-4 ||
    Math.abs(camera.quaternion.dot(lastReflQuat)) < 0.9999;

  const shadowCamMoved =
    camera.position.distanceToSquared(lastShadowPos) > 1e-4 ||
    Math.abs(camera.quaternion.dot(lastShadowQuat)) < 0.9999;
  if (!firstFrameRendered || shadowCamMoved || lodManager.version !== lastLodVersion || elapsed - lastShadowUpdate >= 0.25) {
    renderer.shadowMap.needsUpdate = true;
    lastShadowPos.copy(camera.position);
    lastShadowQuat.copy(camera.quaternion);
    lastLodVersion = lodManager.version;
    lastShadowUpdate = elapsed;
  }

  if (firstFrameRendered) {
    const minInterval = camMoved ? (quality === 0 ? 1 / 12 : 1 / 20) : 0.4;
    if (elapsed - lastReflection >= minInterval) {
      pond.renderReflection(renderer, scene, camera, reflectionExclusions);
      lastReflection = elapsed;
      lastReflPos.copy(camera.position);
      lastReflQuat.copy(camera.quaternion);
    }
  }
  sceneCalls = finish.render(renderer, scene, camera, quality >= 2);
  if (!flying) lifecycle.completeApproach();

  if (!firstFrameRendered) {
    firstFrameRendered = true;
    if (!lifecycle.activePortal) setLoader(false);
  }
  if (elapsed - lastPins >= 1 / 30) {
    hud.updatePins(camera, window.innerWidth, window.innerHeight);
    if (hud.map.isOpen()) {
      camera.getWorldDirection(lookDir);
      hud.map.updatePlayer(camera.position.x, camera.position.z, Math.atan2(-lookDir.x, -lookDir.z));
    }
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
  reticle.classList.toggle('visible', document.pointerLockElement === canvas && !lifecycle.activePortal);
});

document.addEventListener('visibilitychange', syncRenderLoop);
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  syncRenderLoop();
  if (!lifecycle.activePortal) setLoader(true, 'Jardim Botânico 3D', 'Aguardando recuperação do vídeo…', 0);
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  if (!lifecycle.activePortal) setLoader(false);
  syncRenderLoop();
});
syncRenderLoop();
