import * as THREE from 'three';
import { CSM } from 'three/examples/jsm/csm/CSM.js';
import { fbm2D, getTerrainHeight, mulberry32, POND_CENTER_X, POND_CENTER_Z, pondShoreRadius, smoothstep } from '../utils/noise';
import { createSoilTexture, createStoneTexture, makeCanvas } from '../utils/proceduralTextures';
import { getAgedWoodMaterial, getMossMaterial, getNaturalStoneMaterial, getWaxyFoliageMaterial, setNaturalWetness } from '../materials/NaturalMaterials';
import { mergeStaticMeshes } from '../engine/mergeStaticMeshes';
import type { TimeOfDay, WeatherState } from '../types/garden';

export type { TimeOfDay, WeatherState };

interface SkyPreset {
  sunElevation: number;
  sunAzimuth: number;
  topColor: number;
  midColor: number;
  botColor: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
}

const SKY_PRESETS: Record<TimeOfDay, SkyPreset> = {
  amanhecer: {
    sunElevation: 9,
    sunAzimuth: 74,
    topColor: 0x263f66,
    midColor: 0x8ea7c4,
    botColor: 0xf1cbb0,
    sunColor: 0xffc899,
    sunIntensity: 1.55,
    hemiSky: 0xb7c6de,
    hemiGround: 0x414a32,
    hemiIntensity: 0.82,
    fogColor: 0xdccac0,
    fogDensity: 0.0115,
    exposure: 1.04,
  },
  manha: {
    sunElevation: 26,
    sunAzimuth: 54,
    topColor: 0x3b6fa8,
    midColor: 0x9bc4df,
    botColor: 0xe6dec8,
    sunColor: 0xfff0d4,
    sunIntensity: 2.20,
    hemiSky: 0xc5def0,
    hemiGround: 0x566440,
    hemiIntensity: 0.98,
    fogColor: 0xd9e3dc,
    fogDensity: 0.0095,
    exposure: 1.08,
  },
  'meio-dia': {
    sunElevation: 56,
    sunAzimuth: 32,
    topColor: 0x265e9e,
    midColor: 0x7cb5de,
    botColor: 0xd9e8ee,
    sunColor: 0xfff9ed,
    sunIntensity: 2.65,
    hemiSky: 0xcbe3f5,
    hemiGround: 0x586b42,
    hemiIntensity: 1.02,
    fogColor: 0xcfe0e8,
    fogDensity: 0.0075,
    exposure: 1.04,
  },
  tarde: {
    sunElevation: 34,
    sunAzimuth: -38,
    topColor: 0x2e649c,
    midColor: 0x8eb8d6,
    botColor: 0xeadcc2,
    sunColor: 0xffe8c2,
    sunIntensity: 2.35,
    hemiSky: 0xc8ddf0,
    hemiGround: 0x555d3b,
    hemiIntensity: 0.94,
    fogColor: 0xddd9ce,
    fogDensity: 0.009,
    exposure: 1.06,
  },
  dourada: {
    sunElevation: 14,
    sunAzimuth: -62,
    topColor: 0x2f456e,
    midColor: 0xd6895e,
    botColor: 0xf7c588,
    sunColor: 0xffb86b,
    sunIntensity: 2.75,
    hemiSky: 0xebaf84,
    hemiGround: 0x4b422d,
    hemiIntensity: 0.82,
    fogColor: 0xe5b88f,
    fogDensity: 0.0115,
    exposure: 1.14,
  },
  crepusculo: {
    sunElevation: 6,
    sunAzimuth: -82,
    topColor: 0x16223d,
    midColor: 0x624d73,
    botColor: 0xc97b63,
    sunColor: 0xff8b62,
    sunIntensity: 1.65,
    hemiSky: 0x786f99,
    hemiGround: 0x2d3326,
    hemiIntensity: 0.72,
    fogColor: 0x7a6573,
    fogDensity: 0.0125,
    exposure: 1.08,
  },
  noite: {
    sunElevation: 28,
    sunAzimuth: -120,
    topColor: 0x070d1b,
    midColor: 0x13223a,
    botColor: 0x23364a,
    sunColor: 0x8aa8d6,
    sunIntensity: 0.55,
    hemiSky: 0x354b70,
    hemiGround: 0x151e16,
    hemiIntensity: 0.48,
    fogColor: 0x182534,
    fogDensity: 0.014,
    exposure: 0.96,
  },
};

// Path spline from entrance to greenhouse
export const GARDEN_PATH_POINTS = [
  new THREE.Vector3(0.0, 0, 14.5),
  new THREE.Vector3(0.4, 0, 10.2),
  new THREE.Vector3(1.2, 0, 5.5),
  new THREE.Vector3(1.8, 0, 1.0),
  new THREE.Vector3(2.8, 0, -2.5),
  new THREE.Vector3(5.2, 0, -4.6),
  new THREE.Vector3(7.2, 0, -5.8),
];

export function distanceToPath(x: number, z: number): number {
  let minD = 999;
  for (let i = 0; i < GARDEN_PATH_POINTS.length - 1; i++) {
    const a = GARDEN_PATH_POINTS[i];
    const b = GARDEN_PATH_POINTS[i + 1];
    const vx = b.x - a.x;
    const vz = b.z - a.z;
    const wx = x - a.x;
    const wz = z - a.z;
    const lenSq = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
    const px = a.x + vx * t;
    const pz = a.z + vz * t;
    minD = Math.min(minD, Math.hypot(x - px, z - pz));
  }
  return minD;
}

export class GardenBase {
  public readonly group = new THREE.Group();
  public terrainMesh!: THREE.Mesh;
  public readonly sunLight: THREE.DirectionalLight;
  public readonly hemiLight: THREE.HemisphereLight;
  public readonly sunDir = new THREE.Vector3(0.5, 0.7, 0.4).normalize();
  public readonly skyUniforms: Record<string, THREE.IUniform>;
  public grass: THREE.InstancedMesh | null = null;
  private groundcoverMesh: THREE.InstancedMesh | null = null;
  private grassCount = 0;
  private grassUniforms = { uTime: { value: 0 }, uWind: { value: 1.0 } };
  private terrainUniforms = { uTime: { value: 0 } };
  private lanternLights: THREE.PointLight[] = [];
  private lanternMats: THREE.MeshStandardMaterial[] = [];
  private sunbeams: THREE.Mesh[] = [];
  private sunbeamMat!: THREE.ShaderMaterial;
  private fog: THREE.FogExp2;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private pmrem: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private cascades?: CSM;
  private readonly shadowMaterials = new WeakSet<THREE.Material>();
  private readonly shadowDirection = new THREE.Vector3();

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, camera?: THREE.PerspectiveCamera) {
    this.scene = scene;
    this.renderer = renderer;
    this.pmrem = new THREE.PMREMGenerator(renderer);

    this.fog = new THREE.FogExp2(0xd9e3dc, 0.011);
    scene.fog = this.fog;

    // Sky dome
    this.skyUniforms = {
      uTopColor: { value: new THREE.Color(0x3b6fa8) },
      uMidColor: { value: new THREE.Color(0x9bc4df) },
      uBotColor: { value: new THREE.Color(0xe6dec8) },
      uSunDir: { value: this.sunDir.clone() },
      uSunColor: { value: new THREE.Color(0xfff0d4) },
      uTime: { value: 0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: this.skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTopColor;
        uniform vec3 uMidColor;
        uniform vec3 uBotColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uTime;
        varying vec3 vWorldPos;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p *= 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uBotColor, uMidColor, smoothstep(0.0, 0.24, h));
          col = mix(col, uTopColor, smoothstep(0.2, 0.85, h));

          float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
          col += uSunColor * pow(sunDot, 12.0) * 0.28;
          col += uSunColor * smoothstep(0.9985, 0.9997, sunDot) * 1.4;

          if (dir.y > 0.04) {
            vec2 uv = dir.xz / (dir.y + 0.18) * 1.35 + vec2(uTime * 0.008, uTime * 0.004);
            float c = fbm(uv);
            float cloudMask = smoothstep(0.52, 0.78, c) * smoothstep(0.04, 0.25, dir.y);
            vec3 cloudCol = mix(vec3(0.96), uSunColor * 1.05, pow(sunDot, 4.0) * 0.45);
            col = mix(col, cloudCol, cloudMask * 0.48);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), skyMat);
    skyDome.name = 'SkyDome';
    this.group.add(skyDome);

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0xbad6eb, 0x454f34, 0.78);
    this.group.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff0d4, 2.7);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 65;
    this.sunLight.shadow.camera.left = -20;
    this.sunLight.shadow.camera.right = 20;
    this.sunLight.shadow.camera.top = 20;
    this.sunLight.shadow.camera.bottom = -20;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    if (camera) {
      this.cascades = new CSM({
        camera, parent: scene, cascades: 2, maxFar: 48, mode: 'practical',
        shadowMapSize: 1024, shadowBias: -0.00015, lightFar: 95, lightMargin: 28,
      });
      this.cascades.fade = true;
      this.cascades.updateFrustums();
      for (const light of this.cascades.lights) light.shadow.normalBias = 0.022;
    } else {
      this.group.add(this.sunLight);
    }

    // Subtle sky-bounce fill light from opposite direction
    const bounceLight = new THREE.DirectionalLight(0xc2d9c8, 0.42);
    bounceLight.position.set(-18, 12, -14);
    this.group.add(bounceLight);

    this.buildTerrain();
    this.buildSteppingPath();
    this.buildMeadowGrass();
    this.buildGroundcover();
    this.buildPerimeterHedge();
    this.buildGardenBenchAndLanterns();
    this.buildEntrancePortal();
    this.buildTropicalPalmsAndFerns();
    this.buildSunbeams();

    this.bindShadows(this.group);
    this.setTimeOfDay('manha');
    scene.add(this.group);
  }

  private buildTerrain(): void {
    const size = 56;
    const segs = 112;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    const cBed = new THREE.Color(0x524836);
    const cSand = new THREE.Color(0x9b8966);
    const cGrass = new THREE.Color(0x66824b);
    const cLush = new THREE.Color(0x456339);
    const cMossFloor = new THREE.Color(0x436630);
    const cRockery = new THREE.Color(0x827968);
    const cPathBed = new THREE.Color(0x6e5e49);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const n = fbm2D(x * 0.28 + 3.1, z * 0.28 - 1.7, 3);
      tmp.copy(cGrass).lerp(cLush, smoothstep(0.35, 0.72, n));

      // Mossy woodland grove around (-7.5, -7.0)
      const groveT = 1 - smoothstep(2.5, 7.5, Math.hypot(x + 7.5, z + 7.0));
      tmp.lerp(cMossFloor, groveT * 0.75);

      // Dry rockery gravel around (-2.2, 9.0)
      const rockT = 1 - smoothstep(1.8, 3.6, Math.hypot(x + 2.2, z - 9.0));
      tmp.lerp(cRockery, rockT * 0.8);

      // Path soil edge
      const pDist = distanceToPath(x, z);
      const pathT = 1 - smoothstep(0.45, 1.05, pDist);
      tmp.lerp(cPathBed, pathT * 0.85);

      // Pond shoreline & bed
      const pondDist = Math.hypot(x - POND_CENTER_X, z - POND_CENTER_Z);
      const shoreR = pondShoreRadius(Math.atan2(z - POND_CENTER_Z, x - POND_CENTER_X));
      if (pondDist < shoreR + 1.0) {
        const bank = smoothstep(shoreR - 0.6, shoreR + 0.8, pondDist);
        const deep = smoothstep(-1.1, -0.05, y);
        const bedCol = cBed.clone().lerp(cSand, deep);
        tmp.copy(bedCol).lerp(tmp, bank);
      }

      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const soilTex = createSoilTexture(512, 42);
    soilTex.map.repeat.set(16, 16);
    soilTex.bumpMap.repeat.set(16, 16);

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: soilTex.map,
      bumpMap: soilTex.bumpMap,
      bumpScale: 0.024,
      roughness: 0.92,
      metalness: 0.02,
    });

    // Subtle animated underwater caustics below y = 0
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.terrainUniforms.uTime;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWorldPosTerrain;')
        .replace(
          '#include <worldpos_vertex>',
          '#include <worldpos_vertex>\nvWorldPosTerrain = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <map_fragment>', `
          vec3 grain = texture2D(map, vMapUv).rgb;
          diffuseColor.rgb *= 0.67 + dot(grain, vec3(0.299, 0.587, 0.114)) * 2.4;
        `)
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec3 vWorldPosTerrain;')
        .replace(
          '#include <dithering_fragment>',
          `
          float pondD = length(vWorldPosTerrain.xz - vec2(${POND_CENTER_X.toFixed(2)}, ${POND_CENTER_Z.toFixed(2)}));
          if (vWorldPosTerrain.y < 0.02 && pondD < 6.8) {
            float depthFade = smoothstep(-1.2, 0.0, vWorldPosTerrain.y) * (1.0 - smoothstep(-0.05, 0.02, vWorldPosTerrain.y));
            float c1 = sin(vWorldPosTerrain.x * 4.5 + uTime * 1.4) * cos(vWorldPosTerrain.z * 4.2 - uTime * 1.1);
            float c2 = sin((vWorldPosTerrain.x + vWorldPosTerrain.z) * 6.0 - uTime * 1.8);
            float caustic = smoothstep(0.35, 0.95, (c1 + c2) * 0.5 + 0.5);
            gl_FragColor.rgb += vec3(0.14, 0.22, 0.18) * caustic * depthFade * 0.45;
          }
          #include <dithering_fragment>
          `
        );
    };

    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    terrain.name = 'GardenTerrain';
    this.terrainMesh = terrain;
    this.group.add(terrain);
  }

  private buildSteppingPath(): void {
    const rng = mulberry32(77);
    const curve = new THREE.CatmullRomCurve3(GARDEN_PATH_POINTS);
    const stoneTex = createStoneTexture(256, '#8d8c83', 515);

    const geo = new THREE.CylinderGeometry(0.46, 0.52, 0.09, 7);
    // Slightly flatten & organicize vertices
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const rMod = 1 + 0.12 * Math.sin(ang * 3 + 0.7) + 0.08 * Math.cos(ang * 2);
      pos.setX(i, vx * rMod);
      pos.setZ(i, vz * rMod * 0.82);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.85,
      metalness: 0.04,
    });

    const count = 26;
    const stones = new THREE.InstancedMesh(geo, mat, count);
    stones.receiveShadow = true;
    stones.castShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const pt = curve.getPoint(t);
      const jitterX = (rng() - 0.5) * 0.28;
      const jitterZ = (rng() - 0.5) * 0.22;
      const x = pt.x + jitterX;
      const z = pt.z + jitterZ;
      const y = getTerrainHeight(x, z) + 0.025;
      dummy.position.set(x, y, z);
      dummy.rotation.set((rng() - 0.5) * 0.05, rng() * Math.PI * 2, (rng() - 0.5) * 0.05);
      const s = 0.82 + rng() * 0.42;
      dummy.scale.set(s, 0.85 + rng() * 0.3, s * (0.85 + rng() * 0.35));
      dummy.updateMatrix();
      stones.setMatrixAt(i, dummy.matrix);

      color.setHSL(0.11 + rng() * 0.03, 0.08 + rng() * 0.06, 0.55 + rng() * 0.18);
      stones.setColorAt(i, color);
    }
    stones.instanceMatrix.needsUpdate = true;
    if (stones.instanceColor) stones.instanceColor.needsUpdate = true;
    this.group.add(stones);
  }

  private buildMeadowGrass(): void {
    const rng = mulberry32(909);
    // Tapered curved grass blade geometry (3 segments saves 25% grass triangles)
    const bladeGeo = new THREE.PlaneGeometry(0.052, 0.28, 1, 3);
    bladeGeo.translate(0, 0.14, 0);
    const pos = bladeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y / 0.28;
      pos.setX(i, pos.getX(i) * (1 - t * 0.88));
      pos.setZ(i, t * t * 0.09);
    }
    bladeGeo.computeVertexNormals();
    const bladeColors = [];
    for (let i = 0; i < pos.count; i++) {
      const tip = pos.getY(i) / 0.28;
      const light = 0.52 + tip * 0.44;
      bladeColors.push(light * (0.94 + tip * 0.06), light, light * (0.82 + tip * 0.18));
    }
    bladeGeo.setAttribute('color', new THREE.Float32BufferAttribute(bladeColors, 3));


    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.92,
      vertexColors: true,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.grassUniforms.uTime;
      shader.uniforms.uWind = this.grassUniforms.uWind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
        .replace(
          '#include <begin_vertex>',
          `
          #include <begin_vertex>
          float hFactor = clamp(position.y / 0.28, 0.0, 1.0);
          vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          float sway = sin(uTime * 2.1 + instWorld.x * 0.7 + instWorld.z * 0.5) * 0.085 * uWind;
          float gust = cos(uTime * 1.1 + instWorld.x * 0.25) * 0.04 * uWind;
          transformed.x += (sway + gust) * hFactor * hFactor;
          transformed.z += sway * 0.45 * hFactor * hFactor;
          `
        );
    };

    const maxCount = 18000;
    const grass = new THREE.InstancedMesh(bladeGeo, mat, maxCount);
    grass.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    let placed = 0;
    let attempts = 0;

    while (placed < maxCount && attempts < maxCount * 4) {
      attempts++;
      const x = (rng() - 0.5) * 34;
      const z = (rng() - 0.5) * 34;
      const y = getTerrainHeight(x, z);

      // Skip pond interior/shoreline, path, greenhouse terrace, and rockery center
      const pondDist = Math.hypot(x - POND_CENTER_X, z - POND_CENTER_Z);
      const shoreR = pondShoreRadius(Math.atan2(z - POND_CENTER_Z, x - POND_CENTER_X));
      if (pondDist < shoreR + 0.35) continue;
      if (distanceToPath(x, z) < 0.78) continue;
      if (Math.hypot(x - 7.5, z + 6.5) < 4.2) continue;
      if (Math.hypot(x + 2.2, z - 9.0) < 2.0) continue;

      dummy.position.set(x, y - 0.02, z);
      dummy.rotation.set((rng() - 0.5) * 0.24, rng() * Math.PI * 2, (rng() - 0.5) * 0.24);
      const patch = (Math.sin(x * 0.9 + Math.cos(z * 0.53)) * Math.cos(z * 0.86) + 1) * 0.5;
      const s = (0.63 + rng() * 0.62) * (0.68 + patch * 0.50);
      dummy.scale.set(s * 1.25, s * (0.65 + rng() * 0.75), s);
      dummy.updateMatrix();
      grass.setMatrixAt(placed, dummy.matrix);

      col.setHSL(0.24 + (rng() - 0.5) * 0.08, 0.28 + rng() * 0.25, 0.26 + rng() * 0.13, THREE.SRGBColorSpace);
      grass.setColorAt(placed, col);
      placed++;
    }

    this.grass = grass;
    this.grassCount = placed;
    grass.count = placed;
    grass.instanceMatrix.needsUpdate = true;
    if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
    this.group.add(grass);
  }

  private buildGroundcover(): void {
    const rng = mulberry32(819);
    const leaves = new THREE.PlaneGeometry(0.16, 0.36, 2, 4);
    const blade = leaves.attributes.position;
    for (let i = 0; i < blade.count; i++) {
      const t = THREE.MathUtils.clamp(blade.getY(i) / 0.36 + 0.5, 0, 1);
      const x = blade.getX(i);
      blade.setXYZ(i, x * Math.sin(Math.PI * t) ** 0.65, t * 0.26 - t ** 3 * 0.14, -t * 0.32 + Math.abs(x) * 0.5);
    }
    leaves.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    const plants = new THREE.InstancedMesh(leaves, material, 720);
    plants.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const tint = new THREE.Color();
    let instance = 0;
    for (let sample = 0; sample < 450 && instance < 715; sample++) {
      const x = (rng() - 0.5) * 27, z = (rng() - 0.5) * 25;
      const pondX = x - POND_CENTER_X, pondZ = z - POND_CENTER_Z;
      const bank = Math.hypot(pondX, pondZ) - pondShoreRadius(Math.atan2(pondZ, pondX));
      const path = distanceToPath(x, z);
      if (bank < 0.65 || path < 1.0 || Math.hypot(x - 7.5, z + 6.5) < 3.8) continue;
      if (bank > 1.8 && path > 2.2 && fbm2D(x * 0.38, z * 0.38, 3) < 0.52) continue;
      const rotation = rng() * Math.PI * 2;
      const size = 0.64 + rng() * 0.57;
      const y = getTerrainHeight(x, z);
      for (let leaf = 0; leaf < 5; leaf++) {
        dummy.position.set(x, y + 0.022, z);
        dummy.rotation.set((rng() - 0.5) * 0.19, rotation + leaf * 1.256, (rng() - 0.5) * 0.23);
        dummy.scale.setScalar(size * (0.77 + rng() * 0.45));
        dummy.updateMatrix();
        plants.setMatrixAt(instance, dummy.matrix);
        tint.setHSL(0.23 + rng() * 0.09, 0.32 + rng() * 0.25, 0.21 + rng() * 0.19, THREE.SRGBColorSpace);
        plants.setColorAt(instance++, tint);
      }
    }
    plants.count = instance;
    this.groundcoverMesh = plants;
    this.group.add(plants);
  }

  private buildPerimeterHedge(): void {
    const rng = mulberry32(404);
    const crownGeo = new THREE.IcosahedronGeometry(1, 2);
    const pos = crownGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const n = 0.69 + 0.60 * fbm2D(vx * 2.8 + vy * 1.3, vz * 2.8, 3);
      pos.setXYZ(i, vx * n, vy * n * 0.86, vz * n);
    }
    const crownNormal = crownGeo.attributes.normal;
    const crownTint = [];
    const surfaceNormal = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      surfaceNormal.set(x, y / 0.74, z).normalize();
      crownNormal.setXYZ(i, surfaceNormal.x, surfaceNormal.y, surfaceNormal.z);
      const texture = fbm2D(x * 19 + y * 12, z * 19 - y * 11, 3);
      const light = 0.57 + 0.16 * surfaceNormal.y + 0.4 * texture;
      crownTint.push(light, light, light * 0.93);
    }
    crownGeo.setAttribute('color', new THREE.Float32BufferAttribute(crownTint, 3));

    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      vertexColors: true,
      metalness: 0.0,
    });
    // Agrupamentos de folhas: ruído 3D no espaço local da copa (sem UV), com deslocamento por instância.
    foliageMat.onBeforeCompile = (shader) => {
      shader.vertexShader = 'varying vec3 vCrownPos;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vCrownPos = position;
         #ifdef USE_INSTANCING
           vCrownPos += instanceMatrix[3].xyz * 0.73;
         #endif`
      );
      shader.fragmentShader = `varying vec3 vCrownPos;
        float crownHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float crownNoise(vec3 x) {
          vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(crownHash(i), crownHash(i + vec3(1,0,0)), f.x), mix(crownHash(i + vec3(0,1,0)), crownHash(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(crownHash(i + vec3(0,0,1)), crownHash(i + vec3(1,0,1)), f.x), mix(crownHash(i + vec3(0,1,1)), crownHash(i + vec3(1,1,1)), f.x), f.y), f.z);
        }
        ` + shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float clump = crownNoise(vCrownPos * 4.2) * 0.6 + crownNoise(vCrownPos * 11.0) * 0.4;
         diffuseColor.rgb *= 0.74 + 0.5 * clump;`
      );
    };
    foliageMat.customProgramCacheKey = () => 'garden-crown-clump';

    const count = 152;
    const crowns = new THREE.InstancedMesh(crownGeo, foliageMat, count * 4);
    crowns.castShadow = true;
    crowns.receiveShadow = true;

    // Cartões de folha com alpha em volta do núcleo: uma única InstancedMesh para todas as copas.
    const CARDS_PER_LOBE = 68;
    const leafGeo = new THREE.PlaneGeometry(1, 0.62);
    leafGeo.translate(0, 0.31, 0);
    const leafMat = new THREE.MeshStandardMaterial({
      map: createLeafCardTexture(),
      alphaTest: 0.5,
      side: THREE.DoubleSide,
      roughness: 0.82,
      metalness: 0.0,
    });
    const cards = new THREE.InstancedMesh(leafGeo, leafMat, count * 4 * CARDS_PER_LOBE);
    // Inner crown lobes and trunks cast canopy shadows; skipping alpha-tested leaf cards in shadow passes avoids 2x40k alpha discards/frame.
    cards.castShadow = false;
    cards.receiveShadow = true;
    const cardDummy = new THREE.Object3D();
    const cardColor = new THREE.Color();
    const radii = new THREE.Vector3();
    let cardIndex = 0;

    const trunkGeometry = new THREE.CylinderGeometry(0.58, 1, 1, 7);
    const bark = new THREE.MeshStandardMaterial({ color: 0x705746, roughness: 0.95 });
    const branches = new THREE.InstancedMesh(trunkGeometry, bark, count);
    branches.castShadow = true;
    branches.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const barkTint = new THREE.Color();
    const up = new THREE.Vector3(0, 1, 0);
    const axis = new THREE.Vector3();
    let branchIndex = 0;
    let crownIndex = 0;
    function wood(start: THREE.Vector3, end: THREE.Vector3, radius: number): void {
      axis.subVectors(end, start);
      dummy.position.copy(start).lerp(end, 0.5);
      dummy.scale.set(radius, axis.length(), radius);
      dummy.quaternion.setFromUnitVectors(up, axis.normalize());
      dummy.updateMatrix();
      branches.setMatrixAt(branchIndex, dummy.matrix);
      barkTint.setScalar(0.52 + rng() * 0.46);
      branches.setColorAt(branchIndex++, barkTint);
    }

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.10;
      const tree = i % 3 === 0;
      const distance = tree ? 18.5 + rng() * 10.5 : 16.2 + rng() * 6.8;
      const x = Math.cos(angle) * distance;
      const z = Math.sin(angle) * distance;
      const y = getTerrainHeight(x, z);
      const size = 0.85 + rng() * 1.05;
      const hue = 0.21 + rng() * 0.12;
      const height = tree ? 3.2 + size * (0.85 + rng() * 1.7) : 0.65 + size * 0.28;
      const base = new THREE.Vector3(x, y - 0.04, z);
      const crown = new THREE.Vector3(x + (rng() - 0.5) * size, y + height, z + (rng() - 0.5) * size);
      if (tree) wood(base, crown, size * 0.18);

      const lobes = tree ? 4 : 3;
      for (let lobe = 0; lobe < lobes; lobe++) {
        const turn = angle + lobe * (Math.PI * 2 / lobes) + rng() * 0.55;
        const spread = lobe === 0 ? 0 : size * (0.57 + rng() * 0.61);
        const offset = new THREE.Vector3(Math.cos(turn) * spread, (rng() - 0.45) * size, Math.sin(turn) * spread);
        const end = crown.clone().add(offset);
        const width = size * (lobe === 0 ? 1.04 : 0.58 + rng() * 0.27) * (tree ? 1.24 : 1.05);
        if (tree && lobe > 1) wood(base.clone().lerp(crown, 0.55 + rng() * 0.14), end, size * 0.077);
        dummy.position.copy(end);
        dummy.rotation.set((rng() - 0.5) * 0.25, turn, (rng() - 0.5) * 0.25);
        dummy.scale.set(width * (0.85 + rng() * 0.35), width * (tree ? 0.93 : 0.64), width * (0.78 + rng() * 0.29));
        // Radii for airy outer leaf cards, while inner core stays compact so no sphere silhouette shows.
        radii.copy(dummy.scale);
        dummy.scale.multiplyScalar(0.42);
        dummy.updateMatrix();
        crowns.setMatrixAt(crownIndex, dummy.matrix);
        color.setHSL(hue + (rng() - 0.5) * 0.035, 0.28 + rng() * 0.22, 0.18 + rng() * 0.12, THREE.SRGBColorSpace);
        crowns.setColorAt(crownIndex++, color);

        // Folhas espalhadas na casca do lobo (sem silhueta esférica visível).
        for (let k = 0; k < CARDS_PER_LOBE; k++) {
          const u = rng() * 2 - 1;
          const th = rng() * Math.PI * 2;
          const s = Math.sqrt(1 - u * u);
          const shell = 0.5 + rng() * 0.56;
          const local = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th)).multiplyScalar(shell);
          local.multiply(radii).applyEuler(dummy.rotation).add(dummy.position);
          const leafSize = width * (0.50 + rng() * 0.24);
          cardDummy.position.copy(local);
          cardDummy.rotation.set(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
          cardDummy.scale.setScalar(leafSize);
          cardDummy.updateMatrix();
          cards.setMatrixAt(cardIndex, cardDummy.matrix);
          cardColor.setHSL(hue + (rng() - 0.5) * 0.05, 0.36 + rng() * 0.26, 0.25 + rng() * 0.17, THREE.SRGBColorSpace);
          cards.setColorAt(cardIndex++, cardColor);
        }
      }
    }
    branches.count = branchIndex;
    crowns.count = crownIndex;
    cards.count = cardIndex;
    this.group.add(branches, crowns, cards);
  }

  private buildGardenBenchAndLanterns(): void {
    // Wooden bench overlooking the pond
    const bx = -1.8;
    const bz = -3.4;
    const by = getTerrainHeight(bx, bz);
    const bench = new THREE.Group();
    bench.position.set(bx, by, bz);
    bench.rotation.y = -0.55;

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6d4b30, roughness: 0.82 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b28, roughness: 0.5, metalness: 0.7 });

    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.06, 0.48), woodMat);
    seat.position.y = 0.44;
    seat.castShadow = true;
    seat.receiveShadow = true;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.38, 0.05), woodMat);
    back.position.set(0, 0.72, -0.22);
    back.rotation.x = -0.15;
    back.castShadow = true;
    bench.add(seat, back);

    for (const lx of [-0.62, 0.62]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.44), ironMat);
      leg.position.set(lx, 0.22, 0);
      leg.castShadow = true;
      bench.add(leg);
    }
    bench.name = 'GardenBench';
    mergeStaticMeshes(bench);
    this.group.add(bench);

    // 4 Warm Pathway Lanterns along the stepping-stone path
    const lanternGroup = new THREE.Group();
    lanternGroup.name = 'PathLanterns';
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: 0xffb347,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });
    this.lanternMats.push(bulbMat);
    const lanternCoords: [number, number][] = [
      [-0.75, 11.2],
      [2.15, 4.4],
      [2.95, -0.5],
      [5.4, -3.5],
    ];
    for (const [lx, lz] of lanternCoords) {
      const ly = getTerrainHeight(lx, lz);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.045, 0.56, 8), ironMat);
      post.position.set(lx, ly + 0.28, lz);
      post.castShadow = true;

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.08, 6), ironMat);
      cap.position.set(lx, ly + 0.68, lz);

      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 8), bulbMat);
      bulb.position.set(lx, ly + 0.59, lz);

      const ptLight = new THREE.PointLight(0xffb95c, 0.35, 5.5, 2.0);
      ptLight.position.set(lx, ly + 0.6, lz);
      this.lanternLights.push(ptLight);

      lanternGroup.add(post, bulb, cap, ptLight);
    }
    mergeStaticMeshes(lanternGroup);
    this.group.add(lanternGroup);
  }

  private buildEntrancePortal(): void {
    const ex = 0.0;
    const ez = 14.3;
    const ey = getTerrainHeight(ex, ez);
    const portal = new THREE.Group();
    portal.position.set(ex, ey, ez);

    const woodMat = getAgedWoodMaterial(0x5a422e, 412);
    const stoneMat = getNaturalStoneMaterial(0x7c786e, 611);
    const mossMat = getMossMaterial(0x42662c);

    for (const side of [-1, 1]) {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.42, 0.56), stoneMat);
      plinth.position.set(side * 1.45, 0.18, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;

      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.16), woodMat);
      post.position.set(side * 1.45, 1.38, 0);
      post.castShadow = true;
      post.receiveShadow = true;

      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), woodMat);
      brace.position.set(side * 1.22, 2.28, 0);
      brace.rotation.z = side * 0.72;
      brace.castShadow = true;

      const mossCap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 5), mossMat);
      mossCap.scale.set(1.3, 0.35, 1.1);
      mossCap.position.set(side * 1.45, 0.4, 0.18);
      portal.add(plinth, post, brace, mossCap);
    }

    // Timber crossbeam & subtle eaves
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.18, 0.22), woodMat);
    beam.position.set(0, 2.58, 0);
    beam.castShadow = true;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.08, 0.46), woodMat);
    ridge.position.set(0, 2.71, 0);
    ridge.castShadow = true;
    portal.add(beam, ridge);

    // Botanical plaque on the right stone pillar
    const [canvas, ctx] = makeCanvas(256, 128);
    ctx.fillStyle = '#243025';
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#9db386';
    ctx.lineWidth = 4;
    ctx.strokeRect(8, 8, 240, 112);
    ctx.fillStyle = '#edf3e6';
    ctx.font = '600 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('JARDIM BOTÂNICO', 128, 56);
    ctx.fillStyle = '#b9cf9e';
    ctx.font = 'italic 16px Georgia, serif';
    ctx.fillText('23 Estudos Naturais', 128, 88);
    const plaqueTex = new THREE.CanvasTexture(canvas);
    plaqueTex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.23, 0.03),
      new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.65 })
    );
    plaque.position.set(1.45, 1.15, -0.1);
    plaque.rotation.y = Math.PI;
    portal.add(plaque);
    portal.name = 'EntrancePortal';
    mergeStaticMeshes(portal);

    this.group.add(portal);
  }

  private buildTropicalPalmsAndFerns(): void {
    const rng = mulberry32(8842);
    const trunkMat = getAgedWoodMaterial(0x6b5a46, 519);
    const frondMat = new THREE.MeshStandardMaterial({
      map: createPalmFrondTexture(),
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      roughness: 0.62,
    });
    const frondGeo = new THREE.PlaneGeometry(0.95, 2.35, 2, 8);
    frondGeo.translate(0, 1.175, 0);
    frondGeo.rotateX(Math.PI / 2);
    const fPos = frondGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const z = fPos.getZ(i);
      const t = THREE.MathUtils.clamp(z / 2.35, 0, 1);
      const x = fPos.getX(i);
      const archY = Math.sin(t * Math.PI * 0.85) * 0.36 - t * t * 0.85;
      const droop = Math.abs(x) * 0.18;
      fPos.setY(i, archY - droop);
    }
    frondGeo.computeVertexNormals();

    // 5 tropical palms framing the conservatory, pond, and entrance (merged into 2 draw calls)
    const palmsGroup = new THREE.Group();
    palmsGroup.name = 'TropicalPalms';
    const palmSpots: [number, number, number, number][] = [
      [11.4, -3.2, 5.4, 0.14],
      [9.6, -9.8, 4.7, -0.11],
      [-5.2, 12.2, 4.4, 0.12],
      [5.8, 11.4, 4.8, -0.14],
      [-9.2, 7.6, 5.1, 0.1],
    ];
    for (const [px, pz, height, lean] of palmSpots) {
      const py = getTerrainHeight(px, pz);
      const palm = new THREE.Group();
      palm.position.set(px, py, pz);
      palm.rotation.y = rng() * Math.PI * 2;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(lean * height * 0.4, height * 0.45, 0),
        new THREE.Vector3(lean * height, height, lean * 0.3),
      ]);
      const trunkGeo = new THREE.TubeGeometry(curve, 10, 0.13, 7, false);
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.castShadow = true;
      trunk.receiveShadow = true;
      palm.add(trunk);

      const crownPos = curve.getPoint(1);
      for (let f = 0; f < 11; f++) {
        const ang = (f / 11) * Math.PI * 2 + rng() * 0.25;
        const frondGroup = new THREE.Group();
        frondGroup.position.copy(crownPos);
        frondGroup.rotation.y = ang;
        frondGroup.rotation.x = -0.18 + (f % 3) * 0.16;
        const blade = new THREE.Mesh(frondGeo, frondMat);
        blade.castShadow = true;
        frondGroup.add(blade);
        palm.add(frondGroup);
      }
      mergeStaticMeshes(palm);
      palmsGroup.add(palm);
    }
    for (const palm of [...palmsGroup.children]) {
      palm.updateMatrix();
      for (const piece of [...palm.children]) {
        if (piece instanceof THREE.Mesh) {
          piece.applyMatrix4(palm.matrix);
          palmsGroup.add(piece);
        }
      }
      palmsGroup.remove(palm);
    }
    mergeStaticMeshes(palmsGroup);
    this.group.add(palmsGroup);

    // Instanced woodland dry leaves & understory ferns
    const leafMat = getWaxyFoliageMaterial(0x7c5a34, true);
    const dryLeafGeo = new THREE.PlaneGeometry(0.14, 0.08);
    dryLeafGeo.rotateX(-Math.PI / 2);
    const dryLeaves = new THREE.InstancedMesh(dryLeafGeo, leafMat, 220);
    const dummy = new THREE.Object3D();
    const leafColor = new THREE.Color();
    let count = 0;
    for (let i = 0; i < 220; i++) {
      const a = rng() * Math.PI * 2;
      const r = 1.0 + rng() * 6.5;
      const lx = -7.2 + Math.cos(a) * r;
      const lz = -6.8 + Math.sin(a) * r;
      const ly = getTerrainHeight(lx, lz) + 0.015;
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set((rng() - 0.5) * 0.15, rng() * Math.PI * 2, (rng() - 0.5) * 0.15);
      dummy.scale.setScalar(0.7 + rng() * 0.9);
      dummy.updateMatrix();
      dryLeaves.setMatrixAt(count, dummy.matrix);
      leafColor.setHSL(0.08 + rng() * 0.06, 0.35 + rng() * 0.2, 0.24 + rng() * 0.14, THREE.SRGBColorSpace);
      dryLeaves.setColorAt(count++, leafColor);
    }
    dryLeaves.count = count;
    dryLeaves.receiveShadow = true;
    this.group.add(dryLeaves);

    // Instanced tropical understory ferns along path edges, conservatory, and pond bank
    const fernGeo = new THREE.ConeGeometry(0.18, 0.72, 4);
    fernGeo.translate(0, 0.36, 0);
    fernGeo.rotateX(Math.PI * 0.34);
    const fernMat = getWaxyFoliageMaterial(0xffffff, true);
    const fernCount = 26 * 7;
    const ferns = new THREE.InstancedMesh(fernGeo, fernMat, fernCount);
    let fIdx = 0;
    const fCol = new THREE.Color();
    for (let c = 0; c < 26; c++) {
      let fx = 0, fz = 0;
      for (let tries = 0; tries < 10; tries++) {
        const a = rng() * Math.PI * 2;
        const r = 3.2 + rng() * 11.5;
        fx = Math.cos(a) * r;
        fz = Math.sin(a) * r;
        const pDist = Math.hypot(fx - POND_CENTER_X, fz - POND_CENTER_Z);
        if (
          pDist > pondShoreRadius(Math.atan2(fz - POND_CENTER_Z, fx - POND_CENTER_X)) + 0.55 &&
          distanceToPath(fx, fz) > 0.72 &&
          Math.hypot(fx - 7.5, fz + 6.5) > 3.8
        ) {
          break;
        }
      }
      const fy = getTerrainHeight(fx, fz);
      const baseScale = 0.65 + rng() * 0.55;
      for (let frond = 0; frond < 7; frond++) {
        const ang = (frond / 7) * Math.PI * 2 + rng() * 0.3;
        dummy.position.set(fx, fy - 0.02, fz);
        dummy.rotation.set(0.15 + rng() * 0.25, ang, 0);
        dummy.scale.set(baseScale * 0.9, baseScale, baseScale * 0.24);
        dummy.updateMatrix();
        ferns.setMatrixAt(fIdx, dummy.matrix);
        fCol.setHSL(0.28 + (rng() - 0.5) * 0.04, 0.42 + rng() * 0.16, 0.26 + rng() * 0.1, THREE.SRGBColorSpace);
        ferns.setColorAt(fIdx++, fCol);
      }
    }
    ferns.count = fIdx;
    ferns.castShadow = true;
    ferns.receiveShadow = true;
    this.group.add(ferns);

    // Low rustic wooden fence along the back/west pond bank
    const fenceMat = getAgedWoodMaterial(0x69543e, 551);
    const fenceGroup = new THREE.Group();
    const fenceAngles = [2.65, 2.95, 3.25, 3.55, 3.85, 4.15];
    const fencePosts: THREE.Vector3[] = [];
    for (const a of fenceAngles) {
      const r = pondShoreRadius(a) + 0.65;
      const fx = POND_CENTER_X + Math.cos(a) * r;
      const fz = POND_CENTER_Z + Math.sin(a) * r;
      const fy = getTerrainHeight(fx, fz);
      const p = new THREE.Vector3(fx, fy, fz);
      fencePosts.push(p);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.56, 6), fenceMat);
      post.position.set(fx, fy + 0.25, fz);
      post.castShadow = true;
      fenceGroup.add(post);
    }
    for (let i = 0; i < fencePosts.length - 1; i++) {
      const a = fencePosts[i];
      const b = fencePosts[i + 1];
      const dist = a.distanceTo(b);
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, dist, 5), fenceMat);
      rail.position.copy(a).lerp(b, 0.5);
      rail.position.y += 0.42;
      rail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      rail.castShadow = true;
      fenceGroup.add(rail);
    }
    fenceGroup.name = 'PondFence';
    mergeStaticMeshes(fenceGroup);
    this.group.add(fenceGroup);

    // Purple pontederia (pickerelweed) flower spikes with stems & heart leaves along the pond shore
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0x6f57c9, roughness: 0.72 });
    const stemMat = getWaxyFoliageMaterial(0x3a6e2d, true);
    const spikeGeo = new THREE.ConeGeometry(0.028, 0.19, 6);
    const stemGeo = new THREE.CylinderGeometry(0.008, 0.012, 0.44, 5);
    const heartLeafGeo = new THREE.PlaneGeometry(0.14, 0.22);
    const spikes = new THREE.InstancedMesh(spikeGeo, spikeMat, 22);
    const pStems = new THREE.InstancedMesh(stemGeo, stemMat, 22);
    const pLeaves = new THREE.InstancedMesh(heartLeafGeo, stemMat, 22);
    let sIdx = 0;
    for (let i = 0; i < 22; i++) {
      const a = 0.25 + (i % 6) * 0.14 + Math.floor(i / 6) * 1.1;
      const r = pondShoreRadius(a) + 0.08 + (rng() - 0.5) * 0.22;
      const sx = POND_CENTER_X + Math.cos(a) * r;
      const sz = POND_CENTER_Z + Math.sin(a) * r;
      const baseY = Math.max(-0.08, getTerrainHeight(sx, sz));
      const hScale = 0.82 + rng() * 0.4;
      const tiltX = (rng() - 0.5) * 0.12;
      const tiltZ = (rng() - 0.5) * 0.12;

      dummy.position.set(sx, baseY + 0.2 * hScale, sz);
      dummy.rotation.set(tiltX, rng() * Math.PI, tiltZ);
      dummy.scale.setScalar(hScale);
      dummy.updateMatrix();
      pStems.setMatrixAt(sIdx, dummy.matrix);

      dummy.position.set(sx, baseY + 0.42 * hScale, sz);
      dummy.updateMatrix();
      spikes.setMatrixAt(sIdx, dummy.matrix);

      dummy.position.set(sx + (rng() - 0.5) * 0.08, baseY + 0.18 * hScale, sz + (rng() - 0.5) * 0.08);
      dummy.rotation.set(0.45, rng() * Math.PI * 2, 0.1);
      dummy.scale.setScalar(hScale);
      dummy.updateMatrix();
      pLeaves.setMatrixAt(sIdx++, dummy.matrix);
    }
    pStems.count = sIdx;
    pLeaves.count = sIdx;
    spikes.count = sIdx;
    this.group.add(pStems, pLeaves, spikes);
  }

  private buildSunbeams(): void {
    this.sunbeamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uColor: { value: new THREE.Color(0xfff0c8) },
        uIntensity: { value: 0.14 },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uIntensity;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float edge = sin(vUv.x * 3.14159265);
          float fade = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
          float shimmer = 0.85 + 0.15 * sin(uTime * 0.4 + vUv.x * 6.0);
          float alpha = edge * edge * fade * uIntensity * shimmer;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const geo = new THREE.PlaneGeometry(3.8, 12.5);
    const placements: [number, number, number, number][] = [
      [-6.5, 5.2, -5.0, 0.38],
      [-4.0, 5.5, -2.5, 0.42],
      [-7.8, 4.9, -1.0, 0.34],
    ];
    for (const [x, y, z, rz] of placements) {
      const m = new THREE.Mesh(geo, this.sunbeamMat);
      m.position.set(x, y, z);
      m.rotation.set(0.18, 0.52, -rz);
      this.sunbeams.push(m);
      this.group.add(m);
    }
  }

  public setTimeOfDay(presetKey: TimeOfDay, weather: WeatherState = 'limpo'): void {
    const p = SKY_PRESETS[presetKey];
    const phi = THREE.MathUtils.degToRad(90 - p.sunElevation);
    const theta = THREE.MathUtils.degToRad(p.sunAzimuth);

    const overcast = weather === 'nublado' ? 0.55 : weather === 'chuva' ? 0.72 : weather === 'pos-chuva' ? 0.25 : 0;
    const sunFactor = 1 - overcast * 0.65;
    const fogBoost = weather === 'chuva' ? 1.55 : weather === 'nublado' ? 1.25 : weather === 'pos-chuva' ? 1.15 : 1.0;

    this.sunDir.setFromSphericalCoords(1, phi, theta).normalize();
    this.sunLight.position.copy(this.sunDir).multiplyScalar(32);
    this.sunLight.color.setHex(p.sunColor).lerp(new THREE.Color(0xb8c4cc), overcast * 0.5);
    this.sunLight.intensity = p.sunIntensity * sunFactor;
    if (this.cascades) {
      this.cascades.lightDirection.copy(this.shadowDirection.copy(this.sunDir).negate());
      for (const light of this.cascades.lights) {
        light.color.copy(this.sunLight.color);
        light.intensity = this.sunLight.intensity;
      }
    }

    this.hemiLight.color.setHex(p.hemiSky).lerp(new THREE.Color(0x9aa8b2), overcast * 0.45);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity * (1 - overcast * 0.18);

    this.fog.color.setHex(p.fogColor).lerp(new THREE.Color(0x8e9ca3), overcast * 0.5);
    this.fog.density = p.fogDensity * fogBoost;

    this.skyUniforms.uTopColor.value.setHex(p.topColor).lerp(new THREE.Color(0x63717d), overcast * 0.65);
    this.skyUniforms.uMidColor.value.setHex(p.midColor).lerp(new THREE.Color(0x87949e), overcast * 0.65);
    this.skyUniforms.uBotColor.value.setHex(p.botColor).lerp(new THREE.Color(0xa1adb5), overcast * 0.6);
    this.skyUniforms.uSunColor.value.copy(this.sunLight.color);
    this.skyUniforms.uSunDir.value.copy(this.sunDir);

    this.renderer.toneMappingExposure = p.exposure * (1 - overcast * 0.08);
    setNaturalWetness(weather === 'chuva' ? 0.95 : weather === 'pos-chuva' ? 0.65 : 0);

    const isEvening = presetKey === 'dourada' || presetKey === 'crepusculo' || presetKey === 'noite' || presetKey === 'amanhecer';
    const lIntensity = presetKey === 'noite' ? 2.6 : presetKey === 'crepusculo' ? 1.85 : presetKey === 'dourada' || presetKey === 'amanhecer' ? 0.95 : 0.2;
    const eIntensity = presetKey === 'noite' ? 2.1 : isEvening ? 1.5 : 0.35;
    for (const l of this.lanternLights) l.intensity = lIntensity;
    for (const m of this.lanternMats) m.emissiveIntensity = eIntensity;

    if (this.sunbeamMat) {
      const showBeams = (presetKey === 'amanhecer' || presetKey === 'manha' || presetKey === 'tarde' || presetKey === 'dourada') &&
        (weather === 'limpo' || weather === 'pos-chuva');
      this.sunbeamMat.uniforms.uColor.value.copy(this.sunLight.color);
      this.sunbeamMat.uniforms.uIntensity.value = showBeams ? (presetKey === 'dourada' ? 0.16 : 0.11) : 0.0;
      for (const sb of this.sunbeams) sb.visible = showBeams;
    }

    this.rebuildEnvironment();
  }

  private rebuildEnvironment(): void {
    // Linear HDR panorama generated from the same horizon, sky and sun as the garden.
    const width = 192, height = 96;
    const pixels = new Float32Array(width * height * 4);
    const top = this.skyUniforms.uTopColor.value;
    const mid = this.skyUniforms.uMidColor.value;
    const horizon = this.skyUniforms.uBotColor.value;
    const sun = this.skyUniforms.uSunColor.value;
    const color = new THREE.Color();
    const upper = new THREE.Color();
    const ground = new THREE.Color(0x3d4932);
    const dir = new THREE.Vector3();
    for (let y = 0; y < height; y++) {
      const latitude = ((y + 0.5) / height - 0.5) * Math.PI;
      const h = Math.sin(latitude);
      const planar = Math.cos(latitude);
      upper.copy(mid).lerp(top, smoothstep(0.14, 0.88, h));
      for (let x = 0; x < width; x++) {
        const longitude = ((x + 0.5) / width - 0.5) * Math.PI * 2;
        dir.set(Math.cos(longitude) * planar, h, Math.sin(longitude) * planar);
        const disk = Math.max(0, dir.dot(this.sunDir));
        const luminous = (disk ** 500) * 11 + (disk ** 24) * 0.38;
        if (h < 0) color.copy(horizon).multiplyScalar(0.53).lerp(ground, smoothstep(0, 0.68, -h));
        else color.copy(horizon).lerp(upper, smoothstep(0, 0.37, h));
        const i = (y * width + x) * 4;
        pixels[i] = color.r + sun.r * luminous;
        pixels[i + 1] = color.g + sun.g * luminous;
        pixels[i + 2] = color.b + sun.b * luminous;
        pixels[i + 3] = 1;
      }
    }
    const panorama = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
    panorama.mapping = THREE.EquirectangularReflectionMapping;
    panorama.colorSpace = THREE.LinearSRGBColorSpace;
    panorama.needsUpdate = true;
    const next = this.pmrem.fromEquirectangular(panorama);
    panorama.dispose();
    this.envRT?.dispose();
    this.envRT = next;
    this.scene.environment = next.texture;
  }

  public bindShadows(object: THREE.Object3D): void {
    const cascades = this.cascades;
    if (!cascades) return;
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial ||
            material instanceof THREE.MeshLambertMaterial || material instanceof THREE.MeshPhongMaterial) ||
            this.shadowMaterials.has(material)) continue;
        this.shadowMaterials.add(material);
        const originalCompile = material.onBeforeCompile.bind(material);
        const originalKey = material.customProgramCacheKey();
        cascades.setupMaterial(material);
        const injectShadows = material.onBeforeCompile.bind(material);
        material.onBeforeCompile = (shader, renderer) => {
          originalCompile(shader, renderer);
          injectShadows(shader, renderer);
        };
        material.customProgramCacheKey = () => `${originalKey}:garden-cascades`;
        material.addEventListener('dispose', () => { cascades.shaders.delete(material); });
        material.needsUpdate = true;
      }
    });
  }

  public updateShadows(): void {
    this.cascades?.update();
  }

  public resizeShadows(): void {
    this.cascades?.updateFrustums();
  }

  public setShadowResolution(resolution: number): void {
    const shadows = this.cascades?.lights.map((light) => light.shadow) ?? [this.sunLight.shadow];
    const size = this.cascades ? Math.min(resolution, 1280) : resolution;
    for (const shadow of shadows) {
      if (shadow.mapSize.x === size) continue;
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.setScalar(size);
      shadow.needsUpdate = true;
    }
  }

  public setGrassDensity(fraction: number): void {
    if (this.grass) this.grass.count = Math.floor(this.grassCount * fraction);
  }

  public getReflectionExclusions(): THREE.Object3D[] {
    const list: THREE.Object3D[] = [];
    if (this.grass) list.push(this.grass);
    if (this.groundcoverMesh) list.push(this.groundcoverMesh);
    return list;
  }

  public update(elapsed: number, windStrength: number): void {
    this.skyUniforms.uTime.value = elapsed;
    this.grassUniforms.uTime.value = elapsed;
    this.grassUniforms.uWind.value = windStrength;
    this.terrainUniforms.uTime.value = elapsed;
    if (this.sunbeamMat) this.sunbeamMat.uniforms.uTime.value = elapsed;
  }
}

/** Textura de folha (alpha recortado): contorno ovado, nervura central e veias laterais. */
function createLeafCardTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(96, 64);
  ctx.clearRect(0, 0, 96, 64);
  ctx.beginPath();
  ctx.moveTo(4, 32);
  ctx.bezierCurveTo(26, 6, 66, 4, 92, 32);
  ctx.bezierCurveTo(66, 60, 26, 58, 4, 32);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,60,30,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(8, 32);
  ctx.lineTo(88, 32);
  ctx.stroke();
  ctx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const x = 8 + i * 13;
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 8, 18);
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 8, 46);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function createPalmFrondTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.clearRect(0, 0, 128, 256);
  // Central rachis stem
  ctx.strokeStyle = '#4e6f2d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(64, 254);
  ctx.lineTo(64, 10);
  ctx.stroke();
  // Pinnate leaflets radiating along both sides
  for (let i = 0; i < 26; i++) {
    const t = i / 25;
    const y = 244 - t * 224;
    const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 56 + 6;
    for (const side of [-1, 1]) {
      ctx.fillStyle = i % 2 === 0 ? '#3f732c' : '#4d8237';
      ctx.beginPath();
      ctx.moveTo(64, y);
      ctx.quadraticCurveTo(64 + side * span * 0.6, y - 14, 64 + side * span, y - 22);
      ctx.quadraticCurveTo(64 + side * span * 0.55, y - 6, 64, y - 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
