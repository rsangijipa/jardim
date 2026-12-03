import * as THREE from 'three';
import { getTerrainHeight, mulberry32 } from '../utils/noise';
import { createBarkTextures, createLeafVeinTexture, surfaceMaps } from '../utils/proceduralTextures';
import type { UpdatableComponent } from '../types/garden';

function createTaperedTube(
  curve: THREE.CatmullRomCurve3,
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number,
  ridgeAmp = 0.06
): THREE.BufferGeometry {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const verts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    const pt = curve.getPointAt(t);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const baseR = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.85));

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const ridge = 1 + ridgeAmp * Math.sin(theta * 5 + t * 8) * (1 - t * 0.5);
      const r = baseR * ridge;
      const cos = Math.cos(theta);
      const sin = Math.sin(theta);

      const vx = pt.x + r * (cos * N.x + sin * B.x);
      const vy = pt.y + r * (cos * N.y + sin * B.y);
      const vz = pt.z + r * (cos * N.z + sin * B.z);
      verts.push(vx, vy, vz);
      uvs.push(u * 2, t * 4);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * (radialSegs + 1) + j;
      const b = (i + 1) * (radialSegs + 1) + j;
      const c = (i + 1) * (radialSegs + 1) + (j + 1);
      const d = i * (radialSegs + 1) + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class IpeRosa implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private flowerClusters: THREE.Group[] = [];
  private fallingPetals: THREE.InstancedMesh;
  private petalData: { pos: THREE.Vector3; vel: THREE.Vector3; rot: THREE.Euler; phase: number }[] = [];
  private dummy = new THREE.Object3D();

  constructor(x = 2.2, z = -9.5) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y - 0.1, z);

    const rng = mulberry32(1301);
    const bark = createBarkTextures(256, '#4d4137', '#241c17', 0.15, 13);
    const barkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      ...surfaceMaps(bark.bumpMap, 2.8, 0.82),
      roughness: 1,
    });

    // Main trunk
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.12, 1.4, 0.08),
      new THREE.Vector3(-0.08, 2.9, -0.05),
      new THREE.Vector3(0.05, 4.1, 0.12),
    ]);
    const trunk = new THREE.Mesh(createTaperedTube(trunkCurve, 0.34, 0.16, 18, 12, 0.09), barkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.group.add(trunk);

    // Trumpet flower geometry with 5 flared lobes & vertex colors (golden throat -> pink -> blush)
    const flowerGeo = this.createTrumpetFlowerGeo();
    const flowerMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.56,
      clearcoat: 0.08,
      emissive: 0x5c1430,
      emissiveIntensity: 0.22,
      side: THREE.DoubleSide,
    });

    const leafTex = createLeafVeinTexture(128, '#2d5c28', '#689d4e', '#3c7834');
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex.map,
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    const leafletGeo = new THREE.PlaneGeometry(0.16, 0.32, 2, 3);
    leafletGeo.translate(0, 0.16, 0);

    const clusterCenters: THREE.Vector3[] = [];
    const branchSpecs = [
      [0.05, 3.3, 0.1, -1.9, 5.1, 0.9],
      [0.05, 3.6, 0.1, 2.0, 5.3, 0.7],
      [-0.02, 3.8, -0.02, -0.8, 5.6, -1.8],
      [0.04, 3.9, 0.08, 1.4, 5.5, -1.6],
      [0.05, 4.1, 0.12, 0.1, 5.9, 0.2],
      [-0.04, 3.1, 0.04, -2.3, 4.4, -0.6],
      [0.06, 3.2, 0.08, 2.3, 4.5, -0.4],
    ];

    for (const [sx, sy, sz, ex, ey, ez] of branchSpecs) {
      const mx = (sx + ex) * 0.5 + (rng() - 0.5) * 0.5;
      const my = (sy + ey) * 0.5 + 0.25;
      const mz = (sz + ez) * 0.5 + (rng() - 0.5) * 0.5;
      const bCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, sy, sz),
        new THREE.Vector3(mx, my, mz),
        new THREE.Vector3(ex, ey, ez),
      ]);
      const branch = new THREE.Mesh(createTaperedTube(bCurve, 0.11, 0.032, 12, 8, 0.05), barkMat);
      branch.castShadow = true;
      this.group.add(branch);

      // Sub-twigs + umbel flower clusters
      for (let sub = 0; sub < 3; sub++) {
        const origin = bCurve.getPoint(0.62 + sub * 0.18);
        const tip = origin.clone().add(new THREE.Vector3((rng() - 0.5) * 1.1, 0.25 + rng() * 0.5, (rng() - 0.5) * 1.1));
        const twigCurve = new THREE.CatmullRomCurve3([origin, origin.clone().lerp(tip, 0.5).add(new THREE.Vector3(0, 0.15, 0)), tip]);
        const twig = new THREE.Mesh(createTaperedTube(twigCurve, 0.032, 0.012, 6, 6, 0.02), barkMat);
        twig.castShadow = true;
        this.group.add(twig);

        const cluster = new THREE.Group();
        cluster.position.copy(tip);
        const count = 16 + Math.floor(rng() * 10);
        const inst = new THREE.InstancedMesh(flowerGeo, flowerMat, count);
        inst.castShadow = true;
        const dummy = new THREE.Object3D();
        for (let k = 0; k < count; k++) {
          const phi = Math.acos(1 - (2 * (k + 0.5)) / count);
          const theta = Math.PI * (1 + Math.sqrt(5)) * k;
          const r = 0.18 + rng() * 0.14;
          dummy.position.set(
            Math.sin(phi) * Math.cos(theta) * r,
            Math.cos(phi) * r * 0.75,
            Math.sin(phi) * Math.sin(theta) * r
          );
          dummy.lookAt(dummy.position.clone().multiplyScalar(2));
          dummy.rotateX(Math.PI / 2);
          dummy.scale.setScalar(0.75 + rng() * 0.45);
          dummy.updateMatrix();
          inst.setMatrixAt(k, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        cluster.add(inst);

        // Occasional palmate 5-leaflet cluster
        if (sub === 0) {
          for (let l = 0; l < 5; l++) {
            const lf = new THREE.Mesh(leafletGeo, leafMat);
            lf.position.set(0, -0.05, 0);
            lf.rotation.set(0.85, (l / 5) * Math.PI * 2, 0.2);
            cluster.add(lf);
          }
        }

        this.flowerClusters.push(cluster);
        this.group.add(cluster);
        clusterCenters.push(tip);
      }
    }

    // Falling petals InstancedMesh
    const singlePetalGeo = new THREE.PlaneGeometry(0.055, 0.08);
    const singlePetalMat = new THREE.MeshStandardMaterial({
      color: 0xf49ec4,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const petalCount = 64;
    this.fallingPetals = new THREE.InstancedMesh(singlePetalGeo, singlePetalMat, petalCount);
    for (let i = 0; i < petalCount; i++) {
      const c = clusterCenters[i % clusterCenters.length];
      const p = c.clone().add(new THREE.Vector3((rng() - 0.5) * 1.4, -rng() * 4.5, (rng() - 0.5) * 1.4));
      this.petalData.push({
        pos: p,
        vel: new THREE.Vector3((rng() - 0.5) * 0.25, -0.35 - rng() * 0.35, (rng() - 0.5) * 0.25),
        rot: new THREE.Euler(rng() * 6, rng() * 6, rng() * 6),
        phase: rng() * Math.PI * 2,
      });
    }
    this.group.add(this.fallingPetals);
  }

  private createTrumpetFlowerGeo(): THREE.BufferGeometry {
    const segU = 15;
    const segV = 7;
    const verts: number[] = [];
    const cols: number[] = [];
    const idx: number[] = [];

    const cThroat = new THREE.Color(0xf7c948);
    const cMid = new THREE.Color(0xe66aa4);
    const cEdge = new THREE.Color(0xfad4e6);
    const tmp = new THREE.Color();

    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV;
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU;
        const theta = u * Math.PI * 2;
        const lobe = 1 + 0.32 * Math.pow(Math.abs(Math.sin(theta * 2.5)), 1.6) * smoothVal(0.45, 1.0, v);
        const r = (0.018 + Math.pow(v, 1.65) * 0.14) * lobe;
        const y = v * 0.17;
        const crinkle = Math.sin(theta * 10 + v * 5) * 0.008 * v;
        verts.push(Math.cos(theta) * (r + crinkle), y, Math.sin(theta) * (r + crinkle));

        if (v < 0.35) tmp.copy(cThroat).lerp(cMid, v / 0.35);
        else tmp.copy(cMid).lerp(cEdge, (v - 0.35) / 0.65);
        cols.push(tmp.r, tmp.g, tmp.b);
      }
    }

    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * (segU + 1) + iu;
        const b = (iv + 1) * (segU + 1) + iu;
        const c = (iv + 1) * (segU + 1) + (iu + 1);
        const d = iv * (segU + 1) + (iu + 1);
        idx.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  public update(dt: number, elapsed: number, windStrength: number): void {
    for (let i = 0; i < this.flowerClusters.length; i++) {
      const c = this.flowerClusters[i];
      c.rotation.z = Math.sin(elapsed * 1.4 + i) * 0.04 * windStrength;
      c.rotation.x = Math.cos(elapsed * 1.1 + i * 0.7) * 0.03 * windStrength;
    }

    for (let i = 0; i < this.petalData.length; i++) {
      const p = this.petalData[i];
      p.pos.x += (p.vel.x + Math.sin(elapsed * 1.5 + p.phase) * 0.25 * windStrength) * dt;
      p.pos.y += p.vel.y * dt;
      p.pos.z += (p.vel.z + Math.cos(elapsed * 1.2 + p.phase) * 0.2 * windStrength) * dt;
      p.rot.x += dt * 1.8;
      p.rot.y += dt * 1.2;
      if (p.pos.y < 0.05) {
        p.pos.y = 4.6 + (i % 5) * 0.25;
        p.pos.x = ((i % 7) - 3) * 0.55;
        p.pos.z = (((i * 3) % 7) - 3) * 0.45;
      }
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.copy(p.rot);
      this.dummy.updateMatrix();
      this.fallingPetals.setMatrixAt(i, this.dummy.matrix);
    }
    this.fallingPetals.instanceMatrix.needsUpdate = true;
  }
}

function smoothVal(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

export class MossyTrunk implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private epiphyticFerns: THREE.Group[] = [];

  constructor(x = -7.5, z = -7.0) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y - 0.15, z);

    const rng = mulberry32(1902);
    const bark = createBarkTextures(512, '#443529', '#1c140e', 0.48, 19);
    bark.map.repeat.set(2, 3);
    bark.bumpMap.repeat.set(2, 3);

    const barkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: 0.08,
      roughness: 0.94,
    });

    // Organic sculpted trunk with buttress root flare
    const trunkGeo = new THREE.CylinderGeometry(0.46, 0.85, 5.2, 28, 32);
    trunkGeo.translate(0, 2.6, 0);
    const pos = trunkGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const ang = Math.atan2(vz, vx);
      const rootFlare = Math.exp(-vy * 1.4) * 0.25 * Math.sin(ang * 5 + 0.6);
      const fissure = 0.04 * Math.sin(ang * 12 + vy * 2.2) + 0.025 * Math.cos(ang * 7 - vy * 3.1);
      const leanX = Math.sin(vy * 0.4) * 0.16;
      pos.setXYZ(i, vx * (1 + rootFlare + fissure) + leanX, vy, vz * (1 + rootFlare + fissure));
    }
    trunkGeo.computeVertexNormals();

    const trunk = new THREE.Mesh(trunkGeo, barkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.group.add(trunk);

    // Flaking bark plates (Cartografia da Casca)
    const flakeGeo = new THREE.PlaneGeometry(0.16, 0.28, 3, 4);
    const fPos = flakeGeo.attributes.position;
    for (let i = 0; i < fPos.count; i++) {
      const fy = fPos.getY(i);
      fPos.setZ(i, Math.pow(Math.max(0, -fy / 0.14), 1.6) * 0.035);
    }
    flakeGeo.computeVertexNormals();
    const flakeMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      roughness: 0.9,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 18; i++) {
      const ang = rng() * Math.PI * 2;
      const h = 0.6 + rng() * 3.2;
      const r = THREE.MathUtils.lerp(0.75, 0.48, h / 5.2);
      const flake = new THREE.Mesh(flakeGeo, flakeMat);
      flake.position.set(Math.cos(ang) * r + Math.sin(h * 0.4) * 0.16, h, Math.sin(ang) * r);
      flake.rotation.y = -ang + Math.PI / 2;
      flake.rotation.x = 0.14;
      this.group.add(flake);
    }

    // Instanced bryophyte moss tufts (3,200 tufts)
    const mossGeo = new THREE.ConeGeometry(0.018, 0.055, 4);
    mossGeo.translate(0, 0.027, 0);
    const mossMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const mossCount = 3200;
    const moss = new THREE.InstancedMesh(mossGeo, mossMat, mossCount);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();

    for (let i = 0; i < mossCount; i++) {
      const ang = (rng() - 0.5) * Math.PI * 1.5 + 0.6; // mostly shaded/north-east face
      const h = 0.15 + Math.pow(rng(), 1.35) * 3.8;
      const r = THREE.MathUtils.lerp(0.84, 0.48, h / 5.2) + 0.015;
      const nx = Math.cos(ang);
      const nz = Math.sin(ang);
      dummy.position.set(nx * r + Math.sin(h * 0.4) * 0.16, h, nz * r);
      dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0.35 + rng() * 0.3, nz).normalize());
      const sc = 0.7 + rng() * 1.1;
      dummy.scale.set(sc, sc * (0.7 + rng() * 0.8), sc);
      dummy.updateMatrix();
      moss.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.26 + (rng() - 0.5) * 0.05, 0.52 + rng() * 0.2, 0.22 + rng() * 0.18);
      moss.setColorAt(i, col);
    }
    moss.instanceMatrix.needsUpdate = true;
    if (moss.instanceColor) moss.instanceColor.needsUpdate = true;
    this.group.add(moss);

    // Epiphytic ferns growing out of the mossy bark
    const fernMat = new THREE.MeshStandardMaterial({ color: 0x3b7b31, roughness: 0.58, side: THREE.DoubleSide });
    const frondGeo = new THREE.PlaneGeometry(0.14, 0.55, 2, 6);
    frondGeo.translate(0, 0.275, 0);
    const fp = frondGeo.attributes.position;
    for (let i = 0; i < fp.count; i++) {
      const t = fp.getY(i) / 0.55;
      fp.setX(i, fp.getX(i) * Math.sin(Math.PI * (0.1 + 0.85 * t)));
      fp.setZ(i, t * t * 0.24);
    }
    frondGeo.computeVertexNormals();

    for (const fh of [1.25, 2.35]) {
      const fernGroup = new THREE.Group();
      fernGroup.position.set(0.55, fh, 0.35);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(frondGeo, fernMat);
        frond.rotation.y = (f / 6) * Math.PI * 2;
        frond.rotation.x = 0.65 + (f % 2) * 0.25;
        frond.castShadow = true;
        fernGroup.add(frond);
      }
      this.epiphyticFerns.push(fernGroup);
      this.group.add(fernGroup);
    }
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    for (let i = 0; i < this.epiphyticFerns.length; i++) {
      this.epiphyticFerns[i].rotation.z = Math.sin(elapsed * 1.5 + i * 1.2) * 0.05 * windStrength;
    }
  }
}

export class DryBranch {
  public readonly group = new THREE.Group();

  constructor(x = -5.2, z = -7.6) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y + 0.12, z);
    this.group.rotation.set(0.08, 0.72, -0.05);

    const woodBark = createBarkTextures(256, '#6e6255', '#322920', 0.08, 777);
    const mat = new THREE.MeshStandardMaterial({
      map: woodBark.map,
      bumpMap: woodBark.bumpMap,
      bumpScale: 0.05,
      roughness: 0.9,
    });

    const mainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.3, 0.05, 0.1),
      new THREE.Vector3(-0.4, 0.16, -0.08),
      new THREE.Vector3(0.5, 0.28, 0.06),
      new THREE.Vector3(1.25, 0.44, -0.1),
    ]);
    const main = new THREE.Mesh(createTaperedTube(mainCurve, 0.14, 0.05, 16, 10, 0.1), mat);
    main.castShadow = true;
    main.receiveShadow = true;
    this.group.add(main);

    const fork1 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.17, -0.05),
      new THREE.Vector3(0.15, 0.42, 0.35),
      new THREE.Vector3(0.45, 0.65, 0.62),
    ]);
    const b1 = new THREE.Mesh(createTaperedTube(fork1, 0.065, 0.015, 10, 8, 0.08), mat);
    b1.castShadow = true;
    this.group.add(b1);

    const fork2 = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.45, 0.27, 0.04),
      new THREE.Vector3(0.78, 0.54, -0.32),
      new THREE.Vector3(1.05, 0.74, -0.52),
    ]);
    const b2 = new THREE.Mesh(createTaperedTube(fork2, 0.045, 0.012, 10, 7, 0.06), mat);
    b2.castShadow = true;
    this.group.add(b2);
  }
}

export class PineConeBranch {
  public readonly group = new THREE.Group();

  constructor(x = -8.8, z = -4.5) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y + 0.18, z);
    this.group.rotation.y = 0.65;

    const rng = mulberry32(4301);
    const bark = createBarkTextures(256, '#5c4330', '#2b1c12', 0.12, 43);
    const barkMat = new THREE.MeshStandardMaterial({
      map: bark.map,
      bumpMap: bark.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
    });

    // Conifer branch
    const branchCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.9, -0.08, 0),
      new THREE.Vector3(-0.2, 0.18, 0.04),
      new THREE.Vector3(0.55, 0.34, -0.02),
    ]);
    const branch = new THREE.Mesh(createTaperedTube(branchCurve, 0.07, 0.028, 12, 8, 0.07), barkMat);
    branch.castShadow = true;
    this.group.add(branch);

    // Instanced pine needle fascicles
    const needleGeo = new THREE.ConeGeometry(0.005, 0.22, 3);
    needleGeo.translate(0, 0.11, 0);
    const needleMat = new THREE.MeshStandardMaterial({ color: 0x264c23, roughness: 0.55 });
    const needleCount = 240;
    const needles = new THREE.InstancedMesh(needleGeo, needleMat, needleCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < needleCount; i++) {
      const t = 0.15 + rng() * 0.82;
      const pt = branchCurve.getPointAt(t);
      const ang = rng() * Math.PI * 2;
      dummy.position.copy(pt);
      dummy.rotation.set((rng() - 0.5) * 0.9, ang, 0.5 + rng() * 0.7);
      dummy.scale.setScalar(0.8 + rng() * 0.5);
      dummy.updateMatrix();
      needles.setMatrixAt(i, dummy.matrix);
    }
    needles.instanceMatrix.needsUpdate = true;
    this.group.add(needles);

    // Fibonacci Golden-Angle Pine Cone (137.507764 deg)
    const coneGroup = new THREE.Group();
    coneGroup.position.set(0.18, 0.28, 0.05);
    coneGroup.rotation.set(0.45, 0.2, -0.35);

    const scaleGeo = new THREE.BoxGeometry(0.065, 0.016, 0.11, 3, 1, 4);
    scaleGeo.translate(0, 0, 0.055);
    const sp = scaleGeo.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const sz = sp.getZ(i);
      const t = sz / 0.11;
      sp.setX(i, sp.getX(i) * (0.45 + 0.85 * Math.sin(Math.PI * (0.15 + 0.7 * t))));
      sp.setY(i, sp.getY(i) * (0.6 + 0.8 * t) + t * t * 0.018);
    }
    scaleGeo.computeVertexNormals();

    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x6f482b,
      roughness: 0.72,
    });
    const scaleCount = 88;
    const scales = new THREE.InstancedMesh(scaleGeo, scaleMat, scaleCount);
    scales.castShadow = true;
    const goldenAngle = 137.507764 * (Math.PI / 180);
    const col = new THREE.Color();

    for (let i = 0; i < scaleCount; i++) {
      const t = i / (scaleCount - 1);
      const angle = i * goldenAngle;
      const yOff = t * 0.34;
      const coreR = 0.02 + Math.sin(t * Math.PI) * 0.042;
      dummy.position.set(Math.cos(angle) * coreR, yOff, Math.sin(angle) * coreR);
      dummy.rotation.set(0, -angle + Math.PI / 2, 0);
      dummy.rotateX(-0.55 - (1 - t) * 0.25);
      const sc = 0.55 + Math.sin(t * Math.PI) * 0.65;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      scales.setMatrixAt(i, dummy.matrix);
      col.setHSL(0.068, 0.45, 0.22 + t * 0.14);
      scales.setColorAt(i, col);
    }
    scales.instanceMatrix.needsUpdate = true;
    if (scales.instanceColor) scales.instanceColor.needsUpdate = true;
    coneGroup.add(scales);
    this.group.add(coneGroup);
  }
}
