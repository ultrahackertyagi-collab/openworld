/**
 * Pure-math tests for the world generator.
 *
 * These run in Node (no browser, no WebGL) and guard the properties the whole
 * game depends on: determinism, sane bounds, and a spawn point you can stand
 * on. Run with `npm test`.
 */

import assert from 'node:assert/strict';

import {
  heightAt,
  normalAt,
  slopeAt,
  colorAt,
  biomeAt,
  moistureAt,
  treeDensityAt,
  findSpawn,
  WATER_LEVEL,
} from '../src/core/terrain.js';
import { lonLatToWorld, worldToLonLat } from '../src/core/geo.js';
import { hash2i, valueNoise2, fbm2, ridged2 } from '../src/core/noise.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n       ${err.message}`);
  }
}

console.log('\nnoise');
test('hash2i stays in [0,1)', () => {
  for (let i = 0; i < 5000; i++) {
    const v = hash2i((i * 7919) % 5000, (i * 104729) % 5000, i % 17);
    assert.ok(v >= 0 && v < 1, `out of range: ${v}`);
  }
});

test('hash2i is deterministic', () => {
  assert.equal(hash2i(12, 34, 5), hash2i(12, 34, 5));
  assert.notEqual(hash2i(12, 34, 5), hash2i(12, 34, 6));
});

test('value noise stays in [0,1]', () => {
  for (let i = 0; i < 2000; i++) {
    const v = valueNoise2(i * 0.37, i * 0.91, 3);
    assert.ok(v >= 0 && v <= 1, `out of range: ${v}`);
  }
});

test('fbm and ridged stay in [0,1]', () => {
  for (let i = 0; i < 2000; i++) {
    const x = i * 0.13;
    const y = i * 0.29;
    assert.ok(fbm2(x, y, 5, 7) >= 0 && fbm2(x, y, 5, 7) <= 1);
    assert.ok(ridged2(x, y, 4, 7) >= 0 && ridged2(x, y, 4, 7) <= 1);
  }
});

test('noise varies smoothly (no teleporting values)', () => {
  let prev = valueNoise2(0, 0, 1);
  let maxJump = 0;
  for (let i = 1; i < 400; i++) {
    const v = valueNoise2(i * 0.01, 0, 1);
    maxJump = Math.max(maxJump, Math.abs(v - prev));
    prev = v;
  }
  assert.ok(maxJump < 0.2, `jump too large: ${maxJump}`);
});

console.log('\nterrain');
test('heightAt is deterministic', () => {
  assert.equal(heightAt(123.5, -88.25), heightAt(123.5, -88.25));
  assert.equal(heightAt(-0.001, 0.001), heightAt(-0.001, 0.001));
});

test('heightAt is finite everywhere on a wide grid', () => {
  let min = Infinity;
  let max = -Infinity;
  for (let x = -4000; x <= 4000; x += 137) {
    for (let z = -4000; z <= 4000; z += 137) {
      const h = heightAt(x, z);
      assert.ok(Number.isFinite(h), `non-finite at ${x},${z}`);
      min = Math.min(min, h);
      max = Math.max(max, h);
    }
  }
  // a world with no relief is a boring world
  assert.ok(max - min > 40, `relief too flat: ${max - min}`);
  console.log(`       relief range: ${min.toFixed(1)} .. ${max.toFixed(1)} m`);
});

test('heightAt is finite across all of India, coast to coast', () => {
  // 1 degree of latitude is 111 km, so this walks the whole subcontinent in
  // 111 km steps and checks every sample is a real number
  for (let lon = 68; lon <= 98; lon += 1) {
    for (let lat = 6; lat <= 37; lat += 1) {
      const w = lonLatToWorld(lon, lat);
      const h = heightAt(w.x, w.z);
      assert.ok(Number.isFinite(h), `non-finite at ${lon}E ${lat}N`);
      assert.ok(h > -6000 && h < 10000, `out of range at ${lon}E ${lat}N: ${h}`);
    }
  }
});

test('normalAt returns a unit vector', () => {
  for (let i = 0; i < 200; i++) {
    const x = i * 53.7 - 3000;
    const z = i * 91.3 - 2000;
    const n0 = normalAt(x, z);
    assert.ok(n0.y > -1 && n0.y <= 1, 'y component out of range');
    const n = normalAt(x, z);
    const len = Math.hypot(n.x, n.y, n.z);
    assert.ok(Math.abs(len - 1) < 1e-6, `not normalised: ${len}`);
  }
});

test('slopeAt stays in [0,1]', () => {
  for (let i = 0; i < 500; i++) {
    const s = slopeAt(i * 31.1, i * 17.7);
    assert.ok(s >= 0 && s <= 1, `out of range: ${s}`);
  }
  // and the plains should actually be flat, the mountains should not
  const flatW = lonLatToWorld(80.3, 26.4);
  const flat = slopeAt(flatW.x, flatW.z);
  assert.ok(flat < 0.05, `Kanpur is not flat: ${flat}`);
  // Darjeeling: the ridge field puts 2,400 m on top of the Himalayan front,
  // so there is a genuine 1-in-3 hillside there
  const steepW = lonLatToWorld(88.263, 27.036);
  const steep = slopeAt(steepW.x, steepW.z);
  assert.ok(steep > flat, `mountain is not steeper than the plain: ${steep} vs ${flat}`);
  console.log(`       slope: Kanpur ${flat.toFixed(4)} vs Darjeeling ${steep.toFixed(4)}`);
});

test('colorAt stays in gamut', () => {
  for (let i = 0; i < 500; i++) {
    const x = i * 43.3;
    const z = i * 29.9;
    const c0 = colorAt(x, z, heightAt(x, z));
    for (const k of ['r', 'g', 'b']) {
      assert.ok(c0[k] >= 0 && c0[k] <= 1, `${k} out of range: ${c0[k]}`);
    }
  }
});

test('coastal water is blue and Thar sand is not', () => {
  const seaW = lonLatToWorld(70, 15);
  const sea = colorAt(seaW.x, seaW.z, heightAt(seaW.x, seaW.z));
  assert.ok(sea.b > sea.r, 'deep sea should be bluer than it is red');
  const sandW = lonLatToWorld(71.5, 26.5);
  const sand = colorAt(sandW.x, sandW.z, heightAt(sandW.x, sandW.z));
  assert.ok(sand.r > sand.b, 'Thar sand should be redder than it is blue');
});

test('moisture and tree density stay in [0,1]', () => {
  for (let i = 0; i < 300; i++) {
    const x = i * 11.1;
    const z = i * 7.3;
    assert.ok(moistureAt(x, z) >= 0 && moistureAt(x, z) <= 1);
    const h = heightAt(x, z);
    const d = treeDensityAt(x, z, h);
    assert.ok(d >= 0 && d <= 1, `density out of range: ${d}`);
  }
});

test('the world contains several biomes', () => {
  const seen = new Set();
  // walk the whole subcontinent: one sample per 0.25 degrees
  for (let lon = 68; lon <= 98; lon += 0.25) {
    for (let lat = 6; lat <= 37; lat += 0.25) {
      const w = lonLatToWorld(lon, lat);
      seen.add(biomeAt(w.x, w.z));
    }
  }
  assert.ok(seen.size >= 6, `only ${seen.size} biomes: ${[...seen]}`);
  assert.ok(seen.has('desert'), 'the Thar is missing');
  assert.ok(seen.has('rainforest'), 'the Western Ghats are missing');
  assert.ok(seen.has('snow'), 'the Himalaya are missing');
  assert.ok(seen.has('ocean'), 'the sea is missing');
  console.log(`       biomes: ${[...seen].sort().join(', ')}`);
});

test('findSpawn lands the player on dry, walkable ground', () => {
  const s = findSpawn();
  assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z));
  assert.ok(s.h > WATER_LEVEL + 2, `spawn underwater: h=${s.h}`);
  assert.ok(slopeAt(s.x, s.z) < 0.2, `spawn on a cliff: slope=${slopeAt(s.x, s.z)}`);
  assert.ok(s.name.includes('Taj Mahal'), `wrong spawn: ${s.name}`);
  const back = worldToLonLat(s.x, s.z);
  assert.ok(Math.abs(back.lon - 78.049) < 0.01, `spawn is not at the Taj: ${back.lon}E`);
  assert.ok(Math.abs(back.lat - 27.172) < 0.01, `spawn is not at the Taj: ${back.lat}N`);
  console.log(`       spawn: ${s.x.toFixed(0)}, ${s.z.toFixed(0)} @ ${s.h.toFixed(1)} m (${s.name})`);
});

test('one chunk of terrain generates inside the frame budget', () => {
  const t0 = performance.now();
  let acc = 0;
  // sample a real 62 m chunk inside India, not around the origin
  const origin = lonLatToWorld(78.05, 27.17);
  for (let i = 0; i < 625; i++) {
    const x = origin.x + (i % 25) * 2.5;
    const z = origin.z + Math.floor(i / 25) * 2.5;
    acc += heightAt(x, z) + colorAt(x, z, 0).r;
  }
  const ms = performance.now() - t0;
  assert.ok(Number.isFinite(acc), 'terrain sampling produced NaN');
  assert.ok(ms < 40, `chunk generation too slow: ${ms.toFixed(1)} ms`);
  console.log(`       625 vertex samples: ${ms.toFixed(2)} ms`);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
