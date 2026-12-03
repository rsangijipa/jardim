import * as THREE from 'three';
import { mergeStaticTree } from '../engine/mergeStaticMeshes';
import { getTerrainHeight, mulberry32, POND_CENTER_X, POND_CENTER_Z, pondShoreGLSL, pondShoreRadius } from '../utils/noise';
import { createStoneTexture } from '../utils/proceduralTextures';
import type { UpdatableComponent } from '../types/garden';

interface FishAgent {
  group: THREE.Group;
  tail: THREE.Object3D;
  body: THREE.Group;
  fins: [THREE.Mesh, THREE.Mesh];
  centerAngle: number;
  radius: number;
  speed: number;
  depth: number;
  phase: number;
}

interface LakeFishModel {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  tailPivot: THREE.Group;
  leftFin: THREE.Mesh;
  rightFin: THREE.Mesh;
}

const lakeFishThree = {
  BufferGeometry: THREE.BufferGeometry,
  CanvasTexture: THREE.CanvasTexture,
  CatmullRomCurve3: THREE.CatmullRomCurve3,
  Color: THREE.Color,
  DoubleSide: THREE.DoubleSide,
  Float32BufferAttribute: THREE.Float32BufferAttribute,
  Group: THREE.Group,
  Line: THREE.Line,
  LineBasicMaterial: THREE.LineBasicMaterial,
  Mesh: THREE.Mesh,
  MeshBasicMaterial: THREE.MeshBasicMaterial,
  MeshPhysicalMaterial: THREE.MeshPhysicalMaterial,
  MeshStandardMaterial: THREE.MeshStandardMaterial,
  RepeatWrapping: THREE.RepeatWrapping,
  RingGeometry: THREE.RingGeometry,
  SphereGeometry: THREE.SphereGeometry,
  SRGBColorSpace: THREE.SRGBColorSpace,
  Vector3: THREE.Vector3,
  MathUtils: { smoothstep: THREE.MathUtils.smoothstep },
};

declare global {
  interface Window {
    createLakeFishModels: (
      three: typeof lakeFishThree, renderer: THREE.WebGLRenderer
    ) => { buildFishMesh: (species: string) => LakeFishModel };
  }
}

export class WaterPond implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private waterMesh: THREE.Mesh;
  private waterUniforms: Record<string, THREE.IUniform>;
  private reflectionRT: THREE.WebGLRenderTarget;
  private reflectionForward = new THREE.Vector3();
  private reflectionTarget = new THREE.Vector3();
  private reflectionCam = new THREE.PerspectiveCamera();
  private fish: FishAgent[] = [];
  private reedUniforms = { uTime: { value: 0 }, uWind: { value: 1 } };

  constructor(private sunDir: THREE.Vector3, renderer: THREE.WebGLRenderer) {
    this.reflectionRT = new THREE.WebGLRenderTarget(512, 512, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
    });

    this.waterUniforms = {
      uTime: { value: 0 },
      uWind: { value: 1.0 },
      uSunDir: { value: sunDir.clone() },
      uReflectionMap: { value: this.reflectionRT.texture },
      uTextureMatrix: { value: new THREE.Matrix4() },
      uDeepColor: { value: new THREE.Color(0x0c3439) },
      uShallowColor: { value: new THREE.Color(0x28675c) },
    };

    const waterGeo = new THREE.PlaneGeometry(15.5, 15.5, 40, 40);
    waterGeo.rotateX(-Math.PI / 2);

    const waterMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.waterUniforms,
      vertexShader: `
        uniform float uTime;
        uniform float uWind;
        varying vec3 vWorldPos;
        varying vec4 vReflCoord;
        varying vec3 vNormal;
        uniform mat4 uTextureMatrix;

        void main() {
          vec3 p = position;
          float wx = p.x + ${POND_CENTER_X.toFixed(2)};
          float wz = p.z + ${POND_CENTER_Z.toFixed(2)};
          float w1 = sin(wx * 1.4 + uTime * 1.5) * cos(wz * 1.2 - uTime * 1.1) * 0.018 * uWind;
          float w2 = sin((wx - wz) * 2.6 + uTime * 2.2) * 0.008 * uWind;
          p.y += w1 + w2;

          float dx = cos(wx * 1.4 + uTime * 1.5) * 1.4 * cos(wz * 1.2 - uTime * 1.1) * 0.018 * uWind
                   + cos((wx - wz) * 2.6 + uTime * 2.2) * 2.6 * 0.008 * uWind;
          float dz = -sin(wx * 1.4 + uTime * 1.5) * sin(wz * 1.2 - uTime * 1.1) * 1.2 * 0.018 * uWind
                   - cos((wx - wz) * 2.6 + uTime * 2.2) * 2.6 * 0.008 * uWind;
          vNormal = normalize(vec3(-dx, 1.0, -dz));

          vec4 wp = modelMatrix * vec4(p, 1.0);
          vWorldPos = wp.xyz;
          vReflCoord = uTextureMatrix * wp;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform sampler2D uReflectionMap;
        uniform vec3 uDeepColor;
        uniform vec3 uShallowColor;
        varying vec3 vWorldPos;
        varying vec4 vReflCoord;
        varying vec3 vNormal;

        void main() {
          vec2 d = vWorldPos.xz - vec2(${POND_CENTER_X.toFixed(2)}, ${POND_CENTER_Z.toFixed(2)});
          float dist = length(d);
          float ang = atan(d.y, d.x);
          float shoreR = ${pondShoreGLSL};
          if (dist > shoreR + 0.35) discard;

          vec3 N = normalize(vNormal);
          vec3 V = normalize(cameraPosition - vWorldPos);
          vec3 L = normalize(uSunDir);

          vec2 projUv = vReflCoord.xy / max(vReflCoord.w, 0.0001);
          projUv += N.xz * 0.06;
          vec3 reflCol = texture2D(uReflectionMap, clamp(projUv, 0.01, 0.99)).rgb;

          float facing = max(dot(N, V), 0.0);
          float fresnel = 0.025 + 0.975 * pow(1.0 - facing, 5.0);

          float edge = smoothstep(shoreR - 1.5, shoreR + 0.15, dist);
          vec3 waterBase = mix(uDeepColor, uShallowColor, edge);
          vec3 col = mix(waterBase, reflCol, fresnel);

          // Sun specular + micro-glints
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 180.0);
          col += vec3(1.0, 0.95, 0.85) * spec * 1.4;

          // Subtle shore foam
          float foam = smoothstep(shoreR - 0.18, shoreR + 0.08, dist) * (1.0 - smoothstep(shoreR + 0.08, shoreR + 0.28, dist));
          float shoreNoise = 0.5 + 0.5 * sin(ang * 89.0 + sin(ang * 39.0) * 2.0 + uTime * 0.7);
          col = mix(col, vec3(0.65, 0.75, 0.67), foam * shoreNoise * 0.14);

          float absorption = mix(0.62, 0.21, edge);
          float shoreFade = 1.0 - smoothstep(shoreR - 0.10, shoreR + 0.33, dist);
          gl_FragColor = vec4(col, mix(absorption, 1.0, fresnel) * shoreFade);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

    this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
    this.waterMesh.position.set(POND_CENTER_X, 0.0, POND_CENTER_Z);
    this.waterMesh.name = 'PondWater';
    this.group.add(this.waterMesh);

    this.buildShoreRocks();
    this.buildJetty();
    this.buildLilyPadsAndLotuses();
    this.buildReeds();
    this.buildFish(renderer);
    // Ao final da montagem: funde folhas/pétalas estáticas; peixes e juncos animados ficam de fora.
    mergeStaticTree(this.group, new Set<THREE.Object3D>(this.fish.map((f) => f.group)));
  }

  private buildShoreRocks(): void {
    const rng = mulberry32(121);
    const stoneTex = createStoneTexture(256, '#6d7068', 818);
    const baseGeo = new THREE.IcosahedronGeometry(1, 2);
    const pos = baseGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const s = 0.8 + 0.24 * Math.sin(vx * 3.1 + vy * 2.4) * Math.cos(vz * 2.8);
      pos.setXYZ(i, vx * s, vy * s * 0.65, vz * s);
    }
    baseGeo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.82,
    });

    const count = 34;
    const rocks = new THREE.InstancedMesh(baseGeo, mat, count);
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const r = pondShoreRadius(ang) + (rng() - 0.45) * 0.65;
      const x = POND_CENTER_X + Math.cos(ang) * r;
      const z = POND_CENTER_Z + Math.sin(ang) * r;
      const y = getTerrainHeight(x, z);
      const sc = 0.25 + rng() * 0.48;
      dummy.position.set(x, y + sc * 0.2, z);
      dummy.rotation.set(rng() * 0.4, rng() * Math.PI * 2, rng() * 0.4);
      dummy.scale.set(sc * (1 + rng() * 0.5), sc * 0.75, sc * (0.9 + rng() * 0.4));
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.1, 0.06, 0.42 + rng() * 0.22);
      rocks.setColorAt(i, col);
    }
    rocks.instanceMatrix.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    this.group.add(rocks);
  }

  private buildJetty(): void {
    const jetty = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x6b4d34,
      roughness: 0.88,
    });

    // 4 support posts
    const postGeo = new THREE.CylinderGeometry(0.065, 0.075, 1.35, 10);
    const postCoords = [
      [-10.1, 1.05],
      [-10.1, 1.95],
      [-7.4, 1.05],
      [-7.4, 1.95],
    ];
    for (const [px, pz] of postCoords) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(px, -0.15, pz);
      post.castShadow = true;
      post.receiveShadow = true;
      jetty.add(post);
    }

    // Side beams
    const beamGeo = new THREE.BoxGeometry(3.2, 0.09, 0.08);
    for (const pz of [1.08, 1.92]) {
      const beam = new THREE.Mesh(beamGeo, woodMat);
      beam.position.set(-8.75, 0.26, pz);
      beam.castShadow = true;
      jetty.add(beam);
    }

    // Planks
    const plankGeo = new THREE.BoxGeometry(0.22, 0.045, 1.12);
    for (let i = 0; i < 12; i++) {
      const plank = new THREE.Mesh(plankGeo, woodMat);
      plank.position.set(-10.15 + i * 0.26, 0.32, 1.5);
      plank.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.012;
      plank.castShadow = true;
      plank.receiveShadow = true;
      jetty.add(plank);
    }

    this.group.add(jetty);
  }

  private buildLilyPadsAndLotuses(): void {
    const rng = mulberry32(333);
    const padShape = new THREE.Shape();
    padShape.moveTo(0, 0);
    padShape.absarc(0, 0, 0.26, 0.22, Math.PI * 2 - 0.22, false);
    padShape.lineTo(0, 0);
    const padGeo = new THREE.ShapeGeometry(padShape, 20);
    padGeo.rotateX(-Math.PI / 2);

    const padMat = new THREE.MeshStandardMaterial({
      color: 0x3b7330,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });

    const petalGeo = new THREE.ConeGeometry(0.055, 0.14, 5);
    petalGeo.translate(0, 0.07, 0);
    const petalMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7b6cc,
      roughness: 0.38,
      clearcoat: 0.15,
      emissive: 0x3b0f20,
      emissiveIntensity: 0.18,
    });

    const clusterCenters = [
      [-3.2, 3.2],
      [-5.8, -0.8],
      [-2.1, -0.4],
      [-5.2, 4.1],
    ];

    for (const [cx, cz] of clusterCenters) {
      for (let i = 0; i < 5; i++) {
        const px = cx + (rng() - 0.5) * 1.4;
        const pz = cz + (rng() - 0.5) * 1.4;
        const pad = new THREE.Mesh(padGeo, padMat);
        pad.position.set(px, 0.014, pz);
        pad.rotation.y = rng() * Math.PI * 2;
        const sc = 0.75 + rng() * 0.65;
        pad.scale.setScalar(sc);
        pad.receiveShadow = true;
        this.group.add(pad);

        if (i === 0 || rng() > 0.65) {
          const lotus = new THREE.Group();
          lotus.position.set(px + 0.04, 0.02, pz);
          for (let p = 0; p < 8; p++) {
            const petal = new THREE.Mesh(petalGeo, petalMat);
            const a = (p / 8) * Math.PI * 2;
            petal.rotation.y = a;
            petal.rotation.z = 0.55 + (p % 2) * 0.2;
            lotus.add(petal);
          }
          this.group.add(lotus);
        }
      }
    }
  }

  private buildReeds(): void {
    const rng = mulberry32(444);
    const applyReedSway = (mat: THREE.MeshStandardMaterial, key: string) => {
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uReedTime = this.reedUniforms.uTime;
        shader.uniforms.uReedWind = this.reedUniforms.uWind;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', `#include <common>\nuniform float uReedTime;\nuniform float uReedWind;`)
          .replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
            #ifdef USE_INSTANCING
              float reedPhase = instanceMatrix[3][0] * 1.3 + instanceMatrix[3][2] * 1.7;
              float sway = sin(uReedTime * 1.65 + reedPhase) * 0.048 * uReedWind;
              float h = max(0.0, transformed.y);
              transformed.x += sway * h * h;
            #endif`
          );
      };
      mat.customProgramCacheKey = () => key;
    };

    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x4b6e2f, roughness: 0.75 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.92 });
    applyReedSway(stalkMat, 'pond-reed-stalk');
    applyReedSway(headMat, 'pond-reed-head');

    const stalkGeo = new THREE.CylinderGeometry(0.012, 0.018, 1.1, 6);
    stalkGeo.translate(0, 0.55, 0);
    const headGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.18, 7);
    headGeo.translate(0, 0.92, 0);

    const clumps = 14;
    const maxStalks = clumps * 6;
    const maxHeads = clumps * 2;
    const stalkMesh = new THREE.InstancedMesh(stalkGeo, stalkMat, maxStalks);
    const headMesh = new THREE.InstancedMesh(headGeo, headMat, maxHeads);
    stalkMesh.castShadow = true;

    const dummy = new THREE.Object3D();
    let sIdx = 0;
    let hIdx = 0;
    for (let c = 0; c < clumps; c++) {
      const ang = (c / clumps) * Math.PI * 2 + 0.3;
      if (Math.abs(ang - Math.PI) < 0.45) continue;
      const r = pondShoreRadius(ang) - 0.35;
      const cx = POND_CENTER_X + Math.cos(ang) * r;
      const cz = POND_CENTER_Z + Math.sin(ang) * r;
      const baseY = getTerrainHeight(cx, cz);

      for (let i = 0; i < 6; i++) {
        dummy.position.set(cx + (rng() - 0.5) * 0.35, baseY, cz + (rng() - 0.5) * 0.35);
        dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI, (rng() - 0.5) * 0.22);
        dummy.scale.set(1, 0.75 + rng() * 0.55, 1);
        dummy.updateMatrix();
        stalkMesh.setMatrixAt(sIdx++, dummy.matrix);
        if (i < 2) {
          headMesh.setMatrixAt(hIdx++, dummy.matrix);
        }
      }
    }
    stalkMesh.count = sIdx;
    headMesh.count = hIdx;
    this.group.add(stalkMesh, headMesh);
  }

  private buildFish(renderer: THREE.WebGLRenderer): void {
    const { buildFishMesh } = window.createLakeFishModels(lakeFishThree, renderer);
    const species = ['koi_kohaku', 'koi_yamabuki', 'koi_kohaku', 'neon_tetra', 'neon_tetra'];
    for (const [i, name] of species.entries()) {
      const model = buildFishMesh(name);
      model.root.scale.setScalar(i < 3 ? 0.38 + i * 0.045 : 0.44);
      // Translucent fins and gill lines belong under the water pass.
      model.bodyGroup.traverse((object) => { object.renderOrder = -1; });
      this.group.add(model.root);
      this.fish.push({
        group: model.root,
        body: model.bodyGroup,
        tail: model.tailPivot,
        fins: [model.leftFin, model.rightFin],
        centerAngle: (i / species.length) * Math.PI * 2,
        radius: i < 3 ? 1.9 + i * 0.62 : 2.35,
        speed: i < 3 ? 0.28 + i * 0.032 : 0.48,
        depth: i < 3 ? -0.38 - i * 0.065 : -0.28,
        phase: i * 1.3,
      });
    }
  }

  public renderReflection(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    hideDuringReflection: THREE.Object3D[] = []
  ): void {
    this.reflectionCam.copy(camera);
    this.reflectionCam.position.y = -camera.position.y;
    this.reflectionForward.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this.reflectionForward.y *= -1;
    this.reflectionCam.lookAt(this.reflectionTarget.copy(this.reflectionCam.position).add(this.reflectionForward));
    this.reflectionCam.updateMatrixWorld();

    const textureMatrix = this.waterUniforms.uTextureMatrix.value as THREE.Matrix4;
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0
    );
    textureMatrix.multiply(this.reflectionCam.projectionMatrix);
    textureMatrix.multiply(this.reflectionCam.matrixWorldInverse);
    const prevTarget = renderer.getRenderTarget();
    const updateShadows = renderer.shadowMap.autoUpdate;
    this.waterMesh.visible = false;
    const prevFishVis = this.fish.map((f) => {
      const vis = f.group.visible;
      f.group.visible = false;
      return vis;
    });
    const prevExtVis = hideDuringReflection.map((obj) => {
      const vis = obj.visible;
      obj.visible = false;
      return vis;
    });
    try {
      renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(this.reflectionRT);
      renderer.render(scene, this.reflectionCam);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.shadowMap.autoUpdate = updateShadows;
      this.waterMesh.visible = true;
      this.fish.forEach((f, idx) => { f.group.visible = prevFishVis[idx]; });
      hideDuringReflection.forEach((obj, idx) => { obj.visible = prevExtVis[idx]; });
    }
  }

  public setReflectionResolution(size: number): void {
    this.reflectionRT.setSize(size, size);
  }

  public update(dt: number, elapsed: number, windStrength: number): void {
    this.waterUniforms.uTime.value = elapsed;
    this.waterUniforms.uWind.value = windStrength;
    this.waterUniforms.uSunDir.value.copy(this.sunDir);
    this.reedUniforms.uTime.value = elapsed;
    this.reedUniforms.uWind.value = windStrength;

    for (const f of this.fish) {
      const a = f.centerAngle + elapsed * f.speed;
      const nx = POND_CENTER_X + Math.cos(a) * f.radius;
      const nz = POND_CENTER_Z + Math.sin(a) * f.radius;
      const tx = POND_CENTER_X + Math.cos(a + 0.05) * f.radius;
      const tz = POND_CENTER_Z + Math.sin(a + 0.05) * f.radius;
      f.group.position.set(nx, f.depth + Math.sin(elapsed * 1.5 + f.phase) * 0.04, nz);
      f.group.lookAt(tx, f.group.position.y, tz);
      const stroke = elapsed * 8.5 + f.phase;
      f.tail.rotation.y = Math.sin(stroke) * 0.40;
      f.body.rotation.y = -Math.sin(stroke - 0.45) * 0.075;
      f.body.rotation.z = Math.sin(stroke * 0.48) * 0.052;
      f.fins[0].rotation.z = Math.sin(stroke - 0.6) * 0.20;
      f.fins[1].rotation.z = -Math.sin(stroke - 0.2) * 0.20;
    }
  }
}
