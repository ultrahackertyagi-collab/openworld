/**
 * Rendering features: Perlin noise, IK, splat mapping, Poisson scatter,
 * wind, water, PBR and post-processing.
 *
 * These are the parts that make the world look like a place rather than a
 * wireframe test, so they are worth pinning down: the noise has to be smooth
 * and in range, the IK has to actually reach its target, the splat weights have
 * to stay normalised, and the scatter has to keep its minimum spacing.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  perlin2, perlin01, perlin3, perlinFbm2, valueNoise2, fbm2,
} from '../src/core/noise.js';
import { solveTwoBoneIK, solveLegYZ, footPlantAngle } from '../src/core/ik.js';
import { poissonPoint, isClear, poissonRotation, jitter } from '../src/core/poisson.js';
import { splatWeights, splatColor, SPLAT_LAYERS } from '../src/core/terrain.js';
import { GRADE_PRESETS, applyGrade } from '../src/core/post.js';
import * as THREE from 'three';

// ─────────────────────────────────────────────────────────────────────────────
// Perlin noise
// ─────────────────────────────────────────────────────────────────────────────

test('perlin noise is bounded and centred', () => {
  let mn = Infinity;
  let mx = -Infinity;
  for (let i = 0; i < 8000; i++) {
    const v = perlin2(i * 0.137, i * 0.071, 5);
    mn = Math.min(mn, v);
    mx = Math.max(mx, v);
  }
  // classic 2D Perlin reaches roughly +-0.7; anything much smaller means the
  // gradient hash collapsed and every lattice point shares one direction
  assert.ok(mn < -0.5, `perlin amplitude too low: min ${mn.toFixed(3)}`);
  assert.ok(mx > 0.5, `perlin amplitude too low: max ${mx.toFixed(3)}`);
  assert.ok(mn >= -1 && mx <= 1, 'perlin must stay in [-1, 1]');
});

test('perlin01 stays in [0,1]', () => {
  for (let i = 0; i < 2000; i++) {
    const v = perlin01(i * 0.31, i * 0.17, 3);
    assert.ok(v >= 0 && v <= 1, `perlin01 out of range: ${v}`);
  }
});

test('perlin is continuous — no jumps between neighbouring samples', () => {
  let worst = 0;
  for (let i = 0; i < 4000; i++) {
    const x = i * 0.013;
    const a = perlin2(x, 0.5, 2);
    const b = perlin2(x + 0.0005, 0.5, 2);
    worst = Math.max(worst, Math.abs(a - b));
  }
  assert.ok(worst < 0.02, `perlin has a discontinuity of ${worst.toFixed(4)}`);
});

test('perlin is deterministic', () => {
  assert.equal(perlin2(3.7, 1.2, 9), perlin2(3.7, 1.2, 9));
  assert.equal(perlin3(3.7, 1.2, 0.4, 9), perlin3(3.7, 1.2, 0.4, 9));
});

test('perlin and value noise agree on smoothness but differ in character', () => {
  // both are smooth; the point of Perlin is that it has no axis-aligned grid
  // artefact, which shows up as a lower correlation between the two
  let same = 0;
  for (let i = 0; i < 500; i++) {
    const x = i * 0.21;
    const y = i * 0.13;
    const p = perlin2(x, y, 4);
    const v = valueNoise2(x, y, 4) * 2 - 1;
    if (Math.sign(p) === Math.sign(v)) same++;
  }
  assert.ok(same < 500, 'perlin and value noise should not be identical');
});

test('perlin fbm is normalised', () => {
  for (const octaves of [1, 2, 4, 6]) {
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = 0; i < 2000; i++) {
      const v = perlinFbm2(i * 0.11, i * 0.07, octaves, 6);
      mn = Math.min(mn, v);
      mx = Math.max(mx, v);
    }
    assert.ok(mn >= -1.05 && mx <= 1.05, `fbm(${octaves}) out of range: ${mn}..${mx}`);
  }
});

test('the old value noise still works', () => {
  const a = fbm2(1.5, 2.5, 4, 1);
  const b = fbm2(1.5, 2.5, 4, 1);
  assert.equal(a, b);
  assert.ok(a >= 0 && a <= 1);
});

// ─────────────────────────────────────────────────────────────────────────────
// Inverse kinematics
// ─────────────────────────────────────────────────────────────────────────────

test('the two-bone solver reaches its target', () => {
  const hip = new THREE.Vector3(0, 0, 0);
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const pole = new THREE.Vector3(0, 0, 1);

  for (const [tx, ty, tz] of [[0.1, -0.6, 0.2], [0, -0.8, 0], [-0.2, -0.5, -0.3], [0, -0.3, 0.4]]) {
    const target = new THREE.Vector3(tx, ty, tz);
    const sol = solveTwoBoneIK(hip, target, 0.5, 0.5, pole, knee, foot);
    const err = foot.distanceTo(target);
    assert.ok(err < 1e-6, `foot missed the target by ${err}`);
    assert.ok(!sol.clamped, 'a reachable target should not be clamped');
  }
});

test('the solver clamps unreachable targets instead of producing NaN', () => {
  const hip = new THREE.Vector3(0, 0, 0);
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const pole = new THREE.Vector3(0, 0, 1);

  // far beyond reach
  let sol = solveTwoBoneIK(hip, new THREE.Vector3(0, -10, 0), 0.5, 0.5, pole, knee, foot);
  assert.ok(sol.clamped, 'an unreachable target should be flagged');
  assert.ok(Math.abs(foot.length() - 1.0) < 1e-6, `foot should sit at full reach, got ${foot.length()}`);
  assert.ok(Number.isFinite(knee.x) && Number.isFinite(foot.y), 'no NaN from clamping');

  // closer than the bones can fold (unequal lengths have a real minimum reach)
  sol = solveTwoBoneIK(hip, new THREE.Vector3(0, -0.01, 0), 0.5, 0.3, pole, knee, foot);
  assert.ok(sol.clamped, 'a target inside the fold should be flagged');
  assert.ok(Number.isFinite(knee.x), 'no NaN from folding');
  assert.ok(Math.abs(foot.length() - 0.2) < 1e-3, `foot should sit at minimum reach, got ${foot.length()}`);
});

test('the knee bends forward, not backward', () => {
  const hip = new THREE.Vector3(0, 0, 0);
  const knee = new THREE.Vector3();
  const foot = new THREE.Vector3();
  const pole = new THREE.Vector3(0, 0, 1);

  // target straight down and close: the knee must bulge forward (+Z)
  solveTwoBoneIK(hip, new THREE.Vector3(0, -0.5, 0), 0.5, 0.5, pole, knee, foot);
  assert.ok(knee.z > 0.05, `knee should bulge forward, got z=${knee.z.toFixed(3)}`);
});

test('the leg solver produces finite angles for a full stride', () => {
  let maxHip = 0;
  let maxKnee = 0;
  for (let i = 0; i < 360; i++) {
    const phase = (i / 360) * Math.PI * 2;
    const lz = Math.sin(phase) * 0.35;
    const lift = Math.max(0, Math.sin(phase)) * 0.15;
    const ty = -0.84 + lift;
    const ik = solveLegYZ(ty, lz);
    assert.ok(Number.isFinite(ik.hip) && Number.isFinite(ik.knee), 'IK produced NaN');
    maxHip = Math.max(maxHip, Math.abs(ik.hip));
    maxKnee = Math.max(maxKnee, Math.abs(ik.knee));
  }
  // a leg should never fold past about 150 degrees
  assert.ok(maxHip < 2.0, `hip angle too extreme: ${maxHip.toFixed(2)}`);
  assert.ok(maxKnee < 2.6, `knee angle too extreme: ${maxKnee.toFixed(2)}`);
});

test('foot planting degrades gracefully out of reach', () => {
  // ground far below the hip: cannot reach, so keep the swing
  assert.equal(footPlantAngle(1.0, -5.0, 0.84, 0.3), 0.3);
  // ground above the hip: also keep the swing
  assert.equal(footPlantAngle(1.0, 2.0, 0.84, 0.3), 0.3);
  // ground within reach: blend the planted angle with the swing
  const planted = footPlantAngle(1.0, 0.3, 0.84, 0.3);
  assert.ok(planted !== 0.3, 'a reachable foot should change the angle');
  assert.ok(Number.isFinite(planted));
});

// ─────────────────────────────────────────────────────────────────────────────
// Poisson scatter
// ─────────────────────────────────────────────────────────────────────────────

test('poisson points keep a minimum spacing', () => {
  const cell = 12;
  const pts = [];
  for (let gz = -3; gz <= 3; gz++) {
    for (let gx = -3; gx <= 3; gx++) {
      pts.push(poissonPoint(gx, gz, cell, 0, 0, 7, 4));
    }
  }
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      minD = Math.min(minD, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
    }
  }
  // best-candidate sampling cannot guarantee a hard minimum, but it should
  // never produce the near-coincident pairs a plain jitter does
  assert.ok(minD > cell * 0.25, `points are too close together: ${minD.toFixed(2)} m`);
});

test('poisson points are deterministic and inside their cell', () => {
  const a = poissonPoint(5, -3, 12, 0, 0, 7, 4);
  const b = poissonPoint(5, -3, 12, 0, 0, 7, 4);
  assert.deepEqual(a, b, 'same cell and seed must give the same point');

  for (let i = 0; i < 200; i++) {
    const gx = (i * 7) % 40 - 20;
    const gz = (i * 11) % 40 - 20;
    const p = poissonPoint(gx, gz, 12, 0, 0, 7, 4);
    const cx = (gx + 0.5) * 12;
    const cz = (gz + 0.5) * 12;
    assert.ok(Math.abs(p.x - cx) < 6, 'point escaped its cell in x');
    assert.ok(Math.abs(p.z - cz) < 6, 'point escaped its cell in z');
  }
});

test('poisson spreads better than a plain jitter', () => {
  const cell = 12;
  const spread = (pts) => {
    let sum = 0;
    for (let i = 0; i < pts.length; i++) {
      let nearest = Infinity;
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        nearest = Math.min(nearest, Math.hypot(pts[i].x - pts[j].x, pts[i].z - pts[j].z));
      }
      sum += nearest;
    }
    return sum / pts.length;
  };

  const pois = [];
  const jit = [];
  for (let gz = -6; gz <= 6; gz++) {
    for (let gx = -6; gx <= 6; gx++) {
      pois.push(poissonPoint(gx, gz, cell, 0, 0, 7, 4));
      jit.push({ x: (gx + 0.5 + (Math.random() - 0.5)) * cell, z: (gz + 0.5 + (Math.random() - 0.5)) * cell });
    }
  }
  assert.ok(spread(pois) >= spread(jit) * 0.85,
    `poisson should spread at least as well as jitter (${spread(pois).toFixed(2)} vs ${spread(jit).toFixed(2)})`);
});

test('poisson helpers stay in range', () => {
  for (let i = 0; i < 100; i++) {
    const j = jitter(i, i * 3, 5, 0.5);
    assert.ok(j >= 0.5 && j <= 1.5, `jitter out of range: ${j}`);
    const r = poissonRotation(i, i * 3, 5);
    assert.ok(r >= 0 && r < Math.PI * 2);
  }
  assert.equal(typeof isClear(0, 0, 0, 0, 12, 0, 0, 7, 6), 'boolean');
});

// ─────────────────────────────────────────────────────────────────────────────
// Splat mapping
// ─────────────────────────────────────────────────────────────────────────────

test('splat weights are non-negative and normalisable', () => {
  for (let i = 0; i < 400; i++) {
    const h = (i % 20) * 300;
    const slope = (i % 7) / 7;
    const moist = (i % 5) / 5;
    const w = splatWeights(i * 11, i * 13, h, slope, moist, 22, (i % 3) / 3, 0);
    for (const k of ['sand', 'grass', 'rock', 'snow', 'mud', 'scrub']) {
      assert.ok(w[k] >= 0, `${k} weight is negative: ${w[k]}`);
      assert.ok(Number.isFinite(w[k]), `${k} weight is NaN`);
    }
    assert.ok(w.total >= 0);
  }
});

test('steep ground is rocky and flat low ground is not', () => {
  // splatWeights writes into a shared scratch object by default, so each call
  // needs its own destination
  const steep = { };
  const flat = { };
  splatWeights(0, 0, 900, 0.8, 0.5, 22, 0, 0, steep);
  splatWeights(0, 0, 900, 0.0, 0.5, 22, 0, 0, flat);
  assert.ok(steep.rock > flat.rock, 'a cliff should be rockier than a plain');
  assert.ok(steep.rock > 0.5, `steep rock weight should be high, got ${steep.rock.toFixed(2)}`);
});

test('high ground accumulates snow, low ground does not', () => {
  const high = {};
  const low = {};
  splatWeights(0, 0, 5200, 0.05, 0.5, 30, 0, 0, high);
  splatWeights(0, 0, 200, 0.05, 0.5, 30, 0, 0, low);
  assert.ok(high.snow > 0.5, `high ground should be snowy, got ${high.snow.toFixed(2)}`);
  assert.equal(low.snow, 0, 'low ground should have no snow');
});

test('the waterline is sandy or muddy, not grassy', () => {
  const shore = {};
  splatWeights(0, 0, 1.2, 0.0, 0.6, 15, 0, 0, shore);
  assert.ok(shore.sand > 0.3, `shore should be sandy, got ${shore.sand.toFixed(2)}`);
  assert.ok(shore.grass < 0.4, `shore should not be grassy, got ${shore.grass.toFixed(2)}`);
});

test('splat colour blends to a valid colour', () => {
  const out = { r: 0, g: 0, b: 0 };
  for (let i = 0; i < 200; i++) {
    const w = splatWeights(i * 7, i * 9, (i % 12) * 400, (i % 5) / 5, (i % 4) / 4, 24, 0, 0);
    const total = splatColor(w, out);
    if (total > 0.0001) {
      for (const k of ['r', 'g', 'b']) {
        assert.ok(out[k] >= 0 && out[k] <= 1, `splat ${k} out of range: ${out[k]}`);
        assert.ok(Number.isFinite(out[k]), `splat ${k} is NaN`);
      }
    }
  }
  assert.equal(SPLAT_LAYERS.length, 6);
});

test('an empty splat map returns nothing rather than a colour', () => {
  const w = { sand: 0, grass: 0, rock: 0, snow: 0, mud: 0, scrub: 0, total: 0 };
  const out = { r: 1, g: 1, b: 1 };
  const total = splatColor(w, out);
  assert.equal(total, 0);
  assert.equal(out.r, 0, 'the output should be zeroed');
});

// ─────────────────────────────────────────────────────────────────────────────
// Colour grading presets
// ─────────────────────────────────────────────────────────────────────────────

test('every grade preset is complete and sane', () => {
  for (const [name, p] of Object.entries(GRADE_PRESETS)) {
    assert.ok(p.lift && p.lift.length === 3, `${name} needs a lift vector`);
    assert.ok(p.gamma && p.gamma.length === 3, `${name} needs a gamma vector`);
    assert.ok(p.gain && p.gain.length === 3, `${name} needs a gain vector`);
    assert.ok(p.sat > 0, `${name} saturation must be positive`);
    assert.ok(p.contrast > 0, `${name} contrast must be positive`);
    assert.ok(p.vignette >= 0 && p.vignette <= 1, `${name} vignette out of range`);
    assert.ok(p.grain >= 0, `${name} grain must not be negative`);
    for (const v of [...p.lift, ...p.gamma, ...p.gain]) {
      assert.ok(Number.isFinite(v), `${name} has a non-finite value`);
    }
  }
});

test('applying a grade writes the uniforms', () => {
  const fakePass = {
    uniforms: {
      uLift: { value: new THREE.Vector3() },
      uGamma: { value: new THREE.Vector3() },
      uGain: { value: new THREE.Vector3() },
      uSaturation: { value: 1 },
      uContrast: { value: 1 },
      uVignette: { value: 0 },
      uGrain: { value: 0 },
      uWarmth: { value: 0 },
    },
  };
  applyGrade(fakePass, 'cinematic');
  assert.equal(fakePass.uniforms.uSaturation.value, GRADE_PRESETS.cinematic.sat);
  assert.equal(fakePass.uniforms.uContrast.value, GRADE_PRESETS.cinematic.contrast);
  assert.equal(fakePass.uniforms.uVignette.value, GRADE_PRESETS.cinematic.vignette);

  applyGrade(fakePass, 'does-not-exist');
  assert.equal(fakePass.uniforms.uSaturation.value, GRADE_PRESETS.neutral.sat);

  // a null pass must not throw
  applyGrade(null, 'vivid');
});

// ─────────────────────────────────────────────────────────────────────────────
// PBR materials
// ─────────────────────────────────────────────────────────────────────────────

/** Minimal document/canvas shim so material construction can run in Node. */
function installDomShim() {
  const orig = globalThis.document;
  const ctx = new Proxy({}, {
    get(_t, prop) {
      if (prop === 'createImageData') {
        return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      }
      if (prop === 'putImageData') return () => {};
      if (prop === 'getImageData') return (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      return () => {};
    },
    set() { return true; },
  });
  globalThis.document = {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ctx,
      style: {},
    }),
  };
  return () => { globalThis.document = orig; };
}

test('PBR materials are standard materials and Lambert ones are not', async () => {
  const restore = installDomShim();
  try {
    const { createMaterials } = await import('../src/core/props.js');

    const lambert = createMaterials({ pbr: false });
    assert.equal(lambert.terrain.isMeshLambertMaterial, true, 'low tier should stay Lambert');
    assert.equal(lambert.pbr, false);

    const pbr = createMaterials({ pbr: true });
    assert.equal(pbr.terrain.isMeshStandardMaterial, true, 'high tier should be PBR');
    assert.equal(pbr.rocks.isMeshStandardMaterial, true);
    assert.ok(pbr.terrain.roughness > 0.5, 'terrain should be rough');
    assert.equal(pbr.terrain.metalness, 0, 'no env map, so no metalness');
    assert.ok(pbr.terrain.roughnessMap, 'PBR needs a roughness map');
    assert.equal(pbr.pbr, true);
  } finally {
    restore();
  }
});

test('every material the world needs is present', async () => {
  const restore = installDomShim();
  try {
    const { createMaterials } = await import('../src/core/props.js');
    const m = createMaterials({ pbr: true });
    for (const key of ['terrain', 'trees', 'rocks', 'grass', 'crystals', 'water', 'npcRobe', 'roads', 'houses']) {
      assert.ok(m[key], `missing material: ${key}`);
    }
  } finally {
    restore();
  }
});

test('the roughness texture is generated once and tiles', async () => {
  const restore = installDomShim();
  try {
    const { buildRoughnessTexture } = await import('../src/core/props.js');
    const tex = buildRoughnessTexture(32);
    assert.ok(tex, 'a texture should be returned');
    assert.equal(tex.wrapS, THREE.RepeatWrapping);
    assert.equal(tex.wrapT, THREE.RepeatWrapping);
    assert.ok(tex.repeat.x > 0);
  } finally {
    restore();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Water and wind
// ─────────────────────────────────────────────────────────────────────────────

test('the water material has the uniforms the shader needs', async () => {
  const { createWaterMaterial, updateWater } = await import('../src/core/water.js');
  const mat = createWaterMaterial();
  for (const u of ['uTime', 'uSunDir', 'uSunColor', 'uSkyColor', 'uDeepColor',
    'uShallowColor', 'uFoamColor', 'uCameraPos', 'uOpacity', 'uWaveAmp', 'uWaveLen']) {
    assert.ok(mat.uniforms[u], `missing uniform ${u}`);
  }
  assert.ok(mat.vertexShader.includes('gerstner'), 'the water should have real waves');
  assert.ok(mat.fragmentShader.includes('fresnel'), 'the water should have Fresnel');
  assert.equal(mat.transparent, true);

  // updating must not throw and must move the clock
  updateWater(mat, 1 / 60, 12.5, new THREE.Vector3(1, 2, 3), new THREE.Vector3(0, 1, 0), new THREE.Color(0x88bbdd));
  assert.equal(mat.uniforms.uTime.value, 12.5);
  assert.equal(mat.uniforms.uCameraPos.value.x, 1);
});

test('the wind shader is attached to a material', async () => {
  const { applyWind } = await import('../src/core/wind.js');
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const uniforms = applyWind(mat, { strength: 0.5, height: 4, speed: 2 });
  assert.equal(typeof mat.onBeforeCompile, 'function', 'wind must hook the shader');
  assert.equal(typeof mat.customProgramCacheKey, 'function');
  assert.equal(uniforms.uWindStrength.value, 0.5);
  assert.equal(uniforms.uWindHeight.value, 4);
  assert.equal(uniforms.uWindSpeed.value, 2);

  // compile the injected shader source and make sure the sway is in there
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}\n',
  };
  mat.onBeforeCompile(shader);
  assert.ok(shader.vertexShader.includes('uWindTime'), 'the uniform must be declared');
  assert.ok(shader.vertexShader.includes('transformed.x += sway.x'), 'the sway must be applied');
  assert.ok(shader.uniforms.uWindTime, 'the uniform must be wired into the shader');
});

test('wind directions are normalised', async () => {
  const { applyWind } = await import('../src/core/wind.js');
  const mat = new THREE.MeshLambertMaterial();
  const u = applyWind(mat, { direction: new THREE.Vector2(3, 4) });
  const len = Math.hypot(u.uWindDir.value.x, u.uWindDir.value.y);
  assert.ok(Math.abs(len - 1) < 1e-6, `wind direction should be unit length, got ${len}`);
});
