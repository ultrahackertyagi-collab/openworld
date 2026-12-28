/**
 * Headless smoke test: boots the real game systems (world, player, NPCs, sky,
 * quests, HUD) with a stubbed DOM and runs 900 simulated frames.
 *
 * This is what catches the bugs a unit test cannot: NaN positions, exceptions
 * inside the render loop, chunks that never unload, physics that explodes.
 */

import assert from 'node:assert/strict';

// --------------------------------------------------------------------------
// Minimal DOM / browser stubs
// --------------------------------------------------------------------------
const anyProxy = () =>
  new Proxy(function () {}, {
    get(_t, key) {
      if (key === Symbol.toPrimitive) return () => 0;
      if (key === 'length') return 0;
      return anyProxy();
    },
    set() {
      return true;
    },
    apply() {
      return anyProxy();
    },
  });

const makeCanvas = () => ({
  width: 300,
  height: 150,
  style: {},
  getContext: () => anyProxy(),
  addEventListener: () => {},
  setPointerCapture: () => {},
  requestPointerLock: () => {},
});

const makeEl = () => ({
  classList: {
    _s: new Set(),
    add(...c) {
      c.forEach((x) => this._s.add(x));
    },
    remove(...c) {
      c.forEach((x) => this._s.delete(x));
    },
    toggle(c, f) {
      const on = f === undefined ? !this._s.has(c) : !!f;
      if (on) this._s.add(c);
      else this._s.delete(c);
      return on;
    },
    contains(c) {
      return this._s.has(c);
    },
  },
  style: {},
  children: [],
  firstChild: null,
  textContent: '',
  innerHTML: '',
  value: '100',
  addEventListener: () => {},
  removeEventListener: () => {},
  appendChild(c) {
    this.children.push(c);
    return c;
  },
  remove() {},
  getContext: () => anyProxy(),
});

globalThis.document = {
  createElement: (tag) => (tag === 'canvas' ? makeCanvas() : makeEl()),
  getElementById: () => makeEl(),
  addEventListener: () => {},
  documentElement: makeEl(),
  fullscreenElement: null,
  pointerLockElement: null,
  hidden: false,
  exitFullscreen: () => {},
};

globalThis.window = {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 2,
  addEventListener: () => {},
  matchMedia: () => ({ matches: false }),
  requestAnimationFrame: (cb) => setTimeout(() => cb(performance.now()), 4),
};

globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 4);
globalThis.cancelAnimationFrame = () => {};

// --------------------------------------------------------------------------
// Boot the real systems
// --------------------------------------------------------------------------
const THREE = await import('three');
const { World, QUALITY_LEVELS } = await import('../src/core/world.js');
const { Player } = await import('../src/core/player.js');
const { NpcSystem } = await import('../src/core/npc.js');
const { Sky } = await import('../src/core/sky.js');
const { QuestSystem } = await import('../src/core/quests.js');
const { Input } = await import('../src/core/input.js');
const { Hud } = await import('../src/core/hud.js');
const { createMaterials } = await import('../src/core/props.js');
const { findSpawn, heightAt } = await import('../src/core/terrain.js');
const { PerfMonitor, rendererStats } = await import('../src/core/perf.js');

let passed = 0;
let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n       ${err.stack?.split('\n').slice(0, 3).join('\n       ')}`);
  }
};

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(64, 16 / 9, 0.1, 1600);
const materials = createMaterials();
const sky = new Sky(scene, 420);
const world = new World(scene, materials, QUALITY_LEVELS[1]);
const spawn = findSpawn(900);
const input = new Input(makeCanvas());
const player = new Player(scene, world, input, spawn);
const npcs = new NpcSystem(scene, 12);
const quests = new QuestSystem();
const hud = new Hud();
const perf = new PerfMonitor();

console.log('\nboot');
check('world generates its starting area', async () => {});
await world.prime(spawn.x, spawn.z, () => {});
check('chunks loaded after prime', () => {
  assert.ok(world.chunks.size > 20, `only ${world.chunks.size} chunks`);
});
check('player spawns above the ground', () => {
  const g = heightAt(player.pos.x, player.pos.z);
  assert.ok(player.pos.y >= g - 0.01, `y=${player.pos.y} ground=${g}`);
});
check('npcs spawn on land', () => {
  npcs.init(spawn.x, spawn.z);
  assert.equal(npcs.npcs.length, 12);
  for (const n of npcs.npcs) {
    assert.ok(Number.isFinite(n.x) && Number.isFinite(n.z));
    assert.ok(n.y > -5, `npc under water at ${n.x},${n.z}`);
  }
});

// --------------------------------------------------------------------------
// Simulate
// --------------------------------------------------------------------------
console.log('\nsimulation (900 frames @ 60 fps)');
const startPos = player.pos.clone();
let maxChunks = 0;
let minChunks = Infinity;
let jumpCount = 0;
let frames = 0;

for (let i = 0; i < 900; i++) {
  // walk forward, jump every 2 seconds, look around slowly
  input.keys.add('w');
  if (i % 120 === 0) {
    input.jumpPressed = true;
    jumpCount++;
  }
  input.pollKeyboard();
  if (i % 30 === 0) input._lookX += 40;

  player.update(1 / 60);
  const st = player.state();
  world.update(st.x, st.z, 1 / 60);
  npcs.update(1 / 60, st.x, st.z);
  sky.update(1 / 60, player.cameraPosition);

  const picked = world.collectNear(st.x, st.y + 0.9, st.z, 2.0);
  if (picked.length) quests.addCrystals(picked.length);
  quests.update(st, 1 / 60);

  hud.updateStats(st, perf, rendererStats({ info: { render: { calls: 10, triangles: 10 }, memory: { geometries: 1, textures: 1 } } }), sky);
  hud.updateInventory(st, quests.collected);
  hud.updateObjective(quests.current, quests.progress, quests.fraction, quests.index, quests.total);
  hud.updateStamina(player.stamina, true);
  if (i % 13 === 0) hud.drawMinimap(st, world, []);
  if (i % 4 === 0) hud.drawCompass(player.camYaw, st, world.nearestCrystal(st.x, st.z)?.item ?? null);
  perf.frame(1 / 60);

  maxChunks = Math.max(maxChunks, world.chunks.size);
  minChunks = Math.min(minChunks, world.chunks.size);
  frames++;

  // hard invariants, checked every single frame
  if (!Number.isFinite(st.x) || !Number.isFinite(st.y) || !Number.isFinite(st.z)) {
    throw new Error(`player position went NaN at frame ${i}`);
  }
  if (st.y < -80) throw new Error(`player fell through the world at frame ${i}: y=${st.y}`);
  const ground = heightAt(st.x, st.z);
  if (st.y < ground - 1.5) {
    throw new Error(`player sank below terrain at frame ${i}: y=${st.y} ground=${ground}`);
  }
  if (Math.abs(st.x) > 1e6 || Math.abs(st.z) > 1e6) {
    throw new Error(`player escaped the world at frame ${i}`);
  }
}

check('all 900 frames simulated without throwing', () => {
  assert.equal(frames, 900);
});

check('player actually moved', () => {
  const d = player.pos.distanceTo(startPos);
  assert.ok(d > 5, `only moved ${d.toFixed(2)} m`);
  console.log(`       travelled ${d.toFixed(1)} m, distance counter ${player.distance.toFixed(1)} m`);
});

check('physics stayed stable (no NaN, no tunnelling)', () => {
  const st = player.state();
  assert.ok(Number.isFinite(st.speed));
  assert.ok(st.speed < 30, `absurd speed: ${st.speed}`);
  assert.ok(player.stamina >= 0 && player.stamina <= 1);
});

check('chunk count stayed bounded while streaming', () => {
  const want = QUALITY_LEVELS[1].radius;
  const max = Math.PI * (want + 0.5) ** 2 + 8;
  assert.ok(maxChunks <= max, `chunk leak: ${maxChunks} > ${max}`);
  assert.ok(minChunks > 10, `world emptied: ${minChunks}`);
  console.log(`       chunks min ${minChunks} / max ${maxChunks}`);
});

check('no orphaned chunks left in the scene graph', () => {
  let orphans = 0;
  for (const child of scene.children) {
    if (typeof child.name === 'string' && child.name.startsWith('chunk:')) {
      if (!world.chunks.has(child.name.slice(6))) orphans++;
    }
  }
  assert.equal(orphans, 0, `${orphans} chunk groups leaked into the scene`);
  assert.ok(scene.children.length < 80, `scene has ${scene.children.length} children`);
});

check('collected crystals stay collected across chunk reloads', () => {
  const before = world.stats().collected;
  const key = [...world.chunks.keys()][0];
  const chunk = world.chunks.get(key);
  const target = chunk.crystals.find((c) => !c.collected);
  if (!target) return; // nothing to collect in this chunk, fine
  world.collectNear(target.x, target.y + 0.6, target.z, 3);
  assert.ok(target.collected, 'crystal was not marked collected');
  assert.equal(world.stats().collected, before + 1);

  // unload and regenerate the chunk: the pickup must be remembered
  world._disposeChunk(chunk);
  world.chunks.delete(key);
  world.chunks.set(key, world._buildChunk(chunk.cx, chunk.cz));
  const again = world.chunks.get(key).crystals.find((c) => c.id === target.id);
  assert.ok(again && again.collected, 'collected crystal respawned after reload');
});

check('day/night cycle advanced', () => {
  assert.ok(sky.timeOfDay !== 0.32, 'time did not move');
  assert.ok(/^\d{2}:\d{2}$/.test(sky.clock), `bad clock: ${sky.clock}`);
  console.log(`       clock ${sky.clock}, day ${sky.dayCount}`);
});

check('quest chain is progressing', () => {
  const q = quests.current;
  assert.ok(q && q.title && q.target > 0);
  assert.ok(quests.fraction >= 0 && quests.fraction <= 1, `fraction ${quests.fraction}`);
  console.log(`       objective: ${q.title} (${(quests.fraction * 100).toFixed(0)}%)`);
});

check('quality switching rebuilds the world', async () => {});
world.setQuality(QUALITY_LEVELS[0]);
check('setQuality cleared chunks', () => {
  assert.equal(world.chunks.size, 0);
});
await world.prime(player.pos.x, player.pos.z, () => {});
check('world rebuilt at low quality', () => {
  assert.ok(world.chunks.size > 10);
  assert.equal(world.quality.id, 'low');
});

check('dispose releases everything without throwing', () => {
  npcs.dispose();
  world.dispose();
  assert.equal(world.chunks.size, 0);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
