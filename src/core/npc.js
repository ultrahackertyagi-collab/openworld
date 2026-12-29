/**
 * Ambient villagers / travellers.
 *
 * Deliberately dumb AI: a wander state machine with a land-only target picker.
 * Twenty of these cost less than one realtime shadow, and they are what makes
 * an empty procedural island feel like a place people live.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { heightAt, slopeAt, WATER_LEVEL } from './terrain.js';
import { clamp, lerp } from './noise.js';
import { paint } from './props.js';
import { footPlantAngle } from './ik.js';

const PALETTES = [
  { skin: 0xd8a06a, shirt: 0xb8452f, pants: 0x353b52 },
  { skin: 0xc98a5b, shirt: 0x3f7a4a, pants: 0x2f3448 },
  { skin: 0xe0b48c, shirt: 0x8a5aa8, pants: 0x3a3f57 },
  { skin: 0xa9714a, shirt: 0xd99a2b, pants: 0x2b3040 },
  { skin: 0xd8a06a, shirt: 0x2f6fb0, pants: 0x453a52 },
  { skin: 0xc98a5b, shirt: 0xcf5f7a, pants: 0x30364a },
];

let _npcMat = null;
function npcMaterial() {
  if (!_npcMat) _npcMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  return _npcMat;
}

/** Merge torso + head + hair into one mesh so each NPC is only 5 draw calls. */
function buildBody(p) {
  const parts = [];
  const box = (w, h, d, x, y, z, r, g, b) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    geo.translate(x, y, z);
    return paint(geo, r, g, b);
  };

  const shirt = new THREE.Color(p.shirt);
  const skin = new THREE.Color(p.skin);
  const hair = new THREE.Color(0x2a1c12);

  parts.push(box(0.5, 0.62, 0.3, 0, 1.24, 0, shirt.r, shirt.g, shirt.b));
  parts.push(box(0.32, 0.34, 0.32, 0, 1.74, 0, skin.r, skin.g, skin.b));
  parts.push(box(0.35, 0.12, 0.35, 0, 1.92, 0, hair.r, hair.g, hair.b));
  parts.push(box(0.32, 0.38, 0.15, 0, 1.3, -0.21, 0.5, 0.34, 0.18));

  return mergeGeometries(parts, false);
}

function buildLimb(w, h, d, color) {
  const c = new THREE.Color(color);
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(0, -h / 2, 0);
  return paint(geo, c.r, c.g, c.b);
}

export class NpcSystem {
  constructor(scene, count = 12) {
    this.scene = scene;
    this.count = count;
    this.npcs = [];
    this._tmp = new THREE.Vector3();

    this.bodyGeo = PALETTES.map((p) => buildBody(p));
    this.limbGeo = {
      arm: PALETTES.map((p) => buildLimb(0.15, 0.58, 0.16, p.shirt)),
      leg: PALETTES.map((p) => buildLimb(0.18, 0.84, 0.2, p.pants)),
    };
  }

  spawn(px, pz, index = 0) {
    const p = PALETTES[index % PALETTES.length];
    const group = new THREE.Group();

    const body = new THREE.Mesh(this.bodyGeo[index % PALETTES.length], npcMaterial());
    group.add(body);

    const mk = (geo, x, y) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      pivot.add(new THREE.Mesh(geo, npcMaterial()));
      group.add(pivot);
      return pivot;
    };

    const arms = [
      mk(this.limbGeo.arm[index % PALETTES.length], -0.33, 1.48),
      mk(this.limbGeo.arm[index % PALETTES.length], 0.33, 1.48),
    ];
    const legs = [
      mk(this.limbGeo.leg[index % PALETTES.length], -0.13, 0.88),
      mk(this.limbGeo.leg[index % PALETTES.length], 0.13, 0.88),
    ];

    // scatter around the spawn point on land
    let x = px;
    let z = pz;
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 12 + Math.random() * 55;
      const tx = px + Math.cos(a) * r;
      const tz = pz + Math.sin(a) * r;
      const h = heightAt(tx, tz);
      if (h > WATER_LEVEL + 1.5 && slopeAt(tx, tz) < 0.3) {
        x = tx;
        z = tz;
        break;
      }
    }

    const npc = {
      group,
      arms,
      legs,
      x,
      z,
      y: heightAt(x, z),
      yaw: Math.random() * Math.PI * 2,
      targetX: x,
      targetZ: z,
      state: 'idle',
      timer: Math.random() * 3,
      speed: 1.1 + Math.random() * 1.1,
      phase: Math.random() * 6.28,
      palette: p,
    };

    group.position.set(x, npc.y, z);
    this.scene.add(group);
    this.npcs.push(npc);
    return npc;
  }

  init(px, pz) {
    for (let i = 0; i < this.count; i++) this.spawn(px, pz, i);
  }

  _pickTarget(npc, px, pz) {
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 6 + Math.random() * 26;
      const tx = npc.x + Math.cos(a) * r;
      const tz = npc.z + Math.sin(a) * r;
      const h = heightAt(tx, tz);
      if (h < WATER_LEVEL + 1.2) continue;
      if (slopeAt(tx, tz) > 0.32) continue;
      // stay in the neighbourhood of the player so they are always visible
      if (Math.hypot(tx - px, tz - pz) > 110) continue;
      npc.targetX = tx;
      npc.targetZ = tz;
      return true;
    }
    return false;
  }

  update(dt, px, pz) {
    for (const npc of this.npcs) {
      const dxp = npc.x - px;
      const dzp = npc.z - pz;
      const distP = Math.hypot(dxp, dzp);

      // recycle anyone the player has walked away from
      if (distP > 150) {
        const a = Math.random() * Math.PI * 2;
        const r = 55 + Math.random() * 35;
        const tx = px + Math.cos(a) * r;
        const tz = pz + Math.sin(a) * r;
        const h = heightAt(tx, tz);
        if (h > WATER_LEVEL + 1.2) {
          npc.x = tx;
          npc.z = tz;
          npc.targetX = tx;
          npc.targetZ = tz;
        }
      }

      const visible = distP < 130;
      npc.group.visible = visible;
      if (!visible) continue;

      npc.timer -= dt;

      if (npc.state === 'idle') {
        if (npc.timer <= 0) {
          if (this._pickTarget(npc, px, pz)) {
            npc.state = 'walk';
            npc.timer = 6 + Math.random() * 8;
          } else {
            npc.timer = 2;
          }
        }
      } else {
        const dx = npc.targetX - npc.x;
        const dz = npc.targetZ - npc.z;
        const d = Math.hypot(dx, dz);

        if (d < 0.6 || npc.timer <= 0) {
          npc.state = 'idle';
          npc.timer = 1.5 + Math.random() * 4;
        } else {
          const step = npc.speed * dt;
          const nx = npc.x + (dx / d) * step;
          const nz = npc.z + (dz / d) * step;
          const nh = heightAt(nx, nz);
          if (nh > WATER_LEVEL + 0.6) {
            npc.x = nx;
            npc.z = nz;
            npc.y = lerp(npc.y, nh, 1 - Math.exp(-10 * dt));
          } else {
            npc.state = 'idle';
            npc.timer = 1;
          }
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - npc.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.yaw += diff * (1 - Math.exp(-6 * dt));
          npc.phase += dt * npc.speed * 3.4;
        }
      }

      const walking = npc.state === 'walk';
      const swing = walking ? Math.sin(npc.phase) * 0.55 : 0;

      // Single-bone limbs, so full two-bone IK is not available — but the foot
      // can still be aimed at the ground under it. On a slope the planted angle
      // replaces most of the swing, which stops legs disappearing into hills.
      const hipY = npc.y + 0.88;
      const step = 0.28;
      const fx = Math.sin(npc.yaw);
      const fz = Math.cos(npc.yaw);
      const g0 = heightAt(npc.x + fx * step, npc.z + fz * step);
      const g1 = heightAt(npc.x - fx * step, npc.z - fz * step);
      const plant0 = footPlantAngle(hipY, g0, 0.84, swing);
      const plant1 = footPlantAngle(hipY, g1, 0.84, -swing);
      npc.legs[0].rotation.x = plant0;
      npc.legs[1].rotation.x = plant1;
      npc.arms[0].rotation.x = -swing * 0.8;
      npc.arms[1].rotation.x = swing * 0.8;

      npc.group.position.set(npc.x, npc.y, npc.z);
      npc.group.rotation.y = npc.yaw;
    }
  }

  /** Nearest NPC to a point, for the "who is nearby" readout. */
  nearest(px, pz) {
    let best = null;
    let bestD = Infinity;
    for (const npc of this.npcs) {
      const d = (npc.x - px) ** 2 + (npc.z - pz) ** 2;
      if (d < bestD) {
        bestD = d;
        best = npc;
      }
    }
    return best ? { npc: best, distance: Math.sqrt(bestD) } : null;
  }

  setCount(count, px = 0, pz = 0) {
    while (this.npcs.length > count) {
      const npc = this.npcs.pop();
      this.scene.remove(npc.group);
    }
    while (this.npcs.length < count) {
      this.spawn(px, pz, this.npcs.length);
    }
  }

  dispose() {
    for (const npc of this.npcs) this.scene.remove(npc.group);
    this.npcs.length = 0;
  }
}
