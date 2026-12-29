/**
 * Third-person player: low-poly character, terrain-following physics and a
 * collision-aware orbit camera.
 *
 * Physics is deliberately analytic (no physics engine): we only ever need the
 * height of the ground under one capsule, which is a single noise evaluation.
 * That is what makes 30 fps on a budget phone realistic.
 */

import * as THREE from 'three';
import { heightAt, normalAt, slopeAt, WATER_LEVEL } from './terrain.js';
import { clamp, lerp } from './noise.js';
import { solveLegYZ } from './ik.js';

const _matCache = new Map();
function mat(hex) {
  if (!_matCache.has(hex)) _matCache.set(hex, new THREE.MeshLambertMaterial({ color: hex }));
  return _matCache.get(hex);
}

/**
 * Build a blocky humanoid. Returns the root group plus the pivots we animate.
 * The model faces +Z.
 */
export function buildCharacter(palette = {}) {
  const {
    skin = 0xd8a06a,
    shirt = 0x2f6fb0,
    pants = 0x2c3350,
    hair = 0x2a1c12,
    scale = 1,
  } = palette;

  const root = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.64, 0.3), mat(shirt));
  torso.position.y = 1.24;
  root.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.34), mat(skin));
  head.position.y = 1.75;
  root.add(head);

  const hairMesh = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.13, 0.37), mat(hair));
  hairMesh.position.y = 1.93;
  root.add(hairMesh);

  // backpack, so the silhouette reads as an explorer from behind
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.4, 0.16), mat(0x8a5a2b));
  pack.position.set(0, 1.3, -0.22);
  root.add(pack);

  const limb = (w, h, d, color, x, y) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    mesh.position.y = -h / 2;
    pivot.add(mesh);
    root.add(pivot);
    return pivot;
  };

  const leftArm = limb(0.16, 0.6, 0.17, shirt, -0.35, 1.5);
  const rightArm = limb(0.16, 0.6, 0.17, shirt, 0.35, 1.5);

  // A leg is two bones — hip to knee, knee to foot — so the walk cycle can be
  // solved with inverse kinematics and the foot planted on real ground height
  // instead of swinging through a hillside.
  const leg = (x) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.9, 0);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.43, 0.21), mat(pants));
    upper.position.y = -0.215;
    hip.add(upper);
    const knee = new THREE.Group();
    knee.position.y = -0.43;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.43, 0.19), mat(pants));
    lower.position.y = -0.215;
    knee.add(lower);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.1, 0.3), mat(0x2a2a30));
    foot.position.set(0, -0.43, 0.06);
    knee.add(foot);
    hip.add(knee);
    root.add(hip);
    return { hip, knee };
  };
  const leftLeg = leg(-0.14);
  const rightLeg = leg(0.14);

  root.scale.setScalar(scale);
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
  });

  return { root, parts: { torso, head, hairMesh, pack, leftArm, rightArm, leftLeg, rightLeg } };
}

const WALK_SPEED = 4.7;
const SPRINT_SPEED = 8.4;
const SWIM_SPEED = 2.7;
const JUMP_VELOCITY = 8.6;
const GRAVITY = 24;
const CAMERA_DISTANCE = 6.4;

export class Player {
  constructor(scene, world, input, spawn) {
    this.scene = scene;
    this.world = world;
    this.input = input;

    this.pos = new THREE.Vector3(spawn.x, spawn.h + 0.2, spawn.z);
    this.vel = new THREE.Vector3();
    this.camYaw = Math.PI;
    this.camPitch = 0.3;
    this.camDist = CAMERA_DISTANCE;

    this.grounded = false;
    this.coyote = 0;
    this.inWater = false;
    this.headUnder = false;
    this.sprinting = false;
    this.stamina = 1;
    this.staminaCooldown = 0;
    this.walkPhase = 0;
    this.modelYaw = 0;
    this.distance = 0;
    this.maxAltitude = spawn.h;
    this.landImpact = 0;

    this._normal = new THREE.Vector3();
    this._camTarget = new THREE.Vector3();
    this._camPos = new THREE.Vector3();
    this._camSmooth = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._wish = new THREE.Vector3();
    this._tmp = new THREE.Vector3();

    const built = buildCharacter({ shirt: 0x2f6fb0, pants: 0x2c3350 });
    this.mesh = built.root;
    this.parts = built.parts;
    scene.add(this.mesh);

    // place camera immediately so the first frame is not a jump-cut
    this._updateCamera(1 / 60, true);
  }

  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  /** Ground height directly under the player. */
  groundY(x = this.pos.x, z = this.pos.z) {
    return heightAt(x, z);
  }

  update(dt) {
    const input = this.input;
    const wasGrounded = this.grounded;

    // ---- camera orbit ----------------------------------------------------
    const look = input.consumeLook();
    const sens = 0.0026 * input.sensitivity;
    this.camYaw -= look.x * sens;
    this.camPitch = clamp(this.camPitch + look.y * sens, -0.5, 1.15);

    // ---- desired movement in camera space --------------------------------
    const cp = Math.cos(this.camPitch);
    this._forward.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw));
    this._right.set(-this._forward.z, 0, this._forward.x);

    const mx = input.moveX;
    const my = input.moveY;
    this._wish.set(0, 0, 0);
    if (mx || my) {
      this._wish.addScaledVector(this._forward, my);
      this._wish.addScaledVector(this._right, mx);
      if (this._wish.lengthSq() > 1) this._wish.normalize();
    }

    // ---- ground / water state -------------------------------------------
    const gY = this.groundY();
    const waterDepth = WATER_LEVEL - gY;
    const feetInWater = this.pos.y < WATER_LEVEL + 0.35 && waterDepth > 0.4;
    this.inWater = feetInWater;
    this.headUnder = this.pos.y + 1.7 < WATER_LEVEL;

    // ---- sprint + stamina -----------------------------------------------
    const wantsSprint = input.sprint && this.stamina > 0.02 && !this.inWater;
    this.sprinting = wantsSprint && this._wish.lengthSq() > 0.01;
    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 0.19);
      this.staminaCooldown = 0.7;
    } else {
      this.staminaCooldown = Math.max(0, this.staminaCooldown - dt);
      if (this.staminaCooldown <= 0) this.stamina = Math.min(1, this.stamina + dt * 0.15);
    }

    let maxSpeed = this.sprinting ? SPRINT_SPEED : WALK_SPEED;
    if (this.inWater) maxSpeed = SWIM_SPEED;

    // ---- horizontal acceleration ----------------------------------------
    const accel = this.grounded ? 13 : 3.4;
    const k = 1 - Math.exp(-accel * dt);
    const targetX = this._wish.x * maxSpeed;
    const targetZ = this._wish.z * maxSpeed;
    this.vel.x += (targetX - this.vel.x) * k;
    this.vel.z += (targetZ - this.vel.z) * k;

    // ---- steep slope: slide instead of climbing --------------------------
    if (this.grounded) {
      normalAt(this.pos.x, this.pos.z, this._normal);
      if (this._normal.y < 0.62) {
        const slide = 26 * (1 - this._normal.y);
        this.vel.x += this._normal.x * slide * dt;
        this.vel.z += this._normal.z * slide * dt;
        // extra friction so you cannot just walk up a cliff
        const f = Math.exp(-6 * dt);
        this.vel.x *= f;
        this.vel.z *= f;
      }
    }

    // ---- vertical ---------------------------------------------------------
    if (this.inWater) {
      // buoyancy: bob at the surface, swim strokes push you up
      const surface = WATER_LEVEL + 0.35;
      const depth = surface - this.pos.y;
      this.vel.y += depth * 9 * dt;
      this.vel.y *= Math.exp(-3.2 * dt);
      if (input.jump && this.stamina > 0.05) {
        this.vel.y += 6 * dt;
        this.stamina = Math.max(0, this.stamina - dt * 0.12);
      }
    } else {
      this.vel.y -= GRAVITY * dt;
      if (this.vel.y < -42) this.vel.y = -42;

      if (input.jumpPressed && (this.grounded || this.coyote > 0)) {
        this.vel.y = JUMP_VELOCITY;
        this.grounded = false;
        this.coyote = 0;
        input.jumpPressed = false;
      }
    }

    // ---- integrate --------------------------------------------------------
    const prevY = this.pos.y;
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    this.pos.y += this.vel.y * dt;

    // ---- ground collision -------------------------------------------------
    const newGround = this.groundY();
    const gap = this.pos.y - newGround;

    if (gap <= 0) {
      // landed or walked into a rising slope
      this.pos.y = newGround;
      if (this.vel.y < 0) {
        if (!wasGrounded && this.vel.y < -9) this.landImpact = Math.min(1, -this.vel.y / 22);
        this.vel.y = 0;
      }
      this.grounded = true;
      this.coyote = 0.12;
    } else if (gap < 0.6 && wasGrounded && this.vel.y <= 0.02) {
      // walking down a slope: stick to the ground instead of going airborne
      this.pos.y = newGround;
      this.vel.y = 0;
      this.grounded = true;
      this.coyote = 0.12;
    } else {
      this.coyote = Math.max(0, this.coyote - dt);
      this.grounded = false;
    }

    // ---- bookkeeping ------------------------------------------------------
    const horiz = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded && !this.inWater) {
      this.distance += horiz * dt;
    }
    this.maxAltitude = Math.max(this.maxAltitude, this.pos.y);
    this.landImpact = Math.max(0, this.landImpact - dt * 2.4);

    this._animate(dt, horiz);
    this._updateCamera(dt);
  }

  _animate(dt, horiz) {
    const p = this.parts;
    const speedRatio = clamp(horiz / SPRINT_SPEED, 0, 1);

    if (horiz > 0.4) {
      this.walkPhase += dt * (3.2 + speedRatio * 7.5);
    } else {
      this.walkPhase += dt * 1.2;
    }

    const swing = Math.sin(this.walkPhase) * (0.25 + speedRatio * 0.75);
    const idle = Math.sin(this.walkPhase * 0.8) * 0.04;

    if (this.grounded && !this.inWater) {
      // Inverse kinematics: each foot is aimed at a real ground height, so the
      // stride plants on a slope instead of clipping through it.
      const cy = Math.cos(this.modelYaw);
      const sy = Math.sin(this.modelYaw);
      const groundLocalY = (lx, lz) => {
        const wx = this.pos.x + lx * cy + lz * sy;
        const wz = this.pos.z - lx * sy + lz * cy;
        return heightAt(wx, wz) - this.pos.y;
      };
      const stride = 0.16 + speedRatio * 0.30;
      const solveFoot = (phase, hipX, leg) => {
        const s = Math.sin(phase);
        const lift = Math.max(0, s) * (0.10 + speedRatio * 0.10);
        const lz = s * stride;
        // foot height relative to the hip (which sits 0.9 above the origin)
        const ty = Math.max(groundLocalY(hipX, lz) - 0.9, -0.84) + lift;
        const ik = solveLegYZ(ty, lz);
        leg.hip.rotation.x = ik.hip;
        leg.knee.rotation.x = ik.knee;
      };
      solveFoot(this.walkPhase, -0.14, p.leftLeg);
      solveFoot(this.walkPhase + Math.PI, 0.14, p.rightLeg);

      p.leftArm.rotation.x = -swing * 0.85;
      p.rightArm.rotation.x = swing * 0.85;
      p.torso.position.y = 1.24 + Math.abs(Math.sin(this.walkPhase)) * 0.045 * speedRatio;
      p.torso.rotation.z = Math.sin(this.walkPhase) * 0.03 * speedRatio;
    } else if (this.inWater) {
      // breaststroke-ish paddle
      p.leftArm.rotation.x = -0.9 + Math.sin(this.walkPhase * 1.6) * 0.7;
      p.rightArm.rotation.x = -0.9 - Math.sin(this.walkPhase * 1.6) * 0.7;
      const fl = Math.sin(this.walkPhase * 2.4) * 0.35;
      p.leftLeg.hip.rotation.x = fl;
      p.leftLeg.knee.rotation.x = Math.max(0, fl) * 1.4;
      p.rightLeg.hip.rotation.x = -fl;
      p.rightLeg.knee.rotation.x = Math.max(0, -fl) * 1.4;
      p.torso.rotation.x = 0.9;
    } else {
      // airborne: legs tucked, arms out
      const k = 1 - Math.exp(-8 * dt);
      p.leftLeg.hip.rotation.x = lerp(p.leftLeg.hip.rotation.x, -0.55, k);
      p.leftLeg.knee.rotation.x = lerp(p.leftLeg.knee.rotation.x, 0.9, k);
      p.rightLeg.hip.rotation.x = lerp(p.rightLeg.hip.rotation.x, -0.2, k);
      p.rightLeg.knee.rotation.x = lerp(p.rightLeg.knee.rotation.x, 0.5, k);
      p.leftArm.rotation.x = lerp(p.leftArm.rotation.x, -1.5, 1 - Math.exp(-8 * dt));
      p.rightArm.rotation.x = lerp(p.rightArm.rotation.x, -1.5, 1 - Math.exp(-8 * dt));
      p.torso.rotation.x = lerp(p.torso.rotation.x, 0.1, 1 - Math.exp(-6 * dt));
    }

    if (this.grounded && !this.inWater) {
      p.torso.rotation.x = lerp(p.torso.rotation.x, 0.04 + speedRatio * 0.12, 1 - Math.exp(-8 * dt));
    }

    // land squash
    const squash = this.landImpact * 0.18;
    this.mesh.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);

    // face travel direction
    if (horiz > 0.6) {
      const target = Math.atan2(this.vel.x, this.vel.z);
      let diff = target - this.modelYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.modelYaw += diff * (1 - Math.exp(-11 * dt));
    }

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.modelYaw;
    this.mesh.position.y += Math.sin(this.walkPhase * 0.8) * idle * 0.4;
  }

  _updateCamera(dt, instant = false) {
    const target = this._camTarget.set(this.pos.x, this.pos.y + 1.5, this.pos.z);

    const cp = Math.cos(this.camPitch);
    const sp = Math.sin(this.camPitch);
    const dirX = Math.sin(this.camYaw) * cp;
    const dirY = sp;
    const dirZ = Math.cos(this.camYaw) * cp;

    let dist = this.camDist;
    if (this.inWater) dist *= 0.9;

    // Pull the camera in when a hill is in the way.
    const desired = this._camPos.set(
      target.x + dirX * dist,
      target.y + dirY * dist,
      target.z + dirZ * dist
    );

    const groundAtCam = heightAt(desired.x, desired.z) + 0.55;
    if (desired.y < groundAtCam) desired.y = groundAtCam;

    const smooth = instant ? 1 : 1 - Math.exp(-14 * dt);
    this._camSmooth.lerp(desired, smooth);
    if (instant) this._camSmooth.copy(desired);

    // never let the camera end up under the terrain
    const minY = heightAt(this._camSmooth.x, this._camSmooth.z) + 0.4;
    if (this._camSmooth.y < minY) this._camSmooth.y = minY;

    this.cameraPosition = this._camSmooth.clone();
    this.cameraTarget = target.clone();
  }

  /** Teleport (used when the player falls through the world or respawns). */
  teleport(x, z) {
    this.pos.set(x, heightAt(x, z) + 0.5, z);
    this.vel.set(0, 0, 0);
    this._updateCamera(1 / 60, true);
  }

  state() {
    return {
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      camYaw: this.camYaw,
      speed: this.speed,
      sprinting: this.sprinting,
      grounded: this.grounded,
      inWater: this.inWater,
      headUnder: this.headUnder,
      stamina: this.stamina,
      distance: this.distance,
      maxAltitude: this.maxAltitude,
      slope: slopeAt(this.pos.x, this.pos.z),
    };
  }
}
