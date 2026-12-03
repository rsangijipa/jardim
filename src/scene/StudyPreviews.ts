import * as THREE from 'three';
import type { GardenComponentMeta } from '../types/garden';

interface Plate {
  meta: GardenComponentMeta;
  sprite: THREE.Sprite;
  loaded: boolean;
  requested: boolean;
}

// Compact, cropped plates use a real frame from the study during the approach.
export class StudyPreviews {
  readonly root = new THREE.Group();
  private readonly plates: Plate[] = [];
  private readonly loader = new THREE.TextureLoader();
  private readonly mask = this.createMask();
  private last = -Infinity;

  constructor(catalog: GardenComponentMeta[]) {
    void fetch('/garden-preview-index.json').then((response) => response.ok ? response.json() : []).then((ids: string[]) => {
      for (const meta of catalog) {
        if (!ids.includes(meta.id) || meta.id === 'lago') continue;
        const material = new THREE.SpriteMaterial({
          alphaMap: this.mask, transparent: true, depthWrite: false, fog: true,
        });
        const sprite = new THREE.Sprite(material);
        const size = THREE.MathUtils.clamp((meta.pinHeight ?? 1) * 0.29, 0.59, 1.42);
        sprite.scale.set(size * 1.34, size, 1);
        sprite.position.copy(meta.position);
        sprite.position.y += (meta.pinHeight ?? 1) * 0.62 + 0.25;
        sprite.userData.componentId = meta.id;
        sprite.visible = false;
        this.root.add(sprite);
        this.plates.push({ meta, sprite, loaded: false, requested: false });
      }
    }).catch(() => {});
  }

  private createMask(): THREE.CanvasTexture {
    const image = document.createElement('canvas');
    image.width = image.height = 96;
    const context = image.getContext('2d')!;
    const gradient = context.createRadialGradient(48, 48, 21, 48, 48, 48);
    gradient.addColorStop(0, '#fff');
    gradient.addColorStop(0.63, '#f7f7f7');
    gradient.addColorStop(1, '#000');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 96, 96);
    return new THREE.CanvasTexture(image);
  }

  update(_camera: THREE.Camera, _elapsed: number, _approaching: boolean): void {
    // Keep 3D specimens unobstructed by flat photo billboards inside the garden.
    for (const plate of this.plates) {
      plate.sprite.visible = false;
    }
  }

  getPickable(): THREE.Sprite[] {
    return this.plates.filter(({ sprite }) => sprite.visible).map(({ sprite }) => sprite);
  }
}
