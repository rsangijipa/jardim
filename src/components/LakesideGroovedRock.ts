import * as THREE from 'three';
import { fbm2D, mulberry32, smoothstep } from '../utils/noise';
import type { UpdatableComponent } from '../types/garden';

/** Diagonal grooved channels `[cx, cy, halfLen, halfWidth, angleDeg, depth, sand, wet]` adapted from `rocha-com-sulcos.html`. */
const SULCOS: ReadonlyArray<readonly [number, number, number, number, number, number, number, number]> = [
  [218, 105, 84, 17, -25, 0.7, 0.7, 0],
  [285, 100, 100, 20, -30, 0.75, 0.8, 0],
  [352, 115, 106, 24, -30, 0.8, 0.9, 0],
  [395, 88, 52, 15, -40, 0.8, 0, 1],
  [440, 120, 118, 22, -27, 0.8, 0.8, 0],
  [508, 143, 98, 20, -24, 0.65, 1, 0],
  [580, 200, 112, 24, -27, 0.75, 1, 0],
  [244, 189, 98, 28, -18, 1.0, 0.55, 0.55],
  [440, 408, 92, 26, -33, 0.85, 1, 0],
  [515, 420, 100, 24, -36, 0.85, 0.9, 0],
  [505, 372, 52, 17, -38, 0.7, 0, 0.9],
  [248, 515, 86, 27, -82, 1.0, 0.25, 0.7],
  [335, 628, 82, 43, 6, 1.15, 0.45, 0.4],
  [462, 626, 90, 19, -48, 0.75, 0.85, 0.2],
  [208, 668, 62, 20, 28, 0.65, 0.1, 0.75],
  [208, 848, 92, 18, 86, 0.9, 0.55, 0.8],
  [285, 810, 126, 27, -78, 1.0, 0.4, 0.75],
  [338, 775, 100, 27, -72, 0.7, 0.8, 0],
  [150, 900, 115, 26, -84, 0.65, 0.95, 0],
  [255, 968, 50, 24, -75, 0.6, 0.2, 0.7],
];

const CRACK_LINES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[505, 28], [560, 42], [630, 50], [668, 92], [700, 130], [718, 170]],
  [[560, 266], [620, 262], [690, 240], [772, 252]],
  [[200, 300], [300, 318], [400, 312], [470, 300], [520, 312], [568, 330], [615, 365], [655, 400], [690, 455], [718, 508]],
  [[90, 785], [170, 742], [250, 712], [330, 668], [420, 690]],
  [[568, 300], [640, 300], [700, 262]],
  [[250, 930], [330, 950], [400, 900], [438, 915]],
];
const CRACK_WIDTHS = [2.4, 2.6, 9.2, 2.6, 5.2, 2.2];

function distToPolyline(x: number, y: number, pts: ReadonlyArray<readonly [number, number]>): number {
  let d2 = 1e9;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1];
    const [bx, by] = pts[i];
    const ex = bx - ax;
    const ey = by - ay;
    const len2 = ex * ex + ey * ey || 1;
    const t = THREE.MathUtils.clamp(((x - ax) * ex + (y - ay) * ey) / len2, 0, 1);
    const dx = x - ax - ex * t;
    const dy = y - ay - ey * t;
    d2 = Math.min(d2, dx * dx + dy * dy);
  }
  return Math.sqrt(d2);
}

function createGrainBumpTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const n = THREE.MathUtils.clamp(
        Math.round(128 + (fbm2D((i / size) * 24, (j / size) * 24, 3) - 0.5) * 185),
        0,
        255
      );
      const k = (j * size + i) * 4;
      data[k] = n;
      data[k + 1] = n;
      data[k + 2] = n;
      data[k + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 5);
  tex.needsUpdate = true;
  return tex;
}

export class LakesideGroovedRock implements UpdatableComponent {
  public readonly group: THREE.Group;
  private grassSwayGroup: THREE.Group;

  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'RochaComSulcos';

    // Rotate so sculpted grooved face looks east-northeast across the pond and toward the overview path.
    const rockAnchor = new THREE.Group();
    rockAnchor.rotation.y = 1.65;
    this.group.add(rockAnchor);

    const monolith = this.buildGroovedMonolith();
    rockAnchor.add(monolith);

    rockAnchor.add(this.buildNeighborStones());

    this.grassSwayGroup = this.buildLedgeGrassesAndTwigs(rockAnchor);
    rockAnchor.add(this.grassSwayGroup);

    rockAnchor.add(this.buildDryLeaves());
  }

  private buildGroovedMonolith(): THREE.Mesh {
    // Ground height around shoreline (~ -0.69); water surface sits at localY ~= +0.69.
    const geo = new THREE.SphereGeometry(0.68, 68, 76);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const wetAttr = new Float32Array(pos.count);
    const col = new THREE.Color();

    const precomputed = SULCOS.map((g) => {
      const a = (g[4] * Math.PI) / 180;
      return { g, co: Math.cos(a), si: Math.sin(a) };
    });

    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i);
      let vy = pos.getY(i);
      let vz = pos.getZ(i);

      const len = Math.hypot(vx, vy, vz) || 1;
      const nx = vx / len;
      const ny = vy / len;
      const nz = vz / len;

      // Sculpt boulder silhouette: wider sturdy base, asymmetric upper crown, slight lean away from water (-Z).
      const y01 = THREE.MathUtils.clamp((ny + 1) * 0.5, 0, 1);
      const widthProfile = THREE.MathUtils.lerp(1.06, 0.72, Math.pow(y01, 1.4)) * (0.94 + 0.14 * Math.sin(y01 * Math.PI));
      const depthProfile = THREE.MathUtils.lerp(0.84, 0.54, Math.pow(y01, 1.25));

      vx *= 0.88 * widthProfile;
      vy = ny * 1.04;
      vz *= 0.78 * depthProfile;

      // Lean slightly backward on top and add organic macro ridges all 360 degrees.
      vz -= Math.max(0, ny) * 0.12;
      const macro = fbm2D(nx * 2.8 + 4.1, ny * 3.1 + nz * 1.9 + 2.7, 4) - 0.5;
      const meso = fbm2D(nx * 7.5 + nz * 4.2, ny * 8.2 + 9.3, 3) - 0.5;
      const fine = fbm2D(nx * 21.0 + 3.0, ny * 22.0 + nz * 15.0, 3) - 0.5;

      let relief = macro * 0.15 + meso * 0.048 + fine * 0.015;

      // Map boulder face (nx, ny, nz) into the [0..800] x [0..1060] study space on front-upper hemisphere.
      const faceWeight = smoothstep(nz, -0.28, 0.38);
      const sx = THREE.MathUtils.clamp(410 + nx * 365 + (meso * 16), 20, 795);
      const sy = THREE.MathUtils.clamp((1 - y01) * 1050 + macro * 26, 5, 1055);

      let sandA = 0;
      let wetA = 0;
      let crackA = 0;

      if (faceWeight > 0.02) {
        // Upper crown bulge and middle bench step
        const bulgeTop = Math.exp(-Math.pow(Math.hypot((sx - 400) / 285, (sy - 170) / 135), 4));
        const bulgeStep = Math.exp(-Math.pow(Math.hypot((sx - 455) / 195, (sy - 500) / 170), 4));
        relief += faceWeight * (bulgeTop * 0.065 + bulgeStep * 0.055);

        for (const { g, co, si } of precomputed) {
          const [cx, cy, a, b, , dp, sand, wet] = g;
          const dx = sx - cx;
          const dy = sy - cy;
          if (Math.abs(dx) > a + 45 || Math.abs(dy) > a + 45) continue;
          const u = (dx * co + dy * si) / a;
          const v = (-dx * si + dy * co) / (b * 1.07 * (1 - 0.07 * u * u));
          const r = Math.sqrt(Math.pow(Math.abs(u), 3.2) + v * v);
          if (r < 1) {
            const q = Math.pow(1 - r * r, 0.62);
            relief -= faceWeight * dp * 0.072 * q * THREE.MathUtils.clamp(b / 22, 0.75, 1.3);
            sandA = Math.max(sandA, faceWeight * sand * smoothstep(1 - r, 0, 0.4) * (0.65 + 0.35 * THREE.MathUtils.clamp(0.5 + v * 0.9, 0, 1)));
            wetA = Math.max(wetA, faceWeight * wet * smoothstep(1 - r, 0, 0.32));
          } else if (r < 1.48) {
            const lip = Math.exp(-Math.pow((r - 1.14) / 0.14, 2));
            relief += faceWeight * 0.011 * lip * dp;
          }
        }

        for (let ci = 0; ci < CRACK_LINES.length; ci++) {
          const d = distToPolyline(sx + fine * 8, sy + meso * 10, CRACK_LINES[ci]);
          const w = CRACK_WIDTHS[ci];
          if (d < w * 3.2) {
            const k = Math.exp(-(d * d) / (w * w));
            relief -= faceWeight * k * Math.min(w * 0.014, 0.065);
            crackA = Math.max(crackA, faceWeight * k);
          }
        }
      } else {
        // Organic geological strata along the back/sides so walking behind reveals real weathered stone.
        const strata = Math.sin(ny * 14.0 + macro * 5.0);
        relief += strata * 0.024;
      }

      vx += nx * relief;
      vy += ny * relief * 0.45;
      vz += nz * relief;

      // Lift boulder so bottom foot sinks into -0.69 terrain while waterline cuts at ~0.69 localY and crest hits ~1.84.
      const finalY = vy + 0.92;
      pos.setXYZ(i, vx, finalY, vz);

      // Base mineral palette matching HTML study (`surf()`).
      const bigVal = fbm2D(sx / 150, sy / 150, 4);
      let rC = THREE.MathUtils.lerp(78 / 255, 136 / 255, smoothstep(bigVal, 0.32, 0.68));
      let gC = THREE.MathUtils.lerp(74 / 255, 124 / 255, smoothstep(bigVal, 0.32, 0.68));
      let bC = THREE.MathUtils.lerp(68 / 255, 104 / 255, smoothstep(bigVal, 0.32, 0.68));

      const warmBand = smoothstep(sx * 0.55 + sy * 0.45 + meso * 240, 420, 730);
      rC = THREE.MathUtils.lerp(rC, 164 / 255, warmBand * 0.68);
      gC = THREE.MathUtils.lerp(gC, 131 / 255, warmBand * 0.68);
      bC = THREE.MathUtils.lerp(bC, 88 / 255, warmBand * 0.68);

      const darkVein = smoothstep(fbm2D(nx * 3.2 + 4, ny * 3.2 + nz * 2.5, 4), 0.52, 0.66) * 0.62;
      rC = THREE.MathUtils.lerp(rC, 44 / 255, darkVein);
      gC = THREE.MathUtils.lerp(gC, 41 / 255, darkVein);
      bC = THREE.MathUtils.lerp(bC, 38 / 255, darkVein);

      // Warm sand settled inside diagonal grooves
      rC = THREE.MathUtils.lerp(rC, 196 / 255, sandA * 0.92);
      gC = THREE.MathUtils.lerp(gC, 171 / 255, sandA * 0.92);
      bC = THREE.MathUtils.lerp(bC, 128 / 255, sandA * 0.92);

      // Wet fissure hollows & structural cracks
      rC = THREE.MathUtils.lerp(rC, 40 / 255, wetA * 0.82);
      gC = THREE.MathUtils.lerp(gC, 37 / 255, wetA * 0.82);
      bC = THREE.MathUtils.lerp(bC, 30 / 255, wetA * 0.82);

      rC = THREE.MathUtils.lerp(rC, 26 / 255, crackA * 0.85);
      gC = THREE.MathUtils.lerp(gC, 22 / 255, crackA * 0.85);
      bC = THREE.MathUtils.lerp(bC, 18 / 255, crackA * 0.85);

      // Capillary lake waterline dampening & moss-tint near localY <= 0.78 (~waterline + splash zone)
      const waterlineWet = 1 - smoothstep(finalY, 0.58, 0.84);
      wetA = Math.max(wetA, waterlineWet * 0.92);
      rC = THREE.MathUtils.lerp(rC, rC * 0.56, waterlineWet * 0.85);
      gC = THREE.MathUtils.lerp(gC, gC * 0.59, waterlineWet * 0.85);
      bC = THREE.MathUtils.lerp(bC, bC * 0.52, waterlineWet * 0.85);

      // Mineral grain variation
      const grit = 1 + fine * 0.28 * (1 - sandA * 0.6);
      col.setRGB(
        THREE.MathUtils.clamp(rC * grit, 0.04, 0.95),
        THREE.MathUtils.clamp(gC * grit, 0.04, 0.95),
        THREE.MathUtils.clamp(bC * grit, 0.04, 0.95),
        THREE.SRGBColorSpace
      );
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
      wetAttr[i] = wetA;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aWet', new THREE.BufferAttribute(wetAttr, 1));
    geo.computeVertexNormals();

    const bump = createGrainBumpTexture();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.02,
      bumpMap: bump,
      bumpScale: 0.026,
    });
    mat.customProgramCacheKey = () => 'grooved-rock-wet-v1';
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aWet;\nvarying float vWet;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = aWet;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vWet;')
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.17, clamp(vWet, 0.0, 1.0));'
        );
    };

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private buildNeighborStones(): THREE.Group {
    const group = new THREE.Group();
    const stones = [
      // Left slate stone half-dipped in water
      { pos: [-0.66, 0.56, 0.14], scale: [0.36, 0.34, 0.32], rot: [0.1, 0.4, -0.2], color: 0x62635d, seed: 3.1 },
      // Lower-right shore stone
      { pos: [0.46, 0.52, 0.38], scale: [0.34, 0.26, 0.28], rot: [-0.15, -0.5, 0.18], color: 0x6b5c4a, seed: 7.4 },
      // Upper-right sandstone ledge shoulder
      { pos: [0.56, 0.88, -0.14], scale: [0.28, 0.29, 0.24], rot: [0.22, -0.3, 0.25], color: 0x7e6a4e, seed: 11.9 },
    ];

    const sharedMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.03,
    });

    for (const st of stones) {
      const g = new THREE.IcosahedronGeometry(1, 2);
      const pos = g.attributes.position as THREE.BufferAttribute;
      const cols = new Float32Array(pos.count * 3);
      const baseCol = new THREE.Color(st.color);
      const c = new THREE.Color();

      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vy = pos.getY(i);
        const vz = pos.getZ(i);
        const n = fbm2D(vx * 2.4 + st.seed, vz * 2.4 + vy * 1.9, 3);
        const disp = 0.78 + n * 0.42;
        const fx = vx * disp * st.scale[0];
        const fy = vy * disp * st.scale[1];
        const fz = vz * disp * st.scale[2];
        pos.setXYZ(i, fx, fy, fz);

        const worldY = st.pos[1] + fy;
        const wet = 1 - smoothstep(worldY, 0.55, 0.78);
        c.copy(baseCol).multiplyScalar(0.75 + 0.5 * n).lerp(new THREE.Color(0x2d2922), wet * 0.55);
        cols[i * 3] = c.r;
        cols[i * 3 + 1] = c.g;
        cols[i * 3 + 2] = c.b;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();

      const m = new THREE.Mesh(g, sharedMat);
      m.position.set(st.pos[0], st.pos[1], st.pos[2]);
      m.rotation.set(st.rot[0], st.rot[1], st.rot[2]);
      m.castShadow = true;
      m.receiveShadow = true;
      group.add(m);
    }

    return group;
  }

  private buildLedgeGrassesAndTwigs(rockAnchor: THREE.Group): THREE.Group {
    const pivot = new THREE.Vector3(-0.12, 1.23, 0.48);
    const swayGroup = new THREE.Group();
    swayGroup.position.copy(pivot);
    const rng = mulberry32(1903);

    // Dry branching twig anchored firmly to the central fracture ledge (`stalk()` in HTML)
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x7d8a34, roughness: 0.82 });
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 1.32, 0.46),
      new THREE.Vector3(-0.08, 1.24, 0.50),
      new THREE.Vector3(-0.24, 1.21, 0.48),
      new THREE.Vector3(-0.34, 1.12, 0.46),
    ]);
    const stalkMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.015, 5, false), stalkMat);
    stalkMesh.castShadow = true;
    rockAnchor.add(stalkMesh);

    const twigCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 1.23, 0.49),
      new THREE.Vector3(-0.22, 1.29, 0.48),
      new THREE.Vector3(-0.31, 1.35, 0.45),
    ]);
    const twigMesh = new THREE.Mesh(new THREE.TubeGeometry(twigCurve, 8, 0.008, 5, false), new THREE.MeshStandardMaterial({ color: 0x9a8c4e, roughness: 0.82 }));
    twigMesh.castShadow = true;
    rockAnchor.add(twigMesh);

    // Curved tapered grass blade geometry anchored at origin
    const bladeGeo = new THREE.PlaneGeometry(0.026, 0.24, 1, 5);
    const bp = bladeGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bp.count; i++) {
      const bx = bp.getX(i);
      const by = bp.getY(i) + 0.12; // 0..0.24
      const v = by / 0.24;
      bp.setX(i, bx * (1 - v * v));
      bp.setY(i, by);
      bp.setZ(i, Math.pow(v, 1.8) * 0.09);
    }
    bladeGeo.computeVertexNormals();

    const palette = [0x7fa01f, 0xa9bd2c, 0xd1c23d, 0x5e7d1d, 0xc9ad52];
    const hubs: ReadonlyArray<readonly [number, number, number]> = [
      [-0.29, 1.19, 0.47],
      [-0.14, 1.23, 0.50],
      [-0.02, 1.24, 0.51],
      [0.08, 1.30, 0.47],
      [-0.36, 1.09, 0.44],
    ];

    const bladeMat = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      side: THREE.DoubleSide,
    });
    const count = 48;
    const inst = new THREE.InstancedMesh(bladeGeo, bladeMat, count);
    const dummy = new THREE.Object3D();
    const c = new THREE.Color();

    for (let i = 0; i < count; i++) {
      const h = hubs[i % hubs.length];
      dummy.position.set(
        h[0] - pivot.x + (rng() - 0.5) * 0.11,
        h[1] - pivot.y + (rng() - 0.5) * 0.06,
        h[2] - pivot.z + (rng() - 0.5) * 0.06
      );
      const rotX = 0.35 + rng() * 0.65;
      const rotY = (rng() - 0.5) * Math.PI * 1.4;
      const rotZ = (rng() - 0.5) * 0.7;
      dummy.rotation.set(rotX, rotY, rotZ);
      const sc = 0.55 + rng() * 0.75;
      dummy.scale.set(0.8 + rng() * 0.4, sc, sc);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, c.setHex(palette[i % palette.length]));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true;
    swayGroup.add(inst);

    return swayGroup;
  }

  private buildDryLeaves(): THREE.InstancedMesh {
    // Leaf blade shape: bowed oval with subtle midrib curl (`leaf()` in HTML)
    const geo = new THREE.PlaneGeometry(0.11, 0.22, 4, 8);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i) / 0.055; // -1..1
      const v = (pos.getY(i) + 0.11) / 0.22; // 0..1
      const wProfile = Math.pow(Math.sin(Math.PI * THREE.MathUtils.clamp(v, 0.02, 0.98)), 0.8) * (1 - 0.18 * v);
      pos.setX(i, pos.getX(i) * wProfile);
      pos.setZ(i, 0.018 * u * u + 0.008 * Math.sin(v * 5 + u * 2) * u);
    }
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.62,
      side: THREE.DoubleSide,
    });

    const placements: ReadonlyArray<{ pos: [number, number, number]; rot: [number, number, number]; sc: number; col: number }> = [
      { pos: [-0.08, 0.88, 0.57], rot: [-0.85, 0.2, 0.3], sc: 1.0, col: 0xd8bd78 },
      { pos: [0.18, 1.24, 0.46], rot: [-0.95, -0.35, -0.25], sc: 0.9, col: 0x99603a },
      { pos: [-0.60, 0.72, 0.28], rot: [-1.1, 0.6, 0.4], sc: 1.15, col: 0x8a6446 },
      { pos: [-0.52, 0.69, 0.34], rot: [-1.35, 0.9, -0.2], sc: 0.8, col: 0xb6a286 },
      { pos: [0.38, 0.68, 0.44], rot: [-1.25, -0.5, 0.4], sc: 0.85, col: 0xd6cfb2 },
      { pos: [-0.18, 0.71, 0.54], rot: [-1.18, 0.15, -0.5], sc: 0.75, col: 0x7b5238 },
    ];

    const inst = new THREE.InstancedMesh(geo, mat, placements.length);
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    placements.forEach((p, idx) => {
      dummy.position.set(p.pos[0], p.pos[1], p.pos[2]);
      dummy.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
      dummy.scale.setScalar(p.sc);
      dummy.updateMatrix();
      inst.setMatrixAt(idx, dummy.matrix);
      inst.setColorAt(idx, col.setHex(p.col));
    });
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.castShadow = true;
    inst.receiveShadow = true;
    return inst;
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    // Gentle lakeside breeze sway on the rock's ledge grass tuft
    const sway = Math.sin(elapsed * 2.1) * (0.025 + windStrength * 0.045);
    this.grassSwayGroup.rotation.z = sway * 0.45;
    this.grassSwayGroup.rotation.x = Math.cos(elapsed * 1.65) * sway * 0.35;
  }
}
