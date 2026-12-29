/**
 * The national map screen.
 *
 * India is 3,000 km across and the player walks at 4.7 m/s, so walking it is a
 * four-day activity nobody is going to do. This screen is the answer: a real
 * map of the subcontinent drawn from the same outline and elevation data the
 * world is built from, plus fast travel between places the player has found.
 *
 * Everything here is canvas 2D. No WebGL, no textures, no network.
 */

import { heightAt, WATER_LEVEL, regionAt, isIndia } from './terrain.js';
import { MAINLAND, ISLANDS } from '../data/outline.js';
import { CITIES, LANDMARKS, NEIGHBOURS, WATER_BODIES } from '../data/india.js';
import { MAJOR, PRIMARY, SECONDARY } from '../data/roads.js';
import { LON_MIN, LON_MAX, LAT_MIN, LAT_MAX, lonLatToWorld } from './geo.js';

/** The map's own projection: the country fitted to a square canvas. */
const MARGIN = 6;

export class MapScreen {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = canvas.width;
    this.height = canvas.height;

    /** Cached base layer: outline, neighbours, relief shading. */
    this._base = null;
    /** Where the player is, and what they have unlocked. */
    this.player = null;
    this.discovered = new Set();

    /** Currently highlighted target, if any. */
    this.selected = null;
    this.onPick = null;

    this._resize();
    this._bind();
  }

  // ------------------------------------------------------------- geometry --

  _resize() {
    // the canvas is square in the HTML; the country is not, so fit by the
    // tighter axis and centre the result
    const spanLon = LON_MAX - LON_MIN;
    const spanLat = LAT_MAX - LAT_MIN;
    const scaleX = (this.width - MARGIN * 2) / spanLon;
    const scaleY = (this.height - MARGIN * 2) / spanLat;
    this.scale = Math.min(scaleX, scaleY);
    this.offX = (this.width - spanLon * this.scale) / 2;
    this.offY = (this.height - spanLat * this.scale) / 2;
  }

  /** lon/lat -> canvas pixels */
  px(lon) {
    return this.offX + (lon - LON_MIN) * this.scale;
  }

  py(lat) {
    // latitude runs up, canvas y runs down
    return this.offY + (LAT_MAX - lat) * this.scale;
  }

  /** canvas pixels -> lon/lat, for hit testing taps */
  lonAt(x) {
    return LON_MIN + (x - this.offX) / this.scale;
  }

  latAt(y) {
    return LAT_MAX - (y - this.offY) / this.scale;
  }

  // ---------------------------------------------------------------- base ----

  /**
   * Draw the map once and cache it. The terrain relief is the expensive part
   * (one heightAt per pixel block), and it never changes, so it is worth the
   * one-off cost rather than recomputing 40k samples every frame.
   */
  buildBase() {
    const off = document.createElement('canvas');
    off.width = this.width;
    off.height = this.height;
    const ctx = off.getContext('2d');

    // sea first, so the land outline sits on top of it
    ctx.fillStyle = '#123a4d';
    ctx.fillRect(0, 0, this.width, this.height);

    // relief: a block per 4x4 pixels, shaded by height and a fake sun
    const cell = 4;
    const cols = Math.ceil(this.width / cell);
    const rows = Math.ceil(this.height / cell);
    const heights = new Float32Array((cols + 1) * (rows + 1));
    for (let iy = 0; iy <= rows; iy++) {
      for (let ix = 0; ix <= cols; ix++) {
        const lon = this.lonAt(ix * cell);
        const lat = this.latAt(iy * cell);
        heights[iy * (cols + 1) + ix] = sampleHeight(lon, lat);
      }
    }

    for (let iy = 0; iy < rows; iy++) {
      for (let ix = 0; ix < cols; ix++) {
        const h = heights[iy * (cols + 1) + ix];
        if (h < WATER_LEVEL) {
          // shallow water is lighter, so the shelf reads as a shelf
          const d = Math.min(1, -h / 3200);
          const r = Math.round(18 + (1 - d) * 40);
          const g = Math.round(58 + (1 - d) * 70);
          const b = Math.round(77 + (1 - d) * 80);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.fillRect(ix * cell, iy * cell, cell, cell);
          continue;
        }

        // gradient of the height field, for a hillshade
        const hL = heights[iy * (cols + 1) + Math.max(0, ix - 1)];
        const hR = heights[iy * (cols + 1) + Math.min(cols, ix + 1)];
        const hU = heights[Math.max(0, iy - 1) * (cols + 1) + ix];
        const hD = heights[Math.min(rows, iy + 1) * (cols + 1) + ix];
        const nx = (hL - hR) / cell;
        const ny = (hU - hD) / cell;
        // light from the north-west, which is how every relief map is lit
        const shade = Math.max(0.35, Math.min(1.6, 0.85 + nx * 0.5 + ny * 0.5));
        const lon = this.lonAt(ix * cell);
        const lat = this.latAt(iy * cell);
        const col = reliefColour(h, sampleRegion(lon, lat));
        if (isIndia(lon, lat)) {
          ctx.fillStyle = `rgb(${clampByte(col[0] * shade)},${clampByte(col[1] * shade)},${clampByte(col[2] * shade)})`;
        } else {
          // a neighbouring country: the same terrain, drained of colour and
          // darkened, so India is the only thing in colour
          const grey = clampByte((col[0] + col[1] + col[2]) / 3 * 0.42 * shade);
          ctx.fillStyle = `rgb(${grey},${grey},${clampByte(grey * 1.12)})`;
        }
        ctx.fillRect(ix * cell, iy * cell, cell, cell);
      }
    }

    // the real road network and the real lakes, so the map screen shows the
    // same geography the 3D world is built from
    this._drawRoads(ctx);
    this._drawLakes(ctx);

    // national outline, so the border is not just where the colour stops
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < MAINLAND.length; i++) {
      const p = MAINLAND[i];
      const x = this.px(p[0]);
      const y = this.py(p[1]);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    // island chains
    this._drawIslands(ctx);

    this._base = off;
    return off;
  }

  /**
   * The islands. They are filled, not just outlined, because the relief pass
   * samples one height every 4 px and a coral atoll is under half a pixel wide
   * at national scale - without this they would simply not exist on the map.
   * Tiny rings also get a minimum drawn size, the way every atlas exaggerates
   * small islands so you can find them.
   */
  _drawIslands(ctx) {
    const MIN_PX = 2.2;
    ctx.lineWidth = 1.1;
    for (const ring of ISLANDS) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      const pts = [];
      for (const p of ring) {
        const x = this.px(p[0]);
        const y = this.py(p[1]);
        pts.push([x, y]);
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      }
      const cx = (minX + maxX) / 2;
      const cy = (minY + maxY) / 2;
      const halfW = (maxX - minX) / 2;
      const halfH = (maxY - minY) / 2;

      // land colour for this island, so it is not just a line in the sea
      const h = sampleHeight(ring[0][0], ring[0][1]);
      const col = reliefColour(h, sampleRegion(ring[0][0], ring[0][1]));
      ctx.fillStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';

      if (Math.max(halfW, halfH) < MIN_PX) {
        // too small to draw truthfully: exaggerate it to a visible dot
        ctx.beginPath();
        ctx.arc(cx, cy, MIN_PX, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        continue;
      }

      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------ geography --

  /** kilometres -> canvas pixels, using the map's own scale. */
  kmToPx(km) {
    return (km / 110.574) * this.scale;
  }

  /**
   * The national highway network, straight from the OpenStreetMap data that
   * also feeds the 3D ribbons. Drawn once into the cached base layer.
   */
  _drawRoads(ctx) {
    const tiers = [
      { data: MAJOR, width: 1.5, colour: 'rgba(255,236,190,0.95)' },
      { data: PRIMARY, width: 1.1, colour: 'rgba(255,214,150,0.85)' },
      { data: SECONDARY, width: 0.8, colour: 'rgba(230,196,150,0.7)' },
    ];
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const tier of tiers) {
      ctx.strokeStyle = tier.colour;
      ctx.lineWidth = tier.width;
      ctx.beginPath();
      for (const poly of tier.data) {
        if (poly.length < 2) continue;
        ctx.moveTo(this.px(poly[0][0]), this.py(poly[0][1]));
        for (let i = 1; i < poly.length; i++) {
          ctx.lineTo(this.px(poly[i][0]), this.py(poly[i][1]));
        }
      }
      ctx.stroke();
    }
  }

  /**
   * The real lakes and reservoirs. Same data the terrain carves bowls for and
   * the world pours discs into, so a blue patch on the map is a lake you can
   * walk to.
   */
  _drawLakes(ctx) {
    ctx.fillStyle = 'rgba(96,176,214,0.9)';
    ctx.strokeStyle = 'rgba(150,214,240,0.75)';
    ctx.lineWidth = 0.6;
    for (const l of WATER_BODIES) {
      const r = Math.max(1.2, this.kmToPx(l.r));
      const x = this.px(l.lon);
      const y = this.py(l.lat);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // ---------------------------------------------------------------- draw ----

  draw() {
    if (!this._base) this.buildBase();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.drawImage(this._base, 0, 0);

    this._drawNeighbourLabels(ctx);
    this._drawPlaces(ctx);
    this._drawPlayer(ctx);
    if (this.selected) this._drawSelection(ctx);
  }

  _drawNeighbourLabels(ctx) {
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.textAlign = 'center';
    for (const n of NEIGHBOURS) {
      // centroid of the polygon is close enough for a label
      let sx = 0;
      let sy = 0;
      for (const p of n.poly) {
        sx += p[0];
        sy += p[1];
      }
      const lon = sx / n.poly.length;
      const lat = sy / n.poly.length;
      ctx.fillText(n.name, this.px(lon), this.py(lat));
    }
  }

  _drawPlaces(ctx) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // landmarks first: they are what the player is actually looking for
    for (const l of LANDMARKS) {
      const x = this.px(l.lon);
      const y = this.py(l.lat);
      const known = this.discovered.has(l.name);
      ctx.fillStyle = known ? '#ffd166' : 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.moveTo(x, y - 4.5);
      ctx.lineTo(x + 4.5, y);
      ctx.lineTo(x, y + 4.5);
      ctx.lineTo(x - 4.5, y);
      ctx.closePath();
      ctx.fill();
      if (known) {
        ctx.font = '600 10px system-ui, sans-serif';
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.fillText(l.name, x + 7, y + 1);
      }
    }

    for (const c of CITIES) {
      const x = this.px(c.lon);
      const y = this.py(c.lat);
      const known = this.discovered.has(c.name);
      const big = c.tier === 1;
      const mid = c.tier === 2;
      const r = big ? 4 : mid ? 3 : 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      if (known) {
        ctx.fillStyle = big ? '#ffffff' : mid ? '#cfe8f2' : '#8fb8c8';
        ctx.fill();
      } else {
        // undiscovered places are still on the map, just dim: the country is
        // not a mystery, only the places you have been are
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();
      }
      if (big || (mid && known)) {
        ctx.font = big ? '700 12px system-ui, sans-serif' : '600 10px system-ui, sans-serif';
        ctx.fillStyle = known ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.5)';
        ctx.fillText(c.name, x + r + 4, y + 1);
      }
    }
  }

  _drawPlayer(ctx) {
    if (!this.player) return;
    const x = this.px(this.player.lon);
    const y = this.py(this.player.lat);
    ctx.save();
    ctx.translate(x, y);
    // pulsing ring so the player can find themselves in a country this size
    ctx.strokeStyle = 'rgba(120,240,255,0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7af0ff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _drawSelection(ctx) {
    const { lon, lat } = this.selected;
    const x = this.px(lon);
    const y = this.py(lat);
    ctx.save();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.stroke();
    // crosshair ticks, so the selection reads at any zoom of the eye
    ctx.beginPath();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(x + dx * 12, y + dy * 12);
      ctx.lineTo(x + dx * 18, y + dy * 18);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------ interaction --

  _bind() {
    const hit = (ev) => {
      const rect = this.canvas.getBoundingClientRect();
      // the canvas may be scaled by CSS, so map the event back to canvas space
      const sx = this.canvas.width / rect.width;
      const sy = this.canvas.height / rect.height;
      const cx = (ev.clientX - rect.left) * sx;
      const cy = (ev.clientY - rect.top) * sy;
      return { x: cx, y: cy, lon: this.lonAt(cx), lat: this.latAt(cy) };
    };

    this.canvas.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const p = hit(ev);
      const place = this._nearestPlace(p.lon, p.lat);
      if (place) {
        this.selected = place;
      } else {
        // a tap on empty land still selects a point: useful for the "go here"
        // button, and the map is a map, not only a city picker
        const lon = p.lon;
        const lat = p.lat;
        const h = sampleHeight(lon, lat);
        if (h < WATER_LEVEL + 1) {
          this.selected = null;
          if (this.onPick) this.onPick(null);
          this.draw();
          return;
        }
        this.selected = { name: 'Yahan', lon, lat, h, kind: 'point' };
      }
      if (this.onPick) this.onPick(this.selected);
      this.draw();
    });
  }

  /** Nearest city or landmark within ~60 px of the tap. */
  _nearestPlace(lon, lat) {
    let best = null;
    let bestD = 60 * 60;
    const test = (p, kind) => {
      const dx = this.px(p.lon) - this.px(lon);
      const dy = this.py(p.lat) - this.py(lat);
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = { name: p.name, lon: p.lon, lat: p.lat, kind, state: p.state, tier: p.tier };
      }
    };
    for (const c of CITIES) test(c, 'city');
    for (const l of LANDMARKS) test(l, 'landmark');
    return best;
  }

  /**
   * Distance from the player to a selection, in km. Great-circle, so it is the
   * real number and not the equirectangular one.
   */
  distanceTo(place) {
    if (!this.player || !place) return null;
    const R = 6371;
    const toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(place.lat - this.player.lat);
    const dLon = toRad(place.lon - this.player.lon);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(this.player.lat)) * Math.cos(toRad(place.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

/**
 * Height in metres at a lon/lat, via the world generator. The map works in
 * degrees, the generator in metres, so this is the one place that converts.
 */
function sampleHeight(lon, lat) {
  const w = lonLatToWorld(lon, lat);
  return heightAt(w.x, w.z);
}

function sampleRegion(lon, lat) {
  const w = lonLatToWorld(lon, lat);
  return regionAt(w.x, w.z);
}

/**
 * Hypsometric tint: green lowlands, brown uplands, grey rock, white snow.
 * The same palette every relief map of India uses, which is why it reads as
 * a map and not as a heatmap.
 */
function reliefColour(h, region) {
  if (region === 'Thar Desert' || region === 'Rann of Kutch') {
    if (h < 120) return [214, 196, 140];
    return [226, 208, 158];
  }
  if (region === 'Ladakh' || region === 'Tibetan Plateau') return [176, 168, 150];
  if (h < 200) return [150, 200, 120];
  if (h < 600) return [126, 182, 104];
  if (h < 1200) return [176, 188, 116];
  if (h < 2000) return [188, 166, 122];
  if (h < 3000) return [166, 146, 120];
  if (h < 4200) return [150, 144, 138];
  if (h < 5200) return [200, 200, 200];
  return [246, 248, 250];
}

function clampByte(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

export { sampleHeight, reliefColour };
