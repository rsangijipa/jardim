import * as THREE from 'three';
import { mergeStaticTree } from './mergeStaticMeshes';
import type { BuildGardenDetail, LODModuleInstance } from '../types/garden';

interface ManagedEntry {
  spec: LODModuleInstance;
  anchor: THREE.Group;
  lowObj: THREE.Object3D;
  highObj: THREE.Object3D | null;
  highUpdate?: (dt: number, elapsed: number, windStrength: number) => void;
  state: 'low' | 'high';
  buildDetail?: BuildGardenDetail;
  detailUnavailable?: boolean;
  loadingDetail?: boolean;
  compilingDetail?: boolean;
}

export function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((node) => {
    if (node instanceof THREE.InstancedMesh) node.dispose();
    const mesh = node as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of list) materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export class LODStreamingManager {
  public readonly root = new THREE.Group();
  private entries: ManagedEntry[] = [];
  private prioritized: ManagedEntry | undefined;
  private nextUpgrade = 0;
  private activeHighIds = new Set<string>();
  public version = 0;

  constructor(
    private readonly onAttach?: (object: THREE.Object3D) => void,
    private readonly onPrepareRender?: (object: THREE.Object3D) => Promise<unknown>
  ) {}

  public register(spec: LODModuleInstance): void {
    const anchor = new THREE.Group();
    anchor.position.copy(spec.position);
    anchor.userData.componentId = spec.id;
    const lowObj = spec.buildLowRes();
    mergeStaticTree(lowObj, new Set());
    this.onAttach?.(lowObj);
    anchor.add(lowObj);
    this.root.add(anchor);

    this.entries.push({
      spec,
      anchor,
      lowObj,
      highObj: null,
      state: 'low',
    });
  }

  public getHighResIds(): ReadonlySet<string> {
    return this.activeHighIds;
  }

  public getStats(): { total: number; highRes: number; lowRes: number } {
    const highRes = this.activeHighIds.size;
    return {
      total: this.entries.length,
      highRes,
      lowRes: this.entries.length - highRes,
    };
  }

  public isHighRes(id: string): boolean {
    return this.activeHighIds.has(id);
  }

  public getPickableObjects(): THREE.Object3D[] {
    return this.entries.map((entry) => entry.highObj ?? entry.lowObj);
  }

  private requestDetail(entry: ManagedEntry): void {
    if (entry.buildDetail || entry.detailUnavailable || entry.loadingDetail) return;
    entry.loadingDetail = true;
    void entry.spec.loadHighRes().then((build) => {
      entry.buildDetail = build;
    }).catch((error: unknown) => {
      entry.detailUnavailable = true;
      console.warn('Falha ao carregar detalhe:', entry.spec.id, error);
    }).finally(() => {
      entry.loadingDetail = false;
      if (this.backgroundEntry === entry) this.backgroundEntry = undefined;
    });
  }

  private backgroundEntry: ManagedEntry | undefined;

  public prioritize(id: string | null): void {
    this.prioritized = this.entries.find((entry) => entry.spec.id === id);
    if (this.prioritized) this.requestDetail(this.prioritized);
  }

  public update(cameraPos: THREE.Vector3, dt: number, elapsed: number, windStrength: number): void {
    let nearest: ManagedEntry | undefined;
    let nearestDistance = Infinity;
    let preferred: ManagedEntry | undefined;

    for (const entry of this.entries) {
      const distance = cameraPos.distanceTo(entry.spec.position);
      if (entry.state === 'high' && distance > entry.spec.unloadRadius && entry.highObj) {
        entry.anchor.remove(entry.highObj);
        disposeObject3D(entry.highObj);
        entry.highObj = null;
        entry.highUpdate = undefined;
        entry.lowObj.visible = true;
        entry.state = 'low';
        this.activeHighIds.delete(entry.spec.id);
        this.version++;
      }
      if (entry.state === 'high') {
        entry.highUpdate?.(dt, elapsed, windStrength);
      } else if (!entry.detailUnavailable && !entry.compilingDetail && distance <= entry.spec.loadRadius) {
        if (entry === this.prioritized && entry.buildDetail) preferred = entry;
        if (distance < nearestDistance) {
          nearest = entry;
          nearestDistance = distance;
        }
      }
    }

    const target = preferred ?? nearest;
    if (!target || elapsed < this.nextUpgrade) return;

    if (!target.buildDetail) {
      if (this.backgroundEntry || target.loadingDetail) return;
      this.backgroundEntry = target;
      this.requestDetail(target);
      return;
    }

    // Build only while the camera is still nearby, with time between heavy upgrades.
    this.nextUpgrade = elapsed + 0.2;
    target.compilingDetail = true;
    try {
      const built = target.buildDetail();
      this.onAttach?.(built.object);
      const attachNow = () => {
        target.compilingDetail = false;
        target.highObj = built.object;
        target.highUpdate = built.update;
        target.anchor.add(built.object);
        target.lowObj.visible = false;
        target.state = 'high';
        this.activeHighIds.add(target.spec.id);
        this.version++;
      };
      if (this.onPrepareRender) {
        void this.onPrepareRender(built.object).then(attachNow, attachNow);
      } else {
        attachNow();
      }
    } catch (error) {
      target.compilingDetail = false;
      target.detailUnavailable = true;
      console.warn('Falha ao montar detalhe:', target.spec.id, error);
    }
  }
}
