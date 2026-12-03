import * as THREE from 'three';
import type { GardenComponentMeta } from '../types/garden';
import type { TimeOfDay } from '../scene/GardenBase';

export interface HUDCallbacks {
  onSelectComponent: (meta: GardenComponentMeta) => void;
  onEnterComponent: (meta: GardenComponentMeta) => void;
  onResetOverview: () => void;
  onTimeChange: (preset: TimeOfDay) => void;
  onWindChange: (wind: number) => void;
}

export class GardenHUD {
  private root: HTMLElement;
  private pinLayer: HTMLDivElement;
  private detailCard: HTMLDivElement;
  private pinElements = new Map<string, HTMLButtonElement>();
  private gpuStatsEl: HTMLSpanElement;
  private readonly pinPosition = new THREE.Vector3();
  private showLabels = true;
  private zenMode = false;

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
      <span id="gpu-telemetry">${components.length} módulos LOD · GPU streaming</span>
    `;
    this.gpuStatsEl = brand.querySelector('#gpu-telemetry') as HTMLSpanElement;

    const controls = document.createElement('div');
    controls.className = 'hud-controls';

    const times: { key: TimeOfDay; label: string }[] = [
      { key: 'manha', label: 'Manhã' },
      { key: 'meio-dia', label: 'Meio-dia' },
      { key: 'dourada', label: 'Dourada' },
      { key: 'crepusculo', label: 'Crepúsculo' },
    ];
    const timeBtns: HTMLButtonElement[] = [];
    for (const t of times) {
      const btn = document.createElement('button');
      btn.className = `hud-btn${t.key === 'manha' ? ' active' : ''}`;
      btn.textContent = t.label;
      btn.onclick = () => {
        timeBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        callbacks.onTimeChange(t.key);
      };
      timeBtns.push(btn);
      controls.appendChild(btn);
    }

    const windWrap = document.createElement('label');
    windWrap.className = 'hud-slider-wrap';
    windWrap.innerHTML = `<span>Brisa</span>`;
    const windSlider = document.createElement('input');
    windSlider.type = 'range';
    windSlider.min = '0';
    windSlider.max = '2.2';
    windSlider.step = '0.05';
    windSlider.value = '1.0';
    windSlider.oninput = () => callbacks.onWindChange(parseFloat(windSlider.value));
    windWrap.appendChild(windSlider);
    controls.appendChild(windWrap);

    const labelsBtn = document.createElement('button');
    labelsBtn.className = 'hud-btn active';
    labelsBtn.textContent = 'Rótulos';
    labelsBtn.onclick = () => {
      this.showLabels = !this.showLabels;
      labelsBtn.classList.toggle('active', this.showLabels);
      this.pinLayer.style.display = this.showLabels ? 'block' : 'none';
    };
    controls.appendChild(labelsBtn);

    const overviewBtn = document.createElement('button');
    overviewBtn.className = 'hud-btn';
    overviewBtn.textContent = 'Visão Geral';
    overviewBtn.onclick = () => {
      this.clearSelection();
      callbacks.onResetOverview();
    };
    controls.appendChild(overviewBtn);

    const zenBtn = document.createElement('button');
    zenBtn.className = 'hud-btn';
    zenBtn.textContent = 'Zen (H)';
    zenBtn.onclick = () => this.toggleZen();
    controls.appendChild(zenBtn);

    topbar.append(brand, controls);
    this.root.appendChild(topbar);

    // Zen restore button
    const restoreBtn = document.createElement('button');
    restoreBtn.className = 'hud-btn zen-restore-btn';
    restoreBtn.textContent = 'Mostrar Interface (H)';
    restoreBtn.onclick = () => this.toggleZen();
    this.root.appendChild(restoreBtn);

    // Right detail card
    this.detailCard = document.createElement('div');
    this.detailCard.className = 'hud-detail-card';
    this.showOverviewCard();
    this.root.appendChild(this.detailCard);

    // 3D pin layer — clicking any element's name loads it automatically
    this.pinLayer = document.createElement('div');
    this.pinLayer.className = 'pin-layer';
    for (const comp of components) {
      const pin = document.createElement('button');
      pin.className = 'pin-label';
      pin.textContent = comp.name;
      pin.title = 'Aproximar e abrir o estudo';
      pin.onclick = () => {
        this.select(comp, false);
        this.callbacks.onEnterComponent(comp);
      };
      this.pinElements.set(comp.id, pin);
      this.pinLayer.appendChild(pin);
    }
    this.root.appendChild(this.pinLayer);
  }

  public toggleZen(): void {
    this.zenMode = !this.zenMode;
    this.root.classList.toggle('zen', this.zenMode);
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
      <p class="hud-detail-desc">Caminhe com WASD ou as setas. Arraste para olhar ou pressione F para usar o mouse livremente. Aproxime-se e pressione E para abrir um estudo.</p>
      <div class="hud-detail-tech">21 estudos interativos, das carpas do lago aos detalhes de uma folha.</div>
    `;
  }

  public updatePins(camera: THREE.PerspectiveCamera, width: number, height: number): void {
    if (!this.showLabels || this.zenMode) return;
    const v = this.pinPosition;
    for (const comp of this.components) {
      const pin = this.pinElements.get(comp.id)!;
      v.copy(comp.position);
      v.y += comp.pinHeight ?? 1.0;
      v.project(camera);

      if (v.z > 1 || v.z < -1) {
        pin.style.display = 'none';
        continue;
      }
      const x = (v.x * 0.5 + 0.5) * width;
      const y = (-v.y * 0.5 + 0.5) * height;
      const overDetailCard = x > width - 380 && y > height - 250;
      if (x < 24 || x > width - 24 || y < 80 || y > height - 20 || overDetailCard) {
        pin.style.display = 'none';
        continue;
      }
      pin.style.display = 'block';
      pin.style.left = `${x.toFixed(1)}px`;
      pin.style.top = `${y.toFixed(1)}px`;
    }
  }

  public updateTelemetry(
    highIds: ReadonlySet<string>,
    total: number,
    calls: number,
    geometries: number,
    textures: number
  ): void {
    this.gpuStatsEl.textContent = `GPU Alta Res: ${highIds.size}/${total} · Calls: ${calls} · Geo: ${geometries} · Tex: ${textures}`;
  }
}
