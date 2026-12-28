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
import { hash2i } from './noise.js';
import {
  buildTreeGeometry,
  buildRockGeometry,
  buildGrassGeometry,
  buildCrystalGeometry,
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

    this._dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this._collected = new Set();
    this.time = 0;

    /** Set before the first prime() to seed extra loot around the spawn. */
    this.spawnHint = null;

    this._buildWater();
  }

  // ---------------------------------------------------------------- water --
  _buildWater() {
    const geo = new THREE.PlaneGeometry(2400, 2400, 1, 1);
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

    // --- props ------------------------------------------------------------
    const trees = [];
    const treeColors = [];
    const rocks = [];
    const rockColors = [];
    const grass = [];
    const crystals = [];
    const dummy = this._dummy;
    const col = this._color;

    for (let gz = 0; gz < SCATTER_CELLS; gz++) {
      for (let gx = 0; gx < SCATTER_CELLS; gx++) {
        const hx = hash2i(cx * 71 + gx, cz * 53 + gz, 11);
        const hz = hash2i(cx * 29 + gx, cz * 97 + gz, 12);
        const wx = ox + (gx + hx) * CELL_SIZE;
        const wz = oz + (gz + hz) * CELL_SIZE;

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
    this.treeGeo.dispose();
    this.rockGeo.dispose();
    this.grassGeo.dispose();
    this.crystalGeo.dispose();
  }
}

export { biomeAt, slopeAt, heightAt, WATER_LEVEL };
