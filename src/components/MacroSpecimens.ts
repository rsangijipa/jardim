import * as THREE from 'three';
import { getTerrainHeight, mulberry32 } from '../utils/noise';
import { createLeafVeinTexture, createSoftGlowTexture } from '../utils/proceduralTextures';
import type { UpdatableComponent } from '../types/garden';

export class OrchidCattleya implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private flowerHead = new THREE.Group();

  constructor(x = -6.82, y = 2.0, z = -6.35) {
    this.group.position.set(x, y, z);
    this.group.rotation.y = 0.78;

    // Pseudobulb & leathery epiphytic leaves
    const orchidLeaf = createLeafVeinTexture(128, '#305536', '#7f9d54', '#477045');
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x4b742f, roughness: 0.52 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.038, 12, 10), bulbMat);
    bulb.scale.set(0.75, 2.3, 0.75);
    this.group.add(bulb);

    const leafGeo = new THREE.PlaneGeometry(0.085, 0.28, 3, 6);
    leafGeo.translate(0, 0.14, 0);
    for (const s of [-1, 1]) {
      const lf = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ map: orchidLeaf.map, bumpMap: orchidLeaf.bumpMap, bumpScale: 0.016, roughness: 0.47, side: THREE.DoubleSide }));
      lf.position.y = 0.06;
      lf.rotation.set(0.45, s * 0.4, s * 0.35);
      this.group.add(lf);
    }

    // Twisted ovary/pedicel
    const pedCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.08, 0),
      new THREE.Vector3(0, 0.19, 0.09),
      new THREE.Vector3(0, 0.22, 0.22),
    ]);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(pedCurve, 10, 0.009, 6, false), bulbMat));

    this.flowerHead.position.set(0, 0.22, 0.22);
    const tepalMat = new THREE.MeshPhysicalMaterial({
      color: 0xe68cc7,
      roughness: 0.55,
      sheen: 0.65,
      sheenColor: new THREE.Color(0xffcef0),
      emissive: 0x4f0e38,
      emissiveIntensity: 0.2,
      side: THREE.DoubleSide,
    });

    // 3 Sepals (dorsal + 2 lateral)
    const sepalGeo = new THREE.PlaneGeometry(0.055, 0.17, 4, 8);
    sepalGeo.translate(0, 0.085, 0);
    for (const ang of [0, 2.25, -2.25]) {
      const sep = new THREE.Mesh(sepalGeo, tepalMat);
      sep.rotation.z = ang;
      sep.rotation.x = -0.18;
      this.flowerHead.add(sep);
    }

    // 2 Ruffled broad lateral petals
    const petalGeo = new THREE.PlaneGeometry(0.11, 0.16, 8, 10);
    petalGeo.translate(0, 0.08, 0);
    const pp = petalGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const px = pp.getX(i);
      const py = pp.getY(i);
      const v = py / 0.16;
      pp.setX(i, px * Math.sin(Math.PI * (0.2 + 0.75 * v)));
      pp.setZ(i, Math.sin(py * 90 + px * 50) * 0.012 * Math.abs(px / 0.055));
    }
    petalGeo.computeVertexNormals();
    for (const ang of [1.22, -1.22]) {
      const pet = new THREE.Mesh(petalGeo, tepalMat);
      pet.rotation.z = ang;
      pet.rotation.x = -0.12;
      this.flowerHead.add(pet);
    }

    // Tubular frilled labellum with deep magenta & golden throat
    const labGeo = new THREE.ConeGeometry(0.068, 0.15, 16, 6, true);
    labGeo.rotateX(-Math.PI / 2);
    labGeo.translate(0, -0.02, 0.06);
    const labMat = new THREE.MeshPhysicalMaterial({
      color: 0xa2105e,
      emissive: 0x450528,
      emissiveIntensity: 0.3,
      roughness: 0.5,
      sheen: 0.7,
      side: THREE.DoubleSide,
    });
    const lab = new THREE.Mesh(labGeo, labMat);
    const throat = new THREE.Mesh(
      new THREE.SphereGeometry(0.024, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xf7c53b, emissive: 0x805208, emissiveIntensity: 0.35 })
    );
    throat.position.set(0, -0.015, 0.04);
    const column = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.014, 0.06, 10),
      new THREE.MeshStandardMaterial({ color: 0xfbe8f3, roughness: 0.4 })
    );
    column.rotation.x = Math.PI / 2;
    column.position.set(0, 0.005, 0.045);

    this.flowerHead.add(lab, throat, column);
    this.group.add(this.flowerHead);
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.flowerHead.rotation.z = Math.sin(elapsed * 1.5) * 0.045 * windStrength;
  }
}

export class CosmosPatch implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private stems: THREE.Group[] = [];

  constructor(x = 1.6, z = 7.6) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const rng = mulberry32(2801);
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4b7733, roughness: 0.75 });
    const discMat = new THREE.MeshStandardMaterial({ color: 0xe89c14, roughness: 0.65 });
    const petalMat = new THREE.MeshPhysicalMaterial({
      color: 0xff6f1c,
      emissive: 0x702104,
      emissiveIntensity: 0.25,
      roughness: 0.58,
      sheen: 0.4,
      side: THREE.DoubleSide,
    });

    const petalGeo = new THREE.PlaneGeometry(0.058, 0.13, 3, 5);
    petalGeo.translate(0, 0.065, 0);
    const pp = petalGeo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const py = pp.getY(i);
      const v = py / 0.13;
      pp.setX(i, pp.getX(i) * (0.45 + 0.75 * v));
      pp.setZ(i, Math.sin(v * Math.PI) * 0.012);
    }
    petalGeo.computeVertexNormals();

    for (let c = 0; c < 6; c++) {
      const st = new THREE.Group();
      const ox = (rng() - 0.5) * 0.85;
      const oz = (rng() - 0.5) * 0.85;
      const h = 0.52 + rng() * 0.36;
      st.position.set(ox, 0, oz);

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3((rng() - 0.5) * 0.08, h * 0.5, (rng() - 0.5) * 0.08),
        new THREE.Vector3((rng() - 0.5) * 0.14, h, (rng() - 0.5) * 0.14),
      ]);
      st.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.008, 5, false), stemMat));

      const bloom = new THREE.Group();
      bloom.position.copy(curve.getPoint(1));
      bloom.rotation.x = 0.35 + (rng() - 0.5) * 0.25;
      bloom.rotation.y = rng() * Math.PI * 2;
      bloom.add(new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), discMat));

      for (let p = 0; p < 8; p++) {
        const pm = new THREE.Mesh(petalGeo, petalMat);
        pm.rotation.y = (p / 8) * Math.PI * 2;
        pm.rotation.x = 1.25;
        pm.castShadow = true;
        bloom.add(pm);
      }
      st.add(bloom);
      this.stems.push(st);
      this.group.add(st);
    }
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    for (let i = 0; i < this.stems.length; i++) {
      this.stems[i].rotation.z = Math.sin(elapsed * 2.0 + i * 1.1) * 0.06 * windStrength;
    }
  }
}

export class PinkLilyFlower implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private head = new THREE.Group();

  constructor(x = 1.4, z = 2.2) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b6e2d, roughness: 0.65 });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.04, 0.28, 0.04),
      new THREE.Vector3(0.02, 0.54, 0.08),
    ]);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.014, 7, false), stemMat));

    // Basal leaves
    const leafGeo = new THREE.PlaneGeometry(0.09, 0.34, 2, 5);
    leafGeo.translate(0, 0.17, 0);
    for (let i = 0; i < 6; i++) {
      const lf = new THREE.Mesh(leafGeo, new THREE.MeshStandardMaterial({ color: 0x326328, roughness: 0.45, side: THREE.DoubleSide }));
      lf.rotation.y = (i / 6) * Math.PI * 2;
      lf.rotation.x = 0.85;
      this.group.add(lf);
    }

    this.head.position.copy(curve.getPoint(1));
    this.head.rotation.x = 0.42;

    // 6-tepaled pink-magenta lily bloom with pale green throat & golden pollen stamens
    const petalGeo = new THREE.PlaneGeometry(0.11, 0.26, 6, 10);
    petalGeo.translate(0, 0.13, 0);
    const pos = petalGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cBase = new THREE.Color(0xc5e0a2);
    const cMid = new THREE.Color(0xe35599);
    const cTip = new THREE.Color(0xf9cce2);
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const v = pos.getY(i) / 0.26;
      pos.setX(i, pos.getX(i) * Math.sin(Math.PI * (0.15 + 0.8 * v)));
      pos.setZ(i, -Math.pow(v, 1.8) * 0.06);
      if (v < 0.25) tmp.copy(cBase).lerp(cMid, v / 0.25);
      else tmp.copy(cMid).lerp(cTip, (v - 0.25) / 0.75);
      cols[i * 3] = tmp.r;
      cols[i * 3 + 1] = tmp.g;
      cols[i * 3 + 2] = tmp.b;
    }
    petalGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    petalGeo.computeVertexNormals();

    const petalMat = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.6,
      clearcoat: 0.2,
      sheen: 0.5,
      side: THREE.DoubleSide,
    });
    for (let p = 0; p < 6; p++) {
      const pm = new THREE.Mesh(petalGeo, petalMat);
      pm.rotation.z = (p / 6) * Math.PI * 2;
      pm.rotation.x = -0.58 - (p % 2) * 0.12;
      pm.castShadow = true;
      this.head.add(pm);
    }

    // 6 golden-pollen stamens
    const antherMat = new THREE.MeshStandardMaterial({ color: 0xf2a922, roughness: 0.7 });
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const fil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.003, 0.004, 0.14, 5),
        new THREE.MeshStandardMaterial({ color: 0xf8dce8 })
      );
      fil.position.set(Math.cos(a) * 0.025, 0.01, 0.07);
      fil.rotation.x = Math.PI / 2 - 0.2;
      fil.rotation.z = a;
      const ant = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), antherMat);
      ant.scale.set(0.6, 1.5, 0.6);
      ant.position.set(Math.cos(a) * 0.04, 0.02, 0.14);
      this.head.add(fil, ant);
    }
    this.group.add(this.head);
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.head.rotation.z = Math.sin(elapsed * 1.4) * 0.04 * windStrength;
  }
}

export class BacklitLeaf implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private leafPivot = new THREE.Group();

  constructor(x = -1.5, z = 5.2) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    // Forked woody twig
    const twigMat = new THREE.MeshStandardMaterial({ color: 0x4b3928, roughness: 0.88 });
    const twigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.05, 0.25, -0.02),
      new THREE.Vector3(0.14, 0.46, 0.04),
    ]);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(twigCurve, 10, 0.016, 6, false), twigMat));

    // Anthocyanin-rich backlit translucent leaf texture with caterpillar bite cutouts
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 256, 0, 0);
    g.addColorStop(0, '#4f7a2c');
    g.addColorStop(0.55, '#a85a2a');
    g.addColorStop(1, '#8c2329');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);

    // Veins
    ctx.strokeStyle = '#d9b56a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(128, 256);
    ctx.lineTo(128, 12);
    ctx.stroke();
    ctx.lineWidth = 1.5;
    for (let i = 1; i <= 7; i++) {
      const vy = 256 - i * 32;
      ctx.beginPath();
      ctx.moveTo(128, vy);
      ctx.quadraticCurveTo(180, vy - 12, 224, vy - 28);
      ctx.moveTo(128, vy);
      ctx.quadraticCurveTo(76, vy - 12, 32, vy - 28);
      ctx.stroke();
    }

    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = 256;
    alphaCanvas.height = 256;
    const actx = alphaCanvas.getContext('2d')!;
    actx.fillStyle = '#000';
    actx.fillRect(0, 0, 256, 256);
    actx.fillStyle = '#fff';
    actx.beginPath();
    actx.moveTo(128, 250);
    actx.bezierCurveTo(220, 220, 235, 95, 128, 10);
    actx.bezierCurveTo(21, 95, 36, 220, 128, 250);
    actx.fill();
    // Caterpillar bite holes
    actx.fillStyle = '#000';
    actx.beginPath();
    actx.arc(172, 110, 16, 0, Math.PI * 2);
    actx.arc(88, 152, 11, 0, Math.PI * 2);
    actx.fill();

    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    const alphaMap = new THREE.CanvasTexture(alphaCanvas);

    const leafGeo = new THREE.PlaneGeometry(0.32, 0.44, 10, 14);
    leafGeo.translate(0, 0.22, 0);
    const lp = leafGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const v = lp.getY(i) / 0.44;
      lp.setZ(i, Math.sin(v * Math.PI) * 0.045);
    }
    leafGeo.computeVertexNormals();

    const leafMat = new THREE.MeshPhysicalMaterial({
      map,
      alphaMap,
      alphaTest: 0.45,
      roughness: 0.42,
      transmission: 0.28,
      thickness: 0.02,
      emissive: 0x6b2c12,
      emissiveIntensity: 0.28,
      side: THREE.DoubleSide,
    });

    this.leafPivot.position.copy(twigCurve.getPoint(1));
    const leafMesh = new THREE.Mesh(leafGeo, leafMat);
    leafMesh.rotation.x = 0.82;
    leafMesh.rotation.y = 0.35;
    leafMesh.castShadow = true;
    this.leafPivot.add(leafMesh);

    // 3 glistening dewdrops on the leaf
    const dewMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      transmission: 0.94,
      ior: 1.333,
      roughness: 0.02,
      clearcoat: 1.0,
    });
    for (const [dx, dy, dz] of [
      [-0.03, 0.18, 0.045],
      [0.02, 0.26, 0.042],
      [0.0, 0.11, 0.035],
    ]) {
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), dewMat);
      drop.position.set(dx, dy, dz);
      leafMesh.add(drop);
    }

    this.group.add(this.leafPivot);
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.leafPivot.rotation.z = Math.sin(elapsed * 2.1) * 0.08 * windStrength;
    this.leafPivot.rotation.x = Math.cos(elapsed * 1.6) * 0.04 * windStrength;
  }
}

export class MushroomLamellae implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private spores: THREE.Points;

  constructor(x = -6.3, z = -5.6) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const capMat = new THREE.MeshPhysicalMaterial({
      color: 0xc87d4b,
      roughness: 0.36,
      clearcoat: 0.45,
    });
    const stipeMat = new THREE.MeshStandardMaterial({ color: 0xeae0cf, roughness: 0.82 });
    const gillMat = new THREE.MeshStandardMaterial({ color: 0xd6c3a5, roughness: 0.75, side: THREE.DoubleSide });

    const specs = [
      { ox: 0, oz: 0, sc: 1.0, tilt: 0.08 },
      { ox: 0.22, oz: 0.14, sc: 0.68, tilt: -0.14 },
      { ox: -0.18, oz: 0.16, sc: 0.52, tilt: 0.18 },
    ];

    for (const s of specs) {
      const mush = new THREE.Group();
      mush.position.set(s.ox, 0, s.oz);
      mush.scale.setScalar(s.sc);
      mush.rotation.z = s.tilt;

      // Fibrous stipe
      const stipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 0.28, 12), stipeMat);
      stipe.position.y = 0.14;
      stipe.castShadow = true;
      mush.add(stipe);

      // Dome pileus cap
      const capGeo = new THREE.SphereGeometry(0.16, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
      capGeo.scale(1, 0.58, 1);
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.y = 0.25;
      cap.castShadow = true;
      mush.add(cap);

      // Radial primary & secondary gills underneath
      const gillGeo = new THREE.PlaneGeometry(0.125, 0.032);
      gillGeo.translate(0.065, -0.015, 0);
      const gillCount = 32;
      const gills = new THREE.InstancedMesh(gillGeo, gillMat, gillCount);
      const dummy = new THREE.Object3D();
      for (let g = 0; g < gillCount; g++) {
        dummy.position.set(0, 0.26, 0);
        dummy.rotation.set(0, (g / gillCount) * Math.PI * 2, 0);
        dummy.scale.set(g % 2 === 0 ? 1.0 : 0.65, 1, 1);
        dummy.updateMatrix();
        gills.setMatrixAt(g, dummy.matrix);
      }
      gills.instanceMatrix.needsUpdate = true;
      mush.add(gills);

      this.group.add(mush);
    }

    // Floating basidiospore motes
    const rng = mulberry32(551);
    const sporeCount = 36;
    const pts = new Float32Array(sporeCount * 3);
    for (let i = 0; i < sporeCount; i++) {
      pts[i * 3] = (rng() - 0.5) * 0.6;
      pts[i * 3 + 1] = 0.05 + rng() * 0.5;
      pts[i * 3 + 2] = (rng() - 0.5) * 0.6;
    }
    const sporeGeo = new THREE.BufferGeometry();
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
    this.spores = new THREE.Points(
      sporeGeo,
      new THREE.PointsMaterial({
        size: 0.018,
        map: createSoftGlowTexture(64),
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        color: 0xf7ebd2,
      })
    );
    this.group.add(this.spores);
  }

  public update(dt: number, elapsed: number, windStrength: number): void {
    const pos = this.spores.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) + dt * 0.08;
      const x = pos.getX(i) + Math.sin(elapsed + i) * dt * 0.05 * windStrength;
      if (y > 0.65) y = 0.05;
      pos.setXY(i, x, y);
    }
    pos.needsUpdate = true;
  }
}

export class DewdropFlower implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private flower = new THREE.Group();

  constructor(x = -0.4, z = 6.4) {
    const y = getTerrainHeight(x, z);
    this.group.position.set(x, y, z);

    const stemMat = new THREE.MeshStandardMaterial({ color: 0x3f7531, roughness: 0.65 });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.02, 0.2, 0.02),
      new THREE.Vector3(0, 0.4, 0),
    ]);
    this.group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.01, 6, false), stemMat));

    this.flower.position.set(0, 0.4, 0);
    const petalMat = new THREE.MeshPhysicalMaterial({
      color: 0x99c2ff,
      roughness: 0.45,
      sheen: 0.5,
      side: THREE.DoubleSide,
    });
    const petalGeo = new THREE.PlaneGeometry(0.09, 0.16, 4, 6);
    petalGeo.translate(0, 0.08, 0);
    for (let p = 0; p < 6; p++) {
      const pm = new THREE.Mesh(petalGeo, petalMat);
      pm.rotation.y = (p / 6) * Math.PI * 2;
      pm.rotation.x = 1.1;
      this.flower.add(pm);
    }

    // Crystal-clear refractive dewdrop sphere ("Um Mundo Dentro do Orvalho")
    const dewMat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf6ff,
      transmission: 0.96,
      ior: 1.333,
      roughness: 0.01,
      thickness: 0.12,
      clearcoat: 1.0,
    });
    const dewdrop = new THREE.Mesh(new THREE.SphereGeometry(0.048, 24, 18), dewMat);
    dewdrop.position.set(0.01, 0.045, 0.02);
    this.flower.add(dewdrop);

    this.group.add(this.flower);
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.flower.rotation.z = Math.sin(elapsed * 1.8) * 0.035 * windStrength;
  }
}
