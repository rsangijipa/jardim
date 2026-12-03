import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { markAnimated } from './mergeStaticMeshes';

export interface SwayPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** Part transform in the batch's parent space (already includes its pivot offset). */
  matrix: THREE.Matrix4;
  /** Pivot point in parent space. The part rotates around this point. */
  origin: THREE.Vector3;
  /** Rotation axis in parent space (need not be unit length). */
  axis: THREE.Vector3;
  /** Per-part phase offset of the sine sway. */
  phase: number;
}

export interface SwayBatch {
  group: THREE.Group;
  uniforms: {
    uSwayTime: { value: number };
    uSwayWind: { value: number };
  };
}

const SWAY_HEADER = /* glsl */ `
attribute vec3 aSwayOrigin;
attribute vec3 aSwayAxis;
attribute float aSwayPhase;
uniform float uSwayTime;
uniform float uSwayWind;
uniform float uSwayFreq;
uniform float uSwayAmp;
vec3 swayRotate(vec3 v, vec3 k, float c, float s) {
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}
float swayAngle() {
  return sin(uSwayTime * uSwayFreq + aSwayPhase) * uSwayAmp * uSwayWind;
}
`;

/**
 * Builds one draw call per material for many small parts that sway.
 * Each part keeps its own pivot, axis and phase, so the motion matches
 * the per-object rotation.z sway it replaces, but runs on the GPU.
 */
export function createSwayBatch(
  name: string,
  parts: SwayPart[],
  freq: number,
  amp: number
): SwayBatch {
  const group = new THREE.Group();
  const uniforms = {
    uSwayTime: { value: 0 },
    uSwayWind: { value: 0 },
    uSwayFreq: { value: freq },
    uSwayAmp: { value: amp },
  };

  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const part of parts) {
    const g = part.geometry.clone();
    g.applyMatrix4(part.matrix);
    const n = g.attributes.position.count;
    const origin = new Float32Array(n * 3);
    const axis = new Float32Array(n * 3);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      origin[i * 3] = part.origin.x;
      origin[i * 3 + 1] = part.origin.y;
      origin[i * 3 + 2] = part.origin.z;
      axis[i * 3] = part.axis.x;
      axis[i * 3 + 1] = part.axis.y;
      axis[i * 3 + 2] = part.axis.z;
      phase[i] = part.phase;
    }
    g.setAttribute('aSwayOrigin', new THREE.BufferAttribute(origin, 3));
    g.setAttribute('aSwayAxis', new THREE.BufferAttribute(axis, 3));
    g.setAttribute('aSwayPhase', new THREE.BufferAttribute(phase, 1));
    const list = buckets.get(part.material) ?? [];
    list.push(g);
    buckets.set(part.material, list);
  }

  buckets.forEach((geos, material) => {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) throw new Error(`createSwayBatch(${name}): mergeGeometries failed`);

    patchSwayMaterial(material, uniforms, `sway-${name}`);
    const mesh = markAnimated(new THREE.Mesh(merged, material));
    mesh.castShadow = true;
    group.add(mesh);
  });

  return { group, uniforms };
}

function patchSwayMaterial(
  material: THREE.Material,
  uniforms: SwayBatch['uniforms'] & { uSwayFreq: { value: number }; uSwayAmp: { value: number } },
  key: string
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = uniforms.uSwayTime;
    shader.uniforms.uSwayWind = uniforms.uSwayWind;
    shader.uniforms.uSwayFreq = uniforms.uSwayFreq;
    shader.uniforms.uSwayAmp = uniforms.uSwayAmp;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${SWAY_HEADER}`)
      .replace(
        '#include <beginnormal_vertex>',
        `#include <beginnormal_vertex>
        {
          float swA = swayAngle();
          objectNormal = swayRotate(objectNormal, normalize(aSwayAxis), cos(swA), sin(swA));
        }`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          float swA = swayAngle();
          transformed = aSwayOrigin + swayRotate(transformed - aSwayOrigin, normalize(aSwayAxis), cos(swA), sin(swA));
        }`
      );
  };
  material.customProgramCacheKey = () => key;
}
