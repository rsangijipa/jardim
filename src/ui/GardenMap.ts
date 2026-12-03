import { GARDEN_PATH_POINTS } from '../scene/GardenBase';
import { POND_CENTER_X, POND_CENTER_Z, pondShoreRadius } from '../utils/noise';
import type { GardenComponentMeta, GardenZone } from '../types/garden';

const ZONE_COLORS: Record<GardenZone, string> = {
  'Água & Estufa': '#6bb7b0',
  'Árvores & Cascas': '#a38968',
  'Arbustos & Flores': '#d9869b',
  'Estudos Macro & Fungos': '#a9c779',
};

export class GardenMap {
  public readonly element: HTMLDivElement;
  private readonly playerMarker: SVGGElement;
  private readonly nodeButtons = new Map<string, SVGCircleElement>();
  private readonly visited = new Set<string>();
  private open = false;

  constructor(
    private readonly components: GardenComponentMeta[],
    private readonly onSelect: (meta: GardenComponentMeta) => void
  ) {
    this.element = document.createElement('div');
    this.element.className = 'hud-map-modal';
    this.element.hidden = true;
    this.element.setAttribute('role', 'dialog');
    this.element.setAttribute('aria-label', 'Mapa Botânico do Jardim');

    const card = document.createElement('div');
    card.className = 'hud-map-card';

    const header = document.createElement('div');
    header.className = 'hud-map-header';
    header.innerHTML = `<div><h3>Mapa Botânico</h3><span>Clique em qualquer espécie para navegar</span></div>`;
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'hud-btn';
    closeBtn.textContent = 'Fechar (M)';
    closeBtn.onclick = () => this.toggle(false);
    header.appendChild(closeBtn);

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '-17 -17 34 34');
    svg.classList.add('hud-map-svg');

    // Garden boundary
    const bg = document.createElementNS(svgNS, 'circle');
    bg.setAttribute('cx', '0');
    bg.setAttribute('cy', '0');
    bg.setAttribute('r', '16.5');
    bg.setAttribute('fill', '#162419');
    bg.setAttribute('stroke', 'rgba(185, 221, 158, 0.22)');
    bg.setAttribute('stroke-width', '0.18');
    svg.appendChild(bg);

    // Pond shape
    const pondPts: string[] = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const r = pondShoreRadius(a);
      pondPts.push(`${(POND_CENTER_X + Math.cos(a) * r).toFixed(2)},${(POND_CENTER_Z + Math.sin(a) * r).toFixed(2)}`);
    }
    const pondPoly = document.createElementNS(svgNS, 'polygon');
    pondPoly.setAttribute('points', pondPts.join(' '));
    pondPoly.setAttribute('fill', '#214d4a');
    pondPoly.setAttribute('stroke', '#5a948c');
    pondPoly.setAttribute('stroke-width', '0.15');
    svg.appendChild(pondPoly);

    // Stepping path
    const pathEl = document.createElementNS(svgNS, 'polyline');
    pathEl.setAttribute('points', GARDEN_PATH_POINTS.map((p) => `${p.x},${p.z}`).join(' '));
    pathEl.setAttribute('fill', 'none');
    pathEl.setAttribute('stroke', '#8c7a60');
    pathEl.setAttribute('stroke-width', '0.55');
    pathEl.setAttribute('stroke-linecap', 'round');
    pathEl.setAttribute('stroke-linejoin', 'round');
    pathEl.setAttribute('stroke-dasharray', '0.4 0.35');
    svg.appendChild(pathEl);

    // Study markers
    for (const comp of components) {
      const g = document.createElementNS(svgNS, 'g');
      g.classList.add('hud-map-node');
      g.style.cursor = 'pointer';

      const dot = document.createElementNS(svgNS, 'circle');
      dot.setAttribute('cx', comp.position.x.toFixed(2));
      dot.setAttribute('cy', comp.position.z.toFixed(2));
      dot.setAttribute('r', comp.id === 'estufa' || comp.id === 'lago' ? '0.68' : '0.48');
      dot.setAttribute('fill', ZONE_COLORS[comp.zone]);
      dot.setAttribute('stroke', '#eef4e9');
      dot.setAttribute('stroke-width', '0.12');

      const title = document.createElementNS(svgNS, 'title');
      title.textContent = `${comp.name} (${comp.species})`;
      g.append(dot, title);
      g.addEventListener('click', () => {
        this.toggle(false);
        this.onSelect(comp);
      });
      this.nodeButtons.set(comp.id, dot);
      svg.appendChild(g);
    }

    // Player marker
    this.playerMarker = document.createElementNS(svgNS, 'g');
    const arrow = document.createElementNS(svgNS, 'polygon');
    arrow.setAttribute('points', '0,-0.85 0.55,0.65 0,0.3 -0.55,0.65');
    arrow.setAttribute('fill', '#f5e29d');
    arrow.setAttribute('stroke', '#101912');
    arrow.setAttribute('stroke-width', '0.12');
    this.playerMarker.appendChild(arrow);
    svg.appendChild(this.playerMarker);

    const legend = document.createElement('div');
    legend.className = 'hud-map-legend';
    for (const [zone, color] of Object.entries(ZONE_COLORS)) {
      const item = document.createElement('span');
      item.innerHTML = `<i style="background:${color}"></i>${zone}`;
      legend.appendChild(item);
    }

    card.append(header, svg, legend);
    this.element.appendChild(card);

    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.toggle(false);
    });
  }

  public isOpen(): boolean {
    return this.open;
  }

  public toggle(force?: boolean): boolean {
    this.open = force ?? !this.open;
    this.element.hidden = !this.open;
    return this.open;
  }

  public markVisited(id: string): void {
    if (this.visited.has(id)) return;
    this.visited.add(id);
    const dot = this.nodeButtons.get(id);
    if (dot) {
      dot.setAttribute('stroke', '#f5e29d');
      dot.setAttribute('stroke-width', '0.24');
    }
  }

  public updatePlayer(x: number, z: number, yaw: number): void {
    const deg = THREE_RAD2DEG(-yaw);
    this.playerMarker.setAttribute('transform', `translate(${x.toFixed(2)} ${z.toFixed(2)}) rotate(${deg.toFixed(1)})`);
  }
}

function THREE_RAD2DEG(rad: number): number {
  return (rad * 180) / Math.PI;
}
