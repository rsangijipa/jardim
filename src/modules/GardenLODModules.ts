import * as THREE from 'three';
import { mergeStaticTree } from '../engine/mergeStaticMeshes';
import { getTerrainHeight } from '../utils/noise';
import type { LODModuleInstance } from '../types/garden';

const h = (x: number, z: number) => getTerrainHeight(x, z);

const lowMatCache = new Map<string, THREE.MeshLambertMaterial>();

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
        const vaultGeo = new THREE.CylinderGeometry(1.6, 1.6, 4.6, 14, 1, true, -Math.PI / 2, Math.PI);
        vaultGeo.rotateZ(Math.PI / 2);
        const vault = new THREE.Mesh(vaultGeo, glazing);
        vault.position.set(0, 2.35, 0);
        vault.scale.set(1, 0.65, 1);
        g.add(vault);

        const clerestory = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.24, 0.68), glazing);
        clerestory.position.set(0, 3.5, 0);
        const ridge = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.07, 0.07), frameMat);
        ridge.position.set(0, 3.63, 0);
        g.add(clerestory, ridge);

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
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 4.1, 6), lowMat(0x4d4137));
        trunk.position.y = 2.05;
        const twigMat = lowMat(0x574637);
        const blossom = lowMat(0xffffff);
        const blooms = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), blossom, 26);
        const seed = Math.PI * (3 - Math.sqrt(5));
        const dummy = new THREE.Object3D();
        const up = new THREE.Vector3(0, 1, 0);
        const woodStart = new THREE.Vector3(0, 2.65, 0);
        const tints = [0xa34878, 0xc76f9e, 0xe59bbc, 0xb85c90, 0xd580b0];
        for (let i = 0; i < 26; i++) {
          const spread = 0.47 + Math.sqrt((i + 0.5) / 26) * 1.92;
          const angle = i * seed;
          const x = Math.cos(angle) * spread;
          const z = Math.sin(angle) * spread * 0.85;
          const y = 5.35 - spread * 0.43 + Math.sin(i * 3.2) * 0.28;
          const width = 0.52 + 0.25 * (0.5 + 0.5 * Math.sin(i * 7.3));
          dummy.position.set(x, y, z);
          dummy.rotation.set(0.15, angle, 0.13);
          dummy.scale.set(width * 1.22, width * 0.57, width * 0.94);
          dummy.updateMatrix();
          blooms.setMatrixAt(i, dummy.matrix);
          blooms.setColorAt(i, new THREE.Color(tints[i % tints.length]));
          if (i % 4 === 1) {
            const end = new THREE.Vector3(x, y - 0.25, z);
            const axis = end.clone().sub(woodStart);
            const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.105, axis.length(), 5), twigMat);
            branch.position.copy(woodStart).lerp(end, 0.5);
            branch.quaternion.setFromUnitVectors(up, axis.normalize());
            g.add(branch);
          }
        }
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
        const barkMat = lowMat(0x443529);
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.78, 5.2, 8), barkMat);
        trunk.position.y = 2.6;
        g.add(trunk);

        // Exposed buttress roots & upper limb stubs
        for (let r = 0; r < 5; r++) {
          const a = (r / 5) * Math.PI * 2 + 0.3;
          const root = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.24, 1.35, 5), barkMat);
          root.position.set(Math.cos(a) * 0.62, 0.42, Math.sin(a) * 0.62);
          root.rotation.set(Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75);
          g.add(root);
        }
        for (let b = 0; b < 3; b++) {
          const a = b * 2.1 + 0.5;
          const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.24, 1.8, 6), barkMat);
          limb.position.set(Math.cos(a) * 0.58, 4.4 + b * 0.22, Math.sin(a) * 0.58);
          limb.rotation.set(Math.sin(a) * 0.68, 0, -Math.cos(a) * 0.68);
          g.add(limb);
        }

        // Irregular moss cushions & bracket fungi
        const mossMat = lowMat(0x4b7832);
        for (let m = 0; m < 6; m++) {
          const a = (m / 6) * Math.PI * 1.4 - 0.5;
          const y = 0.7 + m * 0.45;
          const r = 0.68 - m * 0.05;
          const cushion = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), mossMat);
          cushion.scale.set(1.1, 1.8, 0.55);
          cushion.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
          cushion.rotation.y = -a;
          g.add(cushion);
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
        const bractMat = lowMat(0xd91c78);
        for (let i = 0; i < 10; i++) {
          const z = -1.6 + i * 0.36;
          const y = 2.45 - Math.abs(Math.sin(i * 1.4)) * 0.75;
          const x = -0.15 + Math.sin(i * 2.1) * 0.28;
          const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), foliageMat);
          leaf.scale.set(0.9, 0.7, 1.1);
          leaf.position.set(x + 0.08, y - 0.1, z);
          const bract = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), bractMat);
          bract.scale.set(0.85, 1.1, 0.95);
          bract.position.set(x, y, z);
          g.add(leaf, bract);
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
        const leafMat = lowMat(0x2d6428);
        for (const [bx, by, bz, r] of [[0, 0.45, 0, 0.42], [-0.22, 0.56, 0.14, 0.28], [0.22, 0.52, -0.1, 0.3]]) {
          const lobe = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
          lobe.scale.set(1.1, 0.85, 1.0);
          lobe.position.set(bx, by, bz);
          g.add(lobe);
        }
        const petalMat = lowMat(0xf2b938);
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
        const leafMat = lowMat(0x235224);
        const bloomMat = lowMat(0xe3242b);
        for (const [bx, by, bz, r] of [[0, 0.36, 0, 0.36], [-0.2, 0.42, 0.15, 0.25], [0.22, 0.38, -0.14, 0.26]]) {
          const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
          bush.scale.set(1.15, 0.85, 1.05);
          bush.position.set(bx, by, bz);
          g.add(bush);
        }
        for (const [fx, fy, fz, fr] of [[0, 0.72, 0, 0.14], [-0.22, 0.62, 0.18, 0.11], [0.21, 0.58, -0.12, 0.11]]) {
          const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(fr, 1), bloomMat);
          dome.position.set(fx, fy, fz);
          g.add(dome);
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
        const flMat = lowMat(0xff6f1c);
        for (const [ox, oz] of [
          [0, 0],
          [-0.22, 0.2],
          [0.24, -0.15],
        ]) {
          const d = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.03, 6), flMat);
          d.position.set(ox, 0.62, oz);
          g.add(d);
        }
        return g;
      },
      loadHighRes: () => import('../components/study/cosmosFlower').then(({ createCosmosFlower }) => () => {
        // Capítulo real do estudo (cabeça do Cosmos) no lugar do conjunto de discos.
        const flower = createCosmosFlower();
        flower.group.position.set(0, 0.62, 0);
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
  ];
}
