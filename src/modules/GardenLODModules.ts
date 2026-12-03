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
        const frameMat = lowMat(0x506350);
        const trim = (width: number, height: number, depth: number, x: number, y: number, z: number) => {
          const piece = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), frameMat);
          piece.position.set(x, y, z);
          g.add(piece);
        };
        const glazing = new THREE.MeshPhongMaterial({
          color: 0xabcac0, specular: 0xadc4b9, shininess: 22,
          transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide,
        });
        const shape = new THREE.Shape();
        shape.moveTo(-2.3, 0.15);
        shape.lineTo(2.3, 0.15);
        shape.lineTo(2.3, 2.1);
        shape.lineTo(0, 2.9);
        shape.lineTo(-2.3, 2.1);
        shape.closePath();
        for (const side of [-1, 1]) {
          const front = new THREE.Mesh(new THREE.ShapeGeometry(shape), glazing);
          front.position.z = side * 1.6;
          const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.95), glazing);
          panel.rotation.y = Math.PI / 2;
          panel.position.set(side * 2.3, 1.125, 0);
          const roof = new THREE.Mesh(new THREE.PlaneGeometry(Math.hypot(2.3, 0.8), 3.2), glazing);
          roof.rotation.x = -Math.PI / 2;
          roof.rotation.order = 'ZXY';
          roof.rotation.z = -side * Math.atan2(0.8, 2.3);
          roof.position.set(side * 1.15, 2.5, 0);
          for (const z of [-1.6, 0, 1.6]) trim(0.08, 2, 0.08, side * 2.3, 1.08, z);
          trim(0.09, 0.08, 3.28, side * 2.3, 2.1, 0);
          trim(4.65, 0.09, 0.08, 0, 2.1, side * 1.6);
          g.add(front, panel, roof);
        }
        trim(0.09, 0.09, 3.28, 0, 2.9, 0);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.17, 1.05), lowMat(0x6f4d32));
        bench.position.set(0, 0.86, -0.35);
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
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.85, 5.2, 7), lowMat(0x443529));
        trunk.position.y = 2.6;
        const mossPatch = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.78, 3.2, 6, 1, false, 0, Math.PI), lowMat(0x4b7832));
        mossPatch.position.y = 1.7;
        g.add(trunk, mossPatch);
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
        const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.15, 3.9), lowMat(0x5f422b));
        top.position.set(0.0, 2.8, 0);
        const mass = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), lowMat(0xd91c78));
        mass.scale.set(0.8, 1.2, 2.2);
        mass.position.set(0, 2.1, 0);
        g.add(wall, top, mass);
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
        const bush = new THREE.Mesh(new THREE.IcosahedronGeometry(0.48, 1), lowMat(0x2d6428));
        bush.position.y = 0.55;
        const fl = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 5), lowMat(0xf2b938));
        fl.position.set(0.2, 1.05, 0.1);
        g.add(bush, fl);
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
        const base = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), lowMat(0x235224));
        base.position.y = 0.42;
        const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), lowMat(0xe3242b));
        dome.position.set(0, 0.78, 0);
        g.add(base, dome);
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
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), lowMat(0x9a204d));
        m.position.y = 0.28;
        g.add(m);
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
