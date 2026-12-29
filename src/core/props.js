/**
 * Shared low-poly prop geometry + materials.
 *
 * Everything here is created ONCE and reused by every chunk. Chunks only ever
 * allocate an InstancedMesh that points at these buffers, which is what keeps
 * memory flat while the world streams in and out.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Paint a geometry's vertices with one flat colour (or a vertical gradient). */
export function paint(geo, r, g, b, topTint = null) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const span = Math.max(0.0001, maxY - minY);

  for (let i = 0; i < pos.count; i++) {
    let k = 0;
    if (topTint) {
      k = (pos.getY(i) - minY) / span;
      colors[i * 3] = r + (topTint[0] - r) * k;
      colors[i * 3 + 1] = g + (topTint[1] - g) * k;
      colors[i * 3 + 2] = b + (topTint[2] - b) * k;
    } else {
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Pine tree: trunk + three stacked cones, baked vertex colours. */
export function buildTreeGeometry() {
  const parts = [];

  const trunk = new THREE.CylinderGeometry(0.17, 0.28, 2.2, 5, 1);
  trunk.translate(0, 1.1, 0);
  parts.push(paint(trunk, 0.36, 0.24, 0.15));

  const tiers = [
    { r: 2.25, h: 3.3, y: 2.9 },
    { r: 1.75, h: 2.9, y: 4.6 },
    { r: 1.15, h: 2.4, y: 6.2 },
  ];
  for (const t of tiers) {
    const cone = new THREE.ConeGeometry(t.r, t.h, 6, 1);
    cone.translate(0, t.y, 0);
    // dark at the base of each tier, brighter at the tip -> readable shape
    parts.push(paint(cone, 0.15, 0.3, 0.14, [0.28, 0.5, 0.24]));
  }

  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

/** A chunky rock: jittered icosahedron, flat shaded by the material. */
export function buildRockGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const pos = geo.attributes.position;
  // Deterministic per-vertex squash so it reads as a boulder, not a die.
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const k = 0.78 + ((Math.sin(x * 12.9 + y * 7.7 + z * 3.3) + 1) / 2) * 0.42;
    pos.setXYZ(i, x * k * 1.15, y * k * 0.72, z * k);
  }
  geo.computeVertexNormals();
  return paint(geo, 0.44, 0.45, 0.47, [0.6, 0.61, 0.63]);
}

/** Grass tuft: three crossed blades, no alpha test needed (cheap on mobile). */
export function buildGrassGeometry() {
  const parts = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI;
    const w = 0.075;
    const h = 0.55 + i * 0.09;
    const geo = new THREE.BufferGeometry();
    const verts = new Float32Array([
      Math.cos(a) * -w, 0, Math.sin(a) * -w,
      Math.cos(a) * w, 0, Math.sin(a) * w,
      Math.cos(a) * 0.02, h, Math.sin(a) * 0.02,
    ]);
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    parts.push(paint(geo, 0.2, 0.34, 0.14, [0.42, 0.58, 0.22]));
  }
  return mergeGeometries(parts, false);
}

/** Collectible crystal: elongated octahedron. */
/**
 * A house: box body + pyramid roof, baked vertex colours. The base is 1x1
 * footprint with the body 1 tall and the roof 0.5 tall, so an instance scales
 * it to any building size. Used to populate the real city locations.
 */
export function buildHouseGeometry() {
  const parts = [];
  const body = new THREE.BoxGeometry(1, 1, 1);
  body.translate(0, 0.5, 0);
  parts.push(paint(body, 0.86, 0.82, 0.74));
  const roof = new THREE.ConeGeometry(0.78, 0.5, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 1.25, 0);
  parts.push(paint(roof, 0.6, 0.22, 0.18));
  const merged = mergeGeometries(parts, false);
  merged.computeVertexNormals();
  return merged;
}

export function buildCrystalGeometry() {
  const geo = new THREE.OctahedronGeometry(0.42, 0);
  geo.scale(1, 1.9, 1);
  return geo;
}

/** Small pickup marker ring, laid flat on the ground. */
export function buildRingGeometry() {
  const geo = new THREE.RingGeometry(0.7, 1.05, 20);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

/**
 * Soft round contact shadow. One quad per character instead of a shadow map:
 * the standard trick for keeping an open world at 30 fps on a phone.
 */
export function buildBlobShadow() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  const geo = new THREE.CircleGeometry(0.62, 14);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.42,
    fog: false,
  });
  return { geo, mat };
}

/**
 * Procedural water texture: soft streaks that scroll. Costs one 128x128
 * canvas and zero network requests.
 */
export function buildWaterTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#2f6f8f';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 220; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 6 + Math.random() * 26;
    const h = 1 + Math.random() * 2.5;
    const a = 0.04 + Math.random() * 0.09;
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(48, 48);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Materials. Lambert (not Standard) on purpose: no PBR math per pixel, which
 * is the single biggest win on budget Android GPUs.
 */
export function createMaterials() {
  const terrain = new THREE.MeshLambertMaterial({ vertexColors: true });

  const trees = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const rocks = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const grass = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });

  const crystals = new THREE.MeshLambertMaterial({
    color: 0x8ef4ff,
    emissive: 0x1d7f96,
    emissiveIntensity: 1.1,
  });

  const water = new THREE.MeshLambertMaterial({
    color: 0x9fd8ea,
    map: buildWaterTexture(),
    transparent: true,
    opacity: 0.86,
  });

  const npcRobe = new THREE.MeshLambertMaterial({ color: 0xffffff });

  // asphalt: a flat dark grey ribbon draped over the terrain. polygonOffset
  // pushes it just under the terrain surface so it never z-fights with the
  // ground it is painted on.
  const roads = new THREE.MeshLambertMaterial({
    color: 0x33363b,
    flatShading: true,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // houses: baked vertex colours (walls + roof), tinted per instance so a town
  // is not one flat colour.
  const houses = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

  return { terrain, trees, rocks, grass, crystals, water, npcRobe, roads, houses };
}
