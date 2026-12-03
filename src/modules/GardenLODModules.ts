import * as THREE from 'three';
import { mergeStaticTree } from '../engine/mergeStaticMeshes';
import { getAgedWoodMaterial } from '../materials/NaturalMaterials';
import { fbm2D, getTerrainHeight, mulberry32, smoothstep } from '../utils/noise';
import type { LODModuleInstance } from '../types/garden';

const h = (x: number, z: number) => getTerrainHeight(x, z);

const lowMatCache = new Map<string, THREE.MeshLambertMaterial>();

function createBlossomCardTexture(palette: [string, string, string]): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);
  const rng = mulberry32(419);
  for (let i = 0; i < 11; i++) {
    const cx = 64 + (rng() - 0.5) * 64;
    const cy = 64 + (rng() - 0.5) * 64;
    const r = 13 + rng() * 11;
    const rot = rng() * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.fillStyle = palette[(i + p) % 3];
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * r * 0.55, Math.sin(a) * r * 0.55, r * 0.52, r * 0.34, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#f5d782';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const ipeBlossomTex = createBlossomCardTexture(['#f0a8ca', '#d973a5', '#b84c82']);
const ixoraBlossomTex = createBlossomCardTexture(['#e83232', '#c81c24', '#f25841']);
const bougBractTex = createBlossomCardTexture(['#d81f7b', '#b81264', '#ea4c98']);

function lowMat(color: number, doubleSide = false): THREE.MeshLambertMaterial {
  const key = `${color}|${doubleSide ? 1 : 0}`;
  let mat = lowMatCache.get(key);
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({
      color,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    lowMatCache.set(key, mat);
  }
  return mat;
}

export function createAllLODModules(): LODModuleInstance[] {
  return [
    // 1. Estufa & Bancada (jardim-dos-ciclos)
    {
      id: 'estufa',
      position: new THREE.Vector3(7.5, h(7.5, -6.5), -6.5),
      loadRadius: 15.5,
      unloadRadius: 19.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.rotation.y = -0.35;
        const base = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 3.8), lowMat(0x878379));
        base.position.y = 0.06;
        const kneeMat = lowMat(0x7c776c);
        const backKnee = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.45, 0.14), kneeMat);
        backKnee.position.set(0, 0.36, -1.6);
        g.add(backKnee);

        const frameMat = lowMat(0x2d3830);
        const glazing = new THREE.MeshPhongMaterial({
          color: 0xbcd8cf, specular: 0xcbe0d6, shininess: 28,
          transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide,
        });
        const archGeo = new THREE.TorusGeometry(1.6, 0.035, 5, 14, Math.PI);
        archGeo.rotateY(Math.PI / 2);
        for (const x of [-2.3, -1.15, 0, 1.15, 2.3]) {
          const arch = new THREE.Mesh(archGeo, frameMat);
          arch.position.set(x, 2.35, 0);
          arch.scale.set(1, 0.65, 1);
          g.add(arch);
        }
        const vaultGeo = new THREE.CylinderGeometry(1.6, 1.6, 4.6, 16, 1, true, -Math.PI / 2, Math.PI);
        vaultGeo.rotateZ(Math.PI / 2);
        const vault = new THREE.Mesh(vaultGeo, glazing);
        vault.position.set(0, 2.35, 0);
        vault.scale.set(1, 0.65, 1);
        g.add(vault);

        for (const angle of [-0.65, 0, 0.65]) {
          const purlin = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.045, 0.045), frameMat);
          purlin.position.set(0, 2.35 + Math.cos(angle) * 1.6 * 0.65, Math.sin(angle) * 1.6);
          g.add(purlin);
        }
        const frontEave = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.05, 0.05), frameMat);
        frontEave.position.set(0, 2.35, 1.6);
        const backEave = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.05, 0.05), frameMat);
        backEave.position.set(0, 2.35, -1.6);
        g.add(frontEave, backEave);

        for (const side of [-1, 1]) {
          const sideKnee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.45, 3.28), kneeMat);
          sideKnee.position.set(side * 2.3, 0.36, 0);
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.75), glazing);
          panel.rotation.y = Math.PI / 2;
          panel.position.set(side * 2.3, 1.48, 0);
          for (const z of [-1.6, 0, 1.6]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.2, 0.07), frameMat);
            post.position.set(side * 2.3, 1.24, z);
            g.add(post);
          }
          g.add(sideKnee, panel);
        }

        // Grounded cultivation bench with legs & terracotta pots
        const woodMat = lowMat(0x6f4d32);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.05), woodMat);
        bench.position.set(0, 0.96, -0.35);
        for (const lx of [-1.18, 1.18]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.82, 0.9), woodMat);
          leg.position.set(lx, 0.54, -0.35);
          g.add(leg);
        }
        const potMat = lowMat(0xb55a36);
        const plantMat = lowMat(0x3a6e32);
        for (const px of [-0.65, 0, 0.65]) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.24, 8), potMat);
          pot.position.set(px, 1.12, -0.35);
          const foliage = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), plantMat);
          foliage.position.set(px, 1.32, -0.35);
          g.add(pot, foliage);
        }
        g.add(base, bench);
        return g;
      },
      loadHighRes: () => import('../components/GreenhouseZone').then(({ GreenhouseZone }) => () => {
        const comp = new GreenhouseZone();
        comp.group.position.set(0, 0, 0);
        mergeStaticTree(comp.group, new Set());
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 2. Ipê-Rosa (13-ipe-rosa)
    {
      id: 'ipe-rosa',
      position: new THREE.Vector3(2.2, h(2.2, -9.5), -9.5),
      loadRadius: 17.5,
      unloadRadius: 21.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.position.y = -0.1;
        const barkMat = getAgedWoodMaterial(0x4d4137, 303);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.1, 7), barkMat);
        trunk.position.y = 2.05;
        const blossomMat = new THREE.MeshLambertMaterial({
          map: ipeBlossomTex,
          alphaTest: 0.32,
          side: THREE.DoubleSide,
        });
        const rng = mulberry32(1313);
        const umbelCount = 28;
        const cardsPerUmbel = 12;
        const blooms = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.46, 0.46), blossomMat, umbelCount * cardsPerUmbel);
        const seed = Math.PI * (3 - Math.sqrt(5));
        const dummy = new THREE.Object3D();
        const up = new THREE.Vector3(0, 1, 0);
        const woodStart = new THREE.Vector3(0, 2.65, 0);
        const tints = [0xffffff, 0xf7dce9, 0xebbfd6, 0xffedf4];
        let idx = 0;
        for (let i = 0; i < umbelCount; i++) {
          const spread = 0.48 + Math.sqrt((i + 0.5) / umbelCount) * 2.15;
          const angle = i * seed;
          const cx = Math.cos(angle) * spread;
          const cz = Math.sin(angle) * spread * 0.86;
          const cy = 5.35 - spread * 0.42 + Math.sin(i * 3.2) * 0.28;
          const width = 0.48 + 0.24 * (0.5 + 0.5 * Math.sin(i * 7.3));

          for (let f = 0; f < cardsPerUmbel; f++) {
            const fa = (f / cardsPerUmbel) * Math.PI * 2 + rng() * 0.6;
            const fr = (0.18 + rng() * 0.72) * width;
            dummy.position.set(
              cx + Math.cos(fa) * fr,
              cy + (rng() - 0.5) * width * 0.52,
              cz + Math.sin(fa) * fr * 0.9
            );
            dummy.rotation.set((rng() - 0.5) * 1.4, rng() * Math.PI * 2, (rng() - 0.5) * 1.4);
            const s = 0.75 + rng() * 0.75;
            dummy.scale.setScalar(s);
            dummy.updateMatrix();
            blooms.setMatrixAt(idx, dummy.matrix);
            blooms.setColorAt(idx++, new THREE.Color(tints[(i + f) % tints.length]));
          }

          if (i % 3 === 1) {
            const end = new THREE.Vector3(cx, cy - 0.25, cz);
            const axis = end.clone().sub(woodStart);
            const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.1, axis.length(), 5), barkMat);
            branch.position.copy(woodStart).lerp(end, 0.5);
            branch.quaternion.setFromUnitVectors(up, axis.normalize());
            g.add(branch);
          }
        }
        blooms.count = idx;
        g.add(trunk, blooms);
        return g;
      },
      loadHighRes: () => import('../components/TreesAndBark').then(({ IpeRosa }) => () => {
        const comp = new IpeRosa(2.2, -9.5);
        comp.group.position.set(0, -0.1, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 3. Tronco com Musgo & Cartografia da Casca
    {
      id: 'tronco-musgo',
      position: new THREE.Vector3(-7.5, h(-7.5, -7.0), -7.0),
      loadRadius: 15.0,
      unloadRadius: 19.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.position.y = -0.15;
        const barkMat = getAgedWoodMaterial(0x524234, 707);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.8, 5.2, 9), barkMat);
        trunk.position.y = 2.6;
        g.add(trunk);

        // Exposed buttress roots & weathered upper snag limbs
        for (let r = 0; r < 6; r++) {
          const a = (r / 6) * Math.PI * 2 + 0.25;
          const root = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.25, 1.45, 6), barkMat);
          root.position.set(Math.cos(a) * 0.65, 0.44, Math.sin(a) * 0.65);
          root.rotation.set(Math.sin(a) * 0.78, 0, -Math.cos(a) * 0.78);
          g.add(root);
        }
        for (let b = 0; b < 3; b++) {
          const a = b * 2.1 + 0.5;
          const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, 1.85, 6), barkMat);
          limb.position.set(Math.cos(a) * 0.58, 4.4 + b * 0.22, Math.sin(a) * 0.58);
          limb.rotation.set(Math.sin(a) * 0.68, 0, -Math.cos(a) * 0.68);
          g.add(limb);
        }

        // Irregular moss cushions, base ferns & epiphytic orchid accent
        const mossMat = lowMat(0x4b7832);
        const fernMat = lowMat(0x37662a, true);
        for (let m = 0; m < 7; m++) {
          const a = (m / 7) * Math.PI * 1.4 - 0.5;
          const y = 0.65 + m * 0.44;
          const r = 0.68 - m * 0.05;
          const cushion = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 1), mossMat);
          cushion.scale.set(1.1, 1.8, 0.55);
          cushion.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
          cushion.rotation.y = -a;
          g.add(cushion);
        }
        for (let f = 0; f < 6; f++) {
          const a = (f / 6) * Math.PI * 2;
          const frond = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.68, 4), fernMat);
          frond.scale.set(1, 1, 0.2);
          frond.position.set(Math.cos(a) * 0.75, 0.42, Math.sin(a) * 0.75);
          frond.rotation.set(Math.sin(a) * 0.6, a, -Math.cos(a) * 0.6);
          g.add(frond);
        }
        const orchidMat = lowMat(0xe592be);
        for (let o = 0; o < 3; o++) {
          const fl = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), orchidMat);
          fl.position.set(0.54 + o * 0.04, 2.35 + o * 0.1, 0.22 - o * 0.05);
          g.add(fl);
        }
        return g;
      },
      loadHighRes: () => import('../components/TreesAndBark').then(({ MossyTrunk }) => () => {
        const comp = new MossyTrunk(-7.5, -7.0);
        comp.group.position.set(0, -0.15, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 4. Galho Seco
    {
      id: 'galho-seco',
      position: new THREE.Vector3(-5.2, h(-5.2, -7.6), -7.6),
      loadRadius: 10.5,
      unloadRadius: 14.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.position.y = 0.12;
        g.rotation.set(0.08, 0.72, -0.05);
        const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.14, 2.5, 5), lowMat(0x6e6255));
        branch.rotation.z = -Math.PI / 2 + 0.15;
        branch.position.y = 0.22;
        g.add(branch);
        return g;
      },
      loadHighRes: () => import('../components/TreesAndBark').then(({ DryBranch }) => () => {
        const comp = new DryBranch(-5.2, -7.6);
        comp.group.position.set(0, 0.12, 0);
        return { object: comp.group };
      }),
    },

    // 5. Engrenagem Natural da Pinha
    {
      id: 'pinha',
      position: new THREE.Vector3(-8.8, h(-8.8, -4.5), -4.5),
      loadRadius: 9.5,
      unloadRadius: 13.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.position.y = 0.18;
        const bough = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.07, 1.3, 5), lowMat(0x5c4330));
        bough.rotation.z = -1.2;
        bough.position.y = 0.16;
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 6), lowMat(0x6f482b));
        cone.position.set(0.18, 0.28, 0.05);
        cone.rotation.z = -0.35;
        g.add(bough, cone);
        return g;
      },
      loadHighRes: () => import('../components/TreesAndBark').then(({ PineConeBranch }) => () => {
        const comp = new PineConeBranch(-8.8, -4.5);
        comp.group.position.set(0, 0.18, 0);
        return { object: comp.group };
      }),
    },

    // 6. Bougainvillea Pergola
    {
      id: 'bougainvillea',
      position: new THREE.Vector3(10.2, h(10.2, 2.5), 2.5),
      loadRadius: 15.5,
      unloadRadius: 19.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.rotation.y = -0.45;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.35, 3.8), lowMat(0xe8dfd1));
        wall.position.set(0.45, 0.67, 0);
        const woodMat = lowMat(0x5f422b);
        const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 3.9), woodMat);
        top.position.set(0.0, 2.8, 0);
        for (const z of [-1.75, 0, 1.75]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.8, 0.11), woodMat);
          post.position.set(-0.42, 1.4, z);
          g.add(post);
        }
        const foliageMat = lowMat(0x3a5a2c);
        const bractMat = new THREE.MeshLambertMaterial({ map: bougBractTex, alphaTest: 0.35, side: THREE.DoubleSide });
        for (let i = 0; i < 12; i++) {
          const z = -1.6 + i * 0.3;
          const y = 2.45 - Math.abs(Math.sin(i * 1.4)) * 0.75;
          const x = -0.15 + Math.sin(i * 2.1) * 0.28;
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.36), foliageMat);
          leaf.position.set(x + 0.08, y - 0.1, z);
          leaf.rotation.set(0.3, i * 0.9, 0.2);
          for (let k = 0; k < 2; k++) {
            const bract = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.52), bractMat);
            bract.position.set(x + (k - 0.5) * 0.12, y, z);
            bract.rotation.set(0.4 * k, i * 0.7 + k * 1.2, 0.3);
            g.add(bract);
          }
          g.add(leaf);
        }
        g.add(wall, top);
        return g;
      },
      loadHighRes: () => import('../components/ShrubsAndRockery').then(({ BougainvilleaPergola }) => () => {
        const comp = new BougainvilleaPergola(10.2, 2.5);
        comp.group.position.set(0, 0, 0);
        mergeStaticTree(comp.group, new Set());
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 7. Hibiscus
    {
      id: 'hibiscus',
      position: new THREE.Vector3(5.4, h(5.4, 3.8), 3.8),
      loadRadius: 10.5,
      unloadRadius: 14.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const leafMat = lowMat(0x2d6428, true);
        const stemMat = lowMat(0x3a5a2c);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          const tier = i % 3;
          const r = 0.14 + tier * 0.12;
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), leafMat);
          leaf.position.set(Math.cos(a) * r, 0.28 + (2 - tier) * 0.16, Math.sin(a) * r);
          leaf.rotation.set(0.68, a, 0.15);
          g.add(leaf);
        }
        const mainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.96, 5), stemMat);
        mainStem.position.set(0.12, 0.48, 0.06);
        mainStem.rotation.z = -0.14;
        g.add(mainStem);
        const petalMat = lowMat(0xf2b938, true);
        const throatMat = lowMat(0x9e1c2e);
        const fl = new THREE.Group();
        fl.position.set(0.2, 0.98, 0.1);
        fl.rotation.set(0.35, 0.2, -0.2);
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          const petal = new THREE.Mesh(new THREE.CircleGeometry(0.11, 6), petalMat);
          petal.position.set(Math.cos(a) * 0.08, 0.02, Math.sin(a) * 0.08);
          petal.rotation.set(-Math.PI / 2 + 0.35, 0, -a);
          fl.add(petal);
        }
        const stamen = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.16, 5), throatMat);
        stamen.position.y = 0.08;
        fl.add(stamen);
        g.add(fl);
        return g;
      },
      loadHighRes: () => Promise.all([
        import('../components/ShrubsAndRockery'),
        import('../components/study/hibiscusFlower'),
      ]).then(([{ HibiscusBush }, { createHibiscusFlower }]) => () => {
        const comp = new HibiscusBush(5.4, 3.8);
        comp.group.position.set(0, 0, 0);
        mergeStaticTree(comp.group, new Set());
        // Flor real do estudo, presa no topo do arbusto (escala 1 u = 1 m).
        const flower = createHibiscusFlower();
        flower.group.position.set(0.2, 1.05, 0.1);
        comp.group.add(flower.group);
        return {
          object: comp.group,
          update: (dt, el, w) => { comp.update(dt, el, w); flower.update(dt, el, w); },
        };
      }),
    },

    // 8. Ixora Vermelha
    {
      id: 'ixora',
      position: new THREE.Vector3(4.0, h(4.0, 6.2), 6.2),
      loadRadius: 10.0,
      unloadRadius: 13.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const leafMat = lowMat(0x235224, true);
        const bloomMat = new THREE.MeshLambertMaterial({ map: ixoraBlossomTex, alphaTest: 0.35, side: THREE.DoubleSide });
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const r = 0.15 + (i % 3) * 0.12;
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), leafMat);
          leaf.position.set(Math.cos(a) * r, 0.24 + (i % 3) * 0.12, Math.sin(a) * r);
          leaf.rotation.set(0.75, a, 0.2);
          g.add(leaf);
        }
        for (const [fx, fy, fz, fr] of [[0, 0.68, 0, 0.32], [-0.22, 0.56, 0.18, 0.26], [0.21, 0.54, -0.12, 0.26]]) {
          for (let k = 0; k < 2; k++) {
            const dome = new THREE.Mesh(new THREE.PlaneGeometry(fr, fr), bloomMat);
            dome.position.set(fx, fy, fz);
            dome.rotation.set(0.45, k * 1.57, 0);
            g.add(dome);
          }
        }
        return g;
      },
      loadHighRes: () => import('../components/ShrubsAndRockery').then(({ IxoraShrub }) => () => {
        const comp = new IxoraShrub(4.0, 6.2);
        comp.group.position.set(0, 0, 0);
        mergeStaticTree(comp.group, new Set());
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 9. Folhagem Reticulada
    {
      id: 'folhagem-reticulada',
      position: new THREE.Vector3(3.0, h(3.0, -1.2), -1.2),
      loadRadius: 9.5,
      unloadRadius: 13.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const ros = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.12, 0.25, 6), lowMat(0x286331));
        ros.position.y = 0.16;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.45, 5), lowMat(0xff6238));
        spike.position.y = 0.48;
        g.add(ros, spike);
        return g;
      },
      loadHighRes: () => import('../components/ShrubsAndRockery').then(({ BullateRosette }) => () => {
        const comp = new BullateRosette(3.0, -1.2);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 10. Coleus
    {
      id: 'coleus',
      position: new THREE.Vector3(4.2, h(4.2, -2.6), -2.6),
      loadRadius: 9.0,
      unloadRadius: 12.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const centerMat = lowMat(0x9a204d, true);
        const edgeMat = lowMat(0x4a6b30, true);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const tier = i % 2;
          const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 4), i % 3 === 0 ? edgeMat : centerMat);
          leaf.scale.set(1.1, 1.0, 0.15);
          leaf.position.set(Math.cos(a) * (0.14 + tier * 0.08), 0.16 + (1 - tier) * 0.12, Math.sin(a) * (0.14 + tier * 0.08));
          leaf.rotation.set(Math.sin(a) * 0.75, a, -Math.cos(a) * 0.75);
          g.add(leaf);
        }
        return g;
      },
      loadHighRes: () => import('../components/ShrubsAndRockery').then(({ ColeusCluster }) => () => {
        const comp = new ColeusCluster(4.2, -2.6);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 11. Suculenta Espinhosa
    {
      id: 'suculenta',
      position: new THREE.Vector3(-1.6, h(-1.6, 9.2), 9.2),
      loadRadius: 10.5,
      unloadRadius: 14.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.92, 3), lowMat(0x3b6e3c));
        col.position.y = 0.46;
        g.add(col);
        return g;
      },
      loadHighRes: () => import('../components/ShrubsAndRockery').then(({ SpinySucculent }) => () => {
        const comp = new SpinySucculent(-1.6, 9.2);
        comp.group.position.set(0, 0, 0);
        mergeStaticTree(comp.group, new Set());
        return { object: comp.group };
      }),
    },

    // 12. Arte dos Materiais Naturais (Rockery & Quartz)
    {
      id: 'materiais-naturais',
      position: new THREE.Vector3(-2.5, h(-2.5, 8.8), 8.8),
      loadRadius: 11.5,
      unloadRadius: 15.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 0), lowMat(0x7b7c77));
        r1.position.set(-0.4, 0.22, -0.2);
        r1.scale.y = 0.65;
        const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), lowMat(0x484d52));
        r2.position.set(0.35, 0.15, -0.4);
        r2.scale.y = 0.5;
        g.add(r1, r2);
        return g;
      },
      loadHighRes: () => import('../components/ShrubsAndRockery').then(({ NaturalRockery }) => () => {
        const comp = new NaturalRockery(-2.5, 8.8);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group };
      }),
    },

    // 13. Orquídea Cattleya
    {
      id: 'orquidea',
      position: new THREE.Vector3(-6.82, h(-7.5, -7.0) + 1.85, -6.35),
      loadRadius: 8.5,
      unloadRadius: 11.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const fl = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), lowMat(0xe68cc7));
        fl.position.set(0, 0.2, 0.18);
        g.add(fl);
        return g;
      },
      loadHighRes: () => import('../components/MacroSpecimens').then(({ OrchidCattleya }) => () => {
        const comp = new OrchidCattleya(-6.82, h(-7.5, -7.0) + 1.85, -6.35);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 14. Cosmos Sulphureus
    {
      id: 'cosmos',
      position: new THREE.Vector3(1.6, h(1.6, 7.6), 7.6),
      loadRadius: 9.5,
      unloadRadius: 13.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const flMat = lowMat(0xff6f1c, true);
        const centerMat = lowMat(0x8a3a08);
        const stemMat = lowMat(0x3a6429);
        for (const [ox, oz, hOff] of [
          [0, 0, 0.62],
          [-0.22, 0.2, 0.52],
          [0.24, -0.15, 0.48],
        ]) {
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, hOff, 5), stemMat);
          stem.position.set(ox, hOff * 0.5, oz);
          const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.2), stemMat);
          leaf.position.set(ox + 0.04, hOff * 0.42, oz);
          leaf.rotation.set(0.85, ox * 4, 0);
          const head = new THREE.Group();
          head.position.set(ox, hOff, oz);
          head.rotation.set(0.25, ox * 2, oz * 2);
          const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 7), centerMat);
          head.add(disc);
          for (let p = 0; p < 8; p++) {
            const a = (p / 8) * Math.PI * 2;
            const petal = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.07), flMat);
            petal.position.set(Math.cos(a) * 0.055, 0.005, Math.sin(a) * 0.055);
            petal.rotation.set(-Math.PI / 2 + 0.15, 0, -a);
            head.add(petal);
          }
          g.add(stem, leaf, head);
        }
        return g;
      },
      loadHighRes: () => import('../components/study/cosmosFlower').then(({ createCosmosFlower }) => () => {
        // Capítulo real do estudo (cabeça do Cosmos) no lugar do conjunto de discos.
        const flower = createCosmosFlower();
        flower.group.position.set(0, 0.62, 0);
        mergeStaticTree(flower.group, new Set());
        return { object: flower.group, update: (dt, el, w) => flower.update(dt, el, w) };
      }),
    },

    // 15. Flor Rosa (09-flor-macro)
    {
      id: 'flor-rosa',
      position: new THREE.Vector3(1.4, h(1.4, 2.2), 2.2),
      loadRadius: 8.5,
      unloadRadius: 11.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.5, 5), lowMat(0x3b6e2d));
        st.position.y = 0.25;
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.14, 6), lowMat(0xe35599, true));
        fl.position.y = 0.52;
        fl.rotation.x = Math.PI;
        g.add(st, fl);
        return g;
      },
      loadHighRes: () => import('../components/MacroSpecimens').then(({ PinkLilyFlower }) => () => {
        const comp = new PinkLilyFlower(1.4, 2.2);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 16. Folha em Contraluz & Atlas Botânico
    {
      id: 'folha-contraluz',
      position: new THREE.Vector3(-1.5, h(-1.5, 5.2), 5.2),
      loadRadius: 8.5,
      unloadRadius: 11.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.4), lowMat(0x9b4528, true));
        lf.position.set(0.14, 0.46, 0.04);
        lf.rotation.x = 0.82;
        g.add(lf);
        return g;
      },
      loadHighRes: () => import('../components/MacroSpecimens').then(({ BacklitLeaf }) => () => {
        const comp = new BacklitLeaf(-1.5, 5.2);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 17. Cogumelos & Lamelas
    {
      id: 'cogumelo',
      position: new THREE.Vector3(-6.3, h(-6.3, -5.6), -5.6),
      loadRadius: 8.5,
      unloadRadius: 11.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.1, 7), lowMat(0xc87d4b));
        cap.position.y = 0.28;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.26, 6), lowMat(0xeae0cf));
        st.position.y = 0.13;
        g.add(st, cap);
        return g;
      },
      loadHighRes: () => import('../components/MacroSpecimens').then(({ MushroomLamellae }) => () => {
        const comp = new MushroomLamellae(-6.3, -5.6);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 18. Um Mundo Dentro do Orvalho
    {
      id: 'orvalho',
      position: new THREE.Vector3(-0.4, h(-0.4, 6.4), 6.4),
      loadRadius: 8.0,
      unloadRadius: 11.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const fl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.04, 0.06, 6), lowMat(0x99c2ff));
        fl.position.y = 0.4;
        g.add(fl);
        return g;
      },
      loadHighRes: () => import('../components/MacroSpecimens').then(({ DewdropFlower }) => () => {
        const comp = new DewdropFlower(-0.4, 6.4);
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },
    // 19. Cartografia da Casca (no tronco musgoso)
    {
      id: 'cartografia-casca',
      position: new THREE.Vector3(-6.6, h(-6.6, -6.7), -6.7),
      loadRadius: 8.5,
      unloadRadius: 11.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const bark = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.72, 7), lowMat(0x4b3828));
        bark.position.y = 0.36;
        g.add(bark);
        return g;
      },
      loadHighRes: () => import('../components/TreesAndBark').then(({ MossyTrunk }) => () => {
        const comp = new MossyTrunk(-6.6, -6.7);
        comp.group.position.set(0, 0, 0);
        comp.group.scale.setScalar(0.28);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 20. A Folha — Atlas Botânico
    {
      id: 'folha-atlas',
      position: new THREE.Vector3(-2.6, h(-2.6, 5.9), 5.9),
      loadRadius: 8.5,
      unloadRadius: 11.5,
      buildLowRes: () => {
        const g = new THREE.Group();
        const lf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.34), lowMat(0x467b35, true));
        lf.position.set(0, 0.38, 0);
        lf.rotation.x = 0.7;
        g.add(lf);
        return g;
      },
      loadHighRes: () => import('../components/MacroSpecimens').then(({ BacklitLeaf }) => () => {
        const comp = new BacklitLeaf(-2.6, 5.9);
        comp.group.position.set(0, 0, 0);
        comp.group.rotation.y = -0.8;
        comp.group.scale.setScalar(0.85);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 21. Casa da Árvore (territorio-dos-vinculos)
    {
      id: 'casa-arvore',
      position: new THREE.Vector3(-11.4, h(-11.4, 1.8), 1.8),
      loadRadius: 17.0,
      unloadRadius: 21.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        g.rotation.y = 1.15;
        const S = 0.52;
        const deckY = 4.8 * S;
        const barkMat = getAgedWoodMaterial(0x5b4634, 211);
        const deckMat = lowMat(0x8b6746);
        const cabinMat = lowMat(0xa47449);
        const roofMat = lowMat(0x453b32);
        const winMat = new THREE.MeshBasicMaterial({ color: 0xffc074 });

        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.78, 5.0, 8), barkMat);
        trunk.position.y = 2.45;
        const deck = new THREE.Mesh(new THREE.BoxGeometry(7.2 * S, 0.16 * S, 8.0 * S), deckMat);
        deck.position.set(0, deckY, 1.45 * S);
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(3.8 * S, 2.3 * S, 2.8 * S), cabinMat);
        cabin.position.set(0, deckY + 1.18 * S, 2.9 * S);

        const roofL = new THREE.Mesh(new THREE.BoxGeometry(2.45 * S, 0.08, 3.6 * S), roofMat);
        roofL.position.set(-1.02 * S, deckY + 2.9 * S, 2.9 * S);
        roofL.rotation.z = 0.57;
        const roofR = new THREE.Mesh(new THREE.BoxGeometry(2.45 * S, 0.08, 3.6 * S), roofMat);
        roofR.position.set(1.02 * S, deckY + 2.9 * S, 2.9 * S);
        roofR.rotation.z = -0.57;
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 6), lowMat(0x2b2a28));
        chimney.position.set(1.1 * S, deckY + 2.9 * S, 2.2 * S);

        for (const wx of [-1.15 * S, 1.15 * S]) {
          const w = new THREE.Mesh(new THREE.PlaneGeometry(0.65 * S, 0.72 * S), winMat);
          w.position.set(wx, deckY + 1.38 * S, 4.31 * S);
          g.add(w);
        }

        // Oak leaf canopy cards (airy silhouette matching LOD 2)
        const oakTex = createBlossomCardTexture(['#4f7a2e', '#5f8c36', '#3e6526']);
        const leafMat = new THREE.MeshLambertMaterial({ map: oakTex, alphaTest: 0.35, side: THREE.DoubleSide });
        const leaves = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.72, 0.72), leafMat, 56);
        const dummy = new THREE.Object3D();
        const rng = mulberry32(2201);
        const centers: [number, number, number, number][] = [
          [0, 5.4, 0, 1.35], [-1.15, 4.9, 0.75, 1.05], [1.15, 4.9, -0.65, 1.05], [0.4, 5.0, 1.1, 0.95],
        ];
        for (let i = 0; i < 56; i++) {
          const [cx, cy, cz, cr] = centers[i % centers.length];
          const a = rng() * Math.PI * 2;
          const r = rng() * cr;
          dummy.position.set(cx + Math.cos(a) * r, cy + (rng() - 0.5) * cr * 0.7, cz + Math.sin(a) * r);
          dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
          dummy.scale.setScalar(0.8 + rng() * 0.5);
          dummy.updateMatrix();
          leaves.setMatrixAt(i, dummy.matrix);
        }
        g.add(trunk, deck, cabin, roofL, roofR, chimney, leaves);
        return g;
      },
      loadHighRes: () => import('../components/TreehouseCabin').then(({ TreehouseCabin }) => () => {
        const comp = new TreehouseCabin();
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },

    // 22. Rocha com sulcos (beira do lago)
    {
      id: 'rocha-sulcos',
      position: new THREE.Vector3(-8.08, h(-8.08, 6.22), 6.22),
      loadRadius: 15.0,
      unloadRadius: 19.0,
      buildLowRes: () => {
        const g = new THREE.Group();
        const anchor = new THREE.Group();
        anchor.rotation.y = 1.65;
        g.add(anchor);

        const bodyGeo = new THREE.SphereGeometry(0.66, 16, 18);
        const pos = bodyGeo.attributes.position as THREE.BufferAttribute;
        const cols = new Float32Array(pos.count * 3);
        const c = new THREE.Color();
        for (let i = 0; i < pos.count; i++) {
          let vx = pos.getX(i);
          let vy = pos.getY(i);
          let vz = pos.getZ(i);
          const len = Math.hypot(vx, vy, vz) || 1;
          const nx = vx / len;
          const ny = vy / len;
          const nz = vz / len;
          const y01 = THREE.MathUtils.clamp((ny + 1) * 0.5, 0, 1);
          const wp = THREE.MathUtils.lerp(1.06, 0.72, Math.pow(y01, 1.4));
          const dp = THREE.MathUtils.lerp(0.84, 0.54, Math.pow(y01, 1.25));
          vx *= 0.88 * wp;
          vy = ny * 1.04;
          vz = vz * 0.78 * dp - Math.max(0, ny) * 0.12;
          const n = fbm2D(nx * 3.0 + 2.5, ny * 3.2 + nz * 2.1, 3) - 0.5;
          const diagGroove = nz > 0 ? Math.max(0, Math.sin((nx * 1.4 + y01 * 2.8) * Math.PI * 2) - 0.55) : 0;
          const disp = n * 0.14 - diagGroove * 0.08;
          const finalY = vy + 0.92;
          pos.setXYZ(i, vx + nx * disp, finalY + ny * disp * 0.4, vz + nz * disp);

          const wet = 1 - smoothstep(finalY, 0.58, 0.84);
          const midCrack = Math.exp(-Math.pow((y01 - 0.56) * 14, 2)) * Math.max(0, nz);
          c.setRGB(0.45, 0.41, 0.34, THREE.SRGBColorSpace)
            .lerp(new THREE.Color(0xc4ab80), diagGroove * 0.95)
            .lerp(new THREE.Color(0x211d18), midCrack * 0.85)
            .lerp(new THREE.Color(0x2d2922), wet * 0.72);
          cols[i * 3] = c.r;
          cols[i * 3 + 1] = c.g;
          cols[i * 3 + 2] = c.b;
        }
        bodyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        bodyGeo.computeVertexNormals();
        anchor.add(new THREE.Mesh(bodyGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 })));

        const leftStone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), lowMat(0x5e5f59));
        leftStone.position.set(-0.62, 0.58, 0.15);
        leftStone.scale.set(1.15, 0.95, 1.0);
        const rightStone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.25, 1), lowMat(0x6e5f4d));
        rightStone.position.set(0.46, 0.56, 0.34);
        rightStone.scale.set(1.2, 0.85, 0.95);
        anchor.add(leftStone, rightStone);

        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 6), lowMat(0x88a426));
        tuft.position.set(-0.12, 1.28, 0.46);
        tuft.rotation.x = 0.55;
        anchor.add(tuft);
        return g;
      },
      loadHighRes: () => import('../components/LakesideGroovedRock').then(({ LakesideGroovedRock }) => () => {
        const comp = new LakesideGroovedRock();
        comp.group.position.set(0, 0, 0);
        return { object: comp.group, update: (dt, el, w) => comp.update(dt, el, w) };
      }),
    },
  ];
}
