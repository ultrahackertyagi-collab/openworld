/**
 * Chunked, streamed open world.
 *
 * The planet is infinite: chunks are generated on demand from the terrain
 * functions and thrown away when the player walks past them. Memory stays
 * flat no matter how far you travel, and because generation is deterministic
 * the world is identical for everyone without a single byte of storage.
 *
 * Cost control (the whole point of this file):
 *   - one draw call per prop type per chunk, via InstancedMesh
 *   - shared geometry/materials, only the terrain buffer is per-chunk
 *   - a hard budget of N new chunks per frame so streaming never stutters
 *   - circular load radius + hysteresis, so walking never thrashes chunks
 */

import * as THREE from 'three';
import {
  heightAt,
  colorAt,
  biomeAt,
  slopeAt,
  treeDensityAt,
  WATER_LEVEL,
} from './terrain.js';
import { poissonPoint } from './poisson.js';
import { hash2i, smoothstep } from './noise.js';
import { lonLatToWorld } from './geo.js';
import { MAJOR, PRIMARY, SECONDARY } from '../data/roads.js';
import { WATER_BODIES, CITIES } from '../data/india.js';
import {
  buildTreeGeometry,
  buildRockGeometry,
  buildGrassGeometry,
  buildCrystalGeometry,
  buildHouseGeometry,
} from './props.js';

export const CHUNK_SIZE = 64;

/**
 * Quality presets. `segments` is the terrain grid resolution per chunk:
 * 16 -> 4 m per quad (fine for a phone), 32 -> 2 m (desktop).
 * Uniform resolution across all chunks means no LOD seams to hide.
 */
export const QUALITY_LEVELS = [
  {
    id: 'low',
    label: 'Low',
    radius: 2,
    segments: 16,
    grass: false,
    pixelRatio: 0.75,
    fog: [30, 118],
    buildBudget: 1,
  },
  {
    id: 'medium',
    label: 'Medium',
    radius: 3,
    segments: 24,
    grass: true,
    pixelRatio: 1.0,
    fog: [40, 178],
    buildBudget: 2,
  },
  {
    id: 'high',
    label: 'High',
    radius: 4,
    segments: 32,
    grass: true,
    pixelRatio: 1.25,
    fog: [50, 248],
    buildBudget: 3,
  },
];

const nextFrame = () => new Promise((r) => requestAnimationFrame(r));

/** Cells used for prop scattering inside one chunk. */
const SCATTER_CELLS = 6;
const CELL_SIZE = CHUNK_SIZE / SCATTER_CELLS;

export class World {
  constructor(scene, materials, quality) {
    this.scene = scene;
    this.materials = materials;
    this.quality = quality;
    this.chunks = new Map();
    this.queued = new Set();

    // Shared prop geometry, built once for the lifetime of the game.
    this.treeGeo = buildTreeGeometry();
    this.rockGeo = buildRockGeometry();
    this.grassGeo = buildGrassGeometry();
    this.crystalGeo = buildCrystalGeometry();
    this.houseGeo = buildHouseGeometry();

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._collected = new Set();
    this.time = 0;

    /** Set before the first prime() to seed extra loot around the spawn. */
    this.spawnHint = null;

    this._buildWater();
    this._buildRoadIndex();
    this._buildLakes();
    this._buildCityIndex();
  }

  // ------------------------------------------------------------ buildings --
  /**
   * A 2 km-cell index over the real city locations, so a chunk can ask "am I
   * inside a town?" without scanning all 79 cities. Each city carries the
   * radius its buildings spread to, which scales with how big the city is.
   */
  _buildCityIndex() {
    this.cityCells = new Map();
    this.cityList = CITIES.map((c, i) => {
      const w = lonLatToWorld(c.lon, c.lat);
      // metros sprawl, small towns hug their centre
      const radius = c.tier === 1 ? 2800 : c.tier === 2 ? 1400 : 650;
      return { i, x: w.x, z: w.z, radius, tier: c.tier };
    });
    const cell = 2000;
    for (const city of this.cityList) {
      const cx0 = Math.floor((city.x - city.radius) / cell);
      const cx1 = Math.floor((city.x + city.radius) / cell);
      const cz0 = Math.floor((city.z - city.radius) / cell);
      const cz1 = Math.floor((city.z + city.radius) / cell);
      for (let cz = cz0; cz <= cz1; cz++) {
        for (let cx = cx0; cx <= cx1; cx++) {
          const k = cz * 100003 + cx;
          let arr = this.cityCells.get(k);
          if (!arr) this.cityCells.set(k, (arr = []));
          arr.push(city);
        }
      }
    }
  }

  /**
   * Buildings for this chunk. Real footprints for all of India would be
   * gigabytes and would not run on a phone, so instead every real city
   * location is populated with a deterministic cluster of houses whose
   * density falls off from the centre - the same trick the terrain uses for
   * trees, keyed on the city so the same town always looks the same.
   */
  _buildingMatrices(ox, oz, S, dummy) {
    const cell = 2000;
    const cx0 = Math.floor(ox / cell);
    const cx1 = Math.floor((ox + S) / cell);
    const cz0 = Math.floor(oz / cell);
    const cz1 = Math.floor((oz + S) / cell);
    const seen = new Set();
    const matrices = [];
    const colors = [];
    const col = this._color;
    const BC = 15; // building cell size, metres
    const nBC = Math.ceil(S / BC) + 1;
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const arr = this.cityCells.get(cz * 100003 + cx);
        if (!arr) continue;
        for (const city of arr) {
          if (seen.has(city.i)) continue;
          seen.add(city.i);
          // quick reject: does this city reach into the chunk at all?
          const nearestX = Math.max(ox, Math.min(city.x, ox + S));
          const nearestZ = Math.max(oz, Math.min(city.z, oz + S));
          if (Math.hypot(nearestX - city.x, nearestZ - city.z) > city.radius) continue;
          for (let bz = 0; bz < nBC; bz++) {
            for (let bx = 0; bx < nBC; bx++) {
              const jx = hash2i(city.i * 7 + bx, cz * 13 + bz, 71);
              const jz = hash2i(city.i * 11 + bz, cx * 17 + bx, 72);
              const wx = ox + (bx + 0.15 + jx * 0.7) * BC;
              const wz = oz + (bz + 0.15 + jz * 0.7) * BC;
              const d = Math.hypot(wx - city.x, wz - city.z);
              if (d > city.radius) continue;
              // dense at the centre, thinning to the edge
              const dens = 0.08 + 0.62 * smoothstep(city.radius, city.radius * 0.12, d);
              if (hash2i(city.i * 3 + bx, city.i * 5 + bz, 73) > dens) continue;
              const h = heightAt(wx, wz);
              if (h < WATER_LEVEL + 2) continue;
              if (slopeAt(wx, wz) > 0.32) continue;
              // taller towards the centre, like a real skyline
              const urban = smoothstep(city.radius, 0, d);
              const foot = 6 + hash2i(city.i + bx, bz, 74) * 7;
              const height = (3.5 + hash2i(bx, bz + city.i, 75) * 5) * (1 + urban * 2.2);
              dummy.position.set(wx, h - 0.2, wz);
              dummy.rotation.set(0, hash2i(bx, bz, 76) * Math.PI * 2, 0);
              dummy.scale.set(foot, height, foot * (0.8 + hash2i(bx, bz, 77) * 0.4));
              dummy.updateMatrix();
              matrices.push(dummy.matrix.clone());
              // wall tint varies a little so a town is not one flat colour
              const tint = 0.82 + hash2i(city.i + bx, bz, 78) * 0.3;
              col.setRGB(tint, tint * (0.95 + hash2i(bx, bz, 79) * 0.1), tint * 0.92);
              colors.push(col.clone());
            }
          }
        }
      }
    }
    return { matrices, colors };
  }

  // --------------------------------------------------------------- lakes --
  /**
   * One flat disc per lake and reservoir, at its real surface elevation. The
   * terrain is already carved down to meet it, so the disc reads as water
   * sitting in a bowl rather than a floating coin. Coastal lagoons sit at sea
   * level and merge with the global water plane.
   */
  _buildLakes() {
    this.lakes = [];
    // All the discs live in one group so the scene keeps a single child for
    // them, which also keeps the "no leaked scene children" check meaningful.
    this.lakeGroup = new THREE.Group();
    this.lakeGroup.name = 'water-bodies';
    for (const l of WATER_BODIES) {
      const c = lonLatToWorld(l.lon, l.lat);
      const radius = l.r * 1000;
      // The disc sits at the lake's real surface, but never higher than the
      // ground it is poured into: where the generated terrain is lower than
      // the real elevation (Hyderabad's reservoirs, for instance) the lake
      // would otherwise float above the plateau. Clamping to ground+2 keeps
      // it sitting in a shallow bowl instead.
      const ground = heightAt(c.x, c.z);
      const surface = Math.min(l.elev, ground + 2);
      const geo = new THREE.CircleGeometry(radius, 48);
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, this.materials.water);
      mesh.position.set(c.x, surface + 0.08, c.z);
      mesh.renderOrder = 1;
      this.lakeGroup.add(mesh);
      this.lakes.push(mesh);
    }
    this.scene.add(this.lakeGroup);
  }

  // -------------------------------------------------------------- roads --
  /**
   * A 1 km-cell index over the national highway network, in world metres, so a
   * chunk can ask "which road segments cross me" without scanning 60,000
   * segments. Built once; the polylines come straight from the real OSM data.
   */
  _buildRoadIndex() {
    this.roadIndex = new Map();
    const cell = 1000;
    const add = (polylines, w) => {
      for (const poly of polylines) {
        for (let i = 0; i < poly.length - 1; i++) {
          const a = lonLatToWorld(poly[i][0], poly[i][1]);
          const b = lonLatToWorld(poly[i + 1][0], poly[i + 1][1]);
          const seg = { ax: a.x, az: a.z, bx: b.x, bz: b.z, w };
          const cx0 = Math.floor(Math.min(a.x, b.x) / cell);
          const cx1 = Math.floor(Math.max(a.x, b.x) / cell);
          const cz0 = Math.floor(Math.min(a.z, b.z) / cell);
          const cz1 = Math.floor(Math.max(a.z, b.z) / cell);
          for (let cz = cz0; cz <= cz1; cz++) {
            for (let cx = cx0; cx <= cx1; cx++) {
              const k = cz * 100003 + cx;
              let arr = this.roadIndex.get(k);
              if (!arr) this.roadIndex.set(k, (arr = []));
              arr.push(seg);
            }
          }
        }
      }
    };
    add(MAJOR, 7);
    add(PRIMARY, 5);
    add(SECONDARY, 3.5);
  }

  /**
   * Ribbon geometry for every road segment crossing this chunk. Each segment
   * becomes a quad draped on the terrain, sampled at its four corners so it
   * follows the ground instead of cutting through a hill.
   */
  _roadGeometry(ox, oz, S) {
    const cell = 1000;
    const cx0 = Math.floor(ox / cell);
    const cx1 = Math.floor((ox + S) / cell);
    const cz0 = Math.floor(oz / cell);
    const cz1 = Math.floor((oz + S) / cell);
    const seen = new Set();
    const positions = [];
    for (let cz = cz0; cz <= cz1; cz++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const arr = this.roadIndex.get(cz * 100003 + cx);
        if (!arr) continue;
        for (const seg of arr) {
          if (seen.has(seg)) continue;
          if (Math.max(seg.ax, seg.bx) < ox || Math.min(seg.ax, seg.bx) > ox + S) continue;
          if (Math.max(seg.az, seg.bz) < oz || Math.min(seg.az, seg.bz) > oz + S) continue;
          seen.add(seg);
          const dx = seg.bx - seg.ax;
          const dz = seg.bz - seg.az;
          const len = Math.hypot(dx, dz) || 1;
          const px = (-dz / len) * seg.w;
          const pz = (dx / len) * seg.w;
          const ax = seg.ax, az = seg.az, bx = seg.bx, bz = seg.bz;
          const c1x = ax + px, c1z = az + pz;
          const c2x = ax - px, c2z = az - pz;
          const c3x = bx - px, c3z = bz - pz;
          const c4x = bx + px, c4z = bz + pz;
          const y1 = heightAt(c1x, c1z) + 0.12;
          const y2 = heightAt(c2x, c2z) + 0.12;
          const y3 = heightAt(c3x, c3z) + 0.12;
          const y4 = heightAt(c4x, c4z) + 0.12;
          positions.push(c1x, y1, c1z, c2x, y2, c2z, c3x, y3, c3z);
          positions.push(c1x, y1, c1z, c3x, y3, c3z, c4x, y4, c4z);
        }
      }
    }
    if (!positions.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------- water --
  _buildWater() {
    const geo = new THREE.PlaneGeometry(2400, 2400, 96, 96);
    geo.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(geo, this.materials.water);
    this.water.position.y = WATER_LEVEL - 0.06;
    this.water.renderOrder = 1;
    this.scene.add(this.water);
  }

  // ------------------------------------------------------------ streaming --
  _wantedList(px, pz) {
    const r = this.quality.radius;
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    const list = [];
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const d = Math.hypot(dx, dz);
        if (d > r + 0.5) continue;
        const cx = pcx + dx;
        const cz = pcz + dz;
        list.push({ cx, cz, key: `${cx},${cz}`, d });
      }
    }
    list.sort((a, b) => a.d - b.d);
    return list;
  }

  /** Build the starting area up front, reporting progress for a loading bar. */
  async prime(px, pz, onProgress) {
    const list = this._wantedList(px, pz);
    for (let i = 0; i < list.length; i++) {
      const { cx, cz, key } = list[i];
      if (!this.chunks.has(key)) this.chunks.set(key, this._buildChunk(cx, cz));
      if (i % 2 === 0) {
        onProgress?.((i + 1) / list.length);
        await nextFrame();
      }
    }
    onProgress?.(1);
  }

  /** Stream chunks in/out around the player. Call once per frame. */
  update(px, pz, dt) {
    this.time += dt;

    const r = this.quality.radius;
    const wanted = this._wantedList(px, pz);

    // Build the closest missing chunks first, within budget.
    let built = 0;
    for (const w of wanted) {
      if (built >= this.quality.buildBudget) break;
      if (this.chunks.has(w.key)) continue;
      this.chunks.set(w.key, this._buildChunk(w.cx, w.cz));
      built++;
    }

    // Unload anything outside the keep radius (one extra ring of hysteresis).
    const keepRadius = r + 1;
    const pcx = Math.floor(px / CHUNK_SIZE);
    const pcz = Math.floor(pz / CHUNK_SIZE);
    for (const [key, chunk] of this.chunks) {
      const dx = chunk.cx - pcx;
      const dz = chunk.cz - pcz;
      if (Math.hypot(dx, dz) > keepRadius + 0.5) {
        this._disposeChunk(chunk);
        this.chunks.delete(key);
      }
    }

    this.water.position.x = px;
    this.water.position.z = pz;
    const tex = this.materials.water.map;
    if (tex) {
      tex.offset.x = this.time * 0.006;
      tex.offset.y = this.time * 0.004;
    }

    this._animateCrystals(px, pz, dt);
    return { built, loaded: this.chunks.size, wanted: wanted.length };
  }

  _animateCrystals(px, pz, dt) {
    const dummy = this._dummy;
    for (const chunk of this.chunks.values()) {
      if (!chunk.crystalMesh) continue;
      const dx = chunk.originX + CHUNK_SIZE / 2 - px;
      const dz = chunk.originZ + CHUNK_SIZE / 2 - pz;
      if (dx * dx + dz * dz > 120 * 120) continue;

      const items = chunk.crystals;
      let dirty = false;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (it.collected) continue;
        it.phase += dt * 2.2;
        dummy.position.set(it.x, it.y + 0.55 + Math.sin(it.phase) * 0.16, it.z);
        dummy.rotation.set(0, it.phase * 0.8, 0);
        const s = 1 + Math.sin(it.phase * 1.7) * 0.06;
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        chunk.crystalMesh.setMatrixAt(i, dummy.matrix);
        dirty = true;
      }
      if (dirty) chunk.crystalMesh.instanceMatrix.needsUpdate = true;
    }
  }

  // ------------------------------------------------------------- building --
  _buildChunk(cx, cz) {
    const S = CHUNK_SIZE;
    const seg = this.quality.segments;
    const ox = cx * S;
    const oz = cz * S;
    const centerX = ox + S / 2;
    const centerZ = oz + S / 2;

    const group = new THREE.Group();
    group.name = `chunk:${cx},${cz}`;

    // --- terrain ----------------------------------------------------------
    const geo = new THREE.PlaneGeometry(S, S, seg, seg);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = { r: 0, g: 0, b: 0 };

    for (let i = 0; i < pos.count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const h = heightAt(wx, wz);
      pos.setY(i, h);
      colorAt(wx, wz, h, c);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrain = new THREE.Mesh(geo, this.materials.terrain);
    terrain.position.set(centerX, 0, centerZ);
    group.add(terrain);

    // --- roads ------------------------------------------------------------
    let roadMesh = null;
    const roadGeo = this._roadGeometry(ox, oz, S);
    if (roadGeo) {
      roadMesh = new THREE.Mesh(roadGeo, this.materials.roads);
      roadMesh.position.set(0, 0, 0);
      group.add(roadMesh);
    }

    // --- buildings (only chunks that fall inside a real city) -------------
    let houseMesh = null;
    const { matrices: houseMat, colors: houseCol } = this._buildingMatrices(ox, oz, S, this._dummy);
    if (houseMat.length) {
      houseMesh = new THREE.InstancedMesh(this.houseGeo, this.materials.houses, houseMat.length);
      houseMesh.frustumCulled = true;
      for (let i = 0; i < houseMat.length; i++) {
        houseMesh.setMatrixAt(i, houseMat[i]);
        houseMesh.setColorAt(i, houseCol[i]);
      }
      houseMesh.instanceMatrix.needsUpdate = true;
      if (houseMesh.instanceColor) houseMesh.instanceColor.needsUpdate = true;
      group.add(houseMesh);
    }

    // --- props ------------------------------------------------------------
    const trees = [];
    const treeColors = [];
    const rocks = [];
    const rockColors = [];
    const grass = [];
    const crystals = [];
    const dummy = this._dummy;
    const col = this._color;

    // Global cell indices, so the scatter pattern is continuous across chunk
    // borders instead of restarting at every chunk.
    const baseGx = Math.round(ox / CELL_SIZE);
    const baseGz = Math.round(oz / CELL_SIZE);

    for (let gz = 0; gz < SCATTER_CELLS; gz++) {
      for (let gx = 0; gx < SCATTER_CELLS; gx++) {
        // Best-candidate Poisson: pick the candidate furthest from its
        // neighbours, which removes the visible grid of a plain jitter.
        const ggx = baseGx + gx;
        const ggz = baseGz + gz;
        const p = poissonPoint(ggx, ggz, CELL_SIZE, 0, 0, 7, 4);
        const wx = p.x;
        const wz = p.z;
        const hx = hash2i(cx * 71 + gx, cz * 53 + gz, 11);
        const hz = hash2i(cx * 29 + gx, cz * 97 + gz, 12);

        const h = heightAt(wx, wz);
        if (h < WATER_LEVEL + 1.4) continue;
        const slope = slopeAt(wx, wz);
        if (slope > 0.4) continue;

        const density = treeDensityAt(wx, wz, h);

        // trees
        const pick = hash2i(cx * 13 + gx, cz * 41 + gz, 21);
        if (pick < density * 0.62) {
          const scale = 0.72 + hash2i(cx * 7 + gx, cz * 19 + gz, 22) * 0.7;
          const rot = hash2i(cx * 3 + gx, cz * 5 + gz, 23) * Math.PI * 2;
          dummy.position.set(wx, h - 0.15, wz);
          dummy.rotation.set(0, rot, 0);
          dummy.scale.setScalar(scale);
          dummy.updateMatrix();
          trees.push(dummy.matrix.clone());
          // near-white tint keeps the baked brown/green readable
          const t = 0.86 + hash2i(cx * 17 + gx, cz * 23 + gz, 24) * 0.3;
          col.setRGB(t, t + 0.04, t * 0.94);
          treeColors.push(col.clone());
        }

        // rocks
        const rp = hash2i(cx * 43 + gx, cz * 31 + gz, 31);
        if (rp < 0.16) {
          const s = 0.5 + hash2i(cx * 11 + gx, cz * 61 + gz, 32) * 1.5;
          dummy.position.set(wx, h + s * 0.28, wz);
          dummy.rotation.set(
            hash2i(cx * 5 + gx, cz * 7 + gz, 33) * 0.6,
            hash2i(cx * 9 + gx, cz * 13 + gz, 34) * Math.PI * 2,
            hash2i(cx * 15 + gx, cz * 3 + gz, 35) * 0.6
          );
          dummy.scale.set(s * (0.8 + hash2i(cx, cz, 36) * 0.5), s * 0.8, s);
          dummy.updateMatrix();
          rocks.push(dummy.matrix.clone());
          const t = 0.85 + hash2i(cx * 19 + gx, cz * 29 + gz, 37) * 0.3;
          col.setRGB(t, t, t * 1.02);
          rockColors.push(col.clone());
        }

        // grass tufts
        if (this.quality.grass && density > 0.18) {
          const gp = hash2i(cx * 23 + gx, cz * 37 + gz, 41);
          if (gp < 0.75) {
            const n = 2;
            for (let k = 0; k < n; k++) {
              const jx = hash2i(cx * 61 + gx * 7 + k, cz * 67 + gz, 42);
              const jz = hash2i(cx * 71 + gx, cz * 73 + gz * 7 + k, 43);
              const px2 = ox + (gx + jx) * CELL_SIZE;
              const pz2 = oz + (gz + jz) * CELL_SIZE;
              const ph = heightAt(px2, pz2);
              if (ph < WATER_LEVEL + 1.2) continue;
              const s = 0.7 + hash2i(cx + gx + k, cz + gz, 44) * 0.9;
              dummy.position.set(px2, ph, pz2);
              dummy.rotation.set(0, jx * 6.28, 0);
              dummy.scale.set(s, s, s);
              dummy.updateMatrix();
              grass.push(dummy.matrix.clone());
            }
          }
        }
      }
    }

    // crystals: 0-2 per chunk, deterministic. The starting area is seeded
    // more generously so the first objective is a 30-second walk away.
    const crystalRoll = hash2i(cx, cz, 501);
    const nearSpawn =
      this.spawnHint &&
      Math.hypot(centerX - this.spawnHint.x, centerZ - this.spawnHint.z) < 170;
    const crystalCount = nearSpawn
      ? 2 + (hash2i(cx, cz, 504) < 0.5 ? 1 : 0)
      : crystalRoll < 0.55
        ? 0
        : crystalRoll < 0.9
          ? 1
          : 2;
    for (let i = 0; i < crystalCount; i++) {
      const jx = hash2i(cx * 3 + i, cz * 5, 502);
      const jz = hash2i(cx * 7, cz * 11 + i, 503);
      const wx = ox + jx * S;
      const wz = oz + jz * S;
      const h = heightAt(wx, wz);
      if (h < WATER_LEVEL + 0.8 || slopeAt(wx, wz) > 0.3) continue;
      const id = `${cx},${cz},${i}`;
      crystals.push({ x: wx, y: h, z: wz, phase: i * 2.1, collected: this._collected.has(id), id });
    }

    // --- instanced meshes -------------------------------------------------
    const treeMesh = this._instanced(this.treeGeo, this.materials.trees, trees, treeColors);
    const rockMesh = this._instanced(this.rockGeo, this.materials.rocks, rocks, rockColors);
    const grassMesh = this._instanced(this.grassGeo, this.materials.grass, grass, null);

    if (treeMesh) group.add(treeMesh);
    if (rockMesh) group.add(rockMesh);
    if (grassMesh) group.add(grassMesh);

    // Crystals get their own mesh with an explicit count so we can hide
    // collected ones by zeroing their matrix.
    let cMesh = null;
    if (crystals.length) {
      cMesh = new THREE.InstancedMesh(
        this.crystalGeo,
        this.materials.crystals,
        crystals.length
      );
      cMesh.frustumCulled = true;
      for (let i = 0; i < crystals.length; i++) {
        const it = crystals[i];
        if (it.collected) {
          dummy.matrix.makeScale(0, 0, 0);
        } else {
          dummy.position.set(it.x, it.y + 0.55, it.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1);
          dummy.updateMatrix();
        }
        cMesh.setMatrixAt(i, dummy.matrix);
      }
      cMesh.instanceMatrix.needsUpdate = true;
      group.add(cMesh);
    }

    this.scene.add(group);

    return {
      cx,
      cz,
      key: `${cx},${cz}`,
      originX: ox,
      originZ: oz,
      group,
      terrain,
      roadMesh,
      houseMesh,
      treeMesh,
      rockMesh,
      grassMesh,
      crystalMesh: cMesh,
      crystals,
    };
  }

  _instanced(geo, mat, matrices, colors) {
    if (!matrices.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    if (colors) {
      for (let i = 0; i < colors.length; i++) mesh.setColorAt(i, colors[i]);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    return mesh;
  }

  _disposeChunk(chunk) {
    this.scene.remove(chunk.group);
    chunk.terrain.geometry.dispose();
    if (chunk.roadMesh) chunk.roadMesh.geometry.dispose();
    // house geometry is shared, so only the chunk's own instances go
    if (chunk.treeMesh) chunk.treeMesh.dispose();
    if (chunk.rockMesh) chunk.rockMesh.dispose();
    if (chunk.grassMesh) chunk.grassMesh.dispose();
    if (chunk.crystalMesh) chunk.crystalMesh.dispose();
  }

  // ------------------------------------------------------------ gameplay --
  /** Try to pick up crystals near a world position. Returns collected items. */
  collectNear(x, y, z, radius = 1.8) {
    const found = [];
    const r2 = radius * radius;
    for (const chunk of this.chunks.values()) {
      if (!chunk.crystals.length) continue;
      for (let i = 0; i < chunk.crystals.length; i++) {
        const it = chunk.crystals[i];
        if (it.collected) continue;
        const dx = it.x - x;
        const dy = it.y + 0.6 - y;
        const dz = it.z - z;
        if (dx * dx + dy * dy + dz * dz > r2) continue;
        it.collected = true;
        this._collected.add(it.id);
        this._dummy.matrix.makeScale(0, 0, 0);
        chunk.crystalMesh.setMatrixAt(i, this._dummy.matrix);
        chunk.crystalMesh.instanceMatrix.needsUpdate = true;
        found.push(it);
      }
    }
    return found;
  }

  /** Nearest uncollected crystal, for the objective compass. */
  nearestCrystal(x, z) {
    let best = null;
    let bestD = Infinity;
    for (const chunk of this.chunks.values()) {
      for (const it of chunk.crystals) {
        if (it.collected) continue;
        const d = (it.x - x) ** 2 + (it.z - z) ** 2;
        if (d < bestD) {
          bestD = d;
          best = it;
        }
      }
    }
    return best ? { item: best, distance: Math.sqrt(bestD) } : null;
  }

  setQuality(quality) {
    this.quality = quality;
    // Rebuild everything: segment counts and prop rules changed.
    for (const chunk of this.chunks.values()) this._disposeChunk(chunk);
    this.chunks.clear();
    this.water.visible = true;
  }

  stats() {
    return { chunks: this.chunks.size, collected: this._collected.size };
  }

  dispose() {
    for (const chunk of this.chunks.values()) this._disposeChunk(chunk);
    this.chunks.clear();
    this.scene.remove(this.water);
    this.water.geometry.dispose();
    if (this.lakeGroup) {
      this.scene.remove(this.lakeGroup);
      for (const l of this.lakes) l.geometry.dispose();
      this.lakeGroup.clear();
    }
    this.treeGeo.dispose();
    this.rockGeo.dispose();
    this.grassGeo.dispose();
    this.crystalGeo.dispose();
    this.houseGeo.dispose();
  }
}

export { biomeAt, slopeAt, heightAt, WATER_LEVEL };
