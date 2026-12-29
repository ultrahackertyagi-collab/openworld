/**
 * Deterministic noise used for the whole world.
 *
 * Everything is a pure function of (x, y, seed) so a chunk looks exactly the
 * same no matter when or where it is generated, and two players walking the
 * same coordinates always see the same mountain. That is what makes an
 * "infinite" streamed world possible without storing it anywhere.
 *
 * No dependencies: works in the browser, in Node tests, and on a $80 phone.
 */

/** 32-bit integer hash -> float in [0, 1). */
export function hash2i(x, y, seed = 0) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** 3D variant, used for prop placement jitter. */
export function hash3i(x, y, z, seed = 0) {
  let h =
    Math.imul(x | 0, 374761393) ^
    Math.imul(y | 0, 668265263) ^
    Math.imul(z | 0, 2246822519) ^
    Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Seeded PRNG in [0, 1). Cheap and good enough for scattering props. */
export function rand2(x, y, seed = 0) {
  return hash2i(x, y, seed);
}

const smooth = (t) => t * t * (3 - 2 * t);

/** Smooth value noise in [0, 1). */
export function valueNoise2(x, y, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = smooth(xf);
  const v = smooth(yf);

  const a = hash2i(xi, yi, seed);
  const b = hash2i(xi + 1, yi, seed);
  const c = hash2i(xi, yi + 1, seed);
  const d = hash2i(xi + 1, yi + 1, seed);

  const top = a + (b - a) * u;
  const bot = c + (d - c) * u;
  return top + (bot - top) * v;
}

/**
 * Fractal Brownian motion: stacked value noise at increasing frequency.
 * Returns roughly [0, 1].
 */
export function fbm2(x, y, octaves = 4, seed = 0, lacunarity = 2, gain = 0.5) {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2(x * freq, y * freq, seed + i * 131);
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** Ridged noise: sharp mountain crests instead of rolling hills. */
export function ridged2(x, y, octaves = 4, seed = 0) {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise2(x * freq, y * freq, seed + i * 977) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

/** Clamp helper used all over the place. */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** Linear interpolation. */
export const lerp = (a, b, t) => a + (b - a) * t;

/** Hermite fade between two edges. */
export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ─────────────────────────────────────────────────────────────────────────────
// Perlin (gradient) noise
//
// The value noise above interpolates random *values* at lattice points, which
// leaves a faint grid-aligned artefact when you look at a large flat surface.
// Gradient noise interpolates random *slopes* instead, so the result is
// smooth in all directions and has no preferred axis. It costs a few more
// operations per sample, so it is used where the surface is large and flat
// (dunes, water, cloud shadows, wind fields) rather than for the terrain base.
// ─────────────────────────────────────────────────────────────────────────────

/** Unit gradient directions, chosen by a 3-bit hash of the lattice point. */
const GRAD2 = [
  [1, 1], [-1, 1], [1, -1], [-1, -1],
  [1, 0], [-1, 0], [0, 1], [0, -1],
];

const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);

/** Dot product of the gradient at (ix,iy) with the offset (dx,dy). */
function grad2(ix, iy, dx, dy, seed) {
  // hash2i returns a float in [0,1), so scale before taking the low bits —
  // `& 7` on the float itself would always be 0 and every lattice point would
  // share one gradient direction, collapsing the noise to a fraction of its
  // intended amplitude.
  const g = GRAD2[Math.floor(hash2i(ix, iy, seed) * 8) & 7];
  return g[0] * dx + g[1] * dy;
}

/** Perlin noise in [-1, 1]. */
export function perlin2(x, y, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;

  const u = fade(xf);
  const v = fade(yf);

  const n00 = grad2(xi, yi, xf, yf, seed);
  const n10 = grad2(xi + 1, yi, xf - 1, yf, seed);
  const n01 = grad2(xi, yi + 1, xf, yf - 1, seed);
  const n11 = grad2(xi + 1, yi + 1, xf - 1, yf - 1, seed);

  const nx0 = n00 + u * (n10 - n00);
  const nx1 = n01 + u * (n11 - n01);
  return nx0 + v * (nx1 - nx0);
}

/** Perlin noise remapped to [0, 1] — handier for blending. */
export function perlin01(x, y, seed = 0) {
  return perlin2(x, y, seed) * 0.5 + 0.5;
}

/**
 * Fractal Perlin. `octaves` octaves of the same lattice at doubling frequency.
 * The normalisation keeps the output in roughly [-1, 1] no matter how many
 * octaves are asked for.
 */
export function perlinFbm2(x, y, octaves = 4, seed = 0, lacunarity = 2, gain = 0.5) {
  let sum = 0;
  let amp = 1;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += perlin2(x * freq, y * freq, seed + i * 131) * amp;
    norm += amp;
    amp *= gain;
    freq *= lacunarity;
  }
  return sum / norm;
}

/** Perlin noise in 3D, for animated fields (wind, cloud shadows, water). */
export function perlin3(x, y, z, seed = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = x - xi;
  const yf = y - yi;
  const zf = z - zi;

  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);

  // 12 edge gradients of a cube, indexed by a hash of the lattice corner
  const g = (ix, iy, iz, dx, dy, dz) => {
    const h = Math.floor(hash3i(ix, iy, iz, seed) * 12) % 12;
    const gx = h < 4 ? 1 : -1;
    const gy = (h % 8) < 4 ? 1 : -1;
    const gz = (h % 4) < 2 ? 1 : -1;
    return gx * dx + gy * dy + gz * dz;
  };

  const n000 = g(xi, yi, zi, xf, yf, zf);
  const n100 = g(xi + 1, yi, zi, xf - 1, yf, zf);
  const n010 = g(xi, yi + 1, zi, xf, yf - 1, zf);
  const n110 = g(xi + 1, yi + 1, zi, xf - 1, yf - 1, zf);
  const n001 = g(xi, yi, zi + 1, xf, yf, zf - 1);
  const n101 = g(xi + 1, yi, zi + 1, xf - 1, yf, zf - 1);
  const n011 = g(xi, yi + 1, zi + 1, xf, yf - 1, zf - 1);
  const n111 = g(xi + 1, yi + 1, zi + 1, xf - 1, yf - 1, zf - 1);

  const nx00 = n000 + u * (n100 - n000);
  const nx10 = n010 + u * (n110 - n010);
  const nx01 = n001 + u * (n101 - n001);
  const nx11 = n011 + u * (n111 - n011);
  const nxy0 = nx00 + v * (nx10 - nx00);
  const nxy1 = nx01 + v * (nx11 - nx01);
  return (nxy0 + w * (nxy1 - nxy0)) * 0.7;
}
