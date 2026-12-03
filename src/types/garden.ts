import * as THREE from 'three';

export type GardenZone =
  | 'Água & Estufa'
  | 'Árvores & Cascas'
  | 'Arbustos & Flores'
  | 'Estudos Macro & Fungos';

export interface GardenComponentMeta {
  id: string;
  name: string;
  species: string;
  sourceFolder: string;
  zone: GardenZone;
  description: string;
  techNotes: string;
  entryUrl: string;
  position: THREE.Vector3;
  cameraOffset: THREE.Vector3;
  targetOffset: THREE.Vector3;
  pinHeight?: number;
  loadRadius?: number;
}

export interface UpdatableComponent {
  update: (dt: number, elapsed: number, windStrength: number) => void;
}

export interface LODModuleInstance {
  id: string;
  position: THREE.Vector3;
  loadRadius: number;
  unloadRadius: number;
  buildLowRes: () => THREE.Object3D;
  loadHighRes: () => Promise<BuildGardenDetail>;
}

export type BuildGardenDetail = () => {
  object: THREE.Object3D;
  update?: UpdatableComponent['update'];
};
