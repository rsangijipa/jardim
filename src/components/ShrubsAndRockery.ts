import * as THREE from 'three';
import { markAnimated } from '../engine/mergeStaticMeshes';
import { createSwayBatch, type SwayBatch, type SwayPart } from '../engine/swayBatch';
import { getTerrainHeight, mulberry32 } from '../utils/noise';
import { createBarkTextures, createLeafVeinTexture, createStoneTexture, surfaceMaps } from '../utils/proceduralTextures';
import type { UpdatableComponent } from '../types/garden';

export class BougainvilleaPergola implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private clusters: THREE.Group[] = [];
  private sway!: SwayBatch;

  constructor(x = 10.2, z = 2.5) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);
    this.group.rotation.y = -0.45;

    const rng = mulberry32(1101);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x5f422b, roughness: 0.85 });
    const stuccoMat = new THREE.MeshStandardMaterial({ color: 0xe8dfd1, roughness: 0.92 });

    // Low garden stucco wall + timber pergola posts & beams
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 3.8), stuccoMat);
    wall.position.set(0.45, 0.67, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    this.group.add(wall);

    const postGeo = new THREE.BoxGeometry(0.13, 2.75, 0.13);
    for (const pz of [-1.65, 1.65]) {
      const post = new THREE.Mesh(postGeo, woodMat);
      post.position.set(0.25, 1.375, pz);
      post.castShadow = true;
      this.group.add(post);
    }
    const header = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 4.1), woodMat);
    header.position.set(0.25, 2.75, 0);
    header.castShadow = true;
    this.group.add(header);

    for (let i = -3; i <= 3; i++) {
      const rafter = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.08), woodMat);
      rafter.position.set(-0.1, 2.84, i * 0.54);
      rafter.castShadow = true;
      this.group.add(rafter);
    }

    // Woody climbing stems
    const bark = createBarkTextures(128, '#5c4837', '#32271e', 0.18, 512);
    const barkMat = new THREE.MeshStandardMaterial({ map: bark.map, ...surfaceMaps(bark.bumpMap, 2.3, 0.83), roughness: 1 });
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.05, 0, -1.4),
      new THREE.Vector3(0.12, 1.1, -1.1),
      new THREE.Vector3(0.05, 2.35, -0.3),
      new THREE.Vector3(-0.18, 2.85, 0.8),
      new THREE.Vector3(0.15, 2.65, 1.65),
    ]);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 24, 0.042, 7, false), barkMat);
    stem.castShadow = true;
    this.group.add(stem);

    // Olive-green leaves
    const leafTex = createLeafVeinTexture(128, '#385d2b', '#6d944c', '#4a7335');
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex.map,
      roughness: 0.58,
      side: THREE.DoubleSide,
    });
    const leafGeo = new THREE.PlaneGeometry(0.13, 0.18);
    const leafInst = new THREE.InstancedMesh(leafGeo, leafMat, 140);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 140; i++) {
      const t = rng();
      const pt = stemCurve.getPointAt(t);
      dummy.position.copy(pt).add(new THREE.Vector3((rng() - 0.5) * 0.65, (rng() - 0.5) * 0.45, (rng() - 0.5) * 0.65));
      dummy.rotation.set(rng() * 1.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.8);
      dummy.scale.setScalar(0.8 + rng() * 0.5);
      dummy.updateMatrix();
      leafInst.setMatrixAt(i, dummy.matrix);
    }
    leafInst.instanceMatrix.needsUpdate = true;
    this.group.add(leafInst);

    // Vivid magenta 3-bract papery Bougainvillea clusters + cream true flowers
    const bractGeo = new THREE.PlaneGeometry(0.14, 0.19, 2, 3);
    bractGeo.translate(0, 0.095, 0);
    const bp = bractGeo.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const v = bp.getY(i) / 0.19;
      bp.setX(i, bp.getX(i) * Math.sin(Math.PI * (0.15 + 0.8 * v)));
      bp.setZ(i, Math.sin(v * Math.PI) * 0.025);
    }
    bractGeo.computeVertexNormals();

    const bractMat = new THREE.MeshPhysicalMaterial({
      color: 0xd91c78,
      roughness: 0.78,
      sheen: 0.5,
      sheenColor: new THREE.Color(0xff9ad0),
      emissive: 0x5c0832,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf9f3d9, roughness: 0.5 });
    const tubeGeo = new THREE.CylinderGeometry(0.008, 0.005, 0.06, 5);

    for (let c = 0; c < 34; c++) {
      const t = 0.18 + (c / 34) * 0.8;
      const pt = stemCurve.getPointAt(t);
      const cl = new THREE.Group();
      cl.position.copy(pt).add(new THREE.Vector3((rng() - 0.5) * 0.75, (rng() - 0.35) * 0.45, (rng() - 0.5) * 0.75));
      for (let b = 0; b < 3; b++) {
        const bract = new THREE.Mesh(bractGeo, bractMat);
        bract.rotation.y = (b / 3) * Math.PI * 2 + rng() * 0.4;
        bract.rotation.x = 0.75 + rng() * 0.3;
        bract.castShadow = true;
        cl.add(bract);
      }
      const trueFlower = new THREE.Mesh(tubeGeo, creamMat);
      trueFlower.position.y = 0.03;
      cl.add(trueFlower);
      cl.scale.setScalar(0.85 + rng() * 0.45);
      this.clusters.push(cl);
    }

    const parts: SwayPart[] = [];
    this.clusters.forEach((cl, i) => {
      cl.updateMatrix();
      cl.updateMatrixWorld(true);
      for (const child of cl.children) {
        const mesh = child as THREE.Mesh;
        parts.push({
          geometry: mesh.geometry,
          material: mesh.material as THREE.Material,
          matrix: mesh.matrixWorld.clone(),
          origin: cl.position.clone(),
          axis: new THREE.Vector3(0, 0, 1),
          phase: i,
        });
      }
    });
    this.sway = createSwayBatch('bougainvillea', parts, 2.1, 0.06);
    this.group.add(this.sway.group);
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.sway.uniforms.uSwayTime.value = elapsed;
    this.sway.uniforms.uSwayWind.value = windStrength;
  }
}

export class HibiscusBush implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private sway!: SwayBatch;

  constructor(x = 5.4, z = 3.8) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const rng = mulberry32(808);
    const bloomList: THREE.Group[] = [];
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b3c29, roughness: 0.85 });
    const leafTex = createLeafVeinTexture(128, '#285e23', '#66a149', '#3a7a30');
    const leafMat = new THREE.MeshPhysicalMaterial({
      map: leafTex.map,
      bumpMap: leafTex.bumpMap,
      bumpScale: 0.015,
      roughness: 0.45,
      clearcoat: 0.25,
      side: THREE.DoubleSide,
    });

    // Shrub branches & glossy serrated leaves
    const leafGeo = new THREE.PlaneGeometry(0.18, 0.24, 2, 3);
    leafGeo.translate(0, 0.12, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * 0.25, 0.55, Math.sin(a) * 0.25),
        new THREE.Vector3(Math.cos(a) * 0.52, 1.05 + rng() * 0.25, Math.sin(a) * 0.52),
      ]);
      const branch = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.022, 6, false), stemMat);
      branch.castShadow = true;
      this.group.add(branch);

      for (let l = 0; l < 6; l++) {
        const pt = curve.getPointAt(0.35 + (l / 6) * 0.6);
        const lf = new THREE.Mesh(leafGeo, leafMat);
        lf.position.copy(pt);
        lf.rotation.set(0.75 + rng() * 0.4, a + l * 1.1, (rng() - 0.5) * 0.4);
        lf.castShadow = true;
        this.group.add(lf);
      }

      if (i < 4) {
        const bloom = this.createHibiscusBloom();
        bloom.position.copy(curve.getPoint(1));
        bloom.lookAt(bloom.position.clone().add(new THREE.Vector3(Math.cos(a), 0.35, Math.sin(a))));
        bloomList.push(bloom);
      }
    }

    const parts: SwayPart[] = [];
    bloomList.forEach((bloom, i) => {
      bloom.updateMatrix();
      bloom.updateMatrixWorld(true);
      const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(bloom.quaternion);
      for (const child of bloom.children) {
        const mesh = child as THREE.Mesh;
        parts.push({
          geometry: mesh.geometry,
          material: mesh.material as THREE.Material,
          matrix: mesh.matrixWorld.clone(),
          origin: bloom.position.clone(),
          axis,
          phase: i * 1.3,
        });
      }
    });
    this.sway = createSwayBatch('hibiscus', parts, 1.7, 0.05);
    this.group.add(this.sway.group);
  }

  private createHibiscusBloom(): THREE.Group {
    const g = new THREE.Group();
    const petalGeo = new THREE.PlaneGeometry(0.19, 0.24, 8, 8);
    petalGeo.translate(0, 0.12, 0);
    const pos = petalGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cEye = new THREE.Color(0x8e1120);
    const cGold = new THREE.Color(0xf2b938);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const v = py / 0.24;
      const flare = 0.28 + 0.92 * Math.sin(Math.PI * Math.pow(v, 0.72));
      pos.setX(i, px * flare);
      pos.setZ(i, Math.sin(v * Math.PI) * 0.03 + Math.sin(px * 45) * 0.006 * v);
      tmp.copy(cEye).lerp(cGold, THREE.MathUtils.smoothstep(v, 0.12, 0.45));
      cols[i * 3] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    petalGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    petalGeo.computeVertexNormals();

    const petalMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.65,
      sheen: 0.4,
      sheenColor: new THREE.Color(0xffd085),
      side: THREE.DoubleSide,
    });

    for (let p = 0; p < 5; p++) {
      const pm = new THREE.Mesh(petalGeo, petalMat);
      pm.rotation.z = (p / 5) * Math.PI * 2;
      pm.rotation.x = -0.35;
      pm.castShadow = true;
      g.add(pm);
    }

    // Curving staminal column + pollen anthers + 5 crimson stigmas
    const colCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0.02, 0.09),
      new THREE.Vector3(0, 0.05, 0.19),
    ]);
    const colMesh = new THREE.Mesh(
      new THREE.TubeGeometry(colCurve, 10, 0.009, 6, false),
      new THREE.MeshStandardMaterial({ color: 0xffe49c, roughness: 0.5 })
    );
    g.add(colMesh);

    const antherMat = new THREE.MeshStandardMaterial({ color: 0xf7b924, roughness: 0.6 });
    const antherGeo = new THREE.SphereGeometry(0.008, 6, 6);
    for (let a = 0; a < 18; a++) {
      const t = 0.45 + (a / 18) * 0.48;
      const pt = colCurve.getPointAt(t);
      const ang = a * 2.39996;
      const anther = new THREE.Mesh(antherGeo, antherMat);
      anther.position.set(pt.x + Math.cos(ang) * 0.022, pt.y + Math.sin(ang) * 0.022, pt.z);
      g.add(anther);
    }

    const stigmaMat = new THREE.MeshStandardMaterial({ color: 0x991224, roughness: 0.4 });
    const tip = colCurve.getPoint(1);
    for (let s = 0; s < 5; s++) {
      const ang = (s / 5) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), stigmaMat);
      st.position.set(tip.x + Math.cos(ang) * 0.018, tip.y + Math.sin(ang) * 0.018, tip.z + 0.015);
      g.add(st);
    }
    return g;
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.sway.uniforms.uSwayTime.value = elapsed;
    this.sway.uniforms.uSwayWind.value = windStrength;
  }
}

export class IxoraShrub implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private corymbs: THREE.Group[] = [];

  constructor(x = 4.0, z = 6.2) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const rng = mulberry32(4101);
    const leafTex = createLeafVeinTexture(128, '#1e4a1f', '#51873e', '#2f6b2c');
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex.map,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const leafGeo = new THREE.PlaneGeometry(0.11, 0.2);
    leafGeo.translate(0, 0.1, 0);

    // Dense shrub foliage base
    for (let i = 0; i < 42; i++) {
      const a = rng() * Math.PI * 2;
      const r = 0.08 + rng() * 0.45;
      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.position.set(Math.cos(a) * r, 0.25 + rng() * 0.45, Math.sin(a) * r);
      lf.rotation.set(0.6 + rng() * 0.6, a, (rng() - 0.5) * 0.4);
      lf.castShadow = true;
      this.group.add(lf);
    }

    // 4-petaled star florets in dense spherical corymb domes
    const petalGeo = new THREE.PlaneGeometry(0.022, 0.048);
    const floretMat = new THREE.MeshStandardMaterial({
      color: 0xe3242b,
      emissive: 0x5c0610,
      emissiveIntensity: 0.32,
      roughness: 0.5,
      side: THREE.DoubleSide,
    });

    const umbelOffsets = [
      [0, 0.78, 0],
      [-0.32, 0.68, 0.22],
      [0.34, 0.65, -0.18],
      [0.12, 0.62, 0.34],
    ];
    for (const [ux, uy, uz] of umbelOffsets) {
      const umbel = new THREE.Group();
      umbel.position.set(ux, uy, uz);
      const count = 32;
      const inst = new THREE.InstancedMesh(petalGeo, floretMat, count * 2);
      const dummy = new THREE.Object3D();
      let idx = 0;
      for (let f = 0; f < count; f++) {
        const phi = Math.acos(1 - (1.1 * (f + 0.5)) / count);
        const theta = Math.PI * (1 + Math.sqrt(5)) * f;
        const r = 0.14;
        const fx = Math.sin(phi) * Math.cos(theta) * r;
        const fy = Math.cos(phi) * r * 0.85;
        const fz = Math.sin(phi) * Math.sin(theta) * r;

        for (let cross = 0; cross < 2; cross++) {
          dummy.position.set(fx, fy, fz);
          dummy.lookAt(fx * 2, fy * 2, fz * 2);
          dummy.rotateZ(cross * (Math.PI / 2));
          dummy.updateMatrix();
          inst.setMatrixAt(idx++, dummy.matrix);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      umbel.add(inst);
      this.corymbs.push(markAnimated(umbel));
      this.group.add(umbel);
    }
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    for (let i = 0; i < this.corymbs.length; i++) {
      this.corymbs[i].rotation.z = Math.sin(elapsed * 1.9 + i) * 0.04 * windStrength;
    }
  }
}

export class BullateRosette implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private panicles: THREE.Group[] = [];

  constructor(x = 3.0, z = -1.2) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    // Bullate pillowed leaf geometry
    const leafGeo = new THREE.PlaneGeometry(0.28, 0.42, 12, 16);
    leafGeo.translate(0, 0.21, 0);
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const lx = lp.getX(i);
      const ly = lp.getY(i);
      const v = ly / 0.42;
      const w = Math.sin(Math.PI * Math.pow(v, 0.65));
      const bullate = Math.sin(lx * 38) * Math.sin(ly * 32) * 0.012;
      lp.setX(i, lx * w);
      lp.setZ(i, bullate + v * v * 0.14);
    }
    leafGeo.computeVertexNormals();

    const leafTex = createLeafVeinTexture(128, '#1e4f28', '#56984d', '#2f6e35');
    const leafMat = new THREE.MeshPhysicalMaterial({
      map: leafTex.map,
      bumpMap: leafTex.bumpMap,
      bumpScale: 0.025,
      roughness: 0.5,
      clearcoat: 0.3,
      side: THREE.DoubleSide,
    });

    for (let r = 0; r < 12; r++) {
      const ang = (r / 12) * Math.PI * 2 + (r % 2) * 0.25;
      const lf = new THREE.Mesh(leafGeo, leafMat);
      lf.position.y = 0.06;
      lf.rotation.y = ang;
      lf.rotation.x = 0.72 + (r % 3) * 0.18;
      lf.scale.setScalar(0.85 + (r % 3) * 0.15);
      lf.castShadow = true;
      this.group.add(lf);
    }

    // Crimson panicle inflorescences
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x9e1b2d, roughness: 0.4 });
    const floretMat = new THREE.MeshStandardMaterial({
      color: 0xff6238,
      emissive: 0x7a1a08,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const floretGeo = new THREE.OctahedronGeometry(0.022, 0);

    for (let s = 0; s < 4; s++) {
      const a = (s / 4) * Math.PI * 2 + 0.4;
      const panicle = new THREE.Group();
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.08, 0),
        new THREE.Vector3(Math.cos(a) * 0.08, 0.38, Math.sin(a) * 0.08),
        new THREE.Vector3(Math.cos(a) * 0.14, 0.68, Math.sin(a) * 0.14),
      ]);
      panicle.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.008, 5, false), stalkMat));
      for (let f = 0; f < 14; f++) {
        const pt = curve.getPointAt(0.45 + (f / 14) * 0.55);
        const fl = new THREE.Mesh(floretGeo, floretMat);
        fl.position.copy(pt).add(new THREE.Vector3(Math.cos(f * 2.4) * 0.055, 0, Math.sin(f * 2.4) * 0.055));
        panicle.add(fl);
      }
      this.panicles.push(markAnimated(panicle));
      this.group.add(panicle);
    }
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    for (let i = 0; i < this.panicles.length; i++) {
      this.panicles[i].rotation.z = Math.sin(elapsed * 2.2 + i) * 0.05 * windStrength;
    }
  }
}

export class ColeusCluster implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private stems: THREE.Group[] = [];

  constructor(x = 4.2, z = -2.6) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    // Velvety magenta-centered, lime-bordered Coleus leaf texture
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#89b842';
    ctx.fillRect(0, 0, 128, 128);
    const g = ctx.createRadialGradient(64, 72, 6, 64, 68, 52);
    g.addColorStop(0, '#781038');
    g.addColorStop(0.65, '#a81e52');
    g.addColorStop(0.85, '#3b1526');
    g.addColorStop(1, 'rgba(137,184,66,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;

    const leafMat = new THREE.MeshPhysicalMaterial({
      map,
      roughness: 0.86,
      sheen: 0.6,
      sheenColor: new THREE.Color(0xc2e088),
      side: THREE.DoubleSide,
    });
    const leafGeo = new THREE.PlaneGeometry(0.18, 0.24, 4, 6);
    leafGeo.translate(0, 0.12, 0);
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const v = lp.getY(i) / 0.24;
      lp.setX(i, lp.getX(i) * Math.sin(Math.PI * (0.15 + 0.8 * v)));
      lp.setZ(i, v * v * 0.06);
    }
    leafGeo.computeVertexNormals();

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x627337, roughness: 0.75 });
    const offsets = [
      [0, 0],
      [-0.22, 0.16],
      [0.24, -0.14],
    ];
    for (const [ox, oz] of offsets) {
      const st = new THREE.Group();
      st.position.set(ox, 0, oz);
      st.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.45, 6), stemMat));
      for (let tier = 0; tier < 5; tier++) {
        const h = 0.1 + tier * 0.085;
        const rotOffset = (tier % 2) * (Math.PI / 2);
        const sc = 1.0 - tier * 0.12;
        for (const side of [0, Math.PI]) {
          const lf = new THREE.Mesh(leafGeo, leafMat);
          lf.position.y = h;
          lf.rotation.y = rotOffset + side;
          lf.rotation.x = 0.85;
          lf.scale.setScalar(sc);
          lf.castShadow = true;
          st.add(lf);
        }
      }
      this.stems.push(markAnimated(st));
      this.group.add(st);
    }
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    for (let i = 0; i < this.stems.length; i++) {
      this.stems[i].rotation.z = Math.sin(elapsed * 1.6 + i) * 0.04 * windStrength;
    }
  }
}

export class SpinySucculent {
  public readonly group = new THREE.Group();

  constructor(x = -1.6, z = 9.2) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    // 3-winged columnar Euphorbia-like succulent
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b6e3c,
      roughness: 0.56,
      clearcoat: 0.25,
    });
    const thornMat = new THREE.MeshStandardMaterial({ color: 0x4b2b1a, roughness: 0.65 });
    const leafMat = new THREE.MeshPhysicalMaterial({ color: 0x4d8a42, roughness: 0.48, clearcoat: 0.2, side: THREE.DoubleSide });

    const wingGeo = new THREE.BoxGeometry(0.035, 0.92, 0.14, 1, 14, 2);
    wingGeo.translate(0, 0.46, 0.07);
    const wp = wingGeo.attributes.position;
    for (let i = 0; i < wp.count; i++) {
      const wy = wp.getY(i);
      const t = wy / 0.92;
      const scallop = 0.82 + 0.18 * Math.sin(wy * 26);
      wp.setZ(i, wp.getZ(i) * scallop * (0.75 + 0.35 * Math.sin(t * Math.PI)));
    }
    wingGeo.computeVertexNormals();

    const thornGeo = new THREE.ConeGeometry(0.008, 0.075, 5);
    thornGeo.translate(0, 0.037, 0);

    const buildColumn = (ox: number, oz: number, scale: number, rotY: number) => {
      const col = new THREE.Group();
      col.position.set(ox, 0, oz);
      col.scale.setScalar(scale);
      col.rotation.y = rotY;
      for (let w = 0; w < 3; w++) {
        const wing = new THREE.Mesh(wingGeo, bodyMat);
        wing.rotation.y = (w / 3) * Math.PI * 2;
        wing.castShadow = true;
        col.add(wing);

        // Paired curved thorns along scalloped rib edges
        for (let k = 0; k < 5; k++) {
          const ty = 0.16 + k * 0.16;
          for (const s of [-1, 1]) {
            const th = new THREE.Mesh(thornGeo, thornMat);
            const ang = (w / 3) * Math.PI * 2;
            th.position.set(Math.sin(ang) * 0.13, ty, Math.cos(ang) * 0.13);
            th.rotation.set(0.95, ang + s * 0.45, 0);
            col.add(th);
          }
        }
      }
      // Terminal fleshy leaves
      const lfGeo = new THREE.PlaneGeometry(0.045, 0.11);
      lfGeo.translate(0, 0.055, 0);
      for (let l = 0; l < 6; l++) {
        const lf = new THREE.Mesh(lfGeo, leafMat);
        lf.position.y = 0.9;
        lf.rotation.y = (l / 6) * Math.PI * 2;
        lf.rotation.x = 0.65;
        col.add(lf);
      }
      return col;
    };

    this.group.add(buildColumn(0, 0, 1.0, 0.2));
    this.group.add(buildColumn(-0.24, 0.14, 0.68, 1.1));
    this.group.add(buildColumn(0.22, 0.18, 0.56, 2.3));
  }
}

export class NaturalRockery {
  public readonly group = new THREE.Group();

  constructor(x = -2.5, z = 8.8) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const rng = mulberry32(9901);
    const graniteTex = createStoneTexture(256, '#7b7c77', 91);
    const slateTex = createStoneTexture(256, '#484d52', 92);

    const graniteMat = new THREE.MeshStandardMaterial({
      map: graniteTex.map,
      bumpMap: graniteTex.bumpMap,
      bumpScale: 0.035,
      roughness: 0.85,
    });
    const slateMat = new THREE.MeshStandardMaterial({
      map: slateTex.map,
      bumpMap: slateTex.bumpMap,
      bumpScale: 0.04,
      roughness: 0.78,
    });

    // Sculpted granite & slate boulders
    const boulderSpecs: [number, number, number, number, boolean][] = [
      [-0.55, 0.25, -0.35, 0.48, false],
      [0.35, 0.18, -0.52, 0.42, true],
      [-0.15, 0.12, 0.48, 0.34, true],
      [0.65, 0.1, 0.25, 0.28, false],
    ];
    for (const [bx, by, bz, sc, isSlate] of boulderSpecs) {
      const geo = new THREE.IcosahedronGeometry(sc, 2);
      const p = geo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vx = p.getX(i);
        const vy = p.getY(i);
        const vz = p.getZ(i);
        const n = 0.84 + 0.26 * Math.sin(vx * 7 + vy * 5) * Math.cos(vz * 6);
        p.setXYZ(i, vx * n, vy * n * (isSlate ? 0.52 : 0.78), vz * n);
      }
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, isSlate ? slateMat : graniteMat);
      mesh.position.set(bx, by, bz);
      mesh.rotation.set(rng() * 0.3, rng() * Math.PI, rng() * 0.3);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Quartz Crystal Druse (hexagonal prisms with transmission + iridescence)
    const quartzMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf4ff,
      transmission: 0.82,
      roughness: 0.08,
      ior: 1.54,
      clearcoat: 1.0,
      iridescence: 0.45,
      transparent: true,
      opacity: 0.9,
    });
    const druseGroup = new THREE.Group();
    druseGroup.position.set(-0.18, 0.32, -0.05);
    for (let k = 0; k < 11; k++) {
      const h = 0.09 + rng() * 0.14;
      const r = 0.02 + rng() * 0.018;
      const crystalGeo = new THREE.CylinderGeometry(r * 0.2, r, h, 6);
      crystalGeo.translate(0, h / 2, 0);
      const cMesh = new THREE.Mesh(crystalGeo, quartzMat);
      cMesh.rotation.set((rng() - 0.5) * 0.7, rng() * Math.PI, (rng() - 0.5) * 0.7);
      cMesh.position.set((rng() - 0.5) * 0.12, 0, (rng() - 0.5) * 0.12);
      druseGroup.add(cMesh);
    }
    this.group.add(druseGroup);

    // River pebbles scatter
    const pebbleGeo = new THREE.SphereGeometry(0.055, 8, 6);
    pebbleGeo.scale(1.2, 0.65, 1.0);
    const pebbles = new THREE.InstancedMesh(pebbleGeo, graniteMat, 45);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 45; i++) {
      const a = rng() * Math.PI * 2;
      const r = 0.3 + rng() * 1.35;
      dummy.position.set(Math.cos(a) * r, 0.02, Math.sin(a) * r);
      dummy.rotation.y = rng() * Math.PI;
      dummy.scale.setScalar(0.55 + rng() * 0.95);
      dummy.updateMatrix();
      pebbles.setMatrixAt(i, dummy.matrix);
    }
    pebbles.instanceMatrix.needsUpdate = true;
    pebbles.receiveShadow = true;
    this.group.add(pebbles);
  }
}
