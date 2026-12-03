import * as THREE from 'three';
import { mulberry32 } from './noise';

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createSoftGlowTexture(size = 128, inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)'): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(size, size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createBarkTextures(
  size = 256,
  baseHex = '#4b3b2e',
  furrowHex = '#231912',
  mossAmount = 0.25,
  seed = 101
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rng = mulberry32(seed);
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#909090';
  bctx.fillRect(0, 0, size, size);

  // Longitudinal bark fissures
  for (let i = 0; i < 140; i++) {
    const x = rng() * size;
    const w = 1.5 + rng() * 5.5;
    const len = size * (0.3 + rng() * 0.7);
    const y0 = rng() * size;
    ctx.strokeStyle = rng() > 0.35 ? furrowHex : '#634f3d';
    ctx.globalAlpha = 0.35 + rng() * 0.45;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.bezierCurveTo(
      x + (rng() - 0.5) * 14,
      y0 + len * 0.33,
      x + (rng() - 0.5) * 14,
      y0 + len * 0.66,
      x + (rng() - 0.5) * 8,
      y0 + len
    );
    ctx.stroke();

    bctx.strokeStyle = rng() > 0.35 ? '#202020' : '#d8d8d8';
    bctx.globalAlpha = 0.55;
    bctx.lineWidth = w;
    bctx.stroke();
  }

  // Cross cracks & lichen/moss flecks
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;
  for (let i = 0; i < 90; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 2 + rng() * 8;
    if (rng() < mossAmount) {
      ctx.fillStyle = rng() > 0.4 ? 'rgba(72, 108, 46, 0.42)' : 'rgba(130, 152, 95, 0.35)';
    } else {
      ctx.fillStyle = 'rgba(30, 22, 16, 0.25)';
    }
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * (0.4 + rng() * 0.8), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

export function createSoilTexture(size = 256, seed = 202): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rng = mulberry32(seed);
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = '#3a2c20';
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 900; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 4.5;
    const tone = rng();
    ctx.fillStyle =
      tone < 0.35
        ? 'rgba(34, 24, 16, 0.55)'
        : tone < 0.75
        ? 'rgba(74, 56, 39, 0.45)'
        : 'rgba(105, 86, 62, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    const g = Math.floor(60 + tone * 150);
    bctx.fillStyle = `rgb(${g},${g},${g})`;
    bctx.beginPath();
    bctx.arc(x, y, r, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

export function createStoneTexture(size = 256, base = '#7f8079', seed = 303): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const rng = mulberry32(seed);
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 2 + rng() * 14;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(20,22,18,0.12)';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.65, rng() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    const v = rng() > 0.5 ? 165 : 85;
    bctx.fillStyle = `rgba(${v},${v},${v},0.25)`;
    bctx.beginPath();
    bctx.ellipse(x, y, r, r * 0.65, rng() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }

  // Grão de ruído tileável (fbm): variação de cor e relevo; sem ele a pedra parece plástico liso.
  const grain = tileableFbm(size, seed);
  const colorImg = ctx.getImageData(0, 0, size, size);
  const bumpImg = bctx.getImageData(0, 0, size, size);
  const cd = colorImg.data, bd = bumpImg.data;
  for (let i = 0; i < size * size; i++) {
    const n = grain[i] - 0.5;
    const k = 1 + n * 0.22;
    cd[i * 4] = Math.min(255, cd[i * 4] * k);
    cd[i * 4 + 1] = Math.min(255, cd[i * 4 + 1] * k);
    cd[i * 4 + 2] = Math.min(255, cd[i * 4 + 2] * k);
    const v = Math.max(0, Math.min(255, bd[i * 4] + n * 120));
    bd[i * 4] = bd[i * 4 + 1] = bd[i * 4 + 2] = v;
  }
  ctx.putImageData(colorImg, 0, 0);
  bctx.putImageData(bumpImg, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/** Ruído de valor fbm com período igual ao tamanho da textura: emenda sem costura ao repetir. */
function tileableFbm(size: number, seed: number): Float32Array {
  const out = new Float32Array(size * size);
  const hash = (x: number, y: number, period: number, s: number) => {
    const xx = ((x % period) + period) % period;
    const yy = ((y % period) + period) % period;
    let h = Math.imul(xx, 374761393) + Math.imul(yy, 668265263) + Math.imul(s, 982451653);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const octaves: Array<[number, number]> = [[4, 0.5], [8, 0.3], [16, 0.2]];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let v = 0;
      for (let o = 0; o < octaves.length; o++) {
        const [cells, amp] = octaves[o];
        const fx = (x / size) * cells, fy = (y / size) * cells;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        const tx = fx - ix, ty = fy - iy;
        const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
        const s = seed + o * 17;
        const a = hash(ix, iy, cells, s), b = hash(ix + 1, iy, cells, s);
        const c = hash(ix, iy + 1, cells, s), d = hash(ix + 1, iy + 1, cells, s);
        const top = a + (b - a) * ux, bottom = c + (d - c) * ux;
        v += amp * (top + (bottom - top) * uy);
      }
      out[y * size + x] = Math.min(1, Math.max(0, v));
    }
  }
  return out;
}

export function createLeafVeinTexture(
  size = 256,
  baseColor = '#2f6d2c',
  veinColor = '#73ab56',
  tipColor = '#3f8338'
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const [c, ctx] = makeCanvas(size, size);
  const [bc, bctx] = makeCanvas(size, size);

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  grad.addColorStop(0, baseColor);
  grad.addColorStop(1, tipColor);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, size, size);

  // Midrib
  ctx.strokeStyle = veinColor;
  ctx.lineWidth = size * 0.022;
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size);
  ctx.lineTo(size * 0.5, size * 0.06);
  ctx.stroke();

  bctx.strokeStyle = '#e6e6e6';
  bctx.lineWidth = size * 0.025;
  bctx.beginPath();
  bctx.moveTo(size * 0.5, size);
  bctx.lineTo(size * 0.5, size * 0.06);
  bctx.stroke();

  // Secondary lateral veins
  const pairs = 9;
  for (let i = 1; i <= pairs; i++) {
    const t = i / (pairs + 1);
    const y = size * (1 - t * 0.88);
    const span = size * 0.44 * Math.sin(Math.PI * (0.15 + 0.78 * t));
    for (const dir of [-1, 1]) {
      ctx.strokeStyle = veinColor;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = size * 0.008;
      ctx.beginPath();
      ctx.moveTo(size * 0.5, y);
      ctx.quadraticCurveTo(size * 0.5 + dir * span * 0.55, y - size * 0.03, size * 0.5 + dir * span, y - size * 0.09);
      ctx.stroke();

      bctx.strokeStyle = '#c8c8c8';
      bctx.globalAlpha = 0.7;
      bctx.lineWidth = size * 0.01;
      bctx.beginPath();
      bctx.moveTo(size * 0.5, y);
      bctx.quadraticCurveTo(size * 0.5 + dir * span * 0.55, y - size * 0.03, size * 0.5 + dir * span, y - size * 0.09);
      bctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  bctx.globalAlpha = 1;

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bc);
  return { map, bumpMap };
}


export function surfaceMaps(height: THREE.CanvasTexture, relief: number, roughness: number) {
  const source = height.image as HTMLCanvasElement;
  const w = source.width;
  const h = source.height;
  const gray = source.getContext('2d')!.getImageData(0, 0, w, h).data;
  const normal = new Uint8Array(w * h * 4);
  const rough = new Uint8Array(w * h * 4);
  const sample = (x: number, y: number) => gray[((y + h) % h * w + (x + w) % w) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const dx = (sample(x - 1, y) - sample(x + 1, y)) * relief;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * relief;
      const z = 1 / Math.hypot(dx, dy, 1);
      normal[i] = Math.round((dx * z + 1) * 127.5);
      normal[i + 1] = Math.round((dy * z + 1) * 127.5);
      normal[i + 2] = Math.round((z + 1) * 127.5);
      normal[i + 3] = 255;
      const r = Math.round(255 * THREE.MathUtils.clamp(roughness + (sample(x, y) - 0.5) * 0.34, 0.12, 1));
      rough[i] = rough[i + 1] = rough[i + 2] = r;
      rough[i + 3] = 255;
    }
  }
  const texture = (pixels: Uint8Array) => {
    const result = new THREE.DataTexture(pixels, w, h);
    result.wrapS = height.wrapS;
    result.wrapT = height.wrapT;
    result.repeat.copy(height.repeat);
    result.flipY = true;
    result.magFilter = THREE.LinearFilter;
    result.minFilter = THREE.LinearMipmapLinearFilter;
    result.generateMipmaps = true;
    result.needsUpdate = true;
    return result;
  };
  const maps = { normalMap: texture(normal), roughnessMap: texture(rough) };
  height.dispose();
  return maps;
}
