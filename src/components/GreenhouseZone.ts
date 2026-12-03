import * as THREE from 'three';
import { getTerrainHeight, mulberry32 } from '../utils/noise';
import { createLeafVeinTexture, createSoilTexture, surfaceMaps } from '../utils/proceduralTextures';
import { getNaturalStoneMaterial, getOxidizedIronMaterial, getConservatoryGlassMaterial } from '../materials/NaturalMaterials';
import type { UpdatableComponent } from '../types/garden';
import { createSwayBatch, type SwayBatch, type SwayPart } from '../engine/swayBatch';

export class GreenhouseZone implements UpdatableComponent {
  public readonly group = new THREE.Group();
  private heroPlant = new THREE.Group();
  private hangingVines: THREE.Object3D[] = [];
  private plantSway!: SwayBatch;
  private vineSway!: SwayBatch;

  constructor() {
    const gx = 7.5;
    const gz = -6.5;
    const gy = getTerrainHeight(gx, gz);
    this.group.position.set(gx, gy, gz);
    this.group.rotation.y = -0.35;

    this.buildStoneFoundation();
    this.buildIronAndGlassStructure();
    this.buildWorkbenchAndProps();
    this.buildHangingVines();
    this.buildSway();
  }

  /**
   * Folds the animated hero plant and hanging vines into two GPU sway batches.
   * Parts are re-expressed in group space, keeping each pivot and axis.
   */
  private buildSway(): void {
    this.group.updateMatrixWorld(true);
    const inv = this.group.matrixWorld.clone().invert();
    const rel = (o: THREE.Object3D) => new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);

    const hm = rel(this.heroPlant);
    const plantPivot = new THREE.Vector3().setFromMatrixPosition(hm);
    const plantAxis = new THREE.Vector3(0, 0, 1).transformDirection(hm);
    const plantParts: SwayPart[] = [];
    this.heroPlant.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      plantParts.push({
        geometry: o.geometry,
        material: o.material as THREE.Material,
        matrix: rel(o),
        origin: plantPivot,
        axis: plantAxis,
        phase: 0,
      });
    });
    this.heroPlant.clear();
    this.plantSway = createSwayBatch('greenhouse-plant', plantParts, 1.3, 0.025);
    this.group.add(this.plantSway.group);

    const vineParts: SwayPart[] = [];
    this.hangingVines.forEach((vine, i) => {
      vine.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        vineParts.push({
          geometry: o.geometry,
          material: o.material as THREE.Material,
          matrix: rel(o),
          origin: vine.position.clone(),
          axis: new THREE.Vector3(0, 0, 1),
          phase: i * 0.9,
        });
      });
      this.group.remove(vine);
    });
    this.hangingVines = [];
    this.vineSway = createSwayBatch('greenhouse-vine', vineParts, 1.4, 0.05);
    this.group.add(this.vineSway.group);
  }

  private buildStoneFoundation(): void {
    const mat = getNaturalStoneMaterial(0x878379, 601);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.16, 3.8), mat);
    slab.position.y = 0.06;
    slab.receiveShadow = true;
    slab.castShadow = true;
    this.group.add(slab);
  }

  private buildIronAndGlassStructure(): void {
    const ironMat = getOxidizedIronMaterial(0x252d28);
    const glassMat = getConservatoryGlassMaterial();

    const W = 4.6;
    const D = 3.2;
    const wallH = 2.25;
    const ridgeH = 3.15;

    // Corner & mid posts
    const postGeo = new THREE.BoxGeometry(0.07, wallH, 0.07);
    const postCoords: [number, number][] = [
      [-W / 2, -D / 2],
      [W / 2, -D / 2],
      [-W / 2, D / 2],
      [W / 2, D / 2],
      [0, -D / 2],
      [-W / 2, 0],
      [W / 2, 0],
    ];
    for (const [px, pz] of postCoords) {
      const p = new THREE.Mesh(postGeo, ironMat);
      p.position.set(px, 0.14 + wallH / 2, pz);
      p.castShadow = true;
      this.group.add(p);
    }

    // Horizontal eaves & base sills
    const sideRail = new THREE.BoxGeometry(0.06, 0.06, D);
    const backRail = new THREE.BoxGeometry(W, 0.06, 0.06);
    for (const y of [0.18, 0.14 + wallH]) {
      for (const x of [-W / 2, W / 2]) {
        const r = new THREE.Mesh(sideRail, ironMat);
        r.position.set(x, y, 0);
        this.group.add(r);
      }
      const br = new THREE.Mesh(backRail, ironMat);
      br.position.set(0, y, -D / 2);
      this.group.add(br);
    }
    // Front eaves crossbeam tying all posts and hanging vines cleanly
    const frontEave = new THREE.Mesh(backRail, ironMat);
    frontEave.position.set(0, 0.14 + wallH, D / 2);
    this.group.add(frontEave);

    // Warm interior conservatory pendant light
    const pendant = new THREE.PointLight(0xffcf87, 0.85, 6.5, 1.8);
    pendant.position.set(0, 0.14 + ridgeH - 0.35, -0.2);
    this.group.add(pendant);

    // Ridge beam
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.07, 0.07), ironMat);
    ridge.position.set(0, 0.14 + ridgeH, 0);
    ridge.castShadow = true;
    this.group.add(ridge);

    // Stone knee-wall around back and sides
    const kneeMat = getNaturalStoneMaterial(0x837e73, 603);
    const backKnee = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.46, 0.14), kneeMat);
    backKnee.position.set(0, 0.14 + 0.23, -D / 2);
    backKnee.castShadow = true;
    backKnee.receiveShadow = true;
    this.group.add(backKnee);
    for (const s of [-1, 1]) {
      const sideKnee = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, D + 0.08), kneeMat);
      sideKnee.position.set((s * W) / 2, 0.14 + 0.23, 0);
      sideKnee.castShadow = true;
      sideKnee.receiveShadow = true;
      this.group.add(sideKnee);
    }

    // Curved barrel-vault iron ribs & clerestory ridge
    const archRadius = D / 2;
    const archGeo = new THREE.TorusGeometry(archRadius, 0.032, 6, 20, Math.PI);
    archGeo.rotateY(Math.PI / 2);
    for (const x of [-W / 2, -W / 4, 0, W / 4, W / 2]) {
      const arch = new THREE.Mesh(archGeo, ironMat);
      arch.position.set(x, 0.14 + wallH, 0);
      arch.scale.set(1, 0.65, 1);
      arch.castShadow = true;
      this.group.add(arch);
    }

    // Barrel-vault glass roof + curved purlins (no detached boxy gap)
    const vaultGeo = new THREE.CylinderGeometry(archRadius, archRadius, W, 20, 1, true, -Math.PI / 2, Math.PI);
    vaultGeo.rotateZ(Math.PI / 2);
    const vaultGlass = new THREE.Mesh(vaultGeo, glassMat);
    vaultGlass.position.set(0, 0.14 + wallH, 0);
    vaultGlass.scale.set(1, 0.65, 1);
    this.group.add(vaultGlass);

    for (const angle of [-0.65, 0, 0.65]) {
      const purlin = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, 0.045, 0.045), ironMat);
      purlin.position.set(
        0,
        0.14 + wallH + Math.cos(angle) * archRadius * 0.65,
        Math.sin(angle) * archRadius
      );
      this.group.add(purlin);
    }

    // Arched glass fanlights closing the side vault gables
    const fanShape = new THREE.Shape();
    fanShape.absarc(0, 0, archRadius, 0, Math.PI, false);
    fanShape.closePath();
    const fanGeo = new THREE.ShapeGeometry(fanShape, 18);
    fanGeo.rotateY(Math.PI / 2);
    for (const s of [-1, 1]) {
      const fan = new THREE.Mesh(fanGeo, glassMat);
      fan.position.set((s * W) / 2, 0.14 + wallH, 0);
      fan.scale.set(1, 0.65, 1);
      this.group.add(fan);
    }

    // Glass walls (back + left + right, front open for welcoming view)
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(W, wallH - 0.44), glassMat);
    backGlass.position.set(0, 0.14 + 0.44 + (wallH - 0.44) / 2, -D / 2);
    this.group.add(backGlass);

    for (const s of [-1, 1]) {
      const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(D, wallH - 0.44), glassMat);
      sideGlass.position.set((s * W) / 2, 0.14 + 0.44 + (wallH - 0.44) / 2, 0);
      sideGlass.rotation.y = Math.PI / 2;
      this.group.add(sideGlass);
    }
  }

  private buildWorkbenchAndProps(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4d32, roughness: 0.8 });
    const bench = new THREE.Group();
    bench.position.set(0, 0.14, -0.35);

    const top = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.05), woodMat);
    top.position.y = 0.82;
    top.castShadow = true;
    top.receiveShadow = true;
    bench.add(top);

    const legGeo = new THREE.BoxGeometry(0.07, 0.82, 0.07);
    for (const lx of [-1.18, 1.18]) {
      for (const lz of [-0.44, 0.44]) {
        const leg = new THREE.Mesh(legGeo, woodMat);
        leg.position.set(lx, 0.41, lz);
        leg.castShadow = true;
        bench.add(leg);
      }
    }

    // Hero Terracotta Pot (LatheGeometry)
    const potProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.15, 0.0),
      new THREE.Vector2(0.19, 0.18),
      new THREE.Vector2(0.22, 0.25),
      new THREE.Vector2(0.235, 0.26),
      new THREE.Vector2(0.235, 0.29),
      new THREE.Vector2(0.195, 0.29),
      new THREE.Vector2(0.18, 0.23),
      new THREE.Vector2(0.0, 0.23),
    ];
    const potGeo = new THREE.LatheGeometry(potProfile, 36);
    const potMat = new THREE.MeshStandardMaterial({
      color: 0xb55a36,
      roughness: 0.78,
    });
    const pot = new THREE.Mesh(potGeo, potMat);
    pot.position.set(0, 0.86, 0);
    pot.castShadow = true;
    pot.receiveShadow = true;
    bench.add(pot);

    // Soil inside pot
    const soilTex = createSoilTexture(128, 707);
    const soil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.185, 0.175, 0.04, 24),
      new THREE.MeshStandardMaterial({ map: soilTex.map, ...surfaceMaps(soilTex.bumpMap, 1.2, 0.88), roughness: 1 })
    );
    soil.position.set(0, 1.09, 0);
    bench.add(soil);

    // Hero Chamomile-like plant inside pot
    const leafTex = createLeafVeinTexture(128, '#3b7d34', '#86bd62', '#529b45');
    const leafMat = new THREE.MeshPhysicalMaterial({
      map: leafTex.map,
      roughness: 0.55,
      sheen: 0.4,
      side: THREE.DoubleSide,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x4c8539, roughness: 0.7 });
    const petalMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ea, roughness: 0.45, side: THREE.DoubleSide });
    const centerMat = new THREE.MeshStandardMaterial({ color: 0xf0b229, roughness: 0.6 });

    this.heroPlant.position.set(0, 1.11, 0);
    const rng = mulberry32(99);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + rng() * 0.3;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(Math.cos(a) * 0.06, 0.11 + rng() * 0.06, Math.sin(a) * 0.06),
        new THREE.Vector3(Math.cos(a) * 0.13, 0.22 + rng() * 0.12, Math.sin(a) * 0.13),
      ]);
      const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.006, 5, false), stemMat);
      stem.castShadow = true;
      this.heroPlant.add(stem);

      const tip = curve.getPoint(1);
      if (i % 2 === 0) {
        const bloom = new THREE.Group();
        bloom.position.copy(tip);
        const disc = new THREE.Mesh(new THREE.SphereGeometry(0.018, 10, 8), centerMat);
        bloom.add(disc);
        const pGeo = new THREE.PlaneGeometry(0.014, 0.036);
        pGeo.translate(0, 0.025, 0);
        for (let p = 0; p < 10; p++) {
          const pm = new THREE.Mesh(pGeo, petalMat);
          pm.rotation.y = (p / 10) * Math.PI * 2;
          pm.rotation.x = 1.25;
          bloom.add(pm);
        }
        this.heroPlant.add(bloom);
      } else {
        const leaf = new THREE.Mesh(new THREE.PlaneGeometry(0.045, 0.09), leafMat);
        leaf.position.copy(tip);
        leaf.rotation.set(0.9, a, 0);
        this.heroPlant.add(leaf);
      }
    }
    bench.add(this.heroPlant);

    // Copper Watering Can
    const copperMat = new THREE.MeshStandardMaterial({
      color: 0xc97343,
      roughness: 0.28,
      metalness: 0.85,
    });
    const canGroup = new THREE.Group();
    canGroup.position.set(-0.72, 0.86, 0.08);
    canGroup.rotation.y = 0.55;
    const canBody = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(0, 0),
          new THREE.Vector2(0.11, 0),
          new THREE.Vector2(0.105, 0.22),
          new THREE.Vector2(0.07, 0.24),
          new THREE.Vector2(0.07, 0.21),
        ],
        24
      ),
      copperMat
    );
    canBody.castShadow = true;
    canGroup.add(canBody);

    const spoutCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.09, 0.05, 0),
      new THREE.Vector3(0.22, 0.16, 0),
      new THREE.Vector3(0.28, 0.25, 0),
    ]);
    const spout = new THREE.Mesh(new THREE.TubeGeometry(spoutCurve, 12, 0.014, 8, false), copperMat);
    spout.castShadow = true;
    canGroup.add(spout);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 0.2, 0),
      new THREE.Vector3(-0.18, 0.18, 0),
      new THREE.Vector3(-0.16, 0.05, 0),
      new THREE.Vector3(-0.09, 0.04, 0),
    ]);
    const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 14, 0.01, 6, false), copperMat);
    canGroup.add(handle);
    bench.add(canGroup);

    // Glass Mister Bottle + Brass Nozzle
    const misterGroup = new THREE.Group();
    misterGroup.position.set(0.58, 0.86, 0.15);
    const misterGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.055, 0.15, 16),
      new THREE.MeshPhysicalMaterial({
        color: 0x99cbb0,
        transmission: 0.78,
        roughness: 0.12,
        ior: 1.5,
        transparent: true,
        opacity: 0.85,
      })
    );
    misterGlass.position.y = 0.075;
    const nozzle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.022, 0.045, 12),
      new THREE.MeshStandardMaterial({ color: 0xd4ad52, metalness: 0.85, roughness: 0.3 })
    );
    nozzle.position.y = 0.17;
    misterGroup.add(misterGlass, nozzle);
    bench.add(misterGroup);

    // Botanical Journal
    const journal = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.025, 0.21),
      new THREE.MeshStandardMaterial({ color: 0x3b4d38, roughness: 0.85 })
    );
    journal.position.set(0.68, 0.873, -0.18);
    journal.rotation.y = -0.25;
    journal.castShadow = true;
    bench.add(journal);

    this.group.add(bench);

    // Floor terracotta corner pots + substrate sack grounded on slab
    const cornerPotGeo = new THREE.CylinderGeometry(0.2, 0.14, 0.34, 14);
    const fernBladeGeo = new THREE.ConeGeometry(0.09, 0.42, 4);
    fernBladeGeo.translate(0, 0.21, 0);
    for (const [px, pz] of [[-1.78, -1.08], [1.78, -1.08]]) {
      const cp = new THREE.Mesh(cornerPotGeo, potMat);
      cp.position.set(px, 0.31, pz);
      cp.castShadow = true;
      cp.receiveShadow = true;
      this.group.add(cp);
      for (let f = 0; f < 7; f++) {
        const a = (f / 7) * Math.PI * 2;
        const frond = new THREE.Mesh(fernBladeGeo, leafMat);
        frond.scale.set(1, 1, 0.18);
        frond.position.set(px, 0.46, pz);
        frond.rotation.set(0.45, a, 0);
        this.group.add(frond);
      }
    }
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.16, 0.3),
      new THREE.MeshStandardMaterial({ color: 0x6f5841, roughness: 0.92 })
    );
    bag.position.set(-0.85, 0.22, -0.45);
    bag.rotation.y = 0.22;
    bag.castShadow = true;
    this.group.add(bag);
  }

  private buildHangingVines(): void {
    const rng = mulberry32(812);
    const leafTex = createLeafVeinTexture(64, '#366f30', '#79b355', '#4b8c40');
    const leafMat = new THREE.MeshStandardMaterial({
      map: leafTex.map,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x355c2b, roughness: 0.75 });
    const leafGeo = new THREE.PlaneGeometry(0.072, 0.12, 1, 2);
    const pos = leafGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = (y + 0.06) / 0.12;
      pos.setX(i, pos.getX(i) * Math.sin(Math.PI * THREE.MathUtils.clamp(t, 0.05, 0.95)));
    }
    leafGeo.computeVertexNormals();

    for (let v = 0; v < 6; v++) {
      const vine = new THREE.Group();
      vine.position.set(-1.85 + v * 0.74, 2.39, 1.59);
      const len = 0.44 + rng() * 0.48;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, len, 5), stemMat);
      stem.position.y = -len * 0.5;
      vine.add(stem);
      for (let i = 0; i < 7; i++) {
        const t = (i + 0.5) / 7;
        const leaf = new THREE.Mesh(leafGeo, leafMat);
        leaf.position.set(Math.sin(i * 1.4) * 0.035, -t * len, Math.cos(i * 1.1) * 0.025);
        leaf.rotation.set(0.45 + rng() * 0.35, rng() * Math.PI, (rng() - 0.5) * 0.45);
        vine.add(leaf);
      }
      this.hangingVines.push(vine);
      this.group.add(vine);
    }
  }

  public update(_dt: number, elapsed: number, windStrength: number): void {
    for (const s of [this.plantSway, this.vineSway]) {
      s.uniforms.uSwayTime.value = elapsed;
      s.uniforms.uSwayWind.value = windStrength;
    }
  }
}
