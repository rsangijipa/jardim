import * as THREE from 'three';
import { getTerrainHeight, mulberry32, POND_CENTER_X, POND_CENTER_Z } from '../utils/noise';
import { createSoftGlowTexture } from '../utils/proceduralTextures';
import type { TimeOfDay, WeatherState } from '../types/garden';

interface Flier {
  group: THREE.Group;
  leftWing: THREE.Mesh;
  rightWing: THREE.Mesh;
  origin: THREE.Vector3;
  radius: number;
  speed: number;
  phase: number;
  bobAmp: number;
  flapFreq: number;
}

/**
 * Lightweight ambient wildlife: butterflies in the flowerbeds, dragonflies over the pond,
 * and GPU-animated fireflies at dusk/night.
 */
export class AmbientLife {
  public readonly group = new THREE.Group();
  private readonly fliers: Flier[] = [];
  private readonly fireflies: THREE.Points;
  private readonly fireflyUniforms = { uTime: { value: 0 }, uIntensity: { value: 0 } };
  private density = 1.0;

  constructor() {
    const rng = mulberry32(9901);

    // Butterflies around flowerbeds
    const wingGeo = new THREE.PlaneGeometry(0.055, 0.042);
    wingGeo.translate(0.027, 0, 0);
    const butterflyColors = [0xf2b949, 0xe87b4a, 0x95c8eb, 0xf2e4c9];
    const butterflySpots: [number, number][] = [
      [5.2, 3.8], [3.8, 6.0], [1.4, 7.6], [7.6, 5.2], [9.5, 2.2], [-0.4, 8.2],
    ];
    for (let i = 0; i < butterflySpots.length; i++) {
      const [bx, bz] = butterflySpots[i];
      const by = getTerrainHeight(bx, bz) + 0.85;
      const mat = new THREE.MeshStandardMaterial({
        color: butterflyColors[i % butterflyColors.length],
        roughness: 0.65,
        side: THREE.DoubleSide,
      });
      const g = new THREE.Group();
      const lw = new THREE.Mesh(wingGeo, mat);
      const rw = new THREE.Mesh(wingGeo, mat);
      rw.scale.x = -1;
      g.add(lw, rw);
      this.group.add(g);
      this.fliers.push({
        group: g,
        leftWing: lw,
        rightWing: rw,
        origin: new THREE.Vector3(bx, by, bz),
        radius: 0.8 + rng() * 0.9,
        speed: 0.65 + rng() * 0.45,
        phase: rng() * Math.PI * 2,
        bobAmp: 0.18,
        flapFreq: 11 + rng() * 4,
      });
    }

    // Dragonflies over the pond
    const dfWingGeo = new THREE.PlaneGeometry(0.075, 0.016);
    dfWingGeo.translate(0.037, 0, 0);
    const dfMat = new THREE.MeshStandardMaterial({
      color: 0x8ad4cf,
      transparent: true,
      opacity: 0.72,
      roughness: 0.3,
      side: THREE.DoubleSide,
    });
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2b6e75, roughness: 0.4, metalness: 0.3 });
    const bodyGeo = new THREE.CylinderGeometry(0.005, 0.003, 0.075, 5);
    bodyGeo.rotateX(Math.PI / 2);

    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      const body = new THREE.Mesh(bodyGeo, bodyMat);
      const lw = new THREE.Mesh(dfWingGeo, dfMat);
      const rw = new THREE.Mesh(dfWingGeo, dfMat);
      rw.scale.x = -1;
      g.add(body, lw, rw);
      this.group.add(g);
      this.fliers.push({
        group: g,
        leftWing: lw,
        rightWing: rw,
        origin: new THREE.Vector3(POND_CENTER_X + (rng() - 0.5) * 2.5, 0.36 + rng() * 0.35, POND_CENTER_Z + (rng() - 0.5) * 2.5),
        radius: 1.5 + rng() * 1.4,
        speed: 1.15 + rng() * 0.6,
        phase: rng() * Math.PI * 2,
        bobAmp: 0.09,
        flapFreq: 24,
      });
    }

    // Night fireflies (GPU animated)
    const count = 75;
    const pos = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rng() - 0.5) * 24;
      pos[i * 3 + 1] = 0.45 + rng() * 2.4;
      pos[i * 3 + 2] = (rng() - 0.5) * 24;
      phase[i] = rng() * Math.PI * 2;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    ffGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const ffMat = new THREE.PointsMaterial({
      size: 0.14,
      map: createSoftGlowTexture(64),
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: 0xd8ff78,
    });
    ffMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.fireflyUniforms.uTime;
      shader.uniforms.uIntensity = this.fireflyUniforms.uIntensity;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aPhase;\nuniform float uTime;\nuniform float uIntensity;\nvarying float vPulse;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.x += sin(uTime * 0.7 + aPhase) * 0.55;\ntransformed.y += sin(uTime * 1.1 + aPhase * 1.7) * 0.28;\ntransformed.z += cos(uTime * 0.6 + aPhase * 1.3) * 0.55;\nvPulse = (0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * 2.2 + aPhase * 3.1), 2.0)) * uIntensity;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying float vPulse;`)
        .replace('gl_FragColor = vec4( outgoingLight, diffuseColor.a );', 'gl_FragColor = vec4( outgoingLight, diffuseColor.a * vPulse );');
    };
    ffMat.customProgramCacheKey = () => 'garden-fireflies';
    this.fireflies = new THREE.Points(ffGeo, ffMat);
    this.fireflies.visible = false;
    this.group.add(this.fireflies);
  }

  public setAtmosphere(time: TimeOfDay, weather: WeatherState): void {
    const night = time === 'crepusculo' || time === 'noite';
    const rain = weather === 'chuva';
    this.fireflyUniforms.uIntensity.value = night && !rain ? (time === 'noite' ? 1.0 : 0.55) : 0.0;
    this.fireflies.visible = this.fireflyUniforms.uIntensity.value > 0.01;
    const hideDayFliers = time === 'noite' || rain;
    const maxVisible = Math.max(2, Math.round(this.fliers.length * this.density));
    this.fliers.forEach((f, idx) => {
      f.group.visible = !hideDayFliers && idx < maxVisible;
    });
  }

  public setDensity(fraction: number): void {
    this.density = THREE.MathUtils.clamp(fraction, 0.25, 1);
  }

  public update(elapsed: number): void {
    this.fireflyUniforms.uTime.value = elapsed;
    for (const f of this.fliers) {
      if (!f.group.visible) continue;
      const t = elapsed * f.speed + f.phase;
      const nx = f.origin.x + Math.cos(t) * f.radius + Math.sin(t * 2.1) * 0.22;
      const nz = f.origin.z + Math.sin(t * 0.85) * f.radius;
      const ny = f.origin.y + Math.sin(t * 2.4) * f.bobAmp;
      const dx = nx - f.group.position.x;
      const dz = nz - f.group.position.z;
      if (dx * dx + dz * dz > 1e-6) {
        f.group.rotation.y = Math.atan2(dx, dz);
      }
      f.group.position.set(nx, ny, nz);
      const flap = Math.sin(elapsed * f.flapFreq + f.phase) * 0.85;
      f.leftWing.rotation.z = flap;
      f.rightWing.rotation.z = -flap;
    }
  }
}
