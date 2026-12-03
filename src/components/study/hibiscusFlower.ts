// @ts-nocheck
// Porte do estudo "08-hibiscus-rosa-sinensis" para o jardim (three r173).
// Código procedural extraído do estudo: a flor (pétalas, coluna estaminal, anteras, estigmas, folhas).
// Dívida: código legado sem tipagem; remover @ts-nocheck ao refatorar.
import * as THREE from 'three';

const macroVariation = (material) => material;

      export const MathUtil = {
        clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
        lerp: (a, b, t) => a + (b - a) * t,
        smoothstep: (e0, e1, x) => {
          const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
          return t * t * (3 - 2 * t);
        },
        hash2: (x, y) => {
          const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
          return h - Math.floor(h);
        },
        noise2: (x, y) => {
          const ix = Math.floor(x), iy = Math.floor(y);
          const fx = x - ix, fy = y - iy;
          const ux = fx * fx * (3 - 2 * fx);
          const uy = fy * fy * (3 - 2 * fy);
          const a = MathUtil.hash2(ix, iy);
          const b = MathUtil.hash2(ix + 1, iy);
          const c = MathUtil.hash2(ix, iy + 1);
          const d = MathUtil.hash2(ix + 1, iy + 1);
          return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
        },
        fbm: (x, y, octaves = 4) => {
          let v = 0, amp = 0.5, freq = 1;
          for (let i = 0; i < octaves; i++) {
            v += amp * MathUtil.noise2(x * freq, y * freq);
            freq *= 2.04;
            amp *= 0.5;
          }
          return v;
        },
        seededRandom: (seed) => {
          let s = seed % 2147483647;
          if (s <= 0) s += 2147483646;
          return () => {
            s = (s * 16807) % 2147483647;
            return (s - 1) / 2147483646;
          };
        }
      };

      /* =========================================================================
       * 1. TEXTURE GENERATOR (Procedural High-Res PBR Maps via CanvasTexture)
       * ========================================================================= */
      export const TextureGenerator = {
        cache: new Map(),

        createPetalMaps(size = 512, hasBlemish = false) {
          const key = `petal_${size}_${hasBlemish}`;
          if (this.cache.has(key)) return this.cache.get(key);
          if (hasBlemish) {
            const base = this.createPetalMaps(size, false);
            const c = document.createElement('canvas');
            c.width = c.height = size;
            const ctx = c.getContext('2d');
            ctx.drawImage(base.map.image, 0, 0);
            ctx.save();
            ctx.translate(size * 0.64, size * 0.20);
            ctx.rotate(-0.22);
            const g = ctx.createRadialGradient(0, 0, size * 0.004, 0, 0, size * 0.022);
            g.addColorStop(0, 'rgba(34, 28, 6, 0.94)');
            g.addColorStop(0.65, 'rgba(42, 34, 8, 0.85)');
            g.addColorStop(1, 'rgba(42, 34, 8, 0.0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.ellipse(0, 0, size * 0.022, size * 0.014, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
            const bMap = new THREE.CanvasTexture(c);
    bMap.colorSpace = THREE.SRGBColorSpace;
            bMap.encoding = THREE.sRGBEncoding;
            bMap.anisotropy = 4;
            const bBundle = { map: bMap, bumpMap: base.bumpMap, roughnessMap: base.roughnessMap };
            this.cache.set(key, bBundle);
            return bBundle;
          }

          const albedoCanvas = document.createElement('canvas');
          const bumpCanvas = document.createElement('canvas');
          const roughCanvas = document.createElement('canvas');
          albedoCanvas.width = bumpCanvas.width = roughCanvas.width = size;
          albedoCanvas.height = bumpCanvas.height = roughCanvas.height = size;

          const aCtx = albedoCanvas.getContext('2d');
          const bCtx = bumpCanvas.getContext('2d');
          const rCtx = roughCanvas.getContext('2d');

          const aImg = aCtx.createImageData(size, size);
          const bImg = bCtx.createImageData(size, size);
          const rImg = rCtx.createImageData(size, size);
          const aData = aImg.data, bData = bImg.data, rData = rImg.data;

          for (let py = 0; py < size; py++) {
            // v = 0 at petal base (throat), v = 1 at outer ruffled rim
            const v = 1 - py / (size - 1);
            for (let px = 0; px < size; px++) {
              const u = px / (size - 1);
              const uCentered = (u - 0.5) * 2.0; // -1..1 across petal width

              // Fan-shaped radial coordinates emanating from throat
              const fanAngle = uCentered * (0.65 + 0.55 * v);
              const radialDist = Math.sqrt(v * v + (uCentered * 0.42) * (uCentered * 0.42));

              // Multi-scale anatomical radiating veins
              const primaryVein = Math.pow(0.5 + 0.5 * Math.cos(fanAngle * 28.0 + MathUtil.fbm(u * 4, v * 4, 2) * 1.4), 3.0);
              const fineVein = Math.pow(0.5 + 0.5 * Math.cos(fanAngle * 95.0 + MathUtil.noise2(u * 12, v * 8) * 2.2), 2.0);
              const microCrepe = MathUtil.fbm(u * 26, v * 22, 3);
              const organicMottle = MathUtil.fbm(u * 6 + 3.1, v * 5 + 1.7, 3);

              // Crimson eye boundary with serrated vein-following streaks
              const streakNoise = (primaryVein * 0.085 + fineVein * 0.035 + (microCrepe - 0.5) * 0.06);
              const eyeEdge = 0.345 + streakNoise - Math.abs(uCentered) * 0.06;
              const eyeMask = 1.0 - MathUtil.smoothstep(eyeEdge - 0.065, eyeEdge + 0.045, radialDist);

              // Subtle pale pinkish-lavender feathering right at the crimson-to-yellow border
              const haloBand = Math.exp(-Math.pow((radialDist - (eyeEdge + 0.015)) / 0.048, 2.0)) * (0.45 + 0.55 * primaryVein);

              // Deep throat darkness at very base (v < 0.14)
              const throatDark = 1.0 - MathUtil.smoothstep(0.0, 0.17, radialDist);

              // Base yellow hibiscus palette sampled from reference (#c6a436, #b49332, #d9bc4a)
              let r = 212 + (organicMottle - 0.5) * 24 - primaryVein * 14 + v * 12;
              let g = 176 + (organicMottle - 0.5) * 22 - primaryVein * 18 + v * 10;
              let b = 46 + (organicMottle - 0.5) * 18 + v * 16;

              // Subtle warm golden-ochre depth in folds
              r -= (1.0 - v) * 10;
              g -= (1.0 - v) * 16;

              // Blend pinkish-ivory transition halo
              r = MathUtil.lerp(r, 218, haloBand * 0.38);
              g = MathUtil.lerp(g, 178, haloBand * 0.32);
              b = MathUtil.lerp(b, 165, haloBand * 0.42);

              // Blend velvety crimson eye (#8e1115 with satin ridge highlights #a8282b)
              const crimR = 148 + primaryVein * 34 + fineVein * 16;
              const crimG = 18 + primaryVein * 14 + fineVein * 8;
              const crimB = 24 + primaryVein * 12 + fineVein * 10;
              r = MathUtil.lerp(r, crimR, eyeMask);
              g = MathUtil.lerp(g, crimG, eyeMask);
              b = MathUtil.lerp(b, crimB, eyeMask);

              // Blend deep burgundy-black throat cavity (#160305)
              r = MathUtil.lerp(r, 24, throatDark * 0.88);
              g = MathUtil.lerp(g, 4, throatDark * 0.90);
              b = MathUtil.lerp(b, 7, throatDark * 0.88);

              // Delicate translucent lightening near outermost ruffled edge
              const edgeFade = MathUtil.smoothstep(0.86, 1.0, v);
              r = MathUtil.lerp(r, 224, edgeFade * 0.22);
              g = MathUtil.lerp(g, 198, edgeFade * 0.22);
              b = MathUtil.lerp(b, 92, edgeFade * 0.25);

              // Natural micro-speck / organic blemish on lower-right petal (as in photo)
              if (hasBlemish) {
                const bx = (u - 0.64) / 0.022;
                const by = (v - 0.80) / 0.014;
                const bd = bx * bx + by * by;
                if (bd < 1.3) {
                  const bm = 1.0 - MathUtil.smoothstep(0.35, 1.25, bd);
                  r = MathUtil.lerp(r, 34, bm * 0.92);
                  g = MathUtil.lerp(g, 28, bm * 0.92);
                  b = MathUtil.lerp(b, 6, bm * 0.92);
                }
              }

              const idx = (py * size + px) * 4;
              aData[idx] = MathUtil.clamp(Math.round(r), 0, 255);
              aData[idx + 1] = MathUtil.clamp(Math.round(g), 0, 255);
              aData[idx + 2] = MathUtil.clamp(Math.round(b), 0, 255);
              aData[idx + 3] = 255;

              // Bump height: radiating veins + crepe wrinkles
              const bumpVal = MathUtil.clamp(
                Math.round(128 + (primaryVein - 0.5) * 74 + (fineVein - 0.5) * 44 + (microCrepe - 0.5) * 42),
                0, 255
              );
              bData[idx] = bData[idx + 1] = bData[idx + 2] = bumpVal;
              bData[idx + 3] = 255;

              // Roughness: velvety satin crimson eye (slightly smoother on ridges) vs matte-crepe yellow
              const baseRough = MathUtil.lerp(0.62, 0.44, eyeMask) - primaryVein * 0.06 + (microCrepe - 0.5) * 0.12;
              const rVal = MathUtil.clamp(Math.round(baseRough * 255), 55, 225);
              rData[idx] = rData[idx + 1] = rData[idx + 2] = rVal;
              rData[idx + 3] = 255;
            }
          }

          aCtx.putImageData(aImg, 0, 0);
          bCtx.putImageData(bImg, 0, 0);
          rCtx.putImageData(rImg, 0, 0);

          const map = new THREE.CanvasTexture(albedoCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
          map.encoding = THREE.sRGBEncoding;
          map.anisotropy = 4;

          const bumpMap = new THREE.CanvasTexture(bumpCanvas);
          bumpMap.anisotropy = 4;

          const roughnessMap = new THREE.CanvasTexture(roughCanvas);
          roughnessMap.anisotropy = 4;

          const bundle = { map, bumpMap, roughnessMap };
          this.cache.set(key, bundle);
          return bundle;
        },

        createStamenColumnMap(size = 256) {
          const key = `stamen_col_${size}`;
          if (this.cache.has(key)) return this.cache.get(key);

          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');

          // TubeGeometry U runs along tube length (0 = base in throat, 1 = tip)
          const grad = ctx.createLinearGradient(0, 0, size, 0);
          grad.addColorStop(0.0, '#420609');
          grad.addColorStop(0.14, '#8d0e15');
          grad.addColorStop(0.36, '#c71a20');
          grad.addColorStop(0.49, '#d66c65');
          grad.addColorStop(0.60, '#e3d5b2');
          grad.addColorStop(0.85, '#ece4c4');
          grad.addColorStop(1.0, '#d8c996');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, size, size);

          // Fine longitudinal vascular striations
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 1;
          for (let y = 0; y < size; y += 6) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(size, y);
            ctx.stroke();
          }

          const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
          tex.encoding = THREE.sRGBEncoding;
          this.cache.set(key, tex);
          return tex;
        },

        createLeafMaps(size = 256) {
          const key = `leaf_${size}`;
          if (this.cache.has(key)) return this.cache.get(key);

          const aCanvas = document.createElement('canvas');
          const bCanvas = document.createElement('canvas');
          aCanvas.width = bCanvas.width = size;
          aCanvas.height = bCanvas.height = size;
          const aCtx = aCanvas.getContext('2d');
          const bCtx = bCanvas.getContext('2d');

          // Deep glossy hibiscus leaf green (#262f12 to #344419)
          const grad = aCtx.createLinearGradient(0, size, 0, 0);
          grad.addColorStop(0, '#1e290f');
          grad.addColorStop(0.5, '#2b3a15');
          grad.addColorStop(1, '#394b1d');
          aCtx.fillStyle = grad;
          aCtx.fillRect(0, 0, size, size);

          bCtx.fillStyle = '#808080';
          bCtx.fillRect(0, 0, size, size);

          // Midrib & pinnate lateral veins
          aCtx.strokeStyle = 'rgba(92, 114, 48, 0.45)';
          bCtx.strokeStyle = '#c8c8c8';
          aCtx.lineWidth = 3;
          bCtx.lineWidth = 3;
          aCtx.beginPath(); aCtx.moveTo(size * 0.5, size); aCtx.lineTo(size * 0.5, 4); aCtx.stroke();
          bCtx.beginPath(); bCtx.moveTo(size * 0.5, size); bCtx.lineTo(size * 0.5, 4); bCtx.stroke();

          aCtx.lineWidth = 1.4;
          bCtx.lineWidth = 1.6;
          for (let i = 1; i <= 7; i++) {
            const y0 = size * (1 - i * 0.125);
            const y1 = Math.max(0, y0 - size * 0.16);
            aCtx.beginPath(); aCtx.moveTo(size * 0.5, y0); aCtx.quadraticCurveTo(size * 0.25, y0 - 8, 6, y1); aCtx.stroke();
            aCtx.beginPath(); aCtx.moveTo(size * 0.5, y0); aCtx.quadraticCurveTo(size * 0.75, y0 - 8, size - 6, y1); aCtx.stroke();
            bCtx.beginPath(); bCtx.moveTo(size * 0.5, y0); bCtx.quadraticCurveTo(size * 0.25, y0 - 8, 6, y1); bCtx.stroke();
            bCtx.beginPath(); bCtx.moveTo(size * 0.5, y0); bCtx.quadraticCurveTo(size * 0.75, y0 - 8, size - 6, y1); bCtx.stroke();
          }

          const map = new THREE.CanvasTexture(aCanvas);
    map.colorSpace = THREE.SRGBColorSpace;
          map.encoding = THREE.sRGBEncoding;
          const bumpMap = new THREE.CanvasTexture(bCanvas);
          const bundle = { map, bumpMap };
          this.cache.set(key, bundle);
          return bundle;
        },

        createConcreteWallMap(size = 256) {
          const key = `wall_${size}`;
          if (this.cache.has(key)) return this.cache.get(key);

          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = size;
          const ctx = canvas.getContext('2d');
          const img = ctx.createImageData(size, size);
          const d = img.data;
          for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
              const n = MathUtil.fbm(x / 24, y / 24, 4);
              const grain = MathUtil.noise2(x * 0.7, y * 0.7) * 14;
              const base = 122 + (n - 0.5) * 38 + grain;
              const idx = (y * size + x) * 4;
              d[idx] = MathUtil.clamp(base + 6, 0, 255);
              d[idx + 1] = MathUtil.clamp(base, 0, 255);
              d[idx + 2] = MathUtil.clamp(base - 8, 0, 255);
              d[idx + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
          const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
          tex.encoding = THREE.sRGBEncoding;
          this.cache.set(key, tex);
          return tex;
        },

        disposeAll() {
          for (const val of this.cache.values()) {
            if (val.dispose) val.dispose();
            else {
              if (val.map) val.map.dispose();
              if (val.bumpMap) val.bumpMap.dispose();
              if (val.roughnessMap) val.roughnessMap.dispose();
            }
          }
          this.cache.clear();
        }
      };

      /* =========================================================================
       * 2. GEOMETRY FACTORY (Procedural Botanical 3D Modeling)
       * ========================================================================= */
      export const GeometryFactory = {
        /**
         * Creates a custom sculpted Hibiscus petal with radial pleats, ruffled outer edge,
         * natural asymmetry, trumpet cupping, and overlap curl.
         */
        createHibiscusPetal(config, segU = 42, segV = 42) {
          const {
            length = 2.65,
            maxWidth = 2.48,
            seed = 1.0,
            curlTip = -0.28,
            cupDepth = 0.42,
            ruffleAmp = 0.16,
            leftLift = 0.0,
            rightLift = 0.0,
            twist = 0.08
          } = config;

          const geom = new THREE.BufferGeometry();
          const verts = [];
          const uvs = [];
          const indices = [];

          for (let iv = 0; iv <= segV; iv++) {
            const v = iv / segV; // 0 = base at throat, 1 = outer margin

            // Broad obovate / fan-shaped hibiscus petal width profile
            const widthProfile = Math.pow(Math.sin(Math.pow(v, 0.72) * Math.PI * 0.86), 0.72)
              * (0.14 + 0.86 * MathUtil.smoothstep(0.0, 0.32, v));
            const halfW = maxWidth * 0.5 * widthProfile;

            // Slight scalloped/organic outer rim modulation
            for (let iu = 0; iu <= segU; iu++) {
              const u = iu / segU; // 0..1
              const s = (u - 0.5) * 2.0; // -1..1

              // Organic scalloped silhouette along outer margin
              const scallop = Math.sin(s * 5.2 + seed * 3.1) * 0.045
                + Math.cos(s * 9.5 - seed * 2.2) * 0.024
                + (MathUtil.noise2(u * 4 + seed, v * 3) - 0.5) * 0.06;
              const localLen = length * (1.0 + scallop * MathUtil.smoothstep(0.55, 1.0, v));

              // Radial fan coordinates
              let x = s * halfW;
              // Slight natural asymmetry in width
              x += Math.sin(v * Math.PI) * (seed % 2 === 0 ? 0.08 : -0.06);

              // Y extends outward from throat; curve outer corners gently rounded
              const cornerRound = Math.pow(Math.abs(s), 2.4) * 0.24 * MathUtil.smoothstep(0.4, 1.0, v);
              let y = v * localLen * (1.0 - cornerRound * 0.42);

              // Z depth: trumpet throat curving outward then softly reflexing at rim
              const throatCup = -Math.pow(1.0 - v, 1.85) * (0.85 + cupDepth * 0.35);
              const midBowl = Math.sin(v * Math.PI) * cupDepth * 0.42;
              const tipReflex = Math.pow(Math.max(0, v - 0.58) / 0.42, 2.0) * curlTip;

              // Transverse cupping across width
              const sideCup = (s * s) * 0.22 * MathUtil.smoothstep(0.12, 0.85, v);

              // Longitudinal radial pleating / creases (prominent in photo!)
              const pleatFreq = 6.5 + (seed % 3) * 0.8;
              const pleatWave = Math.sin(s * pleatFreq * Math.PI * 0.55 + seed * 1.7) * 0.055 * MathUtil.smoothstep(0.18, 0.88, v);
              const finePleat = Math.cos(s * 15.0 + v * 3.0 + seed) * 0.022 * MathUtil.smoothstep(0.3, 0.95, v);

              // Signature undulating ruffled edge along outer 45% of petal
              const rimMask = MathUtil.smoothstep(0.52, 1.0, v);
              const ruffle = (
                Math.sin(s * 6.8 + seed * 2.4) * 0.62 +
                Math.cos(s * 11.4 - seed * 1.9) * 0.38
              ) * ruffleAmp * rimMask * rimMask;

              // Pinwheel overlap lift on left/right edges so petals fold organically over each other
              const overlapLift = (s < 0 ? leftLift : rightLift) * Math.pow(Math.abs(s), 1.35) * MathUtil.smoothstep(0.15, 0.9, v);

              // Subtle twist
              const twistZ = s * twist * v;

              let z = throatCup + midBowl + tipReflex + sideCup + pleatWave + finePleat + ruffle + overlapLift + twistZ;

              verts.push(x, y, z);
              uvs.push(u, 1.0 - v);
            }
          }

          for (let iv = 0; iv < segV; iv++) {
            for (let iu = 0; iu < segU; iu++) {
              const a = iv * (segU + 1) + iu;
              const b = a + 1;
              const c = a + (segU + 1);
              const d = c + 1;
              indices.push(a, b, d);
              indices.push(a, d, c);
            }
          }

          geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          return geom;
        },

        /**
         * Creates the gracefully curving tapered staminal column protruding from throat to lower-left foreground.
         */
        createStaminalColumn(curve, tubularSegments = 48, radialSegments = 16) {
          const geom = new THREE.TubeGeometry(curve, tubularSegments, 0.095, radialSegments, false);
          const pos = geom.attributes.position;
          const frames = curve.computeFrenetFrames(tubularSegments, false);

          // Taper radius smoothly from sturdy crimson base to delicate cream tip
          for (let i = 0; i <= tubularSegments; i++) {
            const t = i / tubularSegments;
            const center = curve.getPointAt(t);
            const scale = MathUtil.lerp(1.18, 0.56, Math.pow(t, 0.75)) * (1.0 + Math.sin(t * Math.PI) * 0.08);
            for (let j = 0; j <= radialSegments; j++) {
              const idx = i * (radialSegments + 1) + j;
              const vx = pos.getX(idx) - center.x;
              const vy = pos.getY(idx) - center.y;
              const vz = pos.getZ(idx) - center.z;
              pos.setXYZ(idx, center.x + vx * scale, center.y + vy * scale, center.z + vz * scale);
            }
          }
          pos.needsUpdate = true;
          geom.computeVertexNormals();
          return { geom, frames };
        },

        /**
         * Creates a sculpted kidney/bilobed pollen-covered anther mesh for InstancedMesh.
         */
        createAntherGeometry() {
          const geom = new THREE.SphereGeometry(0.055, 10, 8);
          const pos = geom.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
            // Bilobed kidney bean shape with bumpy pollen granulation
            x *= 1.32;
            y *= 0.88;
            z *= 0.78;
            const pinch = Math.exp(-Math.pow(x / 0.028, 2.0)) * 0.018;
            y -= pinch;
            const bump = (MathUtil.noise2(x * 45 + 1.2, y * 45 + z * 30) - 0.5) * 0.012;
            pos.setXYZ(i, x + bump, y + bump, z + bump);
          }
          pos.needsUpdate = true;
          geom.computeVertexNormals();
          return geom;
        },

        /**
         * Creates a serrated tropical Hibiscus leaf with natural midrib V-fold and droop.
         */
        createHibiscusLeaf(length = 2.2, width = 1.35, segU = 16, segV = 22) {
          const geom = new THREE.BufferGeometry();
          const verts = [];
          const uvs = [];
          const indices = [];

          for (let iv = 0; iv <= segV; iv++) {
            const v = iv / segV;
            // Ovate-acuminate leaf silhouette with serrated margins in outer 70%
            const baseWidth = Math.sin(Math.pow(v, 0.78) * Math.PI);
            const serration = v > 0.22 && v < 0.94 ? (Math.sin(v * 38.0) * 0.065) : 0;
            const halfW = width * 0.5 * Math.max(0, baseWidth + serration);

            for (let iu = 0; iu <= segU; iu++) {
              const u = iu / segU;
              const s = (u - 0.5) * 2.0;
              const x = s * halfW;
              const y = v * length;
              // Midrib V-crease + natural downward arch
              const midribV = Math.abs(s) * 0.14 * Math.sin(v * Math.PI);
              const arch = -Math.pow(v, 1.9) * 0.36;
              const ripple = Math.sin(v * 14.0 + s * 3.0) * 0.025;
              const z = midribV + arch + ripple;

              verts.push(x, y, z);
              uvs.push(u, 1.0 - v);
            }
          }

          for (let iv = 0; iv < segV; iv++) {
            for (let iu = 0; iu < segU; iu++) {
              const a = iv * (segU + 1) + iu;
              const b = a + 1;
              const c = a + (segU + 1);
              const d = c + 1;
              indices.push(a, b, d);
              indices.push(a, d, c);
            }
          }

          geom.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
          geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
          geom.setIndex(indices);
          geom.computeVertexNormals();
          return geom;
        },

        createCalyxSepal() {
          const shape = new THREE.Shape();
          shape.moveTo(0, 0);
          shape.quadraticCurveTo(0.24, 0.25, 0.18, 0.65);
          shape.quadraticCurveTo(0.08, 0.95, 0, 1.15);
          shape.quadraticCurveTo(-0.08, 0.95, -0.18, 0.65);
          shape.quadraticCurveTo(-0.24, 0.25, 0, 0);

          const geom = new THREE.ExtrudeGeometry(shape, {
            depth: 0.035,
            bevelEnabled: true,
            bevelThickness: 0.015,
            bevelSize: 0.012,
            bevelSegments: 2,
            curveSegments: 10
          });
          // Slight outward cup curve
          const pos = geom.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            const z = pos.getZ(i);
            pos.setZ(i, z - Math.pow(Math.max(0, y), 1.5) * 0.18);
          }
          pos.needsUpdate = true;
          geom.computeVertexNormals();
          return geom;
        }
      };

      /* =========================================================================
       * 3. MATERIAL FACTORY (Physically-Based Botanical Materials)
       * ========================================================================= */
      export const MaterialFactory = {
        materials: [],

        track(mat) {
          this.materials.push(mat);
          return mat;
        },

        createPetalMaterial(texSize = 512, hasBlemish = false) {
          const maps = TextureGenerator.createPetalMaps(texSize, hasBlemish);
          const material = this.track(new THREE.MeshPhysicalMaterial({
            map: maps.map,
            bumpMap: maps.bumpMap,
            bumpScale: 0.018,
            roughnessMap: maps.roughnessMap,
            roughness: 0.85,
            metalness: 0.0,
            clearcoat: 0.07,
            clearcoatRoughness: 0.69,
            reflectivity: 0.35,
            sheenColor: new THREE.Color('#ffb0c8'), sheen: 0.35,
            // Warm botanical subsurface scatter / backlit translucency approximation
            emissive: new THREE.Color('#4a3406'),
            emissiveMap: maps.map,
            emissiveIntensity: 0.065,
            side: THREE.DoubleSide
          }));
          material.onBeforeCompile = shader => {
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <output_fragment>',
              `
                vec3 gardenRim = normalize(mat3(viewMatrix) * vec3(0.42, 0.35, -0.84));
                float backLight = pow(max(dot(-normal, gardenRim), 0.0), 1.45);
                outgoingLight += diffuseColor.rgb * vec3(0.41, 0.27, 0.08) * backLight;
                #include <output_fragment>
              `
            );
          };
          return material;
        },

        createStamenColumnMaterial() {
          return this.track(new THREE.MeshPhysicalMaterial({
            map: TextureGenerator.createStamenColumnMap(256),
            roughness: 0.32,
            metalness: 0.0,
            clearcoat: 0.42,
            clearcoatRoughness: 0.28,
            emissive: new THREE.Color('#3b0c0c'),
            emissiveIntensity: 0.10
          }));
        },

        createFilamentMaterial() {
          return this.track(new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#efe7cb'),
            roughness: 0.52,
            metalness: 0.0,
            sheenColor: new THREE.Color(0xefe7cb), sheen: 0.35,
            emissive: new THREE.Color('#3a331f'),
            emissiveIntensity: 0.15
          }));
        },

        createAntherMaterial() {
          return this.track(new THREE.MeshStandardMaterial({
            color: new THREE.Color('#e29f16'),
            roughness: 0.78,
            metalness: 0.0,
            emissive: new THREE.Color('#4f2e02'),
            emissiveIntensity: 0.16
          }));
        },

        createStigmaMaterial() {
          return this.track(new THREE.MeshPhysicalMaterial({
            color: new THREE.Color('#d8781c'),
            roughness: 0.82,
            metalness: 0.0,
            sheenColor: new THREE.Color(0xd8781c), sheen: 0.35,
            emissive: new THREE.Color('#381404'),
            emissiveIntensity: 0.12
          }));
        },

        createLeafMaterial(texSize = 256) {
          const maps = TextureGenerator.createLeafMaps(texSize);
          return this.track(new THREE.MeshPhysicalMaterial({
            map: maps.map,
            bumpMap: maps.bumpMap,
            bumpScale: 0.035,
            roughness: 0.42,
            metalness: 0.0,
            clearcoat: 0.28,
            clearcoatRoughness: 0.36,
            sheenColor: new THREE.Color('#86b457'), sheen: 0.35,
            side: THREE.DoubleSide
          }));
        },

        createCalyxMaterial() {
          return this.track(new THREE.MeshStandardMaterial({
            color: new THREE.Color('#3c5420'),
            roughness: 0.62,
            metalness: 0.0,
            side: THREE.DoubleSide
          }));
        },

        createStemMaterial() {
          return macroVariation(this.track(new THREE.MeshStandardMaterial({
            color: new THREE.Color('#3d4224'),
            roughness: 0.82,
            metalness: 0.0
          })), 'stem', { scale: 3.0, tone: 0.12, rough: 0.1 });
        },

        createWallMaterial() {
          return macroVariation(this.track(new THREE.MeshStandardMaterial({
            map: TextureGenerator.createConcreteWallMap(256),
            roughness: 0.94,
            metalness: 0.0
          })), 'wall', { scale: 0.45, tone: 0.14, rough: 0.08, grime: 0.28 });
        },

        disposeAll() {
          for (const m of this.materials) m.dispose();
          this.materials = [];
        }
      };

      /* =========================================================================
       * 4. ENVIRONMENT SYSTEM (Procedural Garden Daylight IBL + Sky Dome + Fog)
       * ========================================================================= */
      export const AssetManager = {
        flowerRoot: null,
        petals: [],
        stamenGroup: null,
        stamenPivot: null,
        leaves: [],
        interactiveMeshes: [],
        geometries: [],

        buildScene(scene, petalSegs = 42, texSize = 512) {
          this.flowerRoot = new THREE.Group();
          this.flowerRoot.name = 'HibiscusFlowerRoot';
          scene.add(this.flowerRoot);

          // Slight organic orientation matching photo perspective (tilted gently toward camera)
          this.flowerRoot.rotation.set(0.06, -0.04, 0.0);

          const petalMatMain = MaterialFactory.createPetalMaterial(texSize, false);
          const petalMatBlemish = MaterialFactory.createPetalMaterial(texSize, true);

          /* --- A. FIVE OVERLAPPING SCULPTED HIBISCUS PETALS ---
           * Positioned carefully around the crimson throat to match the exact photo silhouette:
           * 0: Top petal (~12 o'clock)
           * 1: Right/Upper-Right petal (~2:30, prominent inner curl)
           * 2: Lower-Right petal (~5 o'clock, ruffled lower rim + natural blemish)
           * 3: Lower-Left petal (~7:30, behind protruding staminal column)
           * 4: Left/Upper-Left petal (~9:30, broad fan with sculptural upper fold)
           */
          const petalSpecs = [
            {
              name: 'Pétala Superior',
              angle: Math.PI * 0.50,
              zOffset: -0.02,
              tiltX: 0.08,
              length: 2.86, maxWidth: 2.75, seed: 1.3,
              curlTip: -0.22, cupDepth: 0.44, ruffleAmp: 0.16,
              leftLift: 0.16, rightLift: -0.14, twist: 0.06, blemish: false
            },
            {
              name: 'Pétala Lateral Direita',
              angle: Math.PI * 0.09,
              zOffset: 0.05,
              tiltX: 0.14,
              length: 2.82, maxWidth: 2.68, seed: 2.7,
              curlTip: -0.14, cupDepth: 0.56, ruffleAmp: 0.18,
              leftLift: 0.34, rightLift: -0.12, twist: -0.10, blemish: false
            },
            {
              name: 'Pétala Inferior Direita',
              angle: -Math.PI * 0.31,
              zOffset: -0.01,
              tiltX: 0.09,
              length: 2.80, maxWidth: 2.64, seed: 4.1,
              curlTip: -0.32, cupDepth: 0.42, ruffleAmp: 0.22,
              leftLift: 0.18, rightLift: -0.16, twist: 0.08, blemish: true
            },
            {
              name: 'Pétala Inferior Esquerda',
              angle: -Math.PI * 0.72,
              zOffset: -0.05,
              tiltX: 0.06,
              length: 2.72, maxWidth: 2.52, seed: 5.5,
              curlTip: -0.30, cupDepth: 0.38, ruffleAmp: 0.19,
              leftLift: 0.14, rightLift: -0.15, twist: -0.06, blemish: false
            },
            {
              name: 'Pétala Lateral Esquerda',
              angle: Math.PI * 0.90,
              zOffset: 0.03,
              tiltX: 0.12,
              length: 2.84, maxWidth: 2.70, seed: 6.9,
              curlTip: -0.20, cupDepth: 0.48, ruffleAmp: 0.17,
              leftLift: 0.24, rightLift: -0.16, twist: 0.09, blemish: false
            }
          ];

          petalSpecs.forEach((spec, idx) => {
            const pivot = new THREE.Group();
            pivot.rotation.z = spec.angle - Math.PI * 0.5;
            pivot.position.z = spec.zOffset;

            const geo = GeometryFactory.createHibiscusPetal(spec, petalSegs, petalSegs);
            this.geometries.push(geo);

            const mesh = new THREE.Mesh(geo, spec.blemish ? petalMatBlemish : petalMatMain);
            mesh.rotation.x = spec.tiltX;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData = {
              part: 'petal',
              index: idx,
              title: spec.name,
              desc: spec.blemish
                ? 'Pétala obovada com nervuras radiais, borda encrespada e pequena marca natural preservada da foto.'
                : 'Pétala de textura aveludada com transição em pluma do olho carmesim para o amarelo-dourado.'
            };

            pivot.add(mesh);
            this.flowerRoot.add(pivot);
            this.petals.push({
              pivot,
              mesh,
              baseRotX: spec.tiltX,
              baseRotZ: pivot.rotation.z,
              phase: idx * 1.25,
              springPos: 0,
              springVel: 0
            });
            this.interactiveMeshes.push(mesh);
          });

          /* --- B. DEEP VELVETY CRIMSON THROAT CAVITY --- */
          const throatProfile = [
            [0, -1.17], [0.11, -1.14], [0.19, -1.08], [0.27, -1.00],
            [0.36, -0.94], [0.49, -0.88], [0.66, -0.82], [0.76, -0.78]
          ].map(([radius, depth]) => new THREE.Vector2(radius, depth));
          const throatGeo = new THREE.LatheGeometry(throatProfile, 64);
          const throatPos = throatGeo.attributes.position;
          const throatColors = new Float32Array(throatPos.count * 3);
          const heart = new THREE.Color('#2e030f');
          const rimColor = new THREE.Color('#74132d');
          const shade = new THREE.Color();
          for (let i = 0; i < throatPos.count; i++) {
            const angle = Math.atan2(throatPos.getZ(i), throatPos.getX(i));
            const radius = Math.hypot(throatPos.getZ(i), throatPos.getX(i));
            const fold = Math.sin(angle * 10 + radius * 4);
            throatPos.setY(i, throatPos.getY(i) + radius * fold * 0.038);
            shade.copy(heart).lerp(rimColor, MathUtil.smoothstep(0.02, 0.68, radius) * (0.87 + 0.13 * fold));
            throatColors.set([shade.r, shade.g, shade.b], i * 3);
          }
          throatGeo.setAttribute('color', new THREE.BufferAttribute(throatColors, 3));
          throatGeo.computeVertexNormals();
          this.geometries.push(throatGeo);
          const throatMat = MaterialFactory.track(new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: 0.92, side: THREE.DoubleSide
          }));
          const throatMesh = new THREE.Mesh(throatGeo, throatMat);
          throatMesh.rotation.x = Math.PI * 0.5;
          throatMesh.receiveShadow = true;
          throatMesh.userData = {
            part: 'throat',
            title: 'Garganta Carmesim (Corola)',
            desc: 'Cavidade central em vinho-carmesim profundo que guia polinizadores ao néctar na base floral.'
          };
          this.flowerRoot.add(throatMesh);
          this.interactiveMeshes.push(throatMesh);

          /* --- C. CURVED STAMINAL COLUMN, FILAMENTS, ANTHERS & STIGMAS --- */
          this.stamenPivot = new THREE.Group();
          this.stamenPivot.position.set(0.0, -0.02, -0.45);
          this.flowerRoot.add(this.stamenPivot);
          const columnBaseGeometry = new THREE.CylinderGeometry(0.085, 0.136, 0.68, 22);
          this.geometries.push(columnBaseGeometry);
          const columnBase = new THREE.Mesh(columnBaseGeometry, MaterialFactory.createStamenColumnMaterial());
          columnBase.rotation.x = Math.PI * 0.5;
          columnBase.position.set(0, -0.015, -0.77);
          this.flowerRoot.add(columnBase);

          // Graceful curve emerging from dark throat toward lower-left foreground (7 o'clock)
          const stamenCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.0, 0.0, 0.0),
            new THREE.Vector3(-0.22, -0.30, 0.85),
            new THREE.Vector3(-0.62, -0.82, 1.68),
            new THREE.Vector3(-1.02, -1.48, 2.25),
            new THREE.Vector3(-1.32, -2.08, 2.58)
          ]);

          const { geom: colGeo } = GeometryFactory.createStaminalColumn(stamenCurve, 44, 16);
          this.geometries.push(colGeo);
          const colMesh = new THREE.Mesh(colGeo, MaterialFactory.createStamenColumnMaterial());
          colMesh.castShadow = true;
          colMesh.receiveShadow = true;
          colMesh.userData = {
            part: 'stamen',
            title: 'Coluna Estaminal (Androceu)',
            desc: 'Tubo estaminal característico do hibisco, com transição natural do vermelho-carmesim acetinado ao marfim-creme.'
          };
          this.stamenPivot.add(colMesh);
          this.interactiveMeshes.push(colMesh);

          // Instanced filaments + bilobed golden-amber anthers along distal 58% of column
          const rand = MathUtil.seededRandom(4271);
          const stamenCount = 86;
          const antherGeo = GeometryFactory.createAntherGeometry();
          const filGeo = new THREE.CylinderGeometry(0.0085, 0.014, 1.0, 6);
          filGeo.translate(0, 0.5, 0);
          this.geometries.push(antherGeo, filGeo);

          const antherInst = new THREE.InstancedMesh(antherGeo, MaterialFactory.createAntherMaterial(), stamenCount);
          const filInst = new THREE.InstancedMesh(filGeo, MaterialFactory.createFilamentMaterial(), stamenCount);
          antherInst.castShadow = true;
          antherInst.receiveShadow = true;
          antherInst.userData = {
            part: 'anthers',
            title: 'Estames e Anteras com Pólen',
            desc: 'Mais de 80 filamentos delicados coroados por anteras bilobadas amarelo-âmbar cobertas de pólen.'
          };

          const dummy = new THREE.Object3D();
          const upVec = new THREE.Vector3(0, 1, 0);
          const goldenAngle = 2.3999632;

          for (let i = 0; i < stamenCount; i++) {
            const frac = i / (stamenCount - 1);
            // Concentrated along t = 0.42 .. 0.96 of the column
            const t = 0.41 + frac * 0.56;
            const origin = stamenCurve.getPointAt(t);
            const tangent = stamenCurve.getTangentAt(t).normalize();

            // Build orthonormal basis around tangent
            const ref = Math.abs(tangent.y) < 0.9 ? upVec : new THREE.Vector3(1, 0, 0);
            const normal = new THREE.Vector3().crossVectors(tangent, ref).normalize();
            const binormal = new THREE.Vector3().crossVectors(tangent, normal).normalize();

            const theta = i * goldenAngle + (rand() - 0.5) * 0.45;
            const radialDir = new THREE.Vector3()
              .addScaledVector(normal, Math.cos(theta))
              .addScaledVector(binormal, Math.sin(theta))
              .normalize();

            // Slight forward/outward sweep along the column
            const outDir = radialDir.clone().addScaledVector(tangent, 0.28 + rand() * 0.26).normalize();
            const filLen = (0.20 + rand() * 0.22) * (0.85 + 0.35 * Math.sin(frac * Math.PI));

            const basePos = origin.clone().addScaledVector(radialDir, 0.048);
            const tipPos = basePos.clone().addScaledVector(outDir, filLen);

            // Filament instance
            dummy.position.copy(basePos);
            dummy.quaternion.setFromUnitVectors(upVec, outDir);
            dummy.scale.set(1, filLen, 1);
            dummy.updateMatrix();
            filInst.setMatrixAt(i, dummy.matrix);

            // Anther instance at filament tip
            dummy.position.copy(tipPos);
            dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
            const aScale = 0.85 + rand() * 0.45;
            dummy.scale.set(aScale, aScale, aScale);
            dummy.updateMatrix();
            antherInst.setMatrixAt(i, dummy.matrix);
          }

          filInst.instanceMatrix.needsUpdate = true;
          antherInst.instanceMatrix.needsUpdate = true;
          this.stamenPivot.add(filInst);
          this.stamenPivot.add(antherInst);
          this.interactiveMeshes.push(antherInst);

          // 5 Velvety Stigma Pads at the very tip of the staminal column
          const tipPoint = stamenCurve.getPointAt(1.0);
          const tipTan = stamenCurve.getTangentAt(1.0).normalize();
          const stigmaMat = MaterialFactory.createStigmaMaterial();
          const stigmaPadGeo = new THREE.SphereGeometry(0.082, 12, 10);
          this.geometries.push(stigmaPadGeo);

          const stRef = new THREE.Vector3(0, 1, 0);
          const stNorm = new THREE.Vector3().crossVectors(tipTan, stRef).normalize();
          const stBi = new THREE.Vector3().crossVectors(tipTan, stNorm).normalize();

          for (let s = 0; s < 5; s++) {
            const ang = (s / 5) * Math.PI * 2 + 0.3;
            const spread = new THREE.Vector3()
              .addScaledVector(stNorm, Math.cos(ang) * 0.16)
              .addScaledVector(stBi, Math.sin(ang) * 0.16)
              .addScaledVector(tipTan, 0.14);
            const pad = new THREE.Mesh(stigmaPadGeo, stigmaMat);
            pad.position.copy(tipPoint).add(spread);
            pad.scale.set(1.0, 0.78, 1.0);
            pad.castShadow = true;
            this.stamenPivot.add(pad);
          }

          /* --- D. INFERRED REAR ANATOMY (Calyx, Epicalyx, Pedicel & Woody Branch) --- */
          const rearGroup = new THREE.Group();
          rearGroup.position.set(0, 0, -0.78);
          this.flowerRoot.add(rearGroup);

          const calyxMat = MaterialFactory.createCalyxMaterial();
          const sepalGeo = GeometryFactory.createCalyxSepal();
          this.geometries.push(sepalGeo);

          // Receptacle base bulb
          const receptGeo = new THREE.SphereGeometry(0.38, 16, 12);
          this.geometries.push(receptGeo);
          const recept = new THREE.Mesh(receptGeo, calyxMat);
          recept.scale.set(1.0, 1.0, 1.25);
          recept.position.z = -0.18;
          recept.userData = {
            part: 'calyx',
            title: 'Cálice e Receptáculo (Inferência 3D)',
            desc: 'Região posterior reconstruída por inferência botânica: 5 sépalas fundidas, epicálice e pedúnculo.'
          };
          rearGroup.add(recept);
          this.interactiveMeshes.push(recept);

          // 5 Calyx sepals cradling the back of the petals
          for (let i = 0; i < 5; i++) {
            const sp = new THREE.Mesh(sepalGeo, calyxMat);
            const a = (i / 5) * Math.PI * 2 + 0.35;
            sp.rotation.z = a;
            sp.rotation.x = -0.82;
            sp.position.set(Math.cos(a + Math.PI * 0.5) * 0.24, Math.sin(a + Math.PI * 0.5) * 0.24, -0.14);
            sp.castShadow = true;
            sp.receiveShadow = true;
            sp.userData = recept.userData;
            rearGroup.add(sp);
            this.interactiveMeshes.push(sp);
          }

          // 7 Slender Epicalyx bracteoles
          const bractGeo = new THREE.ConeGeometry(0.042, 0.72, 6);
          bractGeo.translate(0, 0.36, 0);
          this.geometries.push(bractGeo);
          for (let i = 0; i < 7; i++) {
            const br = new THREE.Mesh(bractGeo, calyxMat);
            const a = (i / 7) * Math.PI * 2;
            br.rotation.z = a;
            br.rotation.x = -1.18;
            br.position.set(Math.cos(a + Math.PI * 0.5) * 0.16, Math.sin(a + Math.PI * 0.5) * 0.16, -0.34);
            rearGroup.add(br);
          }

          // Curved Pedicel & Supporting Woody Branch
          const stemCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, -0.35),
            new THREE.Vector3(0.18, -0.15, -1.25),
            new THREE.Vector3(0.65, -0.65, -2.35),
            new THREE.Vector3(1.55, -1.95, -3.15)
          ]);
          const stemGeo = new THREE.TubeGeometry(stemCurve, 24, 0.11, 10, false);
          this.geometries.push(stemGeo);
          const stemMesh = new THREE.Mesh(stemGeo, MaterialFactory.createStemMaterial());
          stemMesh.castShadow = true;
          stemMesh.receiveShadow = true;
          rearGroup.add(stemMesh);

          // Secondary woody twig rising toward upper-right (visible subtly behind upper-right leaf in photo)
          const twigCurve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.55, -0.45, -2.05),
            new THREE.Vector3(1.45, 0.75, -2.15),
            new THREE.Vector3(2.35, 2.45, -1.95)
          ]);
          const twigGeo = new THREE.TubeGeometry(twigCurve, 18, 0.085, 8, false);
          this.geometries.push(twigGeo);
          rearGroup.add(new THREE.Mesh(twigGeo, MaterialFactory.createStemMaterial()));

          /* --- E. BACKGROUND HIBISCUS LEAVES & GARDEN WALL (True 3D Parallax Depth) --- */
          const leafMat = MaterialFactory.createLeafMaterial(Math.min(texSize, 256));
          const leafGeo = GeometryFactory.createHibiscusLeaf(2.3, 1.38, 14, 18);
          this.geometries.push(leafGeo);

          // Positioned to frame upper-right, lower-right, and lower-left corners exactly like reference photo
          const leafConfigs = [
            // Upper-right dark green leaves (clearly visible in photo's top-right corner)
            { pos: [2.15, 2.05, -1.55], rot: [0.35, -0.45, -0.58], scale: 1.08 },
            { pos: [1.55, 2.45, -1.85], rot: [0.22, -0.25, -0.22], scale: 0.96 },
            { pos: [2.65, 1.35, -2.10], rot: [0.48, -0.62, -1.05], scale: 1.02 },
            // Lower-right leaves framing bottom-right corner
            { pos: [1.85, -2.25, -1.65], rot: [-0.32, -0.35, -2.42], scale: 1.15 },
            { pos: [2.45, -1.65, -2.05], rot: [-0.20, -0.50, -1.98], scale: 0.98 },
            { pos: [0.95, -2.75, -2.15], rot: [-0.42, -0.12, -2.85], scale: 0.95 },
            // Lower-left soft foliage behind staminal tip
            { pos: [-2.15, -2.45, -2.45], rot: [-0.38, 0.42, 2.35], scale: 1.18 },
            { pos: [-2.75, -1.75, -2.75], rot: [-0.25, 0.55, 1.92], scale: 1.05 },
            // Deeper rear foliage for 360° continuity when orbiting behind the flower
            { pos: [-0.95, 1.75, -2.85], rot: [0.55, 0.45, 0.65], scale: 1.12 },
            { pos: [0.35, -1.25, -3.15], rot: [-0.65, -0.25, -2.65], scale: 1.25 },
            { pos: [-1.85, 0.45, -3.20], rot: [0.15, 0.72, 1.35], scale: 1.08 }
          ];

          leafConfigs.forEach((cfg, idx) => {
            const leaf = new THREE.Mesh(leafGeo, leafMat);
            leaf.position.set(...cfg.pos);
            leaf.rotation.set(...cfg.rot);
            leaf.scale.setScalar(cfg.scale);
            leaf.castShadow = true;
            leaf.receiveShadow = true;
            leaf.userData = {
              part: 'leaf',
              title: 'Folhagem de Hibisco',
              desc: 'Folhas ovado-serrilhadas verde-escuro com brilho ceroso posicionadas em profundidade real.'
            };
            scene.add(leaf);
            this.leaves.push({
              mesh: leaf,
              baseRot: leaf.rotation.clone(),
              phase: idx * 0.9
            });
            this.interactiveMeshes.push(leaf);
          });

        },

        disposeAll() {
          for (const g of this.geometries) g.dispose();
          this.geometries = [];
          this.petals = [];
          this.leaves = [];
          this.interactiveMeshes = [];
        }
      };

      /* =========================================================================
       * 7. PARTICLE SYSTEM (Drifting Golden Pollen & Sunlit Garden Motes)
       * ========================================================================= */

// Entrada para o jardim. Escala 1 unidade = 1 m; a flor do estudo mede ~2,8 u, então sai ~0,11 m.
export const HIBISCUS_FLOWER_SCALE = 0.04;

export interface HibiscusFlowerDetail {
  group: THREE.Group;
  update(dt: number, elapsed: number, windStrength: number): void;
  dispose(): void;
}

export function createHibiscusFlower(): HibiscusFlowerDetail {
  // AssetManager é singleton do estudo: zera listas antes de cada montagem.
  AssetManager.disposeAll();
  MaterialFactory.disposeAll();
  AssetManager.petals = [];
  AssetManager.leaves = [];
  AssetManager.interactiveMeshes = [];
  AssetManager.geometries = [];

  const group = new THREE.Group();
  group.name = 'HibiscusFlowerDetail';
  AssetManager.buildScene(group, 42, 512);
  // Folhagem do estudo (seção E) duplicaria o HibiscusBush; o jardim fica só com a flor.
  for (const entry of AssetManager.leaves) entry.mesh.removeFromParent();
  AssetManager.leaves = [];
  group.scale.setScalar(HIBISCUS_FLOWER_SCALE);
  const root = AssetManager.flowerRoot;
  const baseRot = root ? root.rotation.clone() : new THREE.Euler();

  return {
    group,
    update(_dt, elapsed, windStrength) {
      if (!root) return;
      root.rotation.x = baseRot.x + Math.sin(elapsed * 0.9) * 0.02 * windStrength;
      root.rotation.z = baseRot.z + Math.cos(elapsed * 0.7) * 0.025 * windStrength;
    },
    dispose() {
      AssetManager.disposeAll();
      MaterialFactory.disposeAll();
      group.removeFromParent();
    },
  };
}
