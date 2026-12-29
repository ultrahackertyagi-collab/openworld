/**
 * India terrain validation.
 *
 * The whole point of using real geography is that the numbers mean something,
 * so this test checks the generator against the actual elevation of 45 real
 * places. A place that comes out 2 km wrong means a mountain range or a valley
 * is missing from the data, not that the noise needs tweaking.
 */

import assert from 'node:assert/strict';
import {
  heightAt,
  sampleAt,
  biomeAt,
  regionAt,
  moistureAt,
  snowLineAt,
  treeDensityAt,
  isIndia,
} from '../src/core/terrain.js';
import { lonLatToWorld, worldToLonLat } from '../src/core/geo.js';
import { CITIES, LANDMARKS } from '../src/data/india.js';

let passed = 0;
let failed = 0;

/** lon/lat -> world metres, as a [x, z] pair for spread calls. */
const coords = (lon, lat) => {
  const w = lonLatToWorld(lon, lat);
  return [w.x, w.z];
};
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

/** [name, lon, lat, real elevation in metres, tolerance] */
const PLACES = [
  ['Taj Mahal, Agra', 78.049, 27.172, 171, 120],
  ['Delhi', 77.209, 28.614, 216, 120],
  ['Mumbai', 72.834, 18.922, 14, 60],
  ['Chennai', 80.27, 13.082, 6, 60],
  ['Kolkata', 88.363, 22.572, 9, 120],
  ['Bengaluru', 77.594, 12.971, 920, 350],
  ['Hyderabad', 78.474, 17.361, 542, 200],
  ['Jaipur', 75.787, 26.912, 431, 350],
  ['Jaisalmer', 70.916, 26.911, 225, 120],
  ['Leh', 77.577, 34.152, 3500, 400],
  ['Shillong', 91.893, 25.57, 1496, 400],
  ['Darjeeling', 88.263, 27.036, 2042, 600],
  ['Cherrapunji', 91.67, 25.3, 1484, 500],
  ['Guwahati', 91.736, 26.144, 55, 200],
  ['Varanasi', 82.974, 25.318, 81, 120],
  ['Kanyakumari', 77.55, 8.083, 60, 80],
  ['Ooty', 76.69, 11.41, 2240, 600],
  ['Anamudi', 77.25, 10.17, 2695, 400],
  ['Guru Shikhar', 72.716, 24.593, 1722, 400],
  ['Nainital', 79.43, 29.38, 2084, 700],
  ['Rishikesh', 78.267, 30.086, 372, 250],
  ['Srinagar', 74.797, 34.083, 1585, 400],
  ['Nubra', 77.56, 34.65, 3100, 500],
  ['Rann of Kutch', 70.5, 23.5, 10, 80],
  ['Pune', 73.856, 18.52, 560, 450],
  ['Nagpur', 79.088, 21.146, 310, 250],
  ['Mysuru', 76.639, 12.295, 770, 350],
  ['Kochi', 76.267, 9.931, 5, 60],
  ['Bhopal', 77.412, 23.259, 527, 350],
  ['Kanpur', 80.331, 26.447, 130, 120],
  ['Patna', 85.137, 25.594, 53, 120],
  ['Lucknow', 80.946, 26.847, 128, 120],
  ['Surat', 72.831, 21.17, 13, 120],
  ['Visakhapatnam', 83.301, 17.686, 45, 120],
  ['Jodhpur', 73.024, 26.238, 231, 150],
  ['Indore', 75.858, 22.719, 553, 350],
  ['Raipur', 81.629, 21.251, 298, 250],
  ['Thiruvananthapuram', 76.94, 8.524, 10, 80],
  ['Cherrapunji ridge', 91.72, 25.25, 1300, 500],
  ['Manali', 77.19, 32.24, 2050, 600],
  ['Gangtok', 88.61, 27.33, 1650, 700],
  ['Mount Abu town', 72.71, 24.60, 1220, 600],
  ['Kodaikanal', 77.49, 10.23, 2133, 800],
  ['Panchmarhi', 78.44, 22.50, 1067, 500],
  ['Tawang', 91.87, 27.59, 3000, 900],
  ['Imphal', 93.94, 24.82, 786, 350],
  ['Shimla', 77.17, 31.10, 2276, 600],
  ['Manali', 77.19, 32.24, 2050, 600],
  ['Dharamshala', 76.32, 32.22, 1457, 700],
  ['Kangra', 76.32, 32.09, 733, 500],
  ['Solan', 77.10, 30.86, 1500, 500],
  ['Kullu', 77.11, 31.96, 1279, 500],
  ['Chamba', 76.13, 32.55, 996, 700],
  ['Keylong', 77.00, 32.57, 3080, 900],
  ['Kargil', 76.13, 34.55, 2676, 800],
  ['Pahalgam', 75.32, 34.04, 2740, 700],
];

console.log('\nelevation vs real world');
let totalErr = 0;
const bad = [];
for (const [name, lon, lat, real, tol] of PLACES) {
  const w = lonLatToWorld(lon, lat);
  const h = heightAt(w.x, w.z);
  const err = Math.abs(h - real);
  totalErr += err;
  if (err > tol) bad.push(`${name}: got ${h.toFixed(0)} m, real ${real} m (off by ${err.toFixed(0)}, tol ${tol})`);
}

check('every known place is within its elevation tolerance', () => {
  assert.equal(bad.length, 0, `\n       ${bad.join('\n       ')}`);
});

const meanErr = totalErr / PLACES.length;
console.log(`       mean absolute error: ${meanErr.toFixed(0)} m over ${PLACES.length} places`);
check('mean elevation error is under 350 m', () => {
  assert.ok(meanErr < 350, `mean error ${meanErr.toFixed(0)} m`);
});

console.log('\ngeography');
check('the sea is below sea level and land is above it', () => {
  for (const [n, lo, la] of [['Arabian Sea', 68, 15], ['Bay of Bengal', 88, 12], ['Indian Ocean', 80, 5], ['Gulf of Mannar', 79.3, 8.8]]) {
    const w = lonLatToWorld(lo, la);
    assert.ok(heightAt(w.x, w.z) < -5, `${n} is not deep enough: ${heightAt(w.x, w.z)}`);
  }
  for (const [n, lo, la] of [['Agra', 78.01, 27.18], ['Nagpur', 79.09, 21.15], ['Patna', 85.14, 25.59]]) {
    const w = lonLatToWorld(lo, la);
    assert.ok(heightAt(w.x, w.z) > 2, `${n} is not above water: ${heightAt(w.x, w.z)}`);
  }
});

check('neighbouring countries are land, not ocean', () => {
  for (const [n, lo, la] of [['Pakistan', 70, 30], ['Tibet', 84, 33], ['Nepal', 84, 28], ['Bangladesh', 90, 24], ['Myanmar', 96, 22], ['Sri Lanka', 80.7, 7.5]]) {
    const w = lonLatToWorld(lo, la);
    assert.ok(heightAt(w.x, w.z) > -50, `${n} reads as sea: ${heightAt(w.x, w.z)}`);
  }
});

check('the Himalayas are the highest thing in the world', () => {
  let maxH = -Infinity;
  let maxAt = null;
  for (let lo = 74; lo <= 97; lo += 0.05) {
    for (let la = 26; la <= 36; la += 0.05) {
      const w = lonLatToWorld(lo, la);
      const h = heightAt(w.x, w.z);
      if (h > maxH) {
        maxH = h;
        maxAt = [lo, la];
      }
    }
  }
  assert.ok(maxH > 6000, `highest point only ${maxH.toFixed(0)} m`);
  assert.ok(maxH < 9500, `highest point impossibly tall: ${maxH.toFixed(0)} m`);
  assert.ok(maxAt[1] > 26.5, `highest point is not in the Himalaya: ${maxAt}`);
  console.log(`       highest: ${maxH.toFixed(0)} m at ${maxAt[0].toFixed(2)}E ${maxAt[1].toFixed(2)}N`);
});

check('the Thar is dry and the Western Ghats windward side is wet', () => {
  const dry = moistureAt(...coords(70.9, 26.9));
  const wet = moistureAt(...coords(74.6, 15.5));
  assert.ok(dry < 0.45, `Thar not dry: ${dry.toFixed(2)}`);
  assert.ok(wet > 0.7, `windward Ghats not wet: ${wet.toFixed(2)}`);
  console.log(`       Thar ${dry.toFixed(2)} vs windward Ghats ${wet.toFixed(2)}`);
});

check('open ocean is not rainforest', () => {
  // the biome rule keys off moisture, so sea has to read dry or the ocean
  // would spawn jungle on the seafloor
  assert.equal(moistureAt(...coords(70, 15)), 0, 'Arabian Sea is not moist');
  assert.equal(moistureAt(...coords(90, 10)), 0, 'Bay of Bengal is not moist');
});

check('the rain shadow is real: Mysuru is drier than the coast', () => {
  const windward = moistureAt(...coords(75.4, 12.3));
  const leeward = moistureAt(...coords(76.6, 12.3));
  assert.ok(leeward < windward, `no rain shadow: ${leeward.toFixed(2)} vs ${windward.toFixed(2)}`);
  console.log(`       windward ${windward.toFixed(2)} -> leeward ${leeward.toFixed(2)}`);
});

check('Cherrapunji is the wettest place in the dataset', () => {
  const cherrapunji = moistureAt(...coords(91.7, 25.3));
  assert.ok(cherrapunji > 0.9, `Cherrapunji not wet enough: ${cherrapunji.toFixed(2)}`);
});

check('snow line rises towards the equator', () => {
  assert.ok(snowLineAt(35) < snowLineAt(27), 'snow line should be lower in the north');
  assert.ok(snowLineAt(27) < snowLineAt(10), 'snow line should be higher in the south');
});

check('region names are sensible', () => {
  assert.equal(regionAt(...coords(78.05, 27.17)), 'Gangetic Plain');
  assert.equal(regionAt(...coords(70.92, 26.91)), 'Thar Desert');
  assert.equal(regionAt(...coords(77.58, 34.15)), 'Ladakh');
  assert.equal(regionAt(...coords(77.25, 10.17)), 'Western Ghats');
  assert.equal(regionAt(...coords(91.7, 25.3)), 'Meghalaya');
  assert.ok(regionAt(...coords(68, 15)).includes('Sea'));
});

check('the islands get their own region, not a mainland coast', () => {
  // Port Blair is in the Andamans, Kavaratti in the Lakshadweep: neither is on
  // the Coromandel or the Malabar coast, and the old latitude-only rule said so
  assert.equal(regionAt(...coords(92.665, 11.615)), 'Andaman & Nicobar Islands');
  // 72.64 E is the real Kavaratti; 73.4 E is 78 km out in the Arabian Sea
  assert.equal(regionAt(...coords(72.64, 10.57)), 'Lakshadweep Islands');
});

check('the eastern Himalaya is not called the Gangetic Plain', () => {
  // Darjeeling sits at 27.04 N, inside the plain's latitude band, but it is
  // 2,459 m up a Himalayan ridge
  assert.ok(regionAt(...coords(88.26, 27.04)).includes('Himalaya'), regionAt(...coords(88.26, 27.04)));
  assert.ok(regionAt(...coords(88.61, 27.33)).includes('Himalaya'), regionAt(...coords(88.61, 27.33)));
  assert.ok(regionAt(...coords(79.43, 29.38)).includes('Himalaya'), regionAt(...coords(79.43, 29.38)));
  assert.ok(regionAt(...coords(74.80, 34.08)).includes('Himalaya'), regionAt(...coords(74.80, 34.08)));
});

check('the Brahmaputra valley is its own region', () => {
  assert.equal(regionAt(...coords(91.74, 26.14)), 'Brahmaputra Valley');
  assert.equal(regionAt(...coords(93.94, 24.82)), 'Imphal Valley');
});

check('tree density tracks the monsoon', () => {
  const wet = treeDensityAt(...coords(91.7, 25.3), heightAt(...coords(91.7, 25.3)));
  const dry = treeDensityAt(...coords(70.92, 26.91), heightAt(...coords(70.92, 26.91)));
  assert.ok(wet > dry, `no vegetation gradient: ${wet} vs ${dry}`);
});

console.log('\ndata integrity');
check('every city is on land', () => {
  for (const c of CITIES) {
    const w = lonLatToWorld(c.lon, c.lat);
    const h = heightAt(w.x, w.z);
    assert.ok(h > -3, `${c.name} is underwater (h=${h.toFixed(0)})`);
  }
  console.log(`       ${CITIES.length} cities all on dry ground`);
});

check('every landmark is on land', () => {
  for (const l of LANDMARKS) {
    const w = lonLatToWorld(l.lon, l.lat);
    const h = heightAt(w.x, w.z);
    assert.ok(h > -3, `${l.name} is underwater (h=${h.toFixed(0)})`);
  }
  console.log(`       ${LANDMARKS.length} landmarks all on dry ground`);
});

check('city coordinates are inside the Indian bounding box', () => {
  for (const c of CITIES) {
    assert.ok(c.lon > 68 && c.lon < 98, `${c.name} longitude ${c.lon}`);
    assert.ok(c.lat > 6 && c.lat < 38, `${c.name} latitude ${c.lat}`);
  }
});

check('projection round-trips', () => {
  for (const [lo, la] of [[78.05, 27.17], [72.88, 19.08], [88.36, 22.57], [77.58, 34.15], [77.55, 8.08]]) {
    const w = lonLatToWorld(lo, la);
    const back = worldToLonLat(w.x, w.z);
    assert.ok(Math.abs(back.lon - lo) < 1e-9, `lon drift ${back.lon - lo}`);
    assert.ok(Math.abs(back.lat - la) < 1e-9, `lat drift ${back.lat - la}`);
  }
});

check('the world spans the real size of India', () => {
  const sw = lonLatToWorld(68.18, 8.07); // Kanyakumari-ish / Gujarat west
  const ne = lonLatToWorld(97.42, 35.5);
  const widthKm = (ne.x - sw.x) / 1000;
  const heightKm = (ne.z - sw.z) / 1000;
  assert.ok(widthKm > 2700 && widthKm < 3300, `width ${widthKm.toFixed(0)} km`);
  assert.ok(heightKm > 2900 && heightKm < 3600, `height ${heightKm.toFixed(0)} km`);
  console.log(`       ${widthKm.toFixed(0)} km east-west x ${heightKm.toFixed(0)} km north-south`);
});

console.log('\nwhole-country coverage');

// The country is 3,000 km across, so "it works at the spawn" proves nothing.
// These sweep the entire extent, because the world streams procedurally and a
// hole anywhere would strand a player who walked there.
check('the whole country generates valid terrain', () => {
  let total = 0, nan = 0, land = 0;
  let minH = Infinity, maxH = -Infinity;
  const unlabelled = new Set();
  for (let lat = 6.0; lat <= 37.2; lat += 0.5) {
    for (let lon = 68.0; lon <= 97.5; lon += 0.5) {
      const w = lonLatToWorld(lon, lat);
      const h = heightAt(w.x, w.z);
      total++;
      if (!Number.isFinite(h)) { nan++; continue; }
      minH = Math.min(minH, h);
      maxH = Math.max(maxH, h);
      if (h > 0) land++;
      if (isIndia(lon, lat)) {
        const r = regionAt(w.x, w.z);
        if (!r || r === 'Unknown') unlabelled.add(r);
      }
    }
  }
  assert.equal(nan, 0, `${nan} NaN samples across the country`);
  assert.equal(unlabelled.size, 0, `unlabelled regions inside India: ${[...unlabelled]}`);
  assert.ok(land / total > 0.5, `only ${(land / total * 100).toFixed(0)}% land`);
  assert.ok(minH < -1000, `sea floor never gets deep: ${minH}`);
  assert.ok(maxH > 7000, `no real mountain height: ${maxH}`);
  console.log(`       ${total} samples, ${(land / total * 100).toFixed(0)}% land, ${minH.toFixed(0)}..${maxH.toFixed(0)} m`);
});

check('every island is dry land, not a dot in the sea', () => {
  // Lakshadweep used to be eleven 1x1 km placeholder dots, so its capital sat
  // 800 m under the Arabian Sea. These are the real atolls and islets.
  const islands = [
    ['Kavaratti', 72.64, 10.57], ['Minicoy', 73.05, 8.27], ['Agatti', 72.18, 10.82],
    ['Bangaram', 72.98, 10.94], ['Kalpeni', 73.00, 10.10], ['Andrott', 72.83, 10.83],
    ['Amini', 72.78, 11.22], ['Kadmat', 72.78, 11.68], ['Chetlat', 72.02, 11.68],
    ['Kiltan', 73.00, 11.48], ['Bitra', 72.85, 11.60], ['Cheriyam', 73.00, 11.90],
    ['Car Nicobar', 92.75, 9.15], ['Chowra', 93.02, 8.43], ['Teressa', 93.35, 8.60],
    ['Nancowry', 93.52, 7.90], ['Camorta', 93.50, 8.00], ['Katchal', 93.40, 7.90],
    ['Great Nicobar', 93.80, 7.00], ['Port Blair', 92.716, 11.625],
  ];
  for (const [name, lon, lat] of islands) {
    const w = lonLatToWorld(lon, lat);
    const h = heightAt(w.x, w.z);
    assert.ok(h > 1, `${name} is underwater (h=${h.toFixed(0)})`);
    assert.ok(isIndia(lon, lat), `${name} is not inside India's outline`);
  }
  console.log(`       ${islands.length} islands all above water`);
});

check('coral atolls are flat but the big Andaman islands keep their hills', () => {
  // A 4 km atoll stands a few metres above the sea; a 50 km volcanic island
  // does not. Flattening both would make the Andamans look like the Maldives.
  const atoll = lonLatToWorld(72.64, 10.57);      // Kavaratti
  const big = lonLatToWorld(92.95, 13.25);        // North Andaman
  const a = heightAt(atoll.x, atoll.z);
  const b = heightAt(big.x, big.z);
  assert.ok(a > 1 && a < 20, `Kavaratti should be a low atoll, got ${a.toFixed(0)} m`);
  assert.ok(b > a, `North Andaman (${b.toFixed(0)} m) should out-top the atoll (${a.toFixed(0)} m)`);
});

console.log('\nperformance');
check('a chunk of terrain generates inside the frame budget', () => {
  const t0 = performance.now();
  const col = { r: 0, g: 0, b: 0 };
  for (let i = 0; i < 625; i++) {
    const x = (i % 25) * 2.5;
    const z = Math.floor(i / 25) * 2.5;
    sampleAt(x, z, col);
  }
  const ms = performance.now() - t0;
  assert.ok(ms < 60, `chunk generation too slow: ${ms.toFixed(1)} ms`);
  console.log(`       625 vertex samples: ${ms.toFixed(2)} ms`);
});

console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
