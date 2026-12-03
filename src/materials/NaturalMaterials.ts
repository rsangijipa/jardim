import * as THREE from 'three';
import { createBarkTextures, createStoneTexture } from '../utils/proceduralTextures';

/**
 * Shared PBR material library for architectural & natural garden elements.
 * Materials are cached by key so repeated structures share GPU shader programs.
 */
const cache = new Map<string, THREE.Material>();
const wetnessTargets = new Set<THREE.MeshStandardMaterial>();

function memo<T extends THREE.Material>(key: string, create: () => T, trackWetness = false): T {
  let mat = cache.get(key) as T | undefined;
  if (!mat) {
    mat = create();
    mat.userData.baseRoughness = (mat as unknown as THREE.MeshStandardMaterial).roughness ?? 0.8;
    cache.set(key, mat);
    if (trackWetness && mat instanceof THREE.MeshStandardMaterial) {
      wetnessTargets.add(mat);
    }
  }
  return mat;
}

/** Modulate roughness across tracked natural materials for rain / post-rain sheen. */
export function setNaturalWetness(wetness: number): void {
  const w = THREE.MathUtils.clamp(wetness, 0, 1);
  for (const mat of wetnessTargets) {
    const base = typeof mat.userData.baseRoughness === 'number' ? mat.userData.baseRoughness : 0.8;
    mat.roughness = THREE.MathUtils.lerp(base, Math.max(0.14, base * 0.36), w);
  }
}

export function getAgedWoodMaterial(tint = 0x5c4632, seed = 404): THREE.MeshStandardMaterial {
  return memo(`wood:${tint}:${seed}`, () => {
    const tex = createBarkTextures(256, `#${tint.toString(16).padStart(6, '0')}`, '#2d2117', 0.12, seed);
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.86,
      metalness: 0.02,
    });
  }, true);
}

export function getNaturalStoneMaterial(tint = 0x7c786e, seed = 601): THREE.MeshStandardMaterial {
  return memo(`stone:${tint}:${seed}`, () => {
    const tex = createStoneTexture(256, `#${tint.toString(16).padStart(6, '0')}`, seed);
    return new THREE.MeshStandardMaterial({
      map: tex.map,
      bumpMap: tex.bumpMap,
      bumpScale: 0.024,
      roughness: 0.88,
      metalness: 0.04,
    });
  }, true);
}

export function getOxidizedIronMaterial(tint = 0x26312a): THREE.MeshStandardMaterial {
  return memo(`iron:${tint}`, () => new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.5,
    metalness: 0.72,
  }), true);
}

export function getTerracottaMaterial(tint = 0xb96844): THREE.MeshStandardMaterial {
  return memo(`terracotta:${tint}`, () => new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.82,
    metalness: 0.02,
  }), true);
}

export function getConservatoryGlassMaterial(): THREE.MeshPhysicalMaterial {
  return memo('glass:conservatory', () => new THREE.MeshPhysicalMaterial({
    color: 0xdff0ea,
    transparent: true,
    opacity: 0.23,
    roughness: 0.14,
    metalness: 0.0,
    reflectivity: 0.92,
    clearcoat: 0.9,
    clearcoatRoughness: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  }));
}

export function getMossMaterial(tint = 0x456b2e): THREE.MeshStandardMaterial {
  return memo(`moss:${tint}`, () => new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.94,
    metalness: 0.0,
  }), true);
}

export function getWaxyFoliageMaterial(tint = 0x3b6931, doubleSide = true): THREE.MeshStandardMaterial {
  return memo(`foliage:waxy:${tint}:${doubleSide ? 1 : 0}`, () => new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.48,
    metalness: 0.02,
    side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  }), true);
}
