export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function noise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

export function fbm2D(x: number, z: number, octaves = 4): number {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * noise2D(x * freq, z * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Pond center and irregular organic shoreline radius
export const POND_CENTER_X = -4.5;
export const POND_CENTER_Z = 1.5;

// The standalone lake has the same outline at a larger scale.
export const POND_RADIUS = 5.6;
export const ORIGINAL_LAKE_SCALE = 11.5 / POND_RADIUS;
const shoreWaves = [
  { amplitude: 1.05, frequency: 3, phase: 0 },
  { amplitude: 0.56, frequency: 5, phase: Math.PI / 2 },
  { amplitude: 0.20, frequency: 8, phase: 0.7 },
];

export function pondShoreRadius(angle: number): number {
  let radius = POND_RADIUS;
  for (const { amplitude, frequency, phase } of shoreWaves) {
    radius += amplitude / ORIGINAL_LAKE_SCALE * Math.sin(angle * frequency + phase);
  }
  return radius;
}

export const pondShoreGLSL = [
  POND_RADIUS.toFixed(4),
  ...shoreWaves.map(({ amplitude, frequency, phase }) =>
    `${(amplitude / ORIGINAL_LAKE_SCALE).toFixed(5)} * sin(ang * ${frequency.toFixed(1)} + ${phase.toFixed(5)})`),
].join(' + ');

/**
 * Exact terrain height at world (x, z).
 * Water surface sits at y = 0.0.
 */
export function getTerrainHeight(x: number, z: number): number {
  const dx = x - POND_CENTER_X;
  const dz = z - POND_CENTER_Z;
  const dist = Math.hypot(dx, dz);
  const angle = Math.atan2(dz, dx);
  const shoreR = pondShoreRadius(angle);

  // Gentle rolling garden undulation
  let h =
    (fbm2D(x * 0.08 + 10.3, z * 0.08 + 4.7, 4) - 0.48) * 1.1 +
    (fbm2D(x * 0.24 - 2.1, z * 0.24 + 8.4, 2) - 0.5) * 0.16;

  // Raise outer perimeter gently into a natural garden bowl
  const radialOut = Math.hypot(x, z);
  h += smoothstep(14, 30, radialOut) * 2.2;

  // Flatten greenhouse terrace around (7.5, -6.5)
  const ghDist = Math.hypot(x - 7.5, z + 6.5);
  const ghFlat = 1 - smoothstep(3.2, 6.2, ghDist);
  h = h * (1 - ghFlat) + 0.22 * ghFlat;

  // Flatten dry rockery slightly around (-2.2, 9.0)
  const rockDist = Math.hypot(x + 2.2, z - 9.0);
  const rockFlat = 1 - smoothstep(1.8, 3.8, rockDist);
  h = h * (1 - rockFlat) + 0.18 * rockFlat;

  // Carve pond basin smoothly
  if (dist < shoreR + 2.2) {
    const bankT = smoothstep(shoreR - 1.4, shoreR + 2.2, dist);
    const bedDepth = -1.18 + 0.28 * fbm2D(x * 0.35, z * 0.35, 2);
    h = bedDepth * (1 - bankT) + h * bankT;
  }

  return h;
}
