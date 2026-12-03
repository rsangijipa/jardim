import * as THREE from 'three';
import { mulberry32 } from '../utils/noise';
import type { WeatherState } from '../types/garden';

/**
 * GPU-driven rain particles that follow the camera horizontally during 'chuva'.
 */
export class WeatherSystem {
  public readonly group = new THREE.Group();
  private readonly rainLines: THREE.LineSegments;
  private readonly uniforms = {
    uTime: { value: 0 },
    uWind: { value: 1 },
    uOpacity: { value: 0 },
    uCenter: { value: new THREE.Vector3() },
  };
  private weather: WeatherState = 'limpo';

  constructor(maxDrops = 750) {
    const rng = mulberry32(4207);
    const positions = new Float32Array(maxDrops * 2 * 3);
    const seeds = new Float32Array(maxDrops * 2);

    for (let i = 0; i < maxDrops; i++) {
      const x = (rng() - 0.5) * 22;
      const y = rng() * 12;
      const z = (rng() - 0.5) * 22;
      const len = 0.24 + rng() * 0.16;
      const s = rng();

      const base = i * 6;
      positions[base] = x;
      positions[base + 1] = y;
      positions[base + 2] = z;
      positions[base + 3] = x + 0.03;
      positions[base + 4] = y + len;
      positions[base + 5] = z;

      seeds[i * 2] = s;
      seeds[i * 2 + 1] = s;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: this.uniforms,
      vertexShader: `
        attribute float aSeed;
        uniform float uTime;
        uniform float uWind;
        uniform vec3 uCenter;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float fall = mod(p.y - uTime * (9.5 + aSeed * 3.5), 12.0);
          p.y = max(0.05, fall);
          p.x = mod(p.x + uTime * 0.8 * uWind + 11.0, 22.0) - 11.0 + uCenter.x;
          p.z = mod(p.z + 11.0, 22.0) - 11.0 + uCenter.z;
          vAlpha = smoothstep(0.05, 1.2, p.y) * (1.0 - smoothstep(9.5, 12.0, p.y));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(0.78, 0.86, 0.92, uOpacity * vAlpha * 0.45);
        }
      `,
    });

    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    this.group.add(this.rainLines);
  }

  public setWeather(weather: WeatherState): void {
    this.weather = weather;
    this.rainLines.visible = weather === 'chuva';
    this.uniforms.uOpacity.value = weather === 'chuva' ? 1.0 : 0.0;
  }

  public setDensity(fraction: number): void {
    const total = this.rainLines.geometry.attributes.position.count;
    const activeVerts = Math.max(2, Math.floor((total / 2) * THREE.MathUtils.clamp(fraction, 0.25, 1)) * 2);
    this.rainLines.geometry.setDrawRange(0, activeVerts);
  }

  public update(elapsed: number, wind: number, cameraPos: THREE.Vector3): void {
    if (this.weather !== 'chuva') return;
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uWind.value = wind;
    this.uniforms.uCenter.value.set(cameraPos.x, 0, cameraPos.z);
  }
}
