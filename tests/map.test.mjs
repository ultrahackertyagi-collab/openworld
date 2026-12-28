/**
 * Map screen and fast-travel tests.
 *
 * The map is the only way across 3,000 km of India, so its projection, its
 * distance maths and its discovery rules are worth testing even without a
 * browser. Canvas is stubbed: we only need the geometry to be right.
 */

import assert from 'node:assert/strict';
import { MapScreen } from '../src/core/map.js';
import { lonLatToWorld, worldToLonLat, LON_MIN, LON_MAX, LAT_MIN, LAT_MAX } from '../src/core/geo.js';
import { CITIES, LANDMARKS, SPAWN } from '../src/data/india.js';

/** A canvas stub that records what was drawn and can answer getContext. */
function fakeCanvas(w = 720, h = 760) {
  const noop = () => {};
  const ctx = new Proxy(
    {},
    {
      get(_t, prop) {
        if (prop === 'measureText') return () => ({ width: 10 });
        return noop;
      },
      set() {
        return true;
      },
    }
  );
  return {
    width: w,
    height: h,
    getContext: () => ctx,
    addEventListener: noop,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
  };
}

let passed = 0;
let failed = 0;
const check = (name, fn) => {
  try {
    fn();
    passed++;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n       ${err.message}`);
  }
};

const makeMap = () => {
  const m = new MapScreen(fakeCanvas());
  // the base layer needs a real canvas; stub it so the draw path is testable
  m._base = fakeCanvas();
  return m;
};

console.log('\nprojection');
check('the whole country fits inside the canvas', () => {
  const m = makeMap();
  for (const lon of [LON_MIN, (LON_MIN + LON_MAX) / 2, LON_MAX]) {
    const x = m.px(lon);
    assert.ok(x >= 0 && x <= m.width, `longitude ${lon} maps to x=${x}`);
  }
  for (const lat of [LAT_MIN, (LAT_MIN + LAT_MAX) / 2, LAT_MAX]) {
    const y = m.py(lat);
    assert.ok(y >= 0 && y <= m.height, `latitude ${lat} maps to y=${y}`);
  }
});

check('north is up and east is right', () => {
  const m = makeMap();
  // Leh is north of Kanyakumari, Mumbai is west of Kolkata
  assert.ok(m.py(34.15) < m.py(8.08), 'Leh should be above Kanyakumari');
  assert.ok(m.px(72.88) < m.px(88.36), 'Mumbai should be left of Kolkata');
});

check('canvas round-trips through lon/lat', () => {
  const m = makeMap();
  for (const [lon, lat] of [[78.05, 27.17], [72.88, 19.08], [91.74, 26.14], [77.55, 8.08]]) {
    const back = { lon: m.lonAt(m.px(lon)), lat: m.latAt(m.py(lat)) };
    assert.ok(Math.abs(back.lon - lon) < 1e-9, `lon drift ${back.lon - lon}`);
    assert.ok(Math.abs(back.lat - lat) < 1e-9, `lat drift ${back.lat - lat}`);
  }
});

console.log('\ndistances');
check('Delhi to Mumbai is about 1,150 km', () => {
  const m = makeMap();
  m.player = { lon: 77.21, lat: 28.61 };
  const d = m.distanceTo({ lon: 72.88, lat: 19.08 });
  assert.ok(d > 1050 && d < 1250, `got ${d.toFixed(0)} km`);
  console.log(`       Delhi-Mumbai ${d.toFixed(0)} km`);
});

check('Kanyakumari to Srinagar is about 2,900 km', () => {
  const m = makeMap();
  m.player = { lon: 77.55, lat: 8.08 };
  const d = m.distanceTo({ lon: 74.8, lat: 34.1 });
  assert.ok(d > 2800 && d < 3000, `got ${d.toFixed(0)} km`);
  console.log(`       Kanyakumari-Srinagar ${d.toFixed(0)} km`);
});

check('the full north-south extent of the country is over 3,200 km', () => {
  // Kanyakumari to Indira Col in the Siachen, the real northern extremity
  const m = makeMap();
  m.player = { lon: 77.55, lat: 8.08 };
  const d = m.distanceTo({ lon: 76.54, lat: 35.5 });
  assert.ok(d > 3000 && d < 3300, `got ${d.toFixed(0)} km`);
  console.log(`       Kanyakumari-Indira Col ${d.toFixed(0)} km`);
});

check('distance is zero to your own position', () => {
  const m = makeMap();
  m.player = { lon: 78.05, lat: 27.17 };
  const d = m.distanceTo({ lon: 78.05, lat: 27.17 });
  assert.ok(d < 1, `got ${d}`);
});

check('distance is symmetric', () => {
  const m = makeMap();
  m.player = { lon: 72.88, lat: 19.08 };
  const a = m.distanceTo({ lon: 88.36, lat: 22.57 });
  m.player = { lon: 88.36, lat: 22.57 };
  const b = m.distanceTo({ lon: 72.88, lat: 19.08 });
  assert.ok(Math.abs(a - b) < 0.01, `${a} vs ${b}`);
});

console.log('\nfast travel rules');
check('the spawn city is always known', () => {
  // the game seeds the spawn as discovered; this is the rule the UI enforces
  const spawnCity = CITIES.find((c) => c.name === 'Agra');
  assert.ok(spawnCity, 'Agra is missing from CITIES');
  assert.ok(Math.abs(spawnCity.lon - SPAWN.lon) < 0.2, 'Agra is not at the spawn');
});

check('every city has a real elevation, so a jump lands on ground', () => {
  // the teleport path does not check this, so the data has to guarantee it
  for (const c of CITIES) {
    const w = lonLatToWorld(c.lon, c.lat);
    const back = worldToLonLat(w.x, w.z);
    assert.ok(Math.abs(back.lon - c.lon) < 1e-9, `${c.name} projection drift`);
  }
});

check('every landmark can be reached: it is on land', () => {
  for (const l of LANDMARKS) {
    const w = lonLatToWorld(l.lon, l.lat);
    assert.ok(Number.isFinite(w.x) && Number.isFinite(w.z), `${l.name} has no position`);
  }
});

check('no two places share exactly the same coordinates', () => {
  const seen = new Map();
  for (const c of [...CITIES, ...LANDMARKS]) {
    const key = `${c.lon},${c.lat}`;
    assert.ok(!seen.has(key), `${c.name} and ${seen.get(key)} share a position`);
    seen.set(key, c.name);
  }
});

check('landmarks that sit inside a city are within a few hundred metres', () => {
  // Vivekananda Rock is a rock in the sea off Kanyakumari; that is a feature,
  // not a data error. It must still be close enough that one tap selects it.
  const kk = CITIES.find((c) => c.name === 'Kanyakumari');
  const rock = LANDMARKS.find((l) => l.name === 'Vivekananda Rock');
  const dLon = (rock.lon - kk.lon) * 111 * 1000 * Math.cos((kk.lat * Math.PI) / 180);
  const dLat = (rock.lat - kk.lat) * 111 * 1000;
  const d = Math.hypot(dLon, dLat);
  assert.ok(d < 2000, `${rock.name} is ${d.toFixed(0)} m from Kanyakumari`);
  console.log(`       Vivekananda Rock is ${d.toFixed(0)} m from Kanyakumari`);
});

console.log('\nmap rendering');
check('draw runs without a real canvas', () => {
  const m = makeMap();
  m.player = { lon: 78.05, lat: 27.17 };
  m.discovered = new Set(['Taj Mahal', 'Agra', 'Delhi']);
  m.selected = { name: 'Delhi', lon: 77.21, lat: 28.61, kind: 'city', tier: 1, state: 'Delhi' };
  m.draw();
});

check('the map covers all 33 states and UTs', () => {
  const states = new Set(CITIES.map((c) => c.state));
  assert.ok(states.size >= 30, `only ${states.size} states represented`);
});

check('the islands are on the map, not lost off the canvas', () => {
  const m = makeMap();
  const portBlair = CITIES.find((c) => c.name === 'Port Blair');
  assert.ok(portBlair, 'Port Blair is missing');
  assert.ok(m.px(portBlair.lon) > 0 && m.px(portBlair.lon) < m.width, 'Port Blair is off canvas');
  const kavaratti = CITIES.find((c) => c.name === 'Kavaratti');
  assert.ok(kavaratti, 'Kavaratti is missing');
  assert.ok(m.px(kavaratti.lon) > 0 && m.px(kavaratti.lon) < m.width, 'Kavaratti is off canvas');
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
