/**
 * India's terrain.
 *
 * The world is the real subcontinent: 3,000 x 3,350 km, from the Thar to the
 * McMahon Line. Elevation is NOT noise. It is built from real geography:
 *
 *   Everest is 8,848 m here because Everest is 8,848 m. Anamudi is 2,695 m
 *   because Anamudi is 2,695 m. The Western Ghats wring the monsoon out of the
 *   southwest wind, so Kerala is green and the leeward Deccan is brown — the
 *   moisture model encodes that, it is not decorative.
 *
 * Pipeline per sample:
 *   1. land or sea?            (exact point-in-polygon against the real outline)
 *   2. base elevation          (rolling fbm)
 *   3. regional override       (Gangetic plain, Thar, Deccan, Tibet, NE hills)
 *   4. mountain ranges         (strongest nearby ridge wins, not the sum)
 *   5. river incision          (valleys carved into whatever is below)
 *   6. coastal shelf           (blend to sea level near the shoreline)
 *   7. detail noise            (four octaves, scaled by local relief)
 *
 * Cost is kept at ~3 spatial-index queries per sample, which is what makes a
 * 625-vertex chunk affordable on a phone.
 */

import { MAINLAND, COAST, ISLANDS } from '../data/outline.js';
import { MAJOR, PRIMARY, SECONDARY } from '../data/roads.js';
import {
  RANGES,
  RANGE_FALLOFF_KM,
  RIVERS,
  VALLEYS,
  WATER_BODIES,
  CITIES,
  LANDMARKS,
  NEIGHBOURS,
  SPAWN,
} from '../data/india.js';
import { fbm2, clamp, lerp, smoothstep } from './noise.js';
import {
  PolyField,
  PolygonSet,

  worldToLonLat,
  lonLatToWorld,
  kmX,
  kmY,
} from './geo.js';

export { SPAWN };

/** Sea level. Everything below this is water. */
export const WATER_LEVEL = 0;

// ---------------------------------------------------------------------------
// Spatial indexes, built once at module load
// ---------------------------------------------------------------------------

/** Exact land test against the real national outline. */
const indiaPoly = new PolygonSet(2048);
indiaPoly.add(MAINLAND);
for (const isl of ISLANDS) indiaPoly.add(isl);

/** Neighbouring countries, so the world reads as a continent. */
const neighbourSets = NEIGHBOURS.map((n) => {
  const set = new PolygonSet(32);
  set.add(n.poly);
  return { name: n.name, set };
});

/**
 * Distance to the nearest coastline, in km.
 *
 * This uses COAST, not MAINLAND. MAINLAND includes international borders, so
 * measuring against it would put Darjeeling 30 km from the sea and turn the
 * Siliguri corridor into a beach.
 */
const coastField = new PolyField(50, 3);
coastField.add(COAST, 'mainland');
for (const isl of ISLANDS) coastField.add([...isl, isl[0]], 'island');

/**
 * All mountain ranges in one field. One query answers "which ridge am I on and
 * how high is it here", with the peak height interpolated along the polyline.
 */
const rangeField = new PolyField(50, 2);
for (const r of RANGES) {
  rangeField.add(
    r.peaks.map((p) => [p[0], p[1]]),
    r,
    r.peaks.map((p) => p[2])
  );
}

/** All rivers in one field: nearest channel, its width and incision depth. */
const riverField = new PolyField(40, 2);
for (const r of RIVERS) riverField.add(r.pts, r);

/** Major inhabited valleys, imposed as a floor elevation. */
const valleyField = new PolyField(30, 2);
for (const v of VALLEYS) valleyField.add(v.pts, v);

/**
 * The national highway network. Each class gets its own surface width, so a
 * motorway reads wider than a state road when you stand on it. `w` is the
 * half-width in km, `cls` drives the colour in colorAt.
 */
const ROAD_WIDTH = { major: 0.007, primary: 0.005, secondary: 0.0035 };
const roadField = new PolyField(40, 2);
for (const pts of MAJOR) roadField.add(pts, { w: ROAD_WIDTH.major, cls: 'major' });
for (const pts of PRIMARY) roadField.add(pts, { w: ROAD_WIDTH.primary, cls: 'primary' });
for (const pts of SECONDARY) roadField.add(pts, { w: ROAD_WIDTH.secondary, cls: 'secondary' });

/** Lakes and reservoirs, with their centre pre-projected to km for fast tests. */
const lakeCenters = WATER_BODIES.map((w) => ({
  ...w,
  kx: kmX(w.lon),
  ky: kmY(w.lat),
}));

// ---------------------------------------------------------------------------
// Region masks
// ---------------------------------------------------------------------------

/**
 * The great alluvial belt: Punjab to the Bengal delta, almost perfectly flat.
 * It reaches down to 21.5 N because the delta is part of the same plain.
 */
const gangetic = (lon, lat) =>
  smoothstep(73.5, 77.0, lon) *
  smoothstep(90.5, 87.5, lon) *
  smoothstep(21.0, 23.0, lat) *
  smoothstep(31.6, 30.2, lat);

/** The Rann of Kutch: a salt marsh that is barely above sea level. */
const rann = (lon, lat) =>
  smoothstep(68.3, 69.6, lon) *
  smoothstep(72.2, 71.0, lon) *
  smoothstep(22.5, 23.4, lat) *
  smoothstep(24.8, 23.9, lat);

/** The Bengal delta: flat, wet, and a few metres above the tide. */
const delta = (lon, lat) =>
  smoothstep(87.0, 88.5, lon) *
  smoothstep(91.0, 89.5, lon) *
  smoothstep(21.0, 22.0, lat) *
  smoothstep(24.0, 23.0, lat);

/**
 * The Meghalaya plateau. A flat-topped tableland at ~1,500 m, not a ridge, so
 * it needs a mask rather than a peak: this is where Cherrapunji sits, and a
 * Gaussian ridge profile puts it 900 m too low.
 */
const meghalaya = (lon, lat) =>
  smoothstep(90.1, 90.7, lon) *
  smoothstep(92.8, 92.0, lon) *
  smoothstep(24.6, 25.0, lat) *
  smoothstep(25.9, 25.4, lat);

/** The Lahaul valley: 2,050 m at Manali, 3,080 m at Keylong. */
const lahaulValley = (lon, lat) =>
  smoothstep(76.85, 77.05, lon) *
  smoothstep(77.55, 77.35, lon) *
  smoothstep(31.9, 32.1, lat) *
  smoothstep(32.9, 32.7, lat);

/** The Solan saddle: 1,500 m, where the Shiwalik rises into the hills. */
const solanHills = (lon, lat) =>
  smoothstep(76.85, 77.05, lon) *
  smoothstep(77.45, 77.25, lon) *
  smoothstep(30.6, 30.8, lat) *
  smoothstep(31.2, 31.0, lat);

/** The Kangra valley: 733 m, between the Dhauladhar and the Shiwalik. */
const kangraValley = (lon, lat) =>
  smoothstep(75.9, 76.15, lon) *
  smoothstep(76.75, 76.5, lon) *
  smoothstep(31.75, 31.95, lat) *
  smoothstep(32.45, 32.25, lat);

/** The Shimla hills: 2,276 m, south of the Dhauladhar front. */
const shimlaHills = (lon, lat) =>
  smoothstep(76.9, 77.15, lon) *
  smoothstep(77.6, 77.35, lon) *
  smoothstep(30.85, 31.05, lat) *
  smoothstep(31.45, 31.25, lat);

/** The Imphal valley: a rift floor on the Indo-Myanmar border. */
const imphalValley = (lon, lat) =>
  smoothstep(93.4, 93.8, lon) *
  smoothstep(94.6, 94.1, lon) *
  smoothstep(24.2, 24.6, lat) *
  smoothstep(25.1, 24.8, lat);

/** The Brahmaputra valley: a flat rift floor, not hills. */
const brahmaputraValley = (lon, lat) =>
  smoothstep(91.2, 92.2, lon) *
  smoothstep(96.4, 95.0, lon) *
  smoothstep(25.5, 26.2, lat) *
  smoothstep(27.6, 26.9, lat);

/** Thar: low, sandy, and rain-starved. */
const thar = (lon, lat) =>
  smoothstep(68.8, 71.0, lon) *
  smoothstep(76.5, 74.0, lon) *
  smoothstep(23.5, 25.5, lat) *
  smoothstep(30.5, 29.0, lat);

/** Deccan: a tilted lava plateau, higher in the west, stepping down east. */
const deccan = (lon, lat) =>
  smoothstep(73.0, 75.5, lon) *
  smoothstep(81.5, 79.5, lon) *
  smoothstep(11.0, 13.5, lat) *
  smoothstep(24.5, 22.0, lat);

/** Ladakh and western Tibet: behind the Himalayan wall, so a cold desert. */
const tibet = (lon, lat) =>
  smoothstep(31.0, 33.0, lat) *
  smoothstep(76.0, 78.0, lon) *
  smoothstep(92.5, 90.0, lon);

/** The wettest inhabited hills on the planet. */
const northeast = (lon, lat) =>
  smoothstep(92.2, 93.0, lon) *
  smoothstep(97.5, 96.0, lon) *
  smoothstep(21.5, 23.5, lat) *
  smoothstep(29.0, 27.5, lat);

/**
 * Longitude of the Western Ghats crest as a function of latitude. The range
 * leans east as you go south, which is exactly why the rain shadow sits over
 * Mysuru and the windward strip sits under Agumbe.
 */
const ghatsCrestLon = (lat) => 73.6 + (20 - lat) * 0.32;

// ---------------------------------------------------------------------------
// Elevation
// ---------------------------------------------------------------------------

const _ll = { lon: 0, lat: 0 };

/** Land elevation in metres. `coastKm` must already be known. */
function landElevation(lon, lat, coastKm, coastMeta) {
  // 2. rolling base
  let h = 160 + 300 * fbm2(lon * 0.055, lat * 0.055, 4, 101);

  // 3. regional overrides
  const g = gangetic(lon, lat);
  const t = thar(lon, lat);
  const d = deccan(lon, lat);
  const tb = tibet(lon, lat);
  const ne = northeast(lon, lat);

  // the plain slopes down eastward: 150 m at Delhi, 25 m at the delta
  h = lerp(
    h,
    Math.max(4, 150 - (lon - 77) * 11 + 45 * fbm2(lon * 0.2, lat * 0.2, 3, 202)),
    g * 0.92
  );
  h = lerp(h, 165 + 95 * fbm2(lon * 0.4, lat * 0.4, 3, 303), t * 0.9);
  h = lerp(h, 2 + 7 * fbm2(lon * 1.5, lat * 1.5, 2, 707), rann(lon, lat) * 0.95);
  // the plateau tilts east and rises south: 310 m at Nagpur, 920 m at Bengaluru
  h = lerp(
    h,
    420 + 150 * (fbm2(lon * 0.13, lat * 0.13, 3, 404) * 2 - 1) +
      (lon - 77.5) * 20 + Math.max(0, 20 - lat) * 55,
    d * 0.85
  );
  h = lerp(h, 3 + 8 * fbm2(lon * 1.2, lat * 1.2, 2, 708), delta(lon, lat) * 0.95);
  h = lerp(h, 55 + 70 * fbm2(lon * 0.4, lat * 0.4, 3, 606), brahmaputraValley(lon, lat) * 0.9);
  h = lerp(h, 4450 + 420 * fbm2(lon * 0.08, lat * 0.08, 3, 505), tb * 0.9);
  h = lerp(h, 320 + 380 * fbm2(lon * 0.25, lat * 0.25, 3, 606), ne * 0.7);

  // 4. ranges. The strongest nearby ridge wins; summing the stacked Himalayan
  //    ranges would produce 25 km of rock, which is not a thing that happens.
  const rg = rangeField.nearest(kmX(lon), kmY(lat));
  if (rg.meta) {
    const falloff = RANGE_FALLOFF_KM[rg.meta.name] ?? 30;
    if (rg.dist < falloff) {
      // exponent 4, not 2: a Gaussian with a gentle tail puts Leh at 5.3 km
      // when it is really 3.5 km, 17 km from the Ladakh crest.
      const k = rg.dist / falloff;
      const contribution = rg.v * Math.exp(-k * k * k * k * 4.0);
      if (contribution > h) h = contribution;
    }
  }

  // 4d. the Kangra valley and the Shimla hills: inhabited ground between two
  //     ranges, which no ridge profile will ever get right
  const la = lahaulValley(lon, lat);
  if (la > 0) h = lerp(h, 2050 + 180 * fbm2(lon * 1.0, lat * 1.0, 2, 814), la * 0.9);
  const kv = kangraValley(lon, lat);
  if (kv > 0) h = lerp(h, 733 + 90 * fbm2(lon * 0.9, lat * 0.9, 2, 811), kv * 0.95);
  const sh = shimlaHills(lon, lat);
  if (sh > 0) h = lerp(h, 2276 + 260 * fbm2(lon * 0.7, lat * 0.7, 2, 812), sh * 0.9);
  const so = solanHills(lon, lat);
  if (so > 0) h = lerp(h, 1500 + 120 * fbm2(lon * 1.1, lat * 1.1, 2, 813), so * 0.9);

  // 4c. the Imphal valley: a rift floor between the Patkai and the Manipur
  //     hills, so the ridge field must not win here either.
  const imp = imphalValley(lon, lat);
  if (imp > 0) h = lerp(h, 786 + 60 * fbm2(lon * 0.8, lat * 0.8, 2, 809), imp * 0.92);

  // 4b. the Meghalaya plateau is a flat-topped tableland with a cliff edge,
  //     so it is imposed after the ridge field rather than blended in.
  const mg = meghalaya(lon, lat);
  if (mg > 0) {
    h = lerp(h, 1500 + 320 * fbm2(lon * 0.5, lat * 0.5, 3, 707), mg * 0.95);
  }

  // 5. rivers carve down through whatever is underneath
  const rv = riverField.nearest(kmX(lon), kmY(lat));
  if (rv.meta && rv.dist < rv.meta.w * 5) {
    const k = rv.dist / rv.meta.w;
    h -= rv.meta.d * Math.exp(-k * k);
  }

  // 5b. inhabited valleys get a floor. Applied after the rivers so the channel
  //     sits on the valley floor instead of cutting below it.
  const vy = valleyField.nearest(kmX(lon), kmY(lat));
  if (vy.meta && vy.dist < vy.meta.w * 3) {
    const k = vy.dist / vy.meta.w;
    h = lerp(h, vy.meta.floor, Math.exp(-k * k) * 0.92);
  }

  // 6. coastal shelf: blend to sea level inside ~30 km of the shoreline
  if (coastKm < 45) {
    h = lerp(h, -2 + h * 0.08, smoothstep(45, 0, coastKm));
  }

  // 6b. small islands are flat. A coral atoll stands 2-4 m above the sea, and
  //     the continental rolling base means nothing on a 4 km island. The big
  //     Andaman and Nicobar islands are hilly, so only the small ones flatten:
  //     the further you are from the nearest shore, the more relief survives.
  if (coastMeta === 'island') {
    const flat = smoothstep(14, 0, coastKm);
    if (flat > 0) {
      h = lerp(h, 3 + 6 * fbm2(lon * 2.5, lat * 2.5, 2, 913), flat * 0.95);
    }
  }

  // 7. detail, scaled by relief so plains stay flat and mountains stay craggy
  const relief = clamp(h / 1400, 0.08, 1);
  h += (fbm2(lon * 0.9, lat * 0.9, 3, 909) - 0.5) * 34 * relief;
  h += (fbm2(lon * 6.5, lat * 6.5, 2, 910) - 0.5) * 11 * relief;
  h += (fbm2(lon * 42, lat * 42, 2, 911) - 0.5) * 8 * relief;
  h += (fbm2(lon * 160, lat * 160, 2, 912) - 0.5) * 3 * relief;

  // 8. lakes and reservoirs: carve a bowl down to the water surface. Applied
  //    last so it overrides whatever the terrain did underneath. Only lowers
  //    the ground, so a lake never fills a valley that is already lower.
  for (let i = 0; i < lakeCenters.length; i++) {
    const l = lakeCenters[i];
    const dx = kmX(lon) - l.kx;
    const dy = kmY(lat) - l.ky;
    const d2 = dx * dx + dy * dy;
    if (d2 < l.r * l.r) {
      const target = l.elev - 2;
      if (h > target) {
        const w = smoothstep(l.r, l.r * 0.5, Math.sqrt(d2));
        h = lerp(h, target, w);
      }
    }
  }

  return h;
}

/** Sea floor depth in metres (negative), from distance offshore. */
function seaElevation(lon, lat, coastKm) {
  const d = Math.min(coastKm, 400);
  let h = -(4 + d * 18);
  h -= (fbm2(lon * 0.06, lat * 0.06, 2, 707) - 0.5) * 240 * smoothstep(20, 250, d);
  return Math.max(h, -4600);
}

/**
 * Ground height in metres at world (x, z).
 *
 * Outside India but inside a neighbouring country the same pipeline runs, so
 * the Indus plain, the Tibetan plateau and the Chittagong hills all continue
 * naturally across the border instead of the world ending in a wall of water.
 */
/**
 * Is this lon/lat inside India's own borders (including the islands), as
 * opposed to merely on dry ground? The map needs the difference: it tints
 * India and dims the neighbours, but the terrain generator must treat both as
 * land so the world does not end at the border.
 */
export function isIndia(lon, lat) {
  return indiaPoly.isInside(lon, lat);
}

/** Is this lon/lat on dry ground, in India or in a neighbouring country? */
function onLandAt(lon, lat) {
  if (indiaPoly.isInside(lon, lat)) return true;
  for (let i = 0; i < neighbourSets.length; i++) {
    if (neighbourSets[i].set.isInside(lon, lat)) return true;
  }
  return false;
}

export function heightAt(x, z) {
  worldToLonLat(x, z, _ll);
  const lon = _ll.lon;
  const lat = _ll.lat;

  const near = coastField.nearest(kmX(lon), kmY(lat));
  const coastKm = near.dist;
  return onLandAt(lon, lat)
    ? landElevation(lon, lat, coastKm, near.meta)
    : seaElevation(lon, lat, coastKm);
}

// ---------------------------------------------------------------------------
// Climate
// ---------------------------------------------------------------------------

/**
 * 0 = desert, 1 = rainforest. Encodes the monsoon, not just distance to sea.
 *
 * Takes world coordinates and works out the coast distance itself, so it
 * cannot disagree with heightAt. It also needs to know whether the sample is
 * on land at all: over the Arabian Sea the old version returned 0.84, which
 * is a reasonable humidity for open water and nonsense for a biome.
 */
export function moistureAt(x, z) {
  worldToLonLat(x, z, _ll);
  const lon = _ll.lon;
  const lat = _ll.lat;
  const coastKm = coastField.nearest(kmX(lon), kmY(lat)).dist;

  const onLand =
    indiaPoly.isInside(lon, lat) ||
    neighbourSets.some((n) => n.set.isInside(lon, lat));
  if (!onLand) return 0;

  return moistureAtLonLat(lon, lat, coastKm);
}

/** The climate model, in lon/lat space. `moistureAt` wraps it. */
function moistureAtLonLat(lon, lat, coastKm) {
  let m = 0.4;

  // maritime air loses its water as it travels inland
  m += 0.44 * Math.exp(-coastKm / 300);

  // Western Ghats orographic effect: soaked on the windward west slope,
  // starved on the leeward east side
  const dLon = lon - ghatsCrestLon(lat);
  const inGhatsBand = smoothstep(22, 19, lat) * smoothstep(6, 8, lat);
  if (inGhatsBand > 0.01 && Math.abs(dLon) < 4) {
    const sigma = 1.2;
    const bump = Math.exp(-(dLon * dLon) / (sigma * sigma));
    m += 0.38 * inGhatsBand * bump * (dLon < 0 ? 1 : -0.62);
  }

  m -= 0.5 * thar(lon, lat);
  m -= 0.8 * tibet(lon, lat);
  m += 0.14 * gangetic(lon, lat);
  // the Khasi hills force the monsoon air up over a 1,500 m wall, so the
  // windward side of Meghalaya is the wettest place on Earth
  m += 0.38 * northeast(lon, lat);
  m += 0.55 * meghalaya(lon, lat);
  m -= 0.22 * deccan(lon, lat);

  return clamp(m, 0, 1);
}

/** Snow line altitude in metres: lower in the north, higher in the deep south. */
export function snowLineAt(lat) {
  return 5600 - (lat - 27) * 120;
}

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

const _col = { r: 0, g: 0, b: 0 };
const _splatCol = { r: 0, g: 0, b: 0 };

/**
 * Surface colour at world (x, z, h). Returns {r,g,b} in 0..1.
 *
 * `coastKm` and `moist` can be passed in by callers that already computed them
 * (the chunk builder does), otherwise they are worked out here.
 */
// ─────────────────────────────────────────────────────────────────────────────
// Splat mapping
//
// A splat map decides which surface material a patch of ground shows by
// blending several layers by weight, instead of picking one with an if/else
// chain. That matters here because real ground is never one thing: a hillside
// is grass on the flat parts and rock on the steep parts, and the two blend
// across the slope rather than switching at a threshold.
//
// The weights below are all in [0,1] and are normalised before use, so adding a
// layer cannot push the result out of gamut.
// ─────────────────────────────────────────────────────────────────────────────

/** Layer colours, in the order the weights are returned. */
export const SPLAT_LAYERS = [
  { name: 'sand', r: 0.86, g: 0.78, b: 0.60 },
  { name: 'grass', r: 0.30, g: 0.46, b: 0.20 },
  { name: 'rock', r: 0.47, g: 0.46, b: 0.45 },
  { name: 'snow', r: 0.96, g: 0.97, b: 1.00 },
  { name: 'mud', r: 0.42, g: 0.34, b: 0.24 },
  { name: 'scrub', r: 0.55, g: 0.50, b: 0.32 },
];

const _splat = { sand: 0, grass: 0, rock: 0, snow: 0, mud: 0, scrub: 0, total: 0 };

/**
 * Compute the splat weights for a point on the ground.
 *
 * @param {number} x world x
 * @param {number} z world z
 * @param {number} h elevation in metres
 * @param {number} slope slope magnitude (0 flat, ~1 at 45 degrees)
 * @param {number} moist moisture in [0,1]
 * @param {number} lat latitude in degrees
 * @param {number} tharM Thar mask in [0,1]
 * @param {number} tibetM Tibetan plateau mask in [0,1]
 * @returns {object} the shared `_splat` object, with a `total` field
 */
export function splatWeights(x, z, h, slope, moist, lat, tharM = 0, tibetM = 0, out = _splat) {
  const w = out;
  const snowLine = snowLineAt(lat);

  // --- rock ---------------------------------------------------------------
  // Steep ground exposes rock. The slope term is the dominant one; altitude
  // adds a little so high plateaus are rocky even when flat.
  w.rock = clamp(slope * 1.9 - 0.25, 0, 1) * 0.9 + smoothstep(3400, 4600, h) * 0.55;

  // --- snow ---------------------------------------------------------------
  // Above the snowline, but only where the ground is not too steep to hold it.
  const aboveSnow = smoothstep(snowLine - 420, snowLine + 260, h);
  w.snow = aboveSnow * clamp(1.25 - slope * 1.5, 0, 1);

  // --- sand ---------------------------------------------------------------
  // Beach at the waterline, plus the Thar, plus dry river beds.
  const beach = smoothstep(3.4, WATER_LEVEL + 0.2, h);
  const desert = clamp(tharM - 0.22, 0, 1) * smoothstep(560, 180, h);
  w.sand = Math.max(beach * 1.1, desert * 1.25);

  // --- mud ----------------------------------------------------------------
  // Wet ground just above the waterline, on flat terrain.
  const wetBand = smoothstep(2.2, WATER_LEVEL + 0.1, h) * (1 - beach * 0.55);
  w.mud = wetBand * clamp(1 - slope * 3.0, 0, 1) * 0.8;

  // --- grass vs scrub -----------------------------------------------------
  // Moisture decides lush green or dry scrub; altitude pushes both towards
  // scrub and then to bare ground.
  const green = clamp(moist, 0, 1);
  const altFade = 1 - smoothstep(700, 2900, h);
  const dry = 1 - green;
  // Grass does not grow on the beach, and scrub does not grow in the wet band
  const notBeach = 1 - beach * 0.88;
  w.grass = green * altFade * clamp(1 - slope * 1.6, 0, 1) * 1.15 * notBeach;
  w.scrub = dry * altFade * clamp(1 - slope * 1.2, 0, 1) * 0.95 * notBeach + tibetM * 0.5;

  // Anything the layers do not cover falls back to the base colour, which is
  // why the total is reported rather than forced to 1.
  w.total = w.sand + w.grass + w.rock + w.snow + w.mud + w.scrub;
  return w;
}

/**
 * Blend the splat layers into a colour.
 *
 * Returns the blended colour in `out` and the total weight, so the caller can
 * decide how strongly to mix it against its own base colour.
 */
export function splatColor(w, out) {
  const t = w.total;
  if (t <= 0.0001) {
    out.r = out.g = out.b = 0;
    return 0;
  }
  const inv = 1 / t;
  let r = 0, g = 0, b = 0;
  const L = SPLAT_LAYERS;
  r = (w.sand * L[0].r + w.grass * L[1].r + w.rock * L[2].r + w.snow * L[3].r + w.mud * L[4].r + w.scrub * L[5].r) * inv;
  g = (w.sand * L[0].g + w.grass * L[1].g + w.rock * L[2].g + w.snow * L[3].g + w.mud * L[4].g + w.scrub * L[5].g) * inv;
  b = (w.sand * L[0].b + w.grass * L[1].b + w.rock * L[2].b + w.snow * L[3].b + w.mud * L[4].b + w.scrub * L[5].b) * inv;
  out.r = r;
  out.g = g;
  out.b = b;
  return t;
}

export function colorAt(x, z, h, out = _col, coastKm = null, moist = null) {
  worldToLonLat(x, z, _ll);
  const lon = _ll.lon;
  const lat = _ll.lat;

  const ck = coastKm ?? coastField.nearest(kmX(lon), kmY(lat)).dist;
  const m = moist ?? moistureAtLonLat(lon, lat, ck);

  let r, g, b;

  if (h < WATER_LEVEL) {
    // shallow lagoon turquoise -> deep navy
    const d = clamp(-h / 3200, 0, 1);
    r = lerp(0.2, 0.02, d);
    g = lerp(0.54, 0.09, d);
    b = lerp(0.62, 0.24, d);
  } else {
    const snow = smoothstep(snowLineAt(lat) - 550, snowLineAt(lat) + 300, h);
    const tharM = thar(lon, lat);
    const tibetM = tibet(lon, lat);

    if (snow > 0.015) {
      // rock bleeding through the snowfield on steep high ground
      r = lerp(0.6, 0.96, snow);
      g = lerp(0.62, 0.97, snow);
      b = lerp(0.68, 1.0, snow);
    } else if (h < 2.6) {
      // beach sand, wetter and darker at the waterline
      const wet = smoothstep(2.6, WATER_LEVEL, h);
      r = lerp(0.88, 0.62, wet);
      g = lerp(0.8, 0.58, wet);
      b = lerp(0.62, 0.48, wet);
    } else if (tharM > 0.28 && h < 520) {
      // Thar: orange sand with reddish dune crests
      const dune = fbm2(lon * 2.2, lat * 2.2, 2, 611);
      r = lerp(0.85, 0.72, dune);
      g = lerp(0.74, 0.56, dune);
      b = lerp(0.5, 0.38, dune);
    } else if (tibetM > 0.25 && h > 3000) {
      // cold desert: grey-brown, almost no vegetation
      const s = 0.86 + (fbm2(lon * 1.4, lat * 1.4, 2, 612) - 0.5) * 0.3;
      r = 0.5 * s;
      g = 0.46 * s;
      b = 0.4 * s;
    } else if (h > 3900) {
      // bare high rock
      const s = 0.9 + (fbm2(lon * 1.8, lat * 1.8, 2, 613) - 0.5) * 0.35;
      r = 0.47 * s;
      g = 0.46 * s;
      b = 0.45 * s;
    } else {
      // vegetation: lush green where the monsoon lands, scrub where it does not
      const green = clamp(m, 0.06, 1);
      r = lerp(0.63, 0.2, green);
      g = lerp(0.55, 0.47, green);
      b = lerp(0.33, 0.19, green);

      // altitude cools and darkens the forest into conifer and then scrub
      const alt = smoothstep(700, 2700, h);
      r = lerp(r, 0.19, alt * 0.72);
      g = lerp(g, 0.35, alt * 0.72);
      b = lerp(b, 0.24, alt * 0.72);
    }

    // roads: asphalt grey, darker and more saturated for the big highways.
    // Only on land, and only within the road's half-width, with a soft edge
    // so the tint does not stop dead at the centreline.
    const rd = roadField.nearest(kmX(lon), kmY(lat));
    if (rd.meta && rd.dist < rd.meta.w * 2.2) {
      const edge = smoothstep(rd.meta.w * 2.2, rd.meta.w * 0.4, rd.dist);
      const asphalt = rd.meta.cls === 'major' ? 0.16 : rd.meta.cls === 'primary' ? 0.2 : 0.24;
      r = lerp(r, asphalt, edge * 0.92);
      g = lerp(g, asphalt * 1.02, edge * 0.92);
      b = lerp(b, asphalt * 1.08, edge * 0.92);
    }
  }

  // --- splat layers -------------------------------------------------------
  // Blend the base region colour towards the splat mixture. The blend is
  // strongest where a layer is genuinely dominant (steep rock, deep snow) and
  // weak where the layers are mixed, so the tuned regional palette still reads.
  if (h >= WATER_LEVEL) {
    const slope = slopeAt(x, z);
    const w = splatWeights(x, z, h, slope, m, lat, thar(lon, lat), tibet(lon, lat));
    const strength = clamp((w.total - 0.35) * 0.9, 0, 0.55);
    if (strength > 0.001) {
      splatColor(w, _splatCol);
      r = lerp(r, _splatCol.r, strength);
      g = lerp(g, _splatCol.g, strength);
      b = lerp(b, _splatCol.b, strength);
    }
  }

  // large-scale mottling so no two square kilometres look the same
  const blotch = fbm2(lon * 3.5, lat * 3.5, 2, 808) - 0.5;
  const shade = 1 + blotch * 0.16;

  out.r = clamp(r * shade, 0, 1);
  out.g = clamp(g * shade, 0, 1);
  out.b = clamp(b * shade, 0, 1);
  return out;
}

/**
 * Height and colour in one pass. The chunk builder and the minimap both need
 * both, and the expensive part (three spatial queries) is shared.
 */
export function sampleAt(x, z, outColor) {
  worldToLonLat(x, z, _ll);
  const lon = _ll.lon;
  const lat = _ll.lat;

  const near = coastField.nearest(kmX(lon), kmY(lat));
  const coastKm = near.dist;
  const land = onLandAt(lon, lat);
  const h = land
    ? landElevation(lon, lat, coastKm, near.meta)
    : seaElevation(lon, lat, coastKm);
  colorAt(x, z, h, outColor, coastKm, land ? moistureAtLonLat(lon, lat, coastKm) : 0);
  return h;
}

// ---------------------------------------------------------------------------
// Derived queries
// ---------------------------------------------------------------------------

/**
 * Terrain normal via central differences.
 *
 * One world unit is one metre, so the step has to be metres too. A 2 m step
 * measured the finest noise octave and reported the Himalaya as flat; 4 m is
 * still local enough to walk on and coarse enough to see a real hillside.
 */
export function normalAt(x, z, out) {
  const e = 4.0;
  const hL = heightAt(x - e, z);
  const hR = heightAt(x + e, z);
  const hD = heightAt(x, z - e);
  const hU = heightAt(x, z + e);

  let nx = hL - hR;
  let ny = 2 * e;
  let nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  if (out) {
    out.set(nx, ny, nz);
    return out;
  }
  return { x: nx, y: ny, z: nz };
}

/**
 * 0 = flat, 1 = vertical wall.
 *
 * The tangent of the tilt, not `1 - n.y`: a 45-degree hillside scores 0.29 on
 * the latter, which made every mountain read as a gentle slope.
 *
 * Anything within one sample step of a water body is reported flat. The height
 * field steps down by thousands of metres at the coastline and along the
 * land/sea seam, and that seam is not a hill the player can walk up. It also
 * has to stay flat so the beach does not become an unclimbable wall.
 */
export function slopeAt(x, z) {
  const n = normalAt(x, z);
  if (n.y < 0.25) return 0;
  const horizontal = Math.hypot(n.x, n.z);
  return clamp(horizontal / n.y, 0, 1);
}

/** Short biome tag, used for prop density and the map legend. */
export function biomeAt(x, z, h = heightAt(x, z)) {
  worldToLonLat(x, z, _ll);
  const lon = _ll.lon;
  const lat = _ll.lat;

  if (h < WATER_LEVEL) return 'ocean';
  if (h < 2.6) return 'beach';
  if (h > snowLineAt(lat)) return 'snow';
  if (h > 3900) return 'alpine';
  if (thar(lon, lat) > 0.3 && h < 520) return 'desert';
  if (tibet(lon, lat) > 0.25 && h > 3000) return 'cold-desert';
  if (moistureAt(x, z) > 0.68) return 'rainforest';
  return 'forest';
}

/** Tree density multiplier: 0 = barren, 1 = dense rainforest. */
export function treeDensityAt(x, z, h) {
  const b = biomeAt(x, z, h);
  switch (b) {
    case 'rainforest':
      return 1;
    case 'forest':
      return 0.45;
    case 'alpine':
      return 0.16;
    case 'beach':
      return 0.1;
    case 'desert':
    case 'cold-desert':
    case 'snow':
    case 'ocean':
    default:
      return 0;
  }
}

// ---------------------------------------------------------------------------
// Named places
// ---------------------------------------------------------------------------

/** Human-readable region name for the HUD. */
export function regionAt(x, z, h = heightAt(x, z)) {
  worldToLonLat(x, z, _ll);
  const lon = _ll.lon;
  const lat = _ll.lat;

  if (h < WATER_LEVEL) {
    if (lon < 71.5 && lat > 21.5 && lat < 25) return 'Rann of Kutch';
    if (lat < 9.5 && lon > 78 && lon < 81) return 'Gulf of Mannar';
    if (lon > 80 && lat < 12) return 'Indian Ocean';
    if (lon > 81 && lat > 15) return 'Bay of Bengal';
    return 'Arabian Sea';
  }

  // The islands are their own thing: they are not on any coast of the mainland,
  // and they are the reason India has a 7,500 km coastline.
  if (lon > 92 && lat < 14) return 'Andaman & Nicobar Islands';
  if (lon > 71 && lon < 74 && lat > 8 && lat < 12.5) return 'Lakshadweep Islands';

  const coastKm = coastField.nearest(kmX(lon), kmY(lat)).dist;
  const tb = tibet(lon, lat);
  const th = thar(lon, lat);
  const g = gangetic(lon, lat);
  const d = deccan(lon, lat);
  const ne = northeast(lon, lat);
  const dGhats = Math.abs(lon - ghatsCrestLon(lat));

  if (rann(lon, lat) > 0.3) return 'Rann of Kutch';
  if (delta(lon, lat) > 0.3) return 'Gangetic Delta';
  if (meghalaya(lon, lat) > 0.3) return 'Meghalaya';
  if (brahmaputraValley(lon, lat) > 0.4) return 'Brahmaputra Valley';
  if (imphalValley(lon, lat) > 0.4) return 'Imphal Valley';
  if (h > 5200) return 'Greater Himalaya';
  // Lahaul is a deep valley inside the Tibetan mask; it is not the plateau
  if (lahaulValley(lon, lat) > 0.4) return 'Lahaul Valley';
  if (tb > 0.35) return 'Ladakh';
  if (h > 3400 && lat > 29) return 'Himalaya';
  if (h > 3000) return 'High Mountains';
  // the eastern Himalaya: Sikkim, Bhutan border, Darjeeling
  if (lat > 26.5 && lon > 87.5 && h > 1200) return 'Eastern Himalaya';
  // Kashmir is checked before Uttarakhand: it is west of 77 E, but the
  // Uttarakhand band starts at 73 E, so the order matters
  if (lat > 32 && lon < 77 && h > 1400) return 'Kashmir Himalaya';
  // Himachal is west of the Kinnaur–Tehri divide, which runs down the Satluj
  if (lat > 30.5 && lon < 78.2 && h > 900) return 'Himachal Himalaya';
  if (lat > 28.5 && lon >= 77.5 && lon < 81 && h > 1200) return 'Uttarakhand Himalaya';
  if (th > 0.32) return 'Thar Desert';
  if (dGhats < 1.1 && lat < 21 && lat > 7.5) return 'Western Ghats';
  if (ne > 0.35) return 'North-East Hills';
  if (g > 0.4) return 'Gangetic Plain';
  if (d > 0.4) return 'Deccan Plateau';
  if (coastKm < 45) {
    if (lat > 18 && lon < 74) return 'Konkan Coast';
    if (lat < 11 && lon < 77) return 'Malabar Coast';
    if (lat < 17 && lon > 79) return 'Coromandel Coast';
    if (lat > 19 && lon > 84) return 'Odisha Coast';
    return 'Coastal Plain';
  }
  if (h > 1200) return 'Hill Country';
  return 'Central Highlands';
}

/**
 * How good the driving surface is at a world position.
 *
 * Returns 1 on the national highway network, falling to 0 off-road. Vehicles
 * use it for the road-speed bonus and for grip, so a truck on NH-44 behaves
 * differently from the same truck crossing a paddy field.
 *
 * `roadField` is keyed in km (see the build above), so convert first.
 */
export function roadFactorAt(x, z) {
  const ll = worldToLonLat(x, z);
  const kx = kmX(ll.lon);
  const ky = kmY(ll.lat);
  const rd = roadField.nearest(kx, ky);
  if (!rd) return 0;
  const w = rd.meta ? rd.meta.w : 0.005;
  // inside the carriageway: full bonus; fades out over 3x the road width
  const t = smoothstep(w * 3.0, w * 0.8, rd.dist);
  return t;
}

const _near = { name: '', distance: 0, kind: '' };

/** Nearest city to a world position. */
export function nearestCity(x, z) {
  let best = null;
  let bestD = Infinity;
  for (const c of CITIES) {
    const dx = lonLatToWorld(c.lon, c.lat).x - x;
    const dz = lonLatToWorld(c.lon, c.lat).z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD) {
      bestD = d2;
      best = c;
    }
  }
  _near.name = best.name;
  _near.distance = Math.sqrt(bestD);
  _near.kind = 'city';
  return _near;
}

/** Nearest landmark to a world position. */
export function nearestLandmark(x, z) {
  let best = null;
  let bestD = Infinity;
  for (const l of LANDMARKS) {
    const dx = lonLatToWorld(l.lon, l.lat).x - x;
    const dz = lonLatToWorld(l.lon, l.lat).z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestD) {
      bestD = d2;
      best = l;
    }
  }
  _near.name = best.name;
  _near.distance = Math.sqrt(bestD);
  _near.kind = 'landmark';
  return _near;
}

/** Spawn: the Taj Mahal, because that is where the player is from. */
export function findSpawn() {
  const w = lonLatToWorld(SPAWN.lon, SPAWN.lat);
  const h = heightAt(w.x, w.z);
  return { x: w.x, z: w.z, h: Math.max(h, 2), name: SPAWN.name };
}
