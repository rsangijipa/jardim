// @ts-nocheck
// Porte do estudo "28-cosmos-sulphureus" para o jardim (three r173).
// Só a flor: helpers de textura/geometria e a montagem da cabeça (pétalas, bráctea, disco, antenas).
// Dívida: código legado sem tipagem; remover @ts-nocheck ao refatorar.
import * as THREE from 'three';

const sharedUniforms = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uSunDir: { value: new THREE.Vector3(0.2, 0.92, -0.32).normalize() },
  uSunColor: { value: new THREE.Color(0xfff1c9) },
  uSSSIntensity: { value: 1.0 },
};

      function createPetalTextures() {
        const size = 1024;
        const colorCanvas = document.createElement('canvas');
        const bumpCanvas = document.createElement('canvas');
        const thickCanvas = document.createElement('canvas');
        colorCanvas.width = bumpCanvas.width = thickCanvas.width = size;
        colorCanvas.height = bumpCanvas.height = thickCanvas.height = size;

        const cCtx = colorCanvas.getContext('2d');
        const bCtx = bumpCanvas.getContext('2d');
        const tCtx = thickCanvas.getContext('2d');

        // Base vibrant Cosmos sulphureus orange gradient (bottom = base, top = tip)
        const cGrad = cCtx.createLinearGradient(0, size, 0, 0);
        cGrad.addColorStop(0.0, '#c84700');
        cGrad.addColorStop(0.16, '#df5c04');
        cGrad.addColorStop(0.45, '#ee7408');
        cGrad.addColorStop(0.80, '#f58410');
        cGrad.addColorStop(1.0, '#eb720a');
        cCtx.fillStyle = cGrad;
        cCtx.fillRect(0, 0, size, size);

        // Base neutral bump & thickness
        bCtx.fillStyle = '#808080';
        bCtx.fillRect(0, 0, size, size);

        const tGrad = tCtx.createLinearGradient(0, size, 0, 0);
        tGrad.addColorStop(0.0, '#444444'); // thicker at base
        tGrad.addColorStop(0.28, '#a6a6a6');
        tGrad.addColorStop(0.75, '#e8e8e8'); // thinner / glowing in mid-upper blade
        tGrad.addColorStop(1.0, '#ffffff'); // thinnest at serrated tip
        tCtx.fillStyle = tGrad;
        tCtx.fillRect(0, 0, size, size);

        // Longitudinal fluted ribs & fine parallel vascular veins
        const majorRibs = [0.14, 0.27, 0.39, 0.50, 0.61, 0.73, 0.86];
        majorRibs.forEach((rx) => {
          const x = rx * size;
          const w = size * 0.055;
          // Subtle warm-amber crease in color
          const rGrad = cCtx.createLinearGradient(x - w, 0, x + w, 0);
          rGrad.addColorStop(0, 'rgba(255, 175, 45, 0.0)');
          rGrad.addColorStop(0.35, 'rgba(255, 168, 38, 0.16)');
          rGrad.addColorStop(0.5, 'rgba(155, 45, 0, 0.34)');
          rGrad.addColorStop(0.65, 'rgba(255, 168, 38, 0.16)');
          rGrad.addColorStop(1, 'rgba(255, 175, 45, 0.0)');
          cCtx.fillStyle = rGrad;
          cCtx.fillRect(x - w, 0, w * 2, size);

          // Bump ridge
          const bGrad = bCtx.createLinearGradient(x - w * 0.8, 0, x + w * 0.8, 0);
          bGrad.addColorStop(0, 'rgba(128,128,128,0)');
          bGrad.addColorStop(0.5, 'rgba(235,235,235,0.75)');
          bGrad.addColorStop(1, 'rgba(128,128,128,0)');
          bCtx.fillStyle = bGrad;
          bCtx.fillRect(x - w, 0, w * 2, size);

          // Slightly thicker along major vascular bundles
          const tRGrad = tCtx.createLinearGradient(x - w * 0.45, 0, x + w * 0.45, 0);
          tRGrad.addColorStop(0, 'rgba(0,0,0,0)');
          tRGrad.addColorStop(0.5, 'rgba(55,55,55,0.55)');
          tRGrad.addColorStop(1, 'rgba(0,0,0,0)');
          tCtx.fillStyle = tRGrad;
          tCtx.fillRect(x - w * 0.5, 0, w, size);
        });

        // Hundreds of ultra-fine longitudinal botanical striations
        for (let i = 0; i < 240; i++) {
          const x = (i / 240) * size + (Math.random() - 0.5) * 3;
          cCtx.strokeStyle = i % 2 === 0 ? 'rgba(255, 195, 70, 0.07)' : 'rgba(145, 42, 0, 0.08)';
          cCtx.lineWidth = 1 + Math.random() * 1.4;
          cCtx.beginPath();
          cCtx.moveTo(x, size);
          cCtx.lineTo(x + (Math.random() - 0.5) * 8, 0);
          cCtx.stroke();

          bCtx.strokeStyle = i % 2 === 0 ? 'rgba(210,210,210,0.16)' : 'rgba(65,65,65,0.16)';
          bCtx.lineWidth = 1;
          bCtx.beginPath();
          bCtx.moveTo(x, size);
          bCtx.lineTo(x, 0);
          bCtx.stroke();
        }

        // Microscopic velvety epidermal cell sparkle/grain
        for (let i = 0; i < 4800; i++) {
          const x = Math.random() * size;
          const y = Math.random() * size;
          const alpha = 0.03 + Math.random() * 0.06;
          cCtx.fillStyle = Math.random() > 0.45
            ? `rgba(255, 220, 120, ${alpha})`
            : `rgba(170, 55, 0, ${alpha * 0.8})`;
          cCtx.fillRect(x, y, 2, 2);
        }

        const map = new THREE.CanvasTexture(colorCanvas);
        map.colorSpace = THREE.SRGBColorSpace;
        map.encoding = THREE.sRGBEncoding;
        map.anisotropy = 8;

        const bumpMap = new THREE.CanvasTexture(bumpCanvas);
        bumpMap.anisotropy = 4;

        const thicknessMap = new THREE.CanvasTexture(thickCanvas);
        thicknessMap.anisotropy = 4;

        return { map, bumpMap, thicknessMap };
      }

      function createOuterSepalTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 512;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 512, 0, 0);
        g.addColorStop(0.0, '#4e6f1e');
        g.addColorStop(0.35, '#2b4410');
        g.addColorStop(0.80, '#1d2f0a');
        g.addColorStop(1.0, '#152207');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 512);

        // Pale green parallel veins visible on the dark outer bracts in the photo
        [0.28, 0.42, 0.50, 0.58, 0.72].forEach((vx) => {
          ctx.strokeStyle = 'rgba(138, 174, 62, 0.42)';
          ctx.lineWidth = vx === 0.5 ? 4 : 2.2;
          ctx.beginPath();
          ctx.moveTo(vx * 256, 512);
          ctx.lineTo(128 + (vx - 0.5) * 35, 20);
          ctx.stroke();
        });

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.encoding = THREE.sRGBEncoding;
        return tex;
      }

      function createInnerSepalTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 512;
        const ctx = c.getContext('2d');
        const g = ctx.createLinearGradient(0, 512, 0, 0);
        g.addColorStop(0.0, '#788a28');
        g.addColorStop(0.28, '#c59e36');
        g.addColorStop(0.72, '#d9a43a');
        g.addColorStop(0.90, '#c87e28');
        g.addColorStop(1.0, '#e3be58');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 512);

        // Distinctive reddish-brown rust spots near the apex of inner phyllaries (seen in photo!)
        const rustGrad = ctx.createRadialGradient(128, 130, 8, 128, 150, 95);
        rustGrad.addColorStop(0, 'rgba(145, 42, 12, 0.72)');
        rustGrad.addColorStop(0.55, 'rgba(155, 52, 14, 0.38)');
        rustGrad.addColorStop(1, 'rgba(145, 42, 12, 0)');
        ctx.fillStyle = rustGrad;
        ctx.fillRect(0, 0, 256, 300);

        // Fine membranous veins
        for (let i = 0; i < 16; i++) {
          const x = (i / 16) * 256;
          ctx.strokeStyle = 'rgba(255, 224, 130, 0.16)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, 512);
          ctx.lineTo(128 + (x - 128) * 0.2, 0);
          ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.encoding = THREE.sRGBEncoding;
        return tex;
      }

      function createStemTexture() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 512;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#7ba838';
        ctx.fillRect(0, 0, 256, 512);

        // Longitudinal fibrous striations
        for (let i = 0; i < 64; i++) {
          const x = (i / 64) * 256;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(176, 214, 96, 0.25)' : 'rgba(62, 98, 22, 0.24)';
          ctx.fillRect(x, 0, 3, 512);
        }

        // Subtle organic mottling
        for (let i = 0; i < 600; i++) {
          ctx.fillStyle = Math.random() > 0.5 ? 'rgba(210, 238, 145, 0.12)' : 'rgba(54, 86, 18, 0.12)';
          ctx.fillRect(Math.random() * 256, Math.random() * 512, 2, 10);
        }

        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.encoding = THREE.sRGBEncoding;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1, 3);
        return tex;
      }

      /* =====================================================================
         6. CUSTOM BACKLIT SSS + WIND SHADER INJECTION
         ===================================================================== */
      function enhanceWithBotanicalSSS(material, options) {
        const sssColor = new THREE.Color(options.sssColor || 0xff9212);
        const sssScale = options.sssScale !== undefined ? options.sssScale : 1.0;
        const windAmp = options.windAmp !== undefined ? options.windAmp : 0.12;
        const phase = options.phase || 0.0;
        const thicknessMap = options.thicknessMap || null;

        material.customProgramCacheKey = () => (thicknessMap ? 'botanical-sss-thick' : 'botanical-sss-plain');
        material.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = sharedUniforms.uTime;
          shader.uniforms.uWind = sharedUniforms.uWind;
          shader.uniforms.uSunDir = sharedUniforms.uSunDir;
          shader.uniforms.uSunColor = sharedUniforms.uSunColor;
          shader.uniforms.uSSSIntensity = sharedUniforms.uSSSIntensity;
          shader.uniforms.uSSSColor = { value: sssColor };
          shader.uniforms.uSSSScale = { value: sssScale };
          shader.uniforms.uWindAmp = { value: windAmp };
          shader.uniforms.uPhase = { value: phase };
          if (thicknessMap) {
            shader.uniforms.uThicknessMap = { value: thicknessMap };
          }

          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
               uniform float uTime;
               uniform float uWind;
               uniform float uWindAmp;
               uniform float uPhase;
               varying vec2 vBotUv;
               varying vec3 vBotWorldPos;
               varying vec3 vBotWorldNormal;`
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               vBotUv = uv;
               float flex = pow(clamp(uv.y, 0.0, 1.0), 1.65);
               float wave1 = sin(uTime * 1.9 + uPhase + position.z * 0.7) * uWind * uWindAmp * flex;
               float wave2 = cos(uTime * 3.1 + uPhase * 1.7 + uv.x * 3.14) * uWind * uWindAmp * 0.35 * flex;
               transformed.y += wave1 + wave2;
               transformed.x += wave2 * 0.3;`
            )
            .replace(
              '#include <worldpos_vertex>',
              `#include <worldpos_vertex>
               vec4 botWp = modelMatrix * vec4(transformed, 1.0);
               vBotWorldPos = botWp.xyz;
               vBotWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
            );

          const thickDecl = thicknessMap ? 'uniform sampler2D uThicknessMap;' : '';
          const thickSample = thicknessMap
            ? 'float thick = texture2D(uThicknessMap, vBotUv).r;'
            : 'float thick = mix(0.35, 1.0, vBotUv.y);';

          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
               uniform vec3 uSunDir;
               uniform vec3 uSunColor;
               uniform float uSSSIntensity;
               uniform vec3 uSSSColor;
               uniform float uSSSScale;
               ${thickDecl}
               varying vec2 vBotUv;
               varying vec3 vBotWorldPos;
               varying vec3 vBotWorldNormal;`
            )
            .replace(
              '#include <lights_fragment_end>',
              `#include <lights_fragment_end>
               {
                 vec3 V = normalize(cameraPosition - vBotWorldPos);
                 vec3 L = normalize(uSunDir);
                 vec3 N = normalize(vBotWorldNormal);
                 if (!gl_FrontFacing) N = -N;
                 ${thickSample}

                 // Backlit Subsurface Scattering (stained-glass solar transmission through petals)
                 vec3 H = normalize(L + N * 0.38);
                 float VdotH = pow(clamp(dot(V, -H), 0.0, 1.0), 2.4);
                 float wrapTrans = clamp((dot(-N, L) + 0.55) / 1.55, 0.0, 1.0);
                 float backLit = (VdotH * 1.25 + wrapTrans * 0.72) * thick * uSSSIntensity * uSSSScale;

                 // Delicate cellular velvet rim sheen along fluted ridges
                 float fresnel = pow(1.0 - abs(dot(N, V)), 2.8);
                 vec3 rimSheen = uSunColor * fresnel * 0.16 * clamp(dot(L, vec3(0.0, 1.0, 0.0)) + 0.4, 0.0, 1.0);

                 reflectedLight.directDiffuse += uSSSColor * uSunColor * backLit * 0.92 + rimSheen;
               }`
            );
        };
      }

      /* =====================================================================
         7. PROCEDURAL BOTANICAL GEOMETRY BUILDERS
         ===================================================================== */
      function createCosmosPetalGeometry(seed) {
        const uSegs = 28;
        const vSegs = 36;
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const indices = [];

        const length = 2.65 + (Math.sin(seed * 13.7) * 0.12);
        const maxWidth = 1.48 + (Math.cos(seed * 9.3) * 0.08);
        const arch = 0.24 + (Math.sin(seed * 5.1) * 0.05);
        const twist = Math.sin(seed * 7.7) * 0.06;

        for (let iv = 0; iv <= vSegs; iv++) {
          const v = iv / vSegs; // 0 = base at calyx, 1 = serrated tip
          for (let iu = 0; iu <= uSegs; iu++) {
            const u = iu / uSegs; // 0..1 across width
            const centeredU = (u - 0.5) * 2.0; // -1..1

            // Obovate cosmos petal width profile
            let halfW;
            if (v < 0.72) {
              halfW = 0.11 + Math.pow(v / 0.72, 0.76) * (maxWidth * 0.5 - 0.11);
            } else {
              const t = (v - 0.72) / 0.28;
              halfW = (maxWidth * 0.5) * (1.0 - 0.22 * t * t);
            }

            // Tridentate / serrated notched tip (signature Cosmos sulphureus silhouette!)
            let tipMod = 1.0;
            if (v > 0.78) {
              const tipBlend = (v - 0.78) / 0.22;
              const absU = Math.abs(centeredU);
              // Central main peak, two sharp V-notches around |u| ~ 0.34, flanking teeth at |u| ~ 0.60, secondary micro-notches
              const centerTooth = Math.exp(-Math.pow(absU / 0.24, 2.0)) * 0.095;
              const sideTooth = Math.exp(-Math.pow((absU - 0.56) / 0.18, 2.0)) * 0.055;
              const notch1 = -Math.exp(-Math.pow((absU - 0.33) / 0.075, 2.0)) * 0.068;
              const notch2 = -Math.exp(-Math.pow((absU - 0.78) / 0.08, 2.0)) * 0.048;
              const edgeRound = -Math.pow(absU, 3.2) * 0.11;
              tipMod = 1.0 + tipBlend * (centerTooth + sideTooth + notch1 + notch2 + edgeRound);
            }

            const z = v * length * tipMod;
            const x = centeredU * halfW;

            // Pronounced longitudinal fluted ribs (plissado) creating glowing/shaded bands in backlight!
            const ribEnvelope = Math.sin(v * Math.PI) * (1.0 - 0.25 * centeredU * centeredU);
            const majorFlutes = Math.cos(centeredU * Math.PI * 3.5) * 0.052 * ribEnvelope;
            const minorFlutes = Math.sin(centeredU * Math.PI * 8.0) * 0.014 * ribEnvelope;

            // Gentle natural cupping & outward arch
            const cup = (centeredU * centeredU) * 0.11 * Math.sin(v * Math.PI * 0.88);
            const yArch = Math.sin(v * Math.PI * 0.78) * arch - v * v * 0.14;
            const organicRipple = Math.sin(v * 6.0 + seed) * 0.015 * Math.abs(centeredU);

            const y = yArch + cup + majorFlutes + minorFlutes + organicRipple + centeredU * v * twist;

            positions.push(x, y, z);
            uvs.push(u, v);
          }
        }

        const stride = uSegs + 1;
        for (let iv = 0; iv < vSegs; iv++) {
          for (let iu = 0; iu < uSegs; iu++) {
            const a = iv * stride + iu;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            indices.push(a, c, b);
            indices.push(b, c, d);
          }
        }

        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      }

      function createBractGeometry(length, maxWidth, curlDown, thicknessCurve) {
        const uSegs = 8;
        const vSegs = 16;
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const indices = [];

        for (let iv = 0; iv <= vSegs; iv++) {
          const v = iv / vSegs;
          // Sharp lance profile tapering cleanly to a fine point
          const halfW = maxWidth * 0.5 * Math.pow(1.0 - v, 0.72) * (0.45 + 0.55 * Math.sin(Math.min(v * 2.8, Math.PI * 0.5)));
          for (let iu = 0; iu <= uSegs; iu++) {
            const u = iu / uSegs;
            const cu = (u - 0.5) * 2.0;
            const x = cu * halfW;
            const z = v * length;
            // Subtle keel ridge down the center + graceful curve
            const keel = (1.0 - Math.abs(cu)) * thicknessCurve * (1.0 - v);
            const y = -Math.pow(v, 1.55) * curlDown + keel;
            positions.push(x, y, z);
            uvs.push(u, v);
          }
        }

        const stride = uSegs + 1;
        for (let iv = 0; iv < vSegs; iv++) {
          for (let iu = 0; iu < uSegs; iu++) {
            const a = iv * stride + iu;
            const b = a + 1;
            const c = a + stride;
            const d = c + 1;
            indices.push(a, c, b);
            indices.push(b, c, d);
          }
        }

        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
      }

      /* =====================================================================
         8. BUILD HERO COSMOS FLOWER (MAIN SUBJECT)
         ===================================================================== */

// Escala 1 unidade = 1 m. A cabeça do estudo mede ~2,6 u; aqui sai ~8 cm.
export const COSMOS_FLOWER_SCALE = 0.03;

export interface CosmosFlowerDetail {
  group: THREE.Group;
  update(dt: number, elapsed: number, windStrength: number): void;
  dispose(): void;
}

export function createCosmosFlower(): CosmosFlowerDetail {
  const group = new THREE.Group();
  group.name = 'CosmosFlowerDetail';
  const scene = group;
      const petalTex = createPetalTextures();
      const outerSepalTex = createOuterSepalTexture();
      const innerSepalTex = createInnerSepalTexture();
      const stemTex = createStemTexture();

      const flowerRoot = new THREE.Group();
      scene.add(flowerRoot);

      // Slight organic tilt matching the photo's natural botanical posture
      const flowerHead = new THREE.Group();
      flowerHead.position.set(0, 0.28, 0);
      flowerHead.rotation.set(0.14, 0.08, -0.05);
      flowerRoot.add(flowerHead);

      const interactiveMeshes = [];

      // --- A. 8 Overlapping Ray Petals ---
      const petalCount = 8;
      for (let i = 0; i < petalCount; i++) {
        const angle = (i / petalCount) * Math.PI * 2 + 0.16;
        const pGeo = createCosmosPetalGeometry(i + 1.3);
        const pMat = new THREE.MeshStandardMaterial({
          map: petalTex.map,
          bumpMap: petalTex.bumpMap,
          bumpScale: 0.032,
          roughness: 0.52,
          metalness: 0.02,
          side: THREE.DoubleSide
        });

        // Vary warm hue slightly per petal for natural organic realism
        const hueShift = (i % 2 === 0 ? 1.0 : 0.96);
        pMat.color.setRGB(1.0, 0.9 * hueShift, 0.82);

        enhanceWithBotanicalSSS(pMat, {
          sssColor: 0xff6a00,
          sssScale: 0.72,
          windAmp: 0.14,
          phase: i * 0.85,
          thicknessMap: petalTex.thicknessMap
        });

        const petal = new THREE.Mesh(pGeo, pMat);
        petal.castShadow = true;
        petal.receiveShadow = true;
        petal.userData.part = 'petals';

        // Stagger height slightly so adjacent petals overlap cleanly without z-fighting
        const layerOffset = (i % 2) * 0.035 + Math.sin(i * 2.1) * 0.012;
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        petal.position.set(0, 0.05 + layerOffset, 0.24);
        petal.rotation.x = -0.08 + (i % 2 === 0 ? 0.03 : -0.02);
        pivot.add(petal);
        flowerHead.add(pivot);
        interactiveMeshes.push(petal);
      }

      // --- B. 8 Inner Translucent Phyllaries (with reddish-brown tips) ---
      const innerBractGeo = createBractGeometry(1.18, 0.34, 0.02, 0.022);
      const innerBractMat = new THREE.MeshStandardMaterial({
        map: innerSepalTex,
        roughness: 0.58,
        metalness: 0.0,
        side: THREE.DoubleSide
      });
      enhanceWithBotanicalSSS(innerBractMat, {
        sssColor: 0xffc648,
        sssScale: 0.95,
        windAmp: 0.03,
        phase: 0.5
      });

      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + 0.16;
        const bract = new THREE.Mesh(innerBractGeo, innerBractMat);
        bract.castShadow = true;
        bract.receiveShadow = true;
        bract.userData.part = 'innerSepals';
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        bract.position.set(0, -0.015, 0.24);
        bract.rotation.x = 0.04;
        pivot.add(bract);
        flowerHead.add(pivot);
        interactiveMeshes.push(bract);
      }

      // --- C. 8 Outer Dark-Green Star Phyllaries (Calyx) ---
      const outerBractGeo = createBractGeometry(0.92, 0.21, 0.14, 0.03);
      const outerBractMat = new THREE.MeshStandardMaterial({
        map: outerSepalTex,
        roughness: 0.62,
        metalness: 0.02,
        side: THREE.DoubleSide
      });
      enhanceWithBotanicalSSS(outerBractMat, {
        sssColor: 0x6a9a22,
        sssScale: 0.32,
        windAmp: 0.02,
        phase: 1.2
      });

      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2 + 0.55; // offset between inner bracts
        const bract = new THREE.Mesh(outerBractGeo, outerBractMat);
        bract.castShadow = true;
        bract.receiveShadow = true;
        bract.userData.part = 'outerSepals';
        const pivot = new THREE.Group();
        pivot.rotation.y = angle;
        bract.position.set(0, -0.085, 0.17);
        bract.rotation.x = 0.20 + (i % 2) * 0.05;
        pivot.add(bract);
        flowerHead.add(pivot);
        interactiveMeshes.push(bract);
      }

      // --- D. Swollen Green Receptacle Cup ---
      const recepPoints = [
        new THREE.Vector2(0.085, -0.26),
        new THREE.Vector2(0.14, -0.18),
        new THREE.Vector2(0.28, -0.09),
        new THREE.Vector2(0.37, 0.01),
        new THREE.Vector2(0.32, 0.09),
        new THREE.Vector2(0.0, 0.12)
      ];
      const recepGeo = new THREE.LatheGeometry(recepPoints, 28);
      const recepMat = new THREE.MeshStandardMaterial({
        color: 0x5c8424,
        map: stemTex,
        roughness: 0.56,
        metalness: 0.02
      });
      const receptacle = new THREE.Mesh(recepGeo, recepMat);
      receptacle.castShadow = true;
      receptacle.receiveShadow = true;
      receptacle.userData.part = 'outerSepals';
      flowerHead.add(receptacle);
      interactiveMeshes.push(receptacle);

      // --- E. Top Side Central Disc Florets (Fibonacci Phyllotaxis InstancedMesh) ---
      const discGroup = new THREE.Group();
      discGroup.position.set(0, 0.11, 0);
      flowerHead.add(discGroup);

      const discCushionGeo = new THREE.SphereGeometry(0.46, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52);
      discCushionGeo.scale(1, 0.42, 1);
      const discCushionMat = new THREE.MeshStandardMaterial({
        color: 0xc95a04,
        roughness: 0.78
      });
      const discCushion = new THREE.Mesh(discCushionGeo, discCushionMat);
      discCushion.userData.part = 'disc';
      discGroup.add(discCushion);
      interactiveMeshes.push(discCushion);

      // Tubular floret geometry + anther crown
      const floretCount = 148;
      const floretGeo = new THREE.CylinderGeometry(0.036, 0.018, 0.16, 5, 1);
      floretGeo.translate(0, 0.08, 0);
      const floretMat = new THREE.MeshStandardMaterial({
        color: 0xffb11a,
        roughness: 0.48,
        emissive: 0x3a1400,
        emissiveIntensity: 0.25
      });
      const floretInst = new THREE.InstancedMesh(floretGeo, floretMat, floretCount);
      floretInst.castShadow = true;
      floretInst.receiveShadow = true;
      floretInst.userData.part = 'disc';

      const antherGeo = new THREE.SphereGeometry(0.022, 6, 5);
      const antherMat = new THREE.MeshStandardMaterial({ color: 0x7c2d00, roughness: 0.55 });
      const antherInst = new THREE.InstancedMesh(antherGeo, antherMat, floretCount);

      const dummy = new THREE.Object3D();
      const tmpColor = new THREE.Color();
      const goldenAngle = 2.399963229728653;

      for (let i = 0; i < floretCount; i++) {
        const t = i / floretCount;
        const r = Math.sqrt(t) * 0.44;
        const a = i * goldenAngle;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const domeY = Math.cos(r * 2.2) * 0.16;

        dummy.position.set(x, domeY, z);
        dummy.rotation.set((z / 0.5) * 0.42, a, -(x / 0.5) * 0.42);
        const s = 0.75 + t * 0.55;
        dummy.scale.set(s, 0.8 + t * 0.45, s);
        dummy.updateMatrix();
        floretInst.setMatrixAt(i, dummy.matrix);

        // Rich amber-gold center transitioning to bright saffron outer florets
        tmpColor.setHSL(0.095 + t * 0.025, 0.96, 0.44 + t * 0.12);
        floretInst.setColorAt(i, tmpColor);

        // Dark-amber stamen tip above mature florets
        dummy.position.set(x * 1.06, domeY + 0.14 * (0.8 + t * 0.45), z * 1.06);
        dummy.scale.setScalar(t > 0.22 ? 0.95 : 0.35);
        dummy.updateMatrix();
        antherInst.setMatrixAt(i, dummy.matrix);
      }
      floretInst.instanceMatrix.needsUpdate = true;
      if (floretInst.instanceColor) floretInst.instanceColor.needsUpdate = true;
      antherInst.instanceMatrix.needsUpdate = true;
      discGroup.add(floretInst);
      discGroup.add(antherInst);
      interactiveMeshes.push(floretInst);

      // --- F. Curved Green Stem (Peduncle) + Instanced Sunlit Trichomes ---
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.0, 0.06, 0.0),
        new THREE.Vector3(-0.04, -0.95, 0.04),
        new THREE.Vector3(-0.14, -2.35, 0.12),
        new THREE.Vector3(-0.30, -4.2, 0.22),
        new THREE.Vector3(-0.46, -6.5, 0.30)
      ]);
      const stemGeo = new THREE.TubeGeometry(stemCurve, 36, 0.088, 14, false);
      const stemMat = new THREE.MeshStandardMaterial({
        map: stemTex,
        color: 0x9bd24a,
        roughness: 0.46,
        metalness: 0.02
      });
      const stemMesh = new THREE.Mesh(stemGeo, stemMat);
      stemMesh.castShadow = true;
      stemMesh.receiveShadow = true;
      stemMesh.userData.part = 'stem';
      flowerRoot.add(stemMesh);
      interactiveMeshes.push(stemMesh);

      // Fine whitish-translucent trichomes (pelugem) along upper stem catching rim light!
      const trichomeMax = 420;
      const hairGeo = new THREE.ConeGeometry(0.0055, 0.052, 4);
      hairGeo.translate(0, 0.026, 0);
      const hairMat = new THREE.MeshStandardMaterial({
        color: 0xf4ffe0,
        roughness: 0.35,
        transparent: true,
        opacity: 0.72,
        emissive: 0xd9efad,
        emissiveIntensity: 0.28
      });
      const trichomeInst = new THREE.InstancedMesh(hairGeo, hairMat, trichomeMax);
      const upVec = new THREE.Vector3(0, 1, 0);
      const tmpNormal = new THREE.Vector3();
      const tmpQuat = new THREE.Quaternion();

      for (let i = 0; i < trichomeMax; i++) {
        const u = Math.pow(Math.random(), 1.35) * 0.62; // denser near receptacle & upper stem
        const pt = stemCurve.getPointAt(u);
        const angle = Math.random() * Math.PI * 2;
        const r = 0.084;
        const nx = Math.cos(angle);
        const nz = Math.sin(angle);
        dummy.position.set(pt.x + nx * r, pt.y, pt.z + nz * r);

        tmpNormal.set(nx, 0.35 + Math.random() * 0.35, nz).normalize();
        tmpQuat.setFromUnitVectors(upVec, tmpNormal);
        dummy.quaternion.copy(tmpQuat);
        const sc = 0.65 + Math.random() * 0.85;
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        trichomeInst.setMatrixAt(i, dummy.matrix);
      }
      trichomeInst.instanceMatrix.needsUpdate = true;
      flowerRoot.add(trichomeInst);

      // --- G. Tiny Living Ant Perched Near Lower-Left Sepal (Exact Photo Easter Egg!) ---
      const antGroup = new THREE.Group();
      const antMat = new THREE.MeshStandardMaterial({
        color: 0x6e3010,
        roughness: 0.32,
        metalness: 0.08,
        emissive: 0x3b1402,
        emissiveIntensity: 0.25
      });
      const antBodyParts = [
        { pos: [0, 0, 0.055], scale: [0.022, 0.020, 0.028] },   // head
        { pos: [0, 0.004, 0.015], scale: [0.017, 0.017, 0.032] }, // thorax
        { pos: [0, 0.008, -0.042], scale: [0.028, 0.026, 0.042] } // gaster
      ];
      const segGeo = new THREE.SphereGeometry(1, 10, 8);
      antBodyParts.forEach((p) => {
        const m = new THREE.Mesh(segGeo, antMat);
        m.position.set(p.pos[0], p.pos[1], p.pos[2]);
        m.scale.set(p.scale[0], p.scale[1], p.scale[2]);
        m.userData.part = 'ant';
        antGroup.add(m);
        interactiveMeshes.push(m);
      });

      // 6 delicate legs
      const legGeo = new THREE.CylinderGeometry(0.003, 0.002, 0.075, 4);
      const antLegs = [];
      for (let side = -1; side <= 1; side += 2) {
        for (let l = 0; l < 3; l++) {
          const leg = new THREE.Mesh(legGeo, antMat);
          leg.position.set(side * 0.028, -0.012, 0.025 - l * 0.022);
          leg.rotation.z = side * 0.92;
          leg.rotation.y = (1 - l) * 0.35 * side;
          antGroup.add(leg);
          antLegs.push({ mesh: leg, phase: l * 1.4 + side });
        }
      }

      // Position ant on lower-left calyx rim just like the photograph
      antGroup.position.set(-0.34, -0.08, 0.22);
      antGroup.rotation.set(0.15, 1.35, -0.2);
      flowerHead.add(antGroup);

      /* =====================================================================
         9. COMPANION GARDEN COSMOS BLOOMS & FLOATING POLLEN MOTES
         ===================================================================== */

  group.scale.setScalar(COSMOS_FLOWER_SCALE);
  return {
    group,
    update(_dt, elapsed, windStrength) {
      sharedUniforms.uTime.value = elapsed;
      sharedUniforms.uWind.value = windStrength;
    },
    dispose() {
      group.removeFromParent();
    },
  };
}
