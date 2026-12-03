import * as THREE from 'three';
import { mergeStaticTree } from '../engine/mergeStaticMeshes';
import { getAgedWoodMaterial, getOxidizedIronMaterial } from '../materials/NaturalMaterials';
import { mulberry32 } from '../utils/noise';
import { makeCanvas } from '../utils/proceduralTextures';
import type { UpdatableComponent } from '../types/garden';

function createOakLeafClusterTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  const rng = mulberry32(713);
  const palette = ['#4f7a2e', '#5f8c36', '#3e6526', '#6f9a3e'];
  for (let i = 0; i < 24; i++) {
    const cx = 64 + (rng() - 0.5) * 68;
    const cy = 64 + (rng() - 0.5) * 68;
    const rx = 12 + rng() * 10;
    const ry = 7 + rng() * 6;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rng() * Math.PI * 2);
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Faithful 1:1 lakeside Treehouse ("Casa da Árvore — Território dos Vínculos")
 * adapted from componentes/territorio-dos-vinculos/assets/casaArvore-rQfUvKsr.js.
 */
export class TreehouseCabin implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private swingPivot = new THREE.Group();
  private owlHead = new THREE.Group();

  constructor() {
    this.group.rotation.y = 1.15; // Face east-southeast across the lake

    const barkMat = getAgedWoodMaterial(0x5b4634, 211);
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x8b6746, roughness: 0.86 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: 0xa47449, roughness: 0.82 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x563922, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x453b32, roughness: 0.9 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb39a72, roughness: 0.95 });
    const ironMat = getOxidizedIronMaterial(0x2b2a28);
    const windowMat = new THREE.MeshStandardMaterial({
      color: 0x2a1c10,
      emissive: 0xffb062,
      emissiveIntensity: 1.25,
      roughness: 0.25,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffe2b0,
      emissive: 0xffb45c,
      emissiveIntensity: 2.0,
      roughness: 0.3,
    });

    const rng = mulberry32(5521);

    // 1. Ancient Oak Trunk & Buttress Roots
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.15, 0),
      new THREE.Vector3(0.05, 1.1, 0.03),
      new THREE.Vector3(-0.08, 2.4, 0.05),
      new THREE.Vector3(0.03, 3.7, -0.05),
      new THREE.Vector3(0.1, 5.0, 0),
    ]);
    const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 16, 0.56, 10, false), barkMat);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.group.add(trunk);

    const rootBase = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.82, 1.1, 10), barkMat);
    rootBase.position.y = 0.45;
    rootBase.castShadow = true;
    rootBase.receiveShadow = true;
    this.group.add(rootBase);

    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.2;
      const rCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(a) * 0.45, 0.72, Math.sin(a) * 0.45),
        new THREE.Vector3(Math.cos(a) * 0.95, 0.26, Math.sin(a) * 0.95),
        new THREE.Vector3(Math.cos(a) * 1.48, -0.08, Math.sin(a) * 1.48),
      ]);
      const root = new THREE.Mesh(new THREE.TubeGeometry(rCurve, 8, 0.14, 6, false), barkMat);
      root.castShadow = true;
      root.receiveShadow = true;
      this.group.add(root);
    }

    // 2. Canopy Branches & Airy Leaf Clusters
    const canopyCenters: { c: THREE.Vector3; r: number }[] = [
      { c: new THREE.Vector3(0, 5.4, 0), r: 1.55 },
      { c: new THREE.Vector3(0.85, 4.9, 0.75), r: 1.25 },
      { c: new THREE.Vector3(-0.9, 4.85, -0.65), r: 1.25 },
    ];
    for (let b = 0; b < 7; b++) {
      const t = 0.56 + (b / 7) * 0.4;
      const start = trunkCurve.getPoint(t);
      const ang = b * 2.39 + 0.4;
      const dir = new THREE.Vector3(Math.cos(ang), 0.55 + rng() * 0.4, Math.sin(ang)).normalize();
      const len = 1.9 + rng() * 1.1;
      const end = start.clone().addScaledVector(dir, len);
      const limb = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([start, start.clone().lerp(end, 0.5).add(new THREE.Vector3(0, 0.12, 0)), end]), 8, 0.14, 7, false), barkMat);
      limb.castShadow = true;
      this.group.add(limb);
      canopyCenters.push({ c: end, r: 1.1 + rng() * 0.45 });
    }

    const leafTex = createOakLeafClusterTexture();
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex,
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      roughness: 0.72,
    });
    const leafCount = 220;
    const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.76, 0.76), leafMat, leafCount);
    const dummy = new THREE.Object3D();
    const leafColor = new THREE.Color();
    for (let i = 0; i < leafCount; i++) {
      const cluster = canopyCenters[i % canopyCenters.length];
      const u = rng() * 2 - 1;
      const th = rng() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const rad = cluster.r * Math.cbrt(0.35 + rng() * 0.65);
      dummy.position.set(
        cluster.c.x + s * Math.cos(th) * rad,
        cluster.c.y + u * rad * 0.62,
        cluster.c.z + s * Math.sin(th) * rad
      );
      dummy.rotation.set(rng() * Math.PI * 2, rng() * Math.PI * 2, rng() * Math.PI * 2);
      dummy.scale.setScalar(0.72 + rng() * 0.62);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      const shade = 0.78 + rng() * 0.28;
      leaves.setColorAt(i, leafColor.setRGB(shade * 0.95, shade, shade * 0.88));
    }
    leaves.castShadow = true;
    leaves.receiveShadow = true;
    this.group.add(leaves);

    // 3. Elevated Deck & Support Struts (scaled ~0.52x from original Pe=4.8 -> y=2.5)
    const S = 0.52;
    const deckY = 4.8 * S;
    const deckGroup = new THREE.Group();

    const deckPlank = new THREE.Mesh(new THREE.BoxGeometry(7.2 * S, 0.16 * S, 8.0 * S), deckMat);
    deckPlank.position.set(0, deckY, 1.45 * S);
    deckPlank.castShadow = true;
    deckPlank.receiveShadow = true;
    deckGroup.add(deckPlank);

    // Diagonal timber struts from trunk to deck corners
    const up = new THREE.Vector3(0, 1, 0);
    for (const [sx, sz] of [[-3.3, -2.3], [3.3, -2.3], [-3.3, 5.1], [3.3, 5.1], [0, 5.1], [0, -2.3]]) {
      const top = new THREE.Vector3(sx * S, deckY - 0.04, sz * S);
      const bot = new THREE.Vector3(sx * 0.15 * S, 2.55 * S, sz * 0.12 * S);
      const axis = top.clone().sub(bot);
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, axis.length(), 6), trimMat);
      strut.position.copy(bot).lerp(top, 0.5);
      strut.quaternion.setFromUnitVectors(up, axis.normalize());
      strut.castShadow = true;
      deckGroup.add(strut);
    }

    // Perimeter balustrade railings (with front ladder opening)
    const addRailSegment = (x0: number, z0: number, x1: number, z1: number, posts: number) => {
      for (let i = 0; i <= posts; i++) {
        const t = i / posts;
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), trimMat);
        post.position.set(THREE.MathUtils.lerp(x0, x1, t), deckY + 0.28, THREE.MathUtils.lerp(z0, z1, t));
        post.castShadow = true;
        deckGroup.add(post);
      }
      const len = Math.hypot(x1 - x0, z1 - z0);
      const ang = Math.atan2(x1 - x0, z1 - z0);
      for (const hOff of [0.26, 0.49]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.04, len), trimMat);
        rail.position.set((x0 + x1) * 0.5, deckY + hOff, (z0 + z1) * 0.5);
        rail.rotation.y = ang;
        deckGroup.add(rail);
      }
    };
    addRailSegment(-3.55 * S, -2.55 * S, 3.55 * S, -2.55 * S, 5);
    addRailSegment(-3.55 * S, -2.55 * S, -3.55 * S, 5.4 * S, 6);
    addRailSegment(3.55 * S, -2.55 * S, 3.55 * S, 5.4 * S, 6);
    addRailSegment(-3.55 * S, 5.4 * S, -0.8 * S, 5.4 * S, 3);
    addRailSegment(0.8 * S, 5.4 * S, 3.55 * S, 5.4 * S, 3);

    // 4. Timber Cabin (walls, door, pitched shingle roof, chimney & 4 glowing windows)
    const cabW = 3.8 * S;
    const cabD = 2.8 * S;
    const cabH = 2.3 * S;
    const cabZ0 = 1.5 * S;
    const cabZ1 = 4.3 * S;
    const cabZC = (cabZ0 + cabZ1) * 0.5;
    const wallY = deckY + 0.04 + cabH * 0.5;
    const wallT = 0.07;

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(cabW, cabH, wallT), cabinMat);
    backWall.position.set(0, wallY, cabZ0 + wallT * 0.5);
    backWall.castShadow = true;
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, cabH, cabD), cabinMat);
    leftWall.position.set(-cabW * 0.5 + wallT * 0.5, wallY, cabZC);
    leftWall.castShadow = true;
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, cabH, cabD), cabinMat);
    rightWall.position.set(cabW * 0.5 - wallT * 0.5, wallY, cabZC);
    rightWall.castShadow = true;

    const doorW = 0.9 * S;
    const doorH = 1.85 * S;
    const sideW = (cabW - doorW) * 0.5;
    const frontL = new THREE.Mesh(new THREE.BoxGeometry(sideW, cabH, wallT), cabinMat);
    frontL.position.set(-cabW * 0.5 + sideW * 0.5, wallY, cabZ1 - wallT * 0.5);
    const frontR = new THREE.Mesh(new THREE.BoxGeometry(sideW, cabH, wallT), cabinMat);
    frontR.position.set(cabW * 0.5 - sideW * 0.5, wallY, cabZ1 - wallT * 0.5);
    const frontTop = new THREE.Mesh(new THREE.BoxGeometry(doorW, cabH - doorH, wallT), cabinMat);
    frontTop.position.set(0, deckY + 0.04 + doorH + (cabH - doorH) * 0.5, cabZ1 - wallT * 0.5);
    const ajarDoor = new THREE.Mesh(new THREE.BoxGeometry(doorW * 0.92, doorH * 0.97, 0.035), trimMat);
    ajarDoor.position.set(-doorW * 0.14, deckY + 0.04 + doorH * 0.5, cabZ1 + 0.14);
    ajarDoor.rotation.y = -0.6;
    deckGroup.add(backWall, leftWall, rightWall, frontL, frontR, frontTop, ajarDoor);

    // Triangular roof gables + pitched roof planes + chimney
    const gableH = 1.25 * S;
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-cabW * 0.5 - 0.03, 0);
    gableShape.lineTo(cabW * 0.5 + 0.03, 0);
    gableShape.lineTo(0, gableH);
    gableShape.closePath();
    const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: wallT, bevelEnabled: false });
    for (const gz of [cabZ0, cabZ1 - wallT]) {
      const gable = new THREE.Mesh(gableGeo, cabinMat);
      gable.position.set(0, deckY + 0.04 + cabH, gz);
      gable.castShadow = true;
      deckGroup.add(gable);
    }

    const roofLen = cabD + 0.9 * S;
    const slopeLen = Math.hypot(cabW * 0.5 + 0.45 * S, gableH);
    const slopeAng = Math.atan2(gableH, cabW * 0.5 + 0.03);
    for (const s of [-1, 1]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.05, 0.06, roofLen), roofMat);
      panel.position.set(s * (cabW * 0.25 + 0.08), deckY + 0.04 + cabH + gableH * 0.5, cabZC);
      panel.rotation.z = -s * slopeAng;
      panel.castShadow = true;
      panel.receiveShadow = true;
      deckGroup.add(panel);
    }
    const ridgeCap = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, roofLen + 0.04), trimMat);
    ridgeCap.position.set(0, deckY + 0.04 + cabH + gableH + 0.02, cabZC);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.68, 10), ironMat);
    chimney.position.set(1.1 * S, deckY + 0.04 + cabH + 0.52, 2.2 * S);
    chimney.castShadow = true;
    deckGroup.add(ridgeCap, chimney);

    // 4 Glowing Amber Windows with Cross Mullions
    const addWindow = (wx: number, wy: number, wz: number, ww: number, wh: number, rotY: number) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      wg.rotation.y = rotY;
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), windowMat);
      wg.add(pane);
      for (const [fx, fy, fw, fh] of [
        [0, wh * 0.5, ww + 0.06, 0.04],
        [0, -wh * 0.5, ww + 0.08, 0.05],
        [-ww * 0.5, 0, 0.04, wh],
        [ww * 0.5, 0, 0.04, wh],
        [0, 0, 0.025, wh],
        [0, 0, ww, 0.025],
      ]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, fh, 0.05), trimMat);
        bar.position.set(fx, fy, 0.015);
        wg.add(bar);
      }
      deckGroup.add(wg);
    };
    const winY = deckY + 1.38 * S;
    addWindow(-1.15 * S, winY, cabZ1 + 0.005, 0.7 * S, 0.8 * S, 0);
    addWindow(1.15 * S, winY, cabZ1 + 0.005, 0.7 * S, 0.8 * S, 0);
    addWindow(cabW * 0.5 + 0.005, winY, 2.9 * S, 0.9 * S, 0.8 * S, Math.PI / 2);
    addWindow(-cabW * 0.5 - 0.005, winY, 2.9 * S, 0.9 * S, 0.8 * S, -Math.PI / 2);

    // Warm interior cabin glow
    const cabinLight = new THREE.PointLight(0xffb064, 1.3, 5.2, 2);
    cabinLight.position.set(0, deckY + 1.35 * S, cabZC);
    deckGroup.add(cabinLight);

    // 5. Front Rope Ladder to Ground
    const ladderTopZ = 5.5 * S;
    const ladderBotZ = 6.45 * S;
    const ladderCurveL = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.28 * S, deckY, ladderTopZ),
      new THREE.Vector3(-0.29 * S, deckY * 0.5, 6.0 * S),
      new THREE.Vector3(-0.28 * S, 0.02, ladderBotZ),
    ]);
    const ladderCurveR = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.28 * S, deckY, ladderTopZ),
      new THREE.Vector3(0.29 * S, deckY * 0.5, 6.0 * S),
      new THREE.Vector3(0.28 * S, 0.02, ladderBotZ),
    ]);
    deckGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(ladderCurveL, 12, 0.014, 5, false), ropeMat),
      new THREE.Mesh(new THREE.TubeGeometry(ladderCurveR, 12, 0.014, 5, false), ropeMat)
    );
    for (let r = 1; r < 9; r++) {
      const pL = ladderCurveL.getPoint(r / 9);
      const pR = ladderCurveR.getPoint(r / 9);
      const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, pL.distanceTo(pR), 6), trimMat);
      rung.position.copy(pL).lerp(pR, 0.5);
      rung.rotation.z = Math.PI / 2;
      deckGroup.add(rung);
    }

    // 6. Corner Porch Lanterns + Front Fairy String Lights
    for (const [lx, lz] of [[-3.55 * S, 5.4 * S], [3.55 * S, 5.4 * S], [3.55 * S, -2.55 * S], [-3.55 * S, -2.55 * S]]) {
      const lantern = new THREE.Group();
      lantern.position.set(lx, deckY + 0.04, lz);
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 4), ironMat);
      cord.position.y = 0.65;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.04, 6), ironMat);
      cap.position.y = 0.54;
      const globe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 6), lanternMat);
      globe.position.y = 0.47;
      lantern.add(cord, cap, globe);
      deckGroup.add(lantern);
    }

    const bulbGeo = new THREE.SphereGeometry(0.022, 6, 5);
    const festoonBulbs = new THREE.InstancedMesh(bulbGeo, lanternMat, 18);
    for (let i = 0; i < 18; i++) {
      const t = i / 17;
      const fx = THREE.MathUtils.lerp(-3.55 * S, 3.55 * S, t);
      const fy = deckY + 0.56 - Math.pow(Math.sin(t * Math.PI * 3), 2) * 0.14;
      dummy.position.set(fx, fy, 5.4 * S);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      festoonBulbs.setMatrixAt(i, dummy.matrix);
    }
    deckGroup.add(festoonBulbs);

    // 7. Side Branch Hanging Swing ("balanco")
    const swingLimb = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.4, 3.35, -0.3),
        new THREE.Vector3(2.5, 3.7, -1.25),
      ]), 8, 0.09, 6, false),
      barkMat
    );
    swingLimb.castShadow = true;
    this.group.add(swingLimb);

    this.swingPivot.position.set(2.35, 3.68, -1.2);
    for (const sx of [-0.18, 0.18]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 2.95, 5), ropeMat);
      rope.position.set(sx, -1.48, 0);
      this.swingPivot.add(rope);
    }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.035, 0.18), trimMat);
    seat.position.set(0, -2.96, 0);
    seat.castShadow = true;
    this.swingPivot.add(seat);
    this.group.add(this.swingPivot);

    // 8. Left Branch Perched Owl ("coruja")
    const owlLimb = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.3, 3.55, 0.2),
        new THREE.Vector3(-1.85, 3.8, 1.3),
      ]), 8, 0.075, 6, false),
      barkMat
    );
    this.group.add(owlLimb);

    const owl = new THREE.Group();
    owl.position.set(-1.35, 3.82, 0.98);
    owl.rotation.y = 0.6;
    const featherMat = new THREE.MeshStandardMaterial({ color: 0x7a5a3e, roughness: 0.95 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xc9ad86, roughness: 0.95 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0xf2b632, emissive: 0x5a3a00, emissiveIntensity: 0.6, roughness: 0.2 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), featherMat);
    body.scale.set(0.95, 1.3, 0.85);
    body.position.y = 0.13;
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.075, 7, 7), bellyMat);
    belly.position.set(0, 0.12, 0.06);
    owl.add(body, belly);
    this.owlHead.position.y = 0.29;
    this.owlHead.add(new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), featherMat));
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), eyeMat);
      eye.position.set(side * 0.032, 0.005, 0.074);
      this.owlHead.add(eye);
    }
    owl.add(this.owlHead);
    this.group.add(owl);

    this.group.add(deckGroup);
    mergeStaticTree(this.group, new Set([this.swingPivot, this.owlHead]));
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    this.swingPivot.rotation.x = Math.sin(elapsed * 0.75) * 0.04 * (0.6 + windStrength * 0.6);
    this.owlHead.rotation.y = Math.sin(elapsed * 0.45) * 0.42;
  }
}
