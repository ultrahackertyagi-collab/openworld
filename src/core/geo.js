/**
 * Geography: map projection + spatial indexes.
 *
 * The world is India, ~3,000 x 3,350 km. That is 1000x bigger than the
 * procedural island this game started with, so two things become mandatory:
 *
 *   1. A projection with trivial maths (equirectangular, 1 unit = 1 metre),
 *      because every terrain sample has to convert coordinates.
 *   2. Spatial indexes, because "how far am I from the nearest river / ridge /
 *      coastline" is asked ~1000x per chunk and answered against ~7000
 *      segments. Brute force would be 7 million distance tests per chunk.
 */

export const DEG = Math.PI / 180;

/** Projection origin: central India. */
export const LON0 = 78.0;
export const LAT0 = 22.5;

/**
 * The country's bounding box, in degrees. Used by the map screen to fit India
 * to a square canvas. The islands extend the box east and south, which is
 * correct: the Andamans are part of the country.
 */
export const LON_MIN = 68.0;
export const LON_MAX = 97.5;
export const LAT_MIN = 6.0;
export const LAT_MAX = 37.2;

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON = 111.32 * Math.cos(LAT0 * DEG);
const M_PER_DEG_LAT = KM_PER_DEG_LAT * 1000;
const M_PER_DEG_LON = KM_PER_DEG_LON * 1000;

export const M_PER_KM = 1000;

/** longitude -> kilometres east of the projection origin. */
export const kmX = (lon) => (lon - LON0) * KM_PER_DEG_LON;
/** latitude -> kilometres north of the projection origin. */
export const kmY = (lat) => (lat - LAT0) * KM_PER_DEG_LAT;

/** kilometres -> degrees. */
export const lonFromKm = (x) => x / KM_PER_DEG_LON + LON0;
export const latFromKm = (y) => y / KM_PER_DEG_LAT + LAT0;

/** lon/lat -> world metres (x east, z north). Matches the game's axes. */
export function lonLatToWorld(lon, lat, out = { x: 0, z: 0 }) {
  out.x = (lon - LON0) * M_PER_DEG_LON;
  out.z = (lat - LAT0) * M_PER_DEG_LAT;
  return out;
}

/** world metres -> lon/lat. */
export function worldToLonLat(x, z, out = { lon: 0, lat: 0 }) {
  out.lon = x / M_PER_DEG_LON + LON0;
  out.lat = z / M_PER_DEG_LAT + LAT0;
  return out;
}

/** Degrees -> world metres, for both axes at once. */
export const degToMetersLat = M_PER_DEG_LAT;
export const degToMetersLon = M_PER_DEG_LON;

const smoothstep = (e0, e1, x) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};
export { smoothstep };

// ---------------------------------------------------------------------------
// Polyline distance field
// ---------------------------------------------------------------------------

/**
 * Uniform-grid index over a set of polylines, answering
 * "distance in km to the nearest vertex/segment, and which polyline it was".
 *
 * Segments are inserted into every cell their bounding box touches, expanded
 * by `expand` cells. A query then only tests the segments in its own cell, so
 * the result is exact for anything within `expand * cellKm` and saturates
 * (returns Infinity) beyond that — which is fine, because every caller uses a
 * falloff radius smaller than the reach.
 */
export class PolyField {
  constructor(cellKm = 40, expand = 2) {
    this.cell = cellKm;
    this.expand = expand;
    this.buckets = new Map();
    this.segs = [];
    this.maxReach = cellKm * expand;
  }

  /**
   * @param {Array<[number, number]>} points lon/lat polyline
   * @param {*} meta anything the caller wants back from nearest()
   * @param {number[]} [values] optional per-point scalar, interpolated along
   *   the nearest segment (used for mountain peak heights)
   */
  add(points, meta, values) {
    const c = this.cell;
    const e = this.expand;
    for (let i = 0; i < points.length - 1; i++) {
      const ax = kmX(points[i][0]);
      const ay = kmY(points[i][1]);
      const bx = kmX(points[i + 1][0]);
      const by = kmY(points[i + 1][1]);
      const idx = this.segs.length;
      this.segs.push({
        ax, ay, bx, by, meta,
        len2: (bx - ax) ** 2 + (by - ay) ** 2,
        va: values ? values[i] : 0,
        vb: values ? values[i + 1] : 0,
      });

      const x0 = Math.floor((Math.min(ax, bx) - c * e) / c);
      const x1 = Math.floor((Math.max(ax, bx) + c * e) / c);
      const y0 = Math.floor((Math.min(ay, by) - c * e) / c);
      const y1 = Math.floor((Math.max(ay, by) + c * e) / c);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const k = cy * 100003 + cx;
          let b = this.buckets.get(k);
          if (!b) this.buckets.set(k, (b = []));
          b.push(idx);
        }
      }
    }
    return this;
  }

  /**
   * @returns {{dist:number, meta:*, v:number}} distance in km (Infinity when
   *   nothing is within reach), the polyline's meta, and the interpolated
   *   per-point value at the closest point
   */
  nearest(x, y) {
    const c = this.cell;
    const b = this.buckets.get(Math.floor(y / c) * 100003 + Math.floor(x / c));
    let best = Infinity;
    let meta = null;
    let v = 0;
    if (b) {
      for (let i = 0; i < b.length; i++) {
        const s = this.segs[b[i]];
        const dx = s.bx - s.ax;
        const dy = s.by - s.ay;
        let t = s.len2 > 0 ? ((x - s.ax) * dx + (y - s.ay) * dy) / s.len2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const px = s.ax + t * dx - x;
        const py = s.ay + t * dy - y;
        const d2 = px * px + py * py;
        if (d2 < best) {
          best = d2;
          meta = s.meta;
          v = s.va + (s.vb - s.va) * t;
        }
      }
    }
    return { dist: Math.sqrt(best), meta, v };
  }

  get size() {
    return this.segs.length;
  }
}

// ---------------------------------------------------------------------------
// Exact point-in-polygon
// ---------------------------------------------------------------------------

/**
 * Even-odd point-in-polygon over many rings, accelerated by bucketing edges
 * into latitude bands. A ray cast only ever tests the edges that actually span
 * the query latitude, so a 6000-point national outline costs ~5 tests instead
 * of 6000. Exact, no rasterisation, no resolution limit.
 */
export class PolygonSet {
  constructor(bands = 1024) {
    this.bands = bands;
    this.latMin = Infinity;
    this.latMax = -Infinity;
    this.bandEdges = null;
    this.rings = [];
    this.built = false;
  }

  /** Rings are collected first; bucketing happens in build(). */
  add(ring) {
    this.rings.push(ring);
    return this;
  }

  /**
   * Bucket every edge into the latitude bands it spans.
   *
   * This MUST run after all rings are added: the band grid is derived from the
   * global latitude range, so bucketing incrementally (while that range is
   * still growing) silently misaligns every earlier ring.
   */
  build() {
    if (this.built) return this;
    this.latMin = Infinity;
    this.latMax = -Infinity;
    for (const ring of this.rings) {
      for (const p of ring) {
        if (p[1] < this.latMin) this.latMin = p[1];
        if (p[1] > this.latMax) this.latMax = p[1];
      }
    }
    this.bandEdges = Array.from({ length: this.bands }, () => []);
    for (let ri = 0; ri < this.rings.length; ri++) {
      const ring = this.rings[ri];
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        if (a[1] === b[1]) continue; // horizontal edges never cross a horizontal ray
        const lo = this.bandOf(Math.min(a[1], b[1]));
        const hi = this.bandOf(Math.max(a[1], b[1]));
        for (let k = lo; k <= hi; k++) {
          this.bandEdges[k].push([ri, a[0], a[1], b[0], b[1]]);
        }
      }
    }
    this.built = true;
    return this;
  }

  bandOf(lat) {
    const t = (lat - this.latMin) / (this.latMax - this.latMin || 1);
    return Math.max(0, Math.min(this.bands - 1, Math.floor(t * this.bands)));
  }

  /**
   * @returns {number} ring index if inside, -1 if outside
   *
   * Even-odd across the whole set: count how many boundary edges cross the ray
   * going right from the point. A point is inside when that count is odd, and
   * the ring of the last odd-numbered crossing is the one it sits in. Every
   * edge must be counted, not just the first: Lakshadweep's atolls are small
   * enough to share a latitude band, so counting once returned the wrong island.
   */
  contains(lon, lat) {
    if (!this.built) this.build();
    if (lat < this.latMin || lat > this.latMax) return -1;
    const edges = this.bandEdges[this.bandOf(lat)];
    let crossings = 0;
    let last = -1;
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      if (e[2] > lat !== e[4] > lat) {
        const xin = e[1] + ((lat - e[2]) / (e[4] - e[2])) * (e[3] - e[1]);
        if (xin > lon) {
          crossings++;
          if (crossings & 1) last = e[0];
        }
      }
    }
    return crossings & 1 ? last : -1;
  }

  isInside(lon, lat) {
    return this.contains(lon, lat) !== -1;
  }

  /** Bounding box of everything added so far. */
  bbox() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of this.rings) {
      for (const p of r) {
        if (p[0] < x0) x0 = p[0];
        if (p[0] > x1) x1 = p[0];
        if (p[1] < y0) y0 = p[1];
        if (p[1] > y1) y1 = p[1];
      }
    }
    return { lonMin: x0, lonMax: x1, latMin: y0, latMax: y1 };
  }
}

/**
 * Coarse decimation of a closed ring, for distance fields that do not need
 * survey precision. Keeps every Nth point; the chords cut corners by roughly
 * N * (typical point spacing), which is fine when the consumer's falloff is
 * tens of kilometres wide.
 */
export function decimateRing(ring, step) {
  if (step <= 1) return ring;
  const out = [];
  for (let i = 0; i < ring.length; i += step) out.push(ring[i]);
  return out;
}
