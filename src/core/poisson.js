/**
 * Poisson-disc style scattering.
 *
 * The old prop scatter used a jittered grid: one candidate per cell, nudged by
 * a hash. That is fast and deterministic but leaves visible clumps and gaps —
 * you can see the grid in the tree line. A Poisson distribution enforces a
 * minimum distance between points, which is what real vegetation looks like:
 * trees avoid each other but still fill the space.
 *
 * A full Poisson-disc sampler needs an active list and a radius search, which
 * does not fit a streamed world (the answer would depend on generation order).
 * Instead this uses **best-candidate sampling**: for each grid cell, generate a
 * few candidates and keep the one furthest from its already-placed neighbours.
 * It is deterministic, order-independent, and gets most of the visual benefit
 * at a fraction of the cost.
 */

import { hash2i, lerp } from './noise.js';

/**
 * @param {number} gx   cell x
 * @param {number} gz   cell z
 * @param {number} cellSize  metres per cell
 * @param {number} ox    chunk origin x
 * @param {number} oz    chunk origin z
 * @param {number} seed
 * @param {number} candidates  how many tries per cell (4 is a good default)
 * @returns {{x:number, z:number}} world position of the chosen point
 */
export function poissonPoint(gx, gz, cellSize, ox, oz, seed, candidates = 4) {
  const cx = ox + (gx + 0.5) * cellSize;
  const cz = oz + (gz + 0.5) * cellSize;

  // gather the neighbours' chosen points first (3x3 ring, excluding self)
  const neighbours = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const n = chosenPoint(gx + dx, gz + dz, cellSize, ox, oz, seed, candidates);
      neighbours.push(n);
    }
  }

  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < candidates; i++) {
    // jitter inside the cell, inset so points never sit exactly on a boundary
    const jx = (hash2i(gx * 7 + i, gz * 11, seed) - 0.5) * cellSize * 0.72;
    const jz = (hash2i(gx * 13, gz * 17 + i, seed + 1) - 0.5) * cellSize * 0.72;
    const px = cx + jx;
    const pz = cz + jz;

    let nearest = Infinity;
    for (const n of neighbours) {
      const d = (n.x - px) ** 2 + (n.z - pz) ** 2;
      if (d < nearest) nearest = d;
    }
    // a tiny deterministic tiebreak so the result never depends on order
    const score = nearest + hash2i(gx * 3 + i, gz * 5, seed + 2) * cellSize * cellSize * 0.02;
    if (score > bestScore) {
      bestScore = score;
      best = { x: px, z: pz };
    }
  }
  return best;
}

/** The point a given cell would choose — used to look at neighbours. */
function chosenPoint(gx, gz, cellSize, ox, oz, seed, candidates) {
  const cx = ox + (gx + 0.5) * cellSize;
  const cz = oz + (gz + 0.5) * cellSize;
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < candidates; i++) {
    const jx = (hash2i(gx * 7 + i, gz * 11, seed) - 0.5) * cellSize * 0.72;
    const jz = (hash2i(gx * 13, gz * 17 + i, seed + 1) - 0.5) * cellSize * 0.72;
    const score = hash2i(gx * 3 + i, gz * 5, seed + 2);
    if (score > bestScore) {
      bestScore = score;
      best = { x: cx + jx, z: cz + jz };
    }
  }
  return best;
}

/**
 * Rejection-test a point against its neighbours' chosen points.
 *
 * Used when a prop type needs a hard minimum spacing (trees) rather than the
 * soft "spread out" of best-candidate sampling.
 */
export function isClear(px, pz, gx, gz, cellSize, ox, oz, seed, minDist) {
  const minD2 = minDist * minDist;
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dz === 0) continue;
      const n = chosenPoint(gx + dx, gz + dz, cellSize, ox, oz, seed, 4);
      if ((n.x - px) ** 2 + (n.z - pz) ** 2 < minD2) return false;
    }
  }
  return true;
}

/** A small deterministic jitter for rotation/scale, kept near 1. */
export function jitter(gx, gz, salt, spread = 0.5) {
  return 1 + (hash2i(gx * 31 + salt, gz * 37, 91) - 0.5) * 2 * spread;
}

/** Blue-noise-ish rotation, uniform over a circle. */
export function poissonRotation(gx, gz, salt) {
  return hash2i(gx * 17 + salt, gz * 23, 92) * Math.PI * 2;
}

/** Smooth 0..1 falloff used to thin scatter near water. */
export function scatterFalloff(d, inner, outer) {
  if (d <= inner) return 1;
  if (d >= outer) return 0;
  const t = (d - inner) / (outer - inner);
  return 1 - t * t * (3 - 2 * t);
}

export { lerp };
