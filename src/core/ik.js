/**
 * Inverse kinematics for the walk cycle.
 *
 * A leg is two bones — hip to knee, knee to foot. Forward kinematics rotates
 * the hip and hopes the foot lands somewhere sensible; on a slope it plants in
 * mid-air or sinks into the hill. Inverse kinematics turns that around: you say
 * where the foot must be, and the solver works out the hip and knee angles that
 * get it there.
 *
 * The solver is the analytic two-bone solution (law of cosines), which is exact
 * and costs a handful of operations — cheap enough to run for both legs of the
 * player and every villager every frame.
 */

import * as THREE from 'three';
import { clamp } from './noise.js';

/**
 * Solve a two-bone chain so the end lands on (or as near as possible to) target.
 *
 * @param {THREE.Vector3} hip      shoulder/hip position, in the chain's parent space
 * @param {THREE.Vector3} target   where the foot/hand must end up
 * @param {number} lenUpper        hip -> knee
 * @param {number} lenLower        knee -> foot
 * @param {THREE.Vector3} pole     direction the joint should bend towards
 * @param {THREE.Vector3} outKnee  receives the knee position
 * @param {THREE.Vector3} outFoot  receives the (possibly clamped) foot position
 * @returns {{upperAngle:number, lowerAngle:number, reach:number, clamped:boolean}}
 */
export function solveTwoBoneIK(hip, target, lenUpper, lenLower, pole, outKnee, outFoot) {
  const dx = target.x - hip.x;
  const dy = target.y - hip.y;
  const dz = target.z - hip.z;
  const dist = Math.hypot(dx, dy, dz) || 0.0001;

  const maxReach = lenUpper + lenLower;
  const minReach = Math.abs(lenUpper - lenLower) + 0.0001;
  const reach = Math.min(Math.max(dist, minReach), maxReach);
  const clamped = dist > maxReach || dist < minReach;

  // unit vector from hip to target
  const ux = dx / dist;
  const uy = dy / dist;
  const uz = dz / dist;

  // where the foot actually ends up (clamped onto the reachable sphere)
  outFoot.set(hip.x + ux * reach, hip.y + uy * reach, hip.z + uz * reach);

  // law of cosines: angle at the hip between the chain and the target direction
  const cosHip = (lenUpper * lenUpper + reach * reach - lenLower * lenLower) / (2 * lenUpper * reach);
  const hipAngle = Math.acos(Math.min(1, Math.max(-1, cosHip)));

  // angle at the knee (interior), so the bend angle is pi - interior
  const cosKnee = (lenUpper * lenUpper + lenLower * lenLower - reach * reach) / (2 * lenUpper * lenLower);
  const kneeInterior = Math.acos(Math.min(1, Math.max(-1, cosKnee)));

  // build an orthonormal frame: one axis along the target, one along the pole
  let px = pole.x - ux * (pole.x * ux + pole.y * uy + pole.z * uz);
  let py = pole.y - uy * (pole.x * ux + pole.y * uy + pole.z * uz);
  let pz = pole.z - uz * (pole.x * ux + pole.y * uy + pole.z * uz);
  const plen = Math.hypot(px, py, pz);
  if (plen < 0.0001) {
    // pole parallel to the chain — pick any perpendicular
    px = -uy; py = ux; pz = 0;
  } else {
    px /= plen; py /= plen; pz /= plen;
  }

  // knee sits at lenUpper from the hip, rotated hipAngle away from the target
  // axis, towards the pole
  const ca = Math.cos(hipAngle);
  const sa = Math.sin(hipAngle);
  outKnee.set(
    hip.x + (ux * ca + px * sa) * lenUpper,
    hip.y + (uy * ca + py * sa) * lenUpper,
    hip.z + (uz * ca + pz * sa) * lenUpper,
  );

  return {
    upperAngle: hipAngle,
    lowerAngle: Math.PI - kneeInterior,
    reach,
    clamped,
  };
}

/**
 * Convert an IK result into the two rotations a two-segment limb needs.
 *
 * The limb is authored pointing straight down (-Y). `bendAxis` is the axis the
 * joint rotates around; for a leg that is X (swing forward/back), for an arm
 * that is also X. The sign convention matches the walk cycle: positive X
 * rotation swings the limb backwards.
 *
 * @returns {{hip:number, knee:number}} rotation.x for the hip and knee pivots
 */
export function ikToLimbAngles(sol, lenUpper, lenLower, hip, knee, foot) {
  // project onto the sagittal plane (X/Y) — the plane a walk cycle lives in
  const hipToFoot = { x: foot.x - hip.x, y: foot.y - hip.y };
  const hipToKnee = { x: knee.x - hip.x, y: knee.y - hip.y };
  const kneeToFoot = { x: foot.x - knee.x, y: foot.y - knee.y - 0 };

  // angle of the hip->knee vector measured from straight down
  const hipAngle = Math.atan2(hipToKnee.x, -hipToKnee.y);
  // angle of the knee->foot vector measured from straight down
  const footAngle = Math.atan2(kneeToFoot.x, -kneeToFoot.y);

  return {
    hip: hipAngle,
    knee: footAngle - hipAngle,
  };
}

/**
 * A walk cycle that plants each foot on the ground.
 *
 * `phase` runs 0..1 across a stride. Each leg gets a target that moves forward
 * while planted and lifts while swinging, then IK puts the limb there. The
 * result reads as a walk even on a 30° slope, because the foot is always
 * solved to a real ground height.
 */
export class LegCycle {
  constructor(hipHeight, lenUpper, lenLower, stride) {
    this.hipHeight = hipHeight;
    this.lenUpper = lenUpper;
    this.lenLower = lenLower;
    this.stride = stride;

    this._hip = new THREE.Vector3();
    this._target = new THREE.Vector3();
    this._knee = new THREE.Vector3();
    this._foot = new THREE.Vector3();
    this._pole = new THREE.Vector3(0, 0, 1);
  }

  /**
   * @param {number} phase  0..1 stride position
   * @param {number} side   -1 left, +1 right
   * @param {number} hipX   lateral offset of the hip
   * @param {function(number,number):number} groundY  world height at (x, z)
   * @param {number} baseY  hip height above the ground at the body position
   * @param {number} speed  current speed, scales stride length
   * @returns {{hip:number, knee:number, footY:number}}
   */
  solve(phase, side, hipX, groundY, baseY, speed, forwardX, forwardZ) {
    const swing = Math.sin(phase * Math.PI * 2);
    // lift only during the swinging half of the stride
    const lift = Math.max(0, Math.sin(phase * Math.PI * 2)) * 0.22;

    const strideLen = this.stride * Math.min(1, speed / 5);
    const stepX = swing * strideLen;

    // target in the body's local frame: forward along the walk direction
    const tx = hipX + forwardX * stepX;
    const tz = forwardZ * stepX;
    const gy = groundY(tx, tz);
    const ty = Math.max(gy - baseY + 0.06, -this.hipHeight + 0.05) + lift;

    this._hip.set(hipX, 0, 0);
    this._target.set(tx, ty, tz);

    // the knee bends forward, i.e. along the walk direction
    this._pole.set(forwardX, 0, forwardZ);

    const sol = solveTwoBoneIK(
      this._hip, this._target, this.lenUpper, this.lenLower, this._pole,
      this._knee, this._foot,
    );
    const angles = ikToLimbAngles(sol, this.lenUpper, this.lenLower, this._hip, this._knee, this._foot);

    return { hip: angles.hip, knee: angles.knee, footY: this._foot.y, clamped: sol.clamped };
  }
}

/**
 * Terrain-adaptive foot planting for a single-bone limb (used by the villagers,
 * whose limbs are instanced boxes rather than a rigged hierarchy).
 *
 * Returns the rotation.x that puts the end of the limb on the ground, or 0 when
 * the ground is out of reach — in which case the normal swing is used.
 */
export function footPlantAngle(hipY, groundY, limbLen, swing) {
  const drop = hipY - groundY;
  if (drop <= 0.05 || drop >= limbLen) return swing;
  // cos of the angle from vertical that puts the foot exactly on the ground
  const c = drop / limbLen;
  const rest = Math.acos(Math.min(1, Math.max(-1, c)));
  // blend the planted angle with the swing so the stride still reads
  return rest * 0.7 + swing * 0.3;
}

// ─────────────────────────────────────────────────────────────────────────────
// Leg inverse kinematics
// ─────────────────────────────────────────────────────────────────────────────

const LEN_UPPER = 0.43;
const LEN_LOWER = 0.43;

/**
 * Solve a two-bone leg in the YZ plane.
 *
 * The leg hangs from the hip at the origin. `ty` is the foot's height relative
 * to the hip (negative, below it) and `tz` is how far forward it is. Returns the
 * two rotation.x values that put the foot there, with the knee bulging forward
 * the way a human knee does.
 *
 * @returns {{hip:number, knee:number}}
 */
export function solveLegYZ(ty, tz, lenUpper = LEN_UPPER, lenLower = LEN_LOWER) {
  const d = Math.hypot(ty, tz);
  if (d < 0.0001) return { hip: 0, knee: 0 };

  const reach = Math.min(Math.max(d, Math.abs(lenUpper - lenLower) + 0.0005), lenUpper + lenLower - 0.0005);
  const scale = reach / d;
  const tyc = ty * scale;
  const tzc = tz * scale;

  // unit vector toward the (clamped) target
  const uy = tyc / reach;
  const uz = tzc / reach;

  // law of cosines at the hip and the knee
  const cosHip = (lenUpper * lenUpper + reach * reach - lenLower * lenLower) / (2 * lenUpper * reach);
  const hipA = Math.acos(clamp(cosHip, -1, 1));
  const cosKnee = (lenUpper * lenUpper + lenLower * lenLower - reach * reach) / (2 * lenUpper * lenLower);
  const kneeA = Math.PI - Math.acos(clamp(cosKnee, -1, 1));

  // angle of the target from straight down, positive towards +Z (forward)
  const theta = Math.atan2(uz, -uy);

  // the knee bulges forward, so the thigh sits further forward than the target
  const thighAngle = theta + hipA;

  // where the knee actually is
  const kz = Math.sin(thighAngle) * lenUpper;
  const ky = -Math.cos(thighAngle) * lenUpper;

  // and the shin's angle from straight down
  const shinAngle = Math.atan2(tzc - kz, -(tyc - ky));

  // rotation.x positive swings the limb towards -Z, so negate
  return {
    hip: -thighAngle,
    knee: -(shinAngle - thighAngle),
  };
}

