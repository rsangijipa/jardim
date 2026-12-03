import * as THREE from 'three';
import { getTerrainHeight, ORIGINAL_LAKE_SCALE, POND_CENTER_X, POND_CENTER_Z } from '../utils/noise';
import type { GardenComponentMeta, QualityProfile, TimeOfDay, WeatherState } from '../types/garden';

export type PortalPhase = 'approaching' | 'waiting' | 'visible' | 'failed';

export interface StudyFrame {
  meta: GardenComponentMeta;
  element: HTMLIFrameElement;
  url: string;
  ready: boolean;
  started: number;
  readyAt?: number;
  expires: number;
}

export interface PortalHandoffStats {
  id: string;
  warm: boolean;
  readyMs: number;
  openMs: number;
}

export interface LifecycleCallbacks {
  onPhaseChange: () => void;
  onShowLoader: (visible: boolean, title?: string, status?: string, progress?: number, isPortal?: boolean) => void;
  onRetryButton: (visible: boolean, handler?: () => void) => void;
  onEnterRequested: (meta: GardenComponentMeta, switching: boolean, wasWarm: boolean) => void;
  onExitRequested: (returnPos: THREE.Vector3, returnTarget: THREE.Vector3, trigger: HTMLElement | null) => void;
  getReturnPose: () => { position: THREE.Vector3; target: THREE.Vector3 };
  getEnvironment: () => { timeOfDay: TimeOfDay; weather: WeatherState; windStrength: number; quality: QualityProfile };
  frameCamera: (meta: GardenComponentMeta) => { position: THREE.Vector3; target: THREE.Vector3 };
}

const TIME_TO_STUDY_PARAM: Record<TimeOfDay, string> = {
  amanhecer: 'crepusculo',
  manha: 'manha',
  'meio-dia': 'meio-dia',
  tarde: 'meio-dia',
  dourada: 'dourada',
  crepusculo: 'crepusculo',
  noite: 'crepusculo',
};

const TIME_TO_LAKE_LIGHT: Record<TimeOfDay, string> = {
  amanhecer: 'dawn',
  manha: 'garden',
  'meio-dia': 'day',
  tarde: 'day',
  dourada: 'sunset',
  crepusculo: 'dawn',
  noite: 'dawn',
};

export class StudyLifecycleManager {
  public activePortal: GardenComponentMeta | null = null;
  public phase: PortalPhase | null = null;
  public displayed: StudyFrame | null = null;
  public staged: StudyFrame | null = null;
  public lastHandoff: PortalHandoffStats = { id: '', warm: false, readyMs: 0, openMs: 0 };

  private readonly reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly lowMemoryMobile: boolean;
  private readonly returnPosition = new THREE.Vector3();
  private readonly returnTarget = new THREE.Vector3();
  private portalTrigger: HTMLElement | null = null;
  private requestedAt = 0;
  private wasWarm = false;
  private retireTimer = 0;

  constructor(
    private readonly overlay: HTMLElement,
    private readonly route: GardenComponentMeta[],
    private readonly callbacks: LifecycleCallbacks
  ) {
    const devMem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    this.lowMemoryMobile = matchMedia('(pointer: coarse)').matches && (devMem !== undefined && devMem <= 4);

    window.addEventListener('message', (event) => this.handleMessage(event));
  }

  public canSpeculativelyPreload(): boolean {
    return !this.lowMemoryMobile;
  }

  public neighbor(meta: GardenComponentMeta, offset: -1 | 1): GardenComponentMeta {
    const i = this.route.indexOf(meta);
    return this.route[(i + offset + this.route.length) % this.route.length];
  }

  public buildStudyUrl(meta: GardenComponentMeta): string {
    const { timeOfDay, weather, windStrength, quality } = this.callbacks.getEnvironment();
    const url = new URL(meta.entryUrl, location.href);
    url.searchParams.set('gardenTime', TIME_TO_STUDY_PARAM[timeOfDay]);
    url.searchParams.set('gardenWeather', weather);
    url.searchParams.set('gardenWind', windStrength.toFixed(2));
    url.searchParams.set('gardenQuality', quality);
    url.searchParams.set('gardenWarm', '1');
    if (meta.id === 'lago') {
      const { position, target } = this.callbacks.frameCamera(meta);
      const relative = (v: THREE.Vector3) =>
        [v.x - POND_CENTER_X, v.y, v.z - POND_CENTER_Z].map((value) => value * ORIGINAL_LAKE_SCALE);
      url.searchParams.set('gardenView', [...relative(position), ...relative(target)].map((v) => v.toFixed(3)).join(','));
      url.searchParams.set('gardenLight', TIME_TO_LAKE_LIGHT[timeOfDay]);
    }
    return url.href;
  }

  private removeFrame(slot: StudyFrame | null): void {
    if (!slot) return;
    clearTimeout(slot.expires);
    try {
      slot.element.contentWindow?.postMessage({ type: 'jardim:portal-dispose' }, location.origin);
    } catch {
      // Ignore cross-frame teardown errors if already detached
    }
    slot.element.src = 'about:blank';
    slot.element.remove();
  }

  public clearStaged(keepIfMeta?: GardenComponentMeta | null): void {
    if (!this.staged) return;
    if (keepIfMeta && this.staged.meta.id === keepIfMeta.id) return;
    this.removeFrame(this.staged);
    this.staged = null;
  }

  public stage(meta: GardenComponentMeta): StudyFrame {
    const url = this.buildStudyUrl(meta);
    if (this.staged?.url === url) return this.staged;
    this.removeFrame(this.staged);

    const frame = document.createElement('iframe');
    frame.className = 'garden-study-frame';
    frame.title = meta.name;
    frame.allow = 'autoplay; fullscreen';
    frame.inert = true;
    frame.src = url;

    const slot: StudyFrame = {
      meta,
      element: frame,
      url,
      ready: false,
      started: performance.now(),
      expires: 0,
    };
    this.staged = slot;
    this.overlay.append(frame);

    slot.expires = window.setTimeout(() => {
      if (this.staged !== slot || slot.ready) return;
      this.removeFrame(slot);
      this.staged = null;
      if (this.activePortal?.id !== meta.id) return;
      this.phase = this.displayed ? 'visible' : 'failed';
      if (this.displayed) this.activePortal = this.displayed.meta;
      this.callbacks.onShowLoader(true, meta.name, 'O estudo não respondeu. Tente abrir novamente.', 0, true);
      this.callbacks.onRetryButton(true, () => this.enter(meta));
      this.callbacks.onPhaseChange();
    }, 25000);

    return slot;
  }

  public enter(meta: GardenComponentMeta): void {
    if (this.phase === 'visible' && this.activePortal?.id === meta.id) return;
    const switching = this.displayed !== null;
    if (!this.activePortal) {
      this.portalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const pose = this.callbacks.getReturnPose();
      this.returnPosition.copy(pose.position);
      this.returnTarget.copy(pose.target);
    }

    clearTimeout(this.retireTimer);
    this.retireTimer = 0;
    for (const frame of this.overlay.querySelectorAll('iframe')) {
      if (frame !== this.displayed?.element && frame !== this.staged?.element) {
        frame.remove();
      }
    }

    this.activePortal = meta;
    this.phase = switching ? 'waiting' : 'approaching';
    this.requestedAt = performance.now();

    const incoming = this.stage(meta);
    this.wasWarm = incoming.ready;

    this.callbacks.onRetryButton(false, () => this.activePortal && this.enter(this.activePortal));
    this.callbacks.onEnterRequested(meta, switching, this.wasWarm);

    if (switching) {
      if (incoming.ready) this.reveal();
      else this.callbacks.onShowLoader(true, meta.name, 'Abrindo o estudo…', 45, true);
    }
    this.callbacks.onPhaseChange();
  }

  public completeApproach(): void {
    if (!this.activePortal || this.phase !== 'approaching') return;
    this.phase = 'waiting';
    if (this.staged?.ready) this.reveal();
    else this.callbacks.onShowLoader(true, this.activePortal.name, 'Abrindo o estudo…', 45, true);
    this.callbacks.onPhaseChange();
  }

  private reveal(): void {
    if (!this.staged?.ready || this.phase !== 'waiting' || this.activePortal?.id !== this.staged.meta.id) return;
    const next = this.staged;
    const previous = this.displayed;
    this.staged = null;
    this.displayed = next;
    this.phase = 'visible';

    next.element.id = 'portal-iframe';
    next.element.inert = false;
    next.element.classList.add('ready');

    const meta = next.meta;
    const env = this.callbacks.getEnvironment();
    next.element.contentWindow?.postMessage({
      type: 'jardim:portal-activate',
      previous: this.neighbor(meta, -1).name,
      next: this.neighbor(meta, 1).name,
      environment: {
        timeOfDay: TIME_TO_STUDY_PARAM[env.timeOfDay],
        weather: env.weather,
        windStrength: env.windStrength,
      },
      quality: env.quality,
    }, location.origin);

    this.lastHandoff = {
      id: meta.id,
      warm: this.wasWarm,
      readyMs: Math.round((next.readyAt ?? performance.now()) - next.started),
      openMs: Math.round(performance.now() - this.requestedAt),
    };
    this.callbacks.onShowLoader(false);
    this.callbacks.onPhaseChange();

    if (previous) {
      previous.element.inert = true;
      previous.element.removeAttribute('id');
      previous.element.contentWindow?.postMessage({ type: 'jardim:portal-park' }, location.origin);
    }

    this.retireTimer = window.setTimeout(() => {
      this.removeFrame(previous);
      this.retireTimer = 0;
      if (this.displayed === next && this.phase === 'visible' && this.canSpeculativelyPreload()) {
        this.stage(this.neighbor(meta, 1));
      }
    }, this.reduceMotion.matches ? 0 : 310);
  }

  public exit(): void {
    if (!this.activePortal) return;
    const outgoing = this.displayed;
    this.activePortal = null;
    this.phase = null;
    this.displayed = null;
    this.removeFrame(this.staged);
    this.staged = null;
    clearTimeout(this.retireTimer);
    this.retireTimer = 0;

    for (const frame of this.overlay.querySelectorAll('iframe')) {
      if (frame !== outgoing?.element) frame.remove();
    }

    if (outgoing) {
      outgoing.element.inert = true;
      outgoing.element.removeAttribute('id');
      outgoing.element.classList.remove('ready');
      outgoing.element.contentWindow?.postMessage({ type: 'jardim:portal-park' }, location.origin);
      window.setTimeout(() => this.removeFrame(outgoing), this.reduceMotion.matches ? 0 : 310);
    }

    const trigger = this.portalTrigger;
    this.portalTrigger = null;
    this.callbacks.onRetryButton(false);
    this.callbacks.onExitRequested(this.returnPosition, this.returnTarget, trigger);
    this.callbacks.onPhaseChange();
  }

  public broadcastEnvironment(): void {
    const env = this.callbacks.getEnvironment();
    const payload = {
      type: 'jardim:environment-update',
      timeOfDay: TIME_TO_STUDY_PARAM[env.timeOfDay],
      weather: env.weather,
      windStrength: env.windStrength,
    };
    this.displayed?.element.contentWindow?.postMessage(payload, location.origin);
  }

  public broadcastQuality(quality: QualityProfile): void {
    this.displayed?.element.contentWindow?.postMessage({
      type: 'jardim:quality-update',
      quality,
    }, location.origin);
  }

  public getLiveFrameCount(): number {
    return this.overlay.querySelectorAll('iframe').length;
  }

  private handleMessage(event: MessageEvent): void {
    if (event.origin !== location.origin) return;
    const message = event.data;
    if (!message || typeof message.type !== 'string') return;

    if (this.staged && event.source === this.staged.element.contentWindow) {
      if (message.type === 'jardim:portal-ready') {
        clearTimeout(this.staged.expires);
        this.staged.ready = true;
        this.staged.readyAt = performance.now();
        this.reveal();
        return;
      }
      if (message.type === 'jardim:portal-error') {
        const failedMeta = this.staged.meta;
        this.removeFrame(this.staged);
        this.staged = null;
        if (this.activePortal?.id === failedMeta.id) {
          this.phase = this.displayed ? 'visible' : 'failed';
          this.callbacks.onShowLoader(true, failedMeta.name, 'Erro ao inicializar o estudo.', 0, true);
          this.callbacks.onRetryButton(true, () => this.enter(failedMeta));
          this.callbacks.onPhaseChange();
        }
        return;
      }
    }

    if (!this.displayed || event.source !== this.displayed.element.contentWindow) return;
    if (message.type === 'jardim:portal-exit') this.exit();
    if (message.type === 'jardim:portal-goto' && this.phase === 'visible') {
      if (message.direction === 'previous') this.enter(this.neighbor(this.displayed.meta, -1));
      if (message.direction === 'next') this.enter(this.neighbor(this.displayed.meta, 1));
    }
  }
}

export function clampCameraAboveTerrain(pos: THREE.Vector3, clearance = 0.14): void {
  pos.y = Math.max(pos.y, getTerrainHeight(pos.x, pos.z) + clearance);
}
