import * as THREE from 'three';
import { GardenMap } from './GardenMap';
import type { GardenComponentMeta, QualityProfile, TimeOfDay, WeatherState } from '../types/garden';

export interface HUDCallbacks {
  onSelectComponent: (meta: GardenComponentMeta) => void;
  onEnterComponent: (meta: GardenComponentMeta) => void;
  onResetOverview: () => void;
  onTimeChange: (preset: TimeOfDay) => void;
  onWeatherChange: (weather: WeatherState) => void;
  onWindChange: (wind: number) => void;
  onQualityChange: (profile: QualityProfile | 'auto') => void;
  onAudioToggle: (enabled: boolean) => void;
  onAudioVolume: (volume: number) => void;
  onToggleGuidedTour: () => boolean;
}

export class GardenHUD {
  private root: HTMLElement;
  private pinLayer: HTMLDivElement;
  private detailCard: HTMLDivElement;
  private pinElements = new Map<string, HTMLButtonElement>();
  private gpuStatsEl: HTMLSpanElement;
  private catalogDrawer: HTMLDivElement;
  private catalogBtn: HTMLButtonElement;
  private envDrawer: HTMLDivElement;
  private envBtn: HTMLButtonElement;
  private mapBtn: HTMLButtonElement;
  private tourBtn!: HTMLButtonElement;
  public readonly map: GardenMap;
  private readonly pinPosition = new THREE.Vector3();
  private showLabels = true;
  private zenMode = false;
  private catalogOpen = false;
  private envOpen = false;

  constructor(
    container: HTMLElement,
    private components: GardenComponentMeta[],
    private callbacks: HUDCallbacks
  ) {
    this.root = container;

    // Top bar
    const topbar = document.createElement('div');
    topbar.className = 'hud-topbar';

    const brand = document.createElement('div');
    brand.className = 'hud-brand';
    brand.innerHTML = `
      <h1>Jardim Botânico 3D</h1>
      <span id="gpu-telemetry">${components.length} estudos · streaming LOD</span>
    `;
    this.gpuStatsEl = brand.querySelector('#gpu-telemetry') as HTMLSpanElement;

    const controls = document.createElement('div');
    controls.className = 'hud-controls';

    const mapBtn = document.createElement('button');
    mapBtn.className = 'hud-btn';
    mapBtn.type = 'button';
    mapBtn.textContent = 'Mapa (M)';
    this.mapBtn = mapBtn;
    controls.appendChild(mapBtn);

    const catalogBtn = document.createElement('button');
    catalogBtn.className = 'hud-btn';
    catalogBtn.type = 'button';
    catalogBtn.textContent = `Estudos (${components.length})`;
    catalogBtn.setAttribute('aria-expanded', 'false');
    catalogBtn.onclick = (e) => {
      e.stopPropagation();
      this.toggleCatalog();
    };
    this.catalogBtn = catalogBtn;
    controls.appendChild(catalogBtn);

    const envBtn = document.createElement('button');
    envBtn.className = 'hud-btn';
    envBtn.type = 'button';
    envBtn.textContent = 'Ambiente';
    envBtn.setAttribute('aria-expanded', 'false');
    envBtn.onclick = (e) => {
      e.stopPropagation();
      this.toggleEnv();
    };
    this.envBtn = envBtn;
    controls.appendChild(envBtn);

    const labelsBtn = document.createElement('button');
    labelsBtn.className = 'hud-btn active';
    labelsBtn.type = 'button';
    labelsBtn.textContent = 'Rótulos';
    labelsBtn.onclick = () => {
      this.showLabels = !this.showLabels;
      labelsBtn.classList.toggle('active', this.showLabels);
      this.pinLayer.style.display = this.showLabels ? 'block' : 'none';
    };
    controls.appendChild(labelsBtn);

    const overviewBtn = document.createElement('button');
    overviewBtn.className = 'hud-btn';
    overviewBtn.type = 'button';
    overviewBtn.textContent = 'Visão Geral';
    overviewBtn.onclick = () => {
      this.clearSelection();
      callbacks.onResetOverview();
    };
    controls.appendChild(overviewBtn);

    const zenBtn = document.createElement('button');
    zenBtn.className = 'hud-btn';
    zenBtn.type = 'button';
    zenBtn.textContent = 'Zen (H)';
    zenBtn.onclick = () => this.toggleZen();
    controls.appendChild(zenBtn);

    topbar.append(brand, controls);
    this.root.appendChild(topbar);

    // Zen restore button
    const restoreBtn = document.createElement('button');
    restoreBtn.className = 'hud-btn zen-restore-btn';
    restoreBtn.type = 'button';
    restoreBtn.textContent = 'Mostrar Interface (H)';
    restoreBtn.onclick = () => this.toggleZen();
    this.root.appendChild(restoreBtn);

    // Right detail card
    this.detailCard = document.createElement('div');
    this.detailCard.className = 'hud-detail-card';
    this.showOverviewCard();
    this.root.appendChild(this.detailCard);

    // Contextual 3D pin layer (max 5 nearby pins shown)
    this.pinLayer = document.createElement('div');
    this.pinLayer.className = 'pin-layer';
    for (const comp of components) {
      const pin = document.createElement('button');
      pin.className = 'pin-label';
      pin.type = 'button';
      pin.textContent = comp.name;
      pin.title = `${comp.species} · Aproximar e abrir estudo`;
      pin.onclick = () => {
        this.select(comp, false);
        this.callbacks.onEnterComponent(comp);
      };
      this.pinElements.set(comp.id, pin);
      this.pinLayer.appendChild(pin);
    }
    this.root.appendChild(this.pinLayer);

    // Botanical Map Modal
    this.map = new GardenMap(components, (comp) => {
      this.mapBtn.classList.remove('active');
      this.select(comp, true);
    });
    this.root.appendChild(this.map.element);
    mapBtn.onclick = () => this.toggleMap();

    // Quick-jump catalog drawer grouped by zone
    this.catalogDrawer = this.buildCatalogDrawer(components);
    this.root.appendChild(this.catalogDrawer);

    // Environment & Settings drawer
    this.envDrawer = this.buildEnvDrawer();
    this.root.appendChild(this.envDrawer);

    document.addEventListener('pointerdown', (e) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (this.catalogOpen && !this.catalogDrawer.contains(target) && target !== this.catalogBtn) {
        this.toggleCatalog(false);
      }
      if (this.envOpen && !this.envDrawer.contains(target) && target !== this.envBtn) {
        this.toggleEnv(false);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.catalogOpen) this.toggleCatalog(false);
        if (this.envOpen) this.toggleEnv(false);
        if (this.map.isOpen()) this.toggleMap(false);
      }
    });
  }

  private buildCatalogDrawer(components: GardenComponentMeta[]): HTMLDivElement {
    const drawer = document.createElement('div');
    drawer.className = 'hud-catalog-drawer';
    drawer.hidden = true;
    const zones = new Map<string, GardenComponentMeta[]>();
    for (const comp of components) {
      const list = zones.get(comp.zone) ?? [];
      list.push(comp);
      zones.set(comp.zone, list);
    }
    for (const [zone, items] of zones) {
      const section = document.createElement('div');
      section.className = 'hud-catalog-zone';
      const title = document.createElement('div');
      title.className = 'hud-catalog-zone-title';
      title.textContent = zone;
      section.appendChild(title);
      for (const comp of items) {
        const itemBtn = document.createElement('button');
        itemBtn.type = 'button';
        itemBtn.className = 'hud-catalog-item';
        const nameSpan = document.createElement('span');
        nameSpan.textContent = comp.name;
        const speciesSpan = document.createElement('small');
        speciesSpan.textContent = comp.species;
        itemBtn.append(nameSpan, speciesSpan);
        itemBtn.onclick = () => {
          this.toggleCatalog(false);
          this.select(comp, true);
        };
        section.appendChild(itemBtn);
      }
      drawer.appendChild(section);
    }
    return drawer;
  }

  private buildEnvDrawer(): HTMLDivElement {
    const drawer = document.createElement('div');
    drawer.className = 'hud-env-drawer';
    drawer.hidden = true;

    const makeSection = (label: string) => {
      const sec = document.createElement('div');
      sec.className = 'hud-env-section';
      const h = document.createElement('div');
      h.className = 'hud-catalog-zone-title';
      h.textContent = label;
      const row = document.createElement('div');
      row.className = 'hud-env-pills';
      sec.append(h, row);
      drawer.appendChild(sec);
      return row;
    };

    // Time of Day
    const timeRow = makeSection('Horário do Dia');
    const times: { key: TimeOfDay; label: string }[] = [
      { key: 'amanhecer', label: 'Amanhecer' },
      { key: 'manha', label: 'Manhã' },
      { key: 'meio-dia', label: 'Meio-dia' },
      { key: 'tarde', label: 'Tarde' },
      { key: 'dourada', label: 'Dourada' },
      { key: 'crepusculo', label: 'Crepúsculo' },
      { key: 'noite', label: 'Noite' },
    ];
    const timeBtns: HTMLButtonElement[] = [];
    for (const t of times) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-btn${t.key === 'manha' ? ' active' : ''}`;
      btn.textContent = t.label;
      btn.onclick = () => {
        timeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onTimeChange(t.key);
      };
      timeBtns.push(btn);
      timeRow.appendChild(btn);
    }

    // Weather
    const weatherRow = makeSection('Clima');
    const weathers: { key: WeatherState; label: string }[] = [
      { key: 'limpo', label: 'Limpo' },
      { key: 'nublado', label: 'Nublado' },
      { key: 'chuva', label: 'Chuva leve' },
      { key: 'pos-chuva', label: 'Pós-chuva' },
    ];
    const weatherBtns: HTMLButtonElement[] = [];
    for (const w of weathers) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-btn${w.key === 'limpo' ? ' active' : ''}`;
      btn.textContent = w.label;
      btn.onclick = () => {
        weatherBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onWeatherChange(w.key);
      };
      weatherBtns.push(btn);
      weatherRow.appendChild(btn);
    }

    // Wind & Audio
    const sensRow = makeSection('Brisa & Som Ambiente');
    const windWrap = document.createElement('label');
    windWrap.className = 'hud-slider-wrap';
    windWrap.innerHTML = `<span>Brisa</span>`;
    const windSlider = document.createElement('input');
    windSlider.type = 'range';
    windSlider.min = '0';
    windSlider.max = '2.2';
    windSlider.step = '0.05';
    windSlider.value = '1.0';
    windSlider.oninput = () => this.callbacks.onWindChange(parseFloat(windSlider.value));
    windWrap.appendChild(windSlider);

    const audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.className = 'hud-btn';
    audioBtn.textContent = 'Som: Desligado';
    let audioOn = false;
    audioBtn.onclick = () => {
      audioOn = !audioOn;
      audioBtn.classList.toggle('active', audioOn);
      audioBtn.textContent = audioOn ? 'Som: Ligado' : 'Som: Desligado';
      this.callbacks.onAudioToggle(audioOn);
    };

    const volSlider = document.createElement('input');
    volSlider.type = 'range';
    volSlider.min = '0';
    volSlider.max = '1';
    volSlider.step = '0.05';
    volSlider.value = '0.45';
    volSlider.title = 'Volume ambiente';
    volSlider.oninput = () => this.callbacks.onAudioVolume(parseFloat(volSlider.value));

    sensRow.append(windWrap, audioBtn, volSlider);

    // Quality Profiles
    const qualRow = makeSection('Perfil Gráfico');
    const profiles: { key: QualityProfile | 'auto'; label: string }[] = [
      { key: 'auto', label: 'Automático' },
      { key: 'economico', label: 'Econômico' },
      { key: 'equilibrado', label: 'Equilibrado' },
      { key: 'alto', label: 'Alto' },
      { key: 'cinematografico', label: 'Cinematográfico' },
    ];
    const qualBtns: HTMLButtonElement[] = [];
    for (const q of profiles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `hud-btn${q.key === 'auto' ? ' active' : ''}`;
      btn.textContent = q.label;
      btn.onclick = () => {
        qualBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.callbacks.onQualityChange(q.key);
      };
      qualBtns.push(btn);
      qualRow.appendChild(btn);
    }

    // Guided Tour
    const tourRow = makeSection('Exploração');
    const tourBtn = document.createElement('button');
    tourBtn.type = 'button';
    tourBtn.className = 'hud-btn';
    tourBtn.textContent = `Iniciar Passeio Guiado (${this.components.length} pontos)`;
    tourBtn.onclick = () => {
      const active = this.callbacks.onToggleGuidedTour();
      tourBtn.classList.toggle('active', active);
      tourBtn.textContent = active ? 'Pausar Passeio Guiado' : `Iniciar Passeio Guiado (${this.components.length} pontos)`;
    };
    this.tourBtn = tourBtn;
    tourRow.appendChild(tourBtn);

    return drawer;
  }

  public syncGuidedTour(active: boolean): void {
    this.tourBtn.classList.toggle('active', active);
    this.tourBtn.textContent = active ? 'Pausar Passeio Guiado' : `Iniciar Passeio Guiado (${this.components.length} pontos)`;
  }

  public toggleMap(force?: boolean): void {
    const open = this.map.toggle(force);
    this.mapBtn.classList.toggle('active', open);
    if (open) {
      this.toggleCatalog(false);
      this.toggleEnv(false);
    }
  }

  public toggleCatalog(force?: boolean): void {
    this.catalogOpen = force ?? !this.catalogOpen;
    this.catalogDrawer.hidden = !this.catalogOpen;
    this.catalogBtn.classList.toggle('active', this.catalogOpen);
    this.catalogBtn.setAttribute('aria-expanded', String(this.catalogOpen));
    if (this.catalogOpen) {
      this.toggleEnv(false);
      this.toggleMap(false);
    }
  }

  public toggleEnv(force?: boolean): void {
    this.envOpen = force ?? !this.envOpen;
    this.envDrawer.hidden = !this.envOpen;
    this.envBtn.classList.toggle('active', this.envOpen);
    this.envBtn.setAttribute('aria-expanded', String(this.envOpen));
    if (this.envOpen) {
      this.toggleCatalog(false);
      this.toggleMap(false);
    }
  }

  public toggleZen(): void {
    this.zenMode = !this.zenMode;
    if (this.zenMode) {
      this.toggleCatalog(false);
      this.toggleEnv(false);
      this.toggleMap(false);
    }
    this.root.classList.toggle('zen', this.zenMode);
  }

  public markVisited(id: string): void {
    this.map.markVisited(id);
  }

  public select(comp: GardenComponentMeta, focus = true): void {
    this.detailCard.innerHTML = `
      <span class="hud-detail-badge">${comp.zone}</span>
      <h3>${comp.name}</h3>
      <div class="hud-detail-species">${comp.species}</div>
      <p class="hud-detail-desc">${comp.description}</p>
      <div class="hud-detail-tech"><strong>Estudo original (${comp.sourceFolder}):</strong> ${comp.techNotes}</div>
      <button class="hud-enter-btn" type="button">Entrar no Estudo Completo →</button>
    `;
    const enterBtn = this.detailCard.querySelector('.hud-enter-btn') as HTMLButtonElement;
    enterBtn.onclick = () => this.callbacks.onEnterComponent(comp);
    if (focus) this.callbacks.onSelectComponent(comp);
  }

  public clearSelection(): void {
    this.showOverviewCard();
  }

  private showOverviewCard(): void {
    this.detailCard.innerHTML = `
      <span class="hud-detail-badge">Cena Integrada</span>
      <h3>Jardim Botânico Realista</h3>
      <div class="hud-detail-species">Escala 1:1 (1 unidade = 1 metro)</div>
      <p class="hud-detail-desc">Caminhe com WASD, setas, roda do mouse (scroll) ou clique duplo no chão. Arraste (botão esquerdo para olhar, direito para mover) ou pressione F. E abre um estudo próximo.</p>
      <div class="hud-detail-tech">${this.components.length} estudos interativos, das carpas do lago à casa na árvore.</div>
    `;
  }

  public updatePins(camera: THREE.PerspectiveCamera, width: number, height: number): void {
    if (!this.showLabels || this.zenMode) return;
    const v = this.pinPosition;
    const candidates: { pin: HTMLButtonElement; x: number; y: number; dist: number }[] = [];

    for (const comp of this.components) {
      const pin = this.pinElements.get(comp.id)!;
      pin.style.display = 'none';
      const dist = camera.position.distanceTo(comp.position);
      if (dist > 13.5) continue;

      v.copy(comp.position);
      v.y += comp.pinHeight ?? 1.0;
      v.project(camera);
      if (v.z > 1 || v.z < -1) continue;

      const x = (v.x * 0.5 + 0.5) * width;
      const y = (-v.y * 0.5 + 0.5) * height;
      const overDetailCard = x > width - 455 && y > height - 275;
      if (x < 24 || x > width - 24 || y < 80 || y > height - 20 || overDetailCard) continue;

      candidates.push({ pin, x, y, dist });
    }

    candidates.sort((a, b) => a.dist - b.dist);
    const placed: { x: number; y: number }[] = [];
    for (const item of candidates) {
      if (placed.length >= 5) break;
      let py = item.y;
      for (const prev of placed) {
        if (Math.abs(item.x - prev.x) < 155 && Math.abs(py - prev.y) < 30) {
          py = prev.y - 32;
        }
      }
      if (py < 80) continue;
      placed.push({ x: item.x, y: py });
      item.pin.style.display = 'block';
      item.pin.style.left = `${item.x.toFixed(1)}px`;
      item.pin.style.top = `${py.toFixed(1)}px`;
      item.pin.style.opacity = String(THREE.MathUtils.clamp(1.25 - item.dist / 13.5, 0.35, 1));
    }
  }

  public updateTelemetry(
    highIds: ReadonlySet<string>,
    total: number,
    calls: number,
    geometries: number,
    textures: number
  ): void {
    this.gpuStatsEl.textContent = `${highIds.size}/${total} LODs ativos · ${calls} calls · ${geometries} geos · ${textures} tex`;
  }
}
