/**
 * Vehicles: driving physics, spawning and enter/exit.
 *
 * The roster in src/data/vehicles.js is the *what* (1,500+ real machines).
 * This file is the *how they behave*: every kind belongs to a domain (ground,
 * air, water, rail or display) and to a performance envelope, and the envelope
 * is scaled by the vehicle's tier. Nothing here is per-vehicle tuned, so adding
 * a model to the roster gives it correct behaviour for free.
 *
 * Spawning is deterministic: a vehicle's existence is a pure function of its
 * world cell and slot, so driving away and back gives you the same truck in the
 * same place instead of a flickering prop.
 */

import * as THREE from 'three';
import { VEHICLES, VEHICLES_BY_CAT, vehicleById } from '../data/vehicles.js';
import { buildVehicleGeometry, AIR_KINDS, WATER_KINDS, RAIL_KINDS, DISPLAY_KINDS } from './vehicleModels.js';
import { heightAt, slopeAt, roadFactorAt, nearestCity, WATER_LEVEL } from './terrain.js';
import { clamp, lerp } from './noise.js';

// ─────────────────────────────────────────────────────────────────────────────
// Envelopes
// ─────────────────────────────────────────────────────────────────────────────

/** Domain → how the machine interacts with the world. */
function domainOf(kind) {
  if (DISPLAY_KINDS.has(kind)) return 'static';
  if (AIR_KINDS.has(kind)) return 'air';
  if (WATER_KINDS.has(kind)) return 'water';
  if (RAIL_KINDS.has(kind)) return 'rail';
  return 'ground';
}

/** Top speed in m/s, per kind. 1 m/s ≈ 3.6 km/h. */
const TOP_SPEED = {
  // animal & hand drawn
  cartAnimal: 2.6, cartCamel: 2.8, tonga: 4.2, thela: 1.6, rickshawHand: 3.0,
  rickshawCycle: 5.0, rickshawE: 11.0, mountAnimal: 3.4,
  // bicycle
  bicycle: 6.0, bicycleMt: 6.5, bicycleCity: 5.5, bicycleFold: 5.0, bicycleCargo: 4.5,
  bicycleTandem: 6.5, bicycleKids: 3.0, bicycleTri: 4.5, bicycleE: 8.0, bicycleFixie: 6.5,
  // motorcycle & scooter
  motoStandard: 24.0, motoSport: 46.0, motoCruiser: 33.0, motoAdventure: 38.0,
  scooter: 20.0, scooterMax: 26.0, scooterSport: 32.0, scooterE: 22.0,
  // auto
  autoRickshaw: 14.0, autoCargo: 12.0,
  // car
  hatchback: 32.0, sedan: 40.0, suv: 36.0, mpv: 34.0, jeep: 30.0,
  luxurySedan: 58.0, sportsCar: 72.0, hypercar: 88.0,
  // bus
  busCity: 21.0, busCoach: 32.0, busElectric: 23.0, busSleeper: 32.0,
  schoolBus: 19.0, miniBus: 26.0, busVintage: 19.0,
  // truck
  truckLight: 24.0, truckHeavy: 30.0, truckTipper: 26.0, truckTanker: 26.0,
  truckTrailer: 28.0, truckDumper: 24.0, truckVintage: 19.0,
  // tractor & farm
  tractor: 8.5, tractorMini: 7.5, powerTiller: 5.5, harvester: 9.5,
  farmImplement: 6.5, tractorE: 8.5,
  // construction
  jcb: 9.5, excavator: 6.5, bulldozer: 7.5, loader: 10.5, pickNCarry: 13.0,
  crane: 15.0, roadRoller: 6.5, paver: 5.5, concreteMixer: 13.0, forklift: 8.5,
  telehandler: 13.0, skidSteer: 9.5, compactor: 4.5, pilingRig: 6.5,
  // train
  trainElectric: 46.0, trainDiesel: 41.0, trainHighSpeed: 58.0, metro: 31.0,
  tram: 15.0, toyTrain: 8.5, trainVintage: 26.0, trainFreight: 31.0,
  trainCoach: 42.0, trainMono: 26.0, trainMaglev: 62.0, trainSteam: 21.0,
  // water
  boat: 6.0, ferry: 9.5, catamaran: 12.0, houseboat: 5.0, trawler: 8.5,
  shipCargo: 11.5, cruiseShip: 10.5, navalVessel: 13.5, coastGuard: 11.0,
  kayak: 4.0, jetSki: 15.0, hovercraft: 13.0, yacht: 12.5,
  // airplane
  planeSmall: 46.0, planeRegional: 62.0, planeAirliner: 78.0, planeJet: 72.0,
  planeCargo: 68.0, planeFighter: 98.0, planeTransport: 62.0, planeTrainer: 42.0,
  drone: 21.0, glider: 26.0, planeVintage: 31.0, hotAirBalloon: 4.0,
  // helicopter
  heliLight: 41.0, heliUtility: 47.0, heliHeavy: 36.0, heliAttack: 52.0, heliVintage: 31.0,
};

/** How long, in seconds, to reach top speed from rest. */
const ACCEL_TIME = {
  cartAnimal: 6, cartCamel: 6, tonga: 5, thela: 5, rickshawHand: 5, rickshawCycle: 5,
  rickshawE: 9, mountAnimal: 4, bicycle: 5, bicycleMt: 5, bicycleCity: 5, bicycleFold: 5,
  bicycleCargo: 6, bicycleTandem: 6, bicycleKids: 4, bicycleTri: 6, bicycleE: 5, bicycleFixie: 5,
  motoStandard: 6, motoSport: 4.5, motoCruiser: 6, motoAdventure: 6, scooter: 6,
  scooterMax: 7, scooterSport: 5.5, scooterE: 6, autoRickshaw: 8, autoCargo: 9,
  hatchback: 6, sedan: 6, suv: 7, mpv: 8, jeep: 8, luxurySedan: 5, sportsCar: 4, hypercar: 3.5,
  busCity: 10, busCoach: 9, busElectric: 9, busSleeper: 9, schoolBus: 10, miniBus: 8, busVintage: 11,
  truckLight: 9, truckHeavy: 10, truckTipper: 11, truckTanker: 11, truckTrailer: 11,
  truckDumper: 12, truckVintage: 12, tractor: 7, tractorMini: 7, powerTiller: 6,
  harvester: 8, farmImplement: 6, tractorE: 7, jcb: 7, excavator: 8, bulldozer: 8,
  loader: 7, pickNCarry: 8, crane: 9, roadRoller: 7, paver: 7, concreteMixer: 8,
  forklift: 7, telehandler: 8, skidSteer: 7, compactor: 6, pilingRig: 8,
  trainElectric: 12, trainDiesel: 13, trainHighSpeed: 11, metro: 9, tram: 8, toyTrain: 8,
  trainVintage: 12, trainFreight: 14, trainCoach: 11, trainMono: 10, trainMaglev: 10, trainSteam: 13,
  boat: 6, ferry: 9, catamaran: 8, houseboat: 7, trawler: 9, shipCargo: 16, cruiseShip: 14,
  navalVessel: 12, coastGuard: 11, kayak: 5, jetSki: 5, hovercraft: 7, yacht: 9,
  planeSmall: 8, planeRegional: 9, planeAirliner: 10, planeJet: 7, planeCargo: 10,
  planeFighter: 6, planeTransport: 10, planeTrainer: 8, drone: 5, glider: 8,
  planeVintage: 9, hotAirBalloon: 6,
  heliLight: 7, heliUtility: 8, heliHeavy: 10, heliAttack: 7, heliVintage: 8,
};

/** Brake authority relative to acceleration. */
const BRAKE = 1.7;

/** Yaw rate at low speed, rad/s. Big machines turn slower. */
const TURN_RATE = {
  cartAnimal: 1.1, cartCamel: 1.0, tonga: 1.5, thela: 1.6, rickshawHand: 1.8,
  rickshawCycle: 2.0, rickshawE: 1.7, mountAnimal: 1.5,
  bicycle: 2.6, bicycleMt: 2.4, bicycleCity: 2.6, bicycleFold: 2.8, bicycleCargo: 2.0,
  bicycleTandem: 2.0, bicycleKids: 3.0, bicycleTri: 2.2, bicycleE: 2.4, bicycleFixie: 2.6,
  motoStandard: 2.4, motoSport: 2.6, motoCruiser: 2.0, motoAdventure: 2.2,
  scooter: 2.6, scooterMax: 2.2, scooterSport: 2.5, scooterE: 2.5,
  autoRickshaw: 2.2, autoCargo: 2.0,
  hatchback: 2.0, sedan: 1.9, suv: 1.7, mpv: 1.6, jeep: 1.7,
  luxurySedan: 1.6, sportsCar: 1.9, hypercar: 1.9,
  busCity: 1.1, busCoach: 1.0, busElectric: 1.0, busSleeper: 1.0,
  schoolBus: 1.2, miniBus: 1.5, busVintage: 1.2,
  truckLight: 1.8, truckHeavy: 1.1, truckTipper: 1.1, truckTanker: 1.0,
  truckTrailer: 0.9, truckDumper: 1.0, truckVintage: 1.2,
  tractor: 1.4, tractorMini: 1.5, powerTiller: 1.6, harvester: 1.0,
  farmImplement: 1.4, tractorE: 1.4, jcb: 1.5, excavator: 1.3, bulldozer: 1.2,
  loader: 1.4, pickNCarry: 1.6, crane: 1.1, roadRoller: 1.3, paver: 1.2,
  concreteMixer: 1.2, forklift: 1.8, telehandler: 1.4, skidSteer: 2.2, compactor: 2.0, pilingRig: 1.2,
  trainElectric: 0.9, trainDiesel: 0.9, trainHighSpeed: 0.8, metro: 0.9,
  tram: 1.0, toyTrain: 1.2, trainVintage: 1.0, trainFreight: 0.8,
  trainCoach: 0.9, trainMono: 0.9, trainMaglev: 0.7, trainSteam: 1.0,
  boat: 1.6, ferry: 0.9, catamaran: 1.0, houseboat: 1.0, trawler: 1.0,
  shipCargo: 0.5, cruiseShip: 0.5, navalVessel: 0.6, coastGuard: 0.7,
  kayak: 2.2, jetSki: 2.0, hovercraft: 1.2, yacht: 1.0,
  planeSmall: 1.2, planeRegional: 0.8, planeAirliner: 0.6, planeJet: 0.9,
  planeCargo: 0.6, planeFighter: 1.4, planeTransport: 0.7, planeTrainer: 1.2,
  drone: 2.6, glider: 1.0, planeVintage: 1.0, hotAirBalloon: 0.3,
  heliLight: 2.0, heliUtility: 1.7, heliHeavy: 1.2, heliAttack: 1.9, heliVintage: 1.8,
};

/** Fuel tank in litres; null = no fuel (pedal, animal, electric-free). */
const TANK = {
  bicycle: 0, bicycleMt: 0, bicycleCity: 0, bicycleFold: 0, bicycleCargo: 0,
  bicycleTandem: 0, bicycleKids: 0, bicycleTri: 0, bicycleFixie: 0, bicycleE: 0,
  cartAnimal: 0, cartCamel: 0, tonga: 0, thela: 0, rickshawHand: 0, mountAnimal: 0,
  scooterE: 0, tractorE: 0, busElectric: 0, rickshawE: 0, rickshawCycle: 0,
  trainElectric: 0,
  trainMaglev: 0, metro: 0, trainMono: 0, hotAirBalloon: 0,
  drone: 0,
};

function tankFor(kind) {
  if (kind in TANK) return TANK[kind];
  if (kind.startsWith('moto') || kind.startsWith('scooter')) return 12;
  if (kind.startsWith('auto')) return 20;
  if (kind === 'hatchback' || kind === 'sedan') return 40;
  if (kind === 'suv' || kind === 'mpv' || kind === 'jeep') return 55;
  if (kind === 'luxurySedan') return 70;
  if (kind === 'sportsCar' || kind === 'hypercar') return 80;
  if (kind.startsWith('bus')) return 200;
  if (kind.startsWith('truck')) return 300;
  if (kind.startsWith('tractor') || kind === 'harvester' || kind === 'farmImplement') return 60;
  if (kind === 'jcb' || kind === 'excavator' || kind === 'bulldozer' || kind === 'loader' ||
      kind === 'pickNCarry' || kind === 'crane' || kind === 'roadRoller' || kind === 'paver' ||
      kind === 'concreteMixer' || kind === 'forklift' || kind === 'telehandler' ||
      kind === 'skidSteer' || kind === 'compactor' || kind === 'pilingRig') return 120;
  if (kind.startsWith('train')) return 500;
  if (kind.startsWith('plane')) return 600;
  if (kind.startsWith('heli')) return 400;
  if (kind.startsWith('ship') || kind === 'cruiseShip' || kind === 'navalVessel') return 5000;
  if (WATER_KINDS.has(kind)) return 60;
  return 40;
}

/** litres per second at full throttle — scaled so a tank lasts ~10 min. */
function burnFor(kind, top) {
  const tank = tankFor(kind);
  if (!tank) return 0;
  return tank / 600;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tuning derived from the roster
// ─────────────────────────────────────────────────────────────────────────────

export function tuningFor(spec) {
  const kind = spec.kind;
  const top = TOP_SPEED[kind] || 20;
  // tier nudges performance inside the envelope (a top-spec variant is quicker)
  const tierScale = 0.90 + (spec.tier - 1) * 0.05;
  const maxSpeed = top * tierScale;
  const accelTime = (ACCEL_TIME[kind] || 8) / tierScale;
  return {
    domain: domainOf(kind),
    maxSpeed,
    accel: maxSpeed / accelTime,
    brake: (maxSpeed / accelTime) * BRAKE,
    turn: (TURN_RATE[kind] || 1.5) / Math.max(0.6, Math.sqrt(maxSpeed / 10)),
    tank: tankFor(kind),
    burn: burnFor(kind, top),
    /** aircraft and helicopters climb; everything else hugs the surface */
    climb: AIR_KINDS.has(kind) ? 1 : 0,
    /** water vehicles need water; ground vehicles need land */
    needsWater: WATER_KINDS.has(kind),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Colours
// ─────────────────────────────────────────────────────────────────────────────

const PAINTS = [
  [0.82, 0.16, 0.14], [0.10, 0.32, 0.68], [0.92, 0.92, 0.93], [0.13, 0.14, 0.17],
  [0.16, 0.46, 0.30], [0.94, 0.70, 0.08], [0.44, 0.26, 0.60], [0.86, 0.42, 0.10],
  [0.20, 0.58, 0.66], [0.62, 0.12, 0.30], [0.35, 0.38, 0.44], [0.90, 0.55, 0.18],
  [0.08, 0.24, 0.36], [0.70, 0.70, 0.72], [0.50, 0.08, 0.12], [0.24, 0.40, 0.18],
];

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0);
}

const NAVY = [0.20, 0.24, 0.30];
const RAIL_BLUE = [0.10, 0.22, 0.48];
const RAIL_RED = [0.72, 0.14, 0.14];
const WHITE_PAINT = [0.93, 0.93, 0.94];

/** Paint / accent / glass for a vehicle, brand-aware so liveries read right. */
export function paletteFor(spec) {
  const n = spec.name;
  const h = hash(n);

  // ISRO hardware is white with orange bands
  if (spec.cat === 'rocket') {
    return { paint: WHITE_PAINT, accent: [0.90, 0.45, 0.10], glass: [0.30, 0.45, 0.65] };
  }
  // Indian Railways: blue stock, red accents, yellow on the premium rakes
  if (spec.brand === 'Indian Railways') {
    const premium = /Vande|Tejas|Gatimaan|Rajdhani|Shatabdi|Duronto|Humsafar/.test(n);
    return {
      paint: premium ? [0.86, 0.86, 0.88] : RAIL_BLUE,
      accent: premium ? [0.86, 0.62, 0.10] : RAIL_RED,
      glass: [0.26, 0.40, 0.56],
    };
  }
  // Navy and coast guard are grey
  if (spec.brand === 'Navy' || spec.brand === 'Coast Guard') {
    return { paint: NAVY, accent: [0.30, 0.34, 0.40], glass: [0.30, 0.42, 0.52] };
  }
  // City buses keep their operator colours
  if (spec.cat === 'bus' && spec.brand !== 'Volvo' && spec.brand !== 'Scania') {
    const civic = [
      ['DTC', [0.86, 0.30, 0.12]], ['BEST', [0.86, 0.22, 0.16]],
      ['BMTC', [0.90, 0.62, 0.10]], ['MTS', [0.72, 0.16, 0.20]],
      ['TSRTC', [0.16, 0.42, 0.68]], ['APSRTC', [0.16, 0.50, 0.32]],
      ['KSRTC', [0.72, 0.14, 0.18]], ['MSRTC', [0.80, 0.24, 0.16]],
      ['Gujarat', [0.20, 0.48, 0.66]], ['Kolkata', [0.80, 0.24, 0.20]],
      ['Chennai', [0.16, 0.44, 0.66]],
    ];
    for (const [b, p] of civic) if (spec.brand === b) return { paint: p, accent: [0.95, 0.95, 0.96], glass: [0.30, 0.44, 0.58] };
  }
  // Two-wheelers wear the maker's signature colour
  if (spec.brand === 'Royal Enfield') return { paint: [0.16, 0.15, 0.14], accent: [0.72, 0.52, 0.16], glass: [0.3, 0.4, 0.5] };
  if (spec.brand === 'Harley-Davidson') return { paint: [0.10, 0.10, 0.11], accent: [0.55, 0.55, 0.58], glass: [0.3, 0.4, 0.5] };
  if (spec.brand === 'Vespa' || spec.brand === 'Lambretta') return { paint: [0.86, 0.80, 0.62], accent: [0.24, 0.26, 0.28], glass: [0.3, 0.4, 0.5] };
  if (spec.brand === 'KTM') return { paint: [0.12, 0.12, 0.13], accent: [0.90, 0.55, 0.05], glass: [0.3, 0.4, 0.5] };
  if (spec.brand === 'Ducati') return { paint: [0.78, 0.10, 0.10], accent: [0.14, 0.14, 0.15], glass: [0.3, 0.4, 0.5] };
  if (spec.brand === 'Ola Electric' || spec.brand === 'Ather') return { paint: [0.90, 0.90, 0.91], accent: [0.14, 0.55, 0.72], glass: [0.3, 0.4, 0.5] };

  const paint = PAINTS[h % PAINTS.length];
  const accent = PAINTS[(h >>> 5) % PAINTS.length];
  return { paint, accent, glass: [0.30, 0.44, 0.58] };
}

// ─────────────────────────────────────────────────────────────────────────────
// A single vehicle
// ─────────────────────────────────────────────────────────────────────────────

let GEOMETRY_CACHE = new Map();

export class Vehicle {
  constructor(spec, scene, x, z, yaw) {
    this.spec = spec;
    this.scene = scene;
    this.tune = tuningFor(spec);
    this.colours = paletteFor(spec);

    const key = `${spec.kind}|${this.colours.paint.join(',')}|${this.colours.accent.join(',')}`;
    let built = GEOMETRY_CACHE.get(key);
    if (!built) {
      built = buildVehicleGeometry(spec.kind, this.colours);
      GEOMETRY_CACHE.set(key, built);
    }
    this.built = built;

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.mesh = new THREE.Mesh(built.geo, mat);
    this.mesh.matrixAutoUpdate = false;
    scene.add(this.mesh);

    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.speed = 0;
    this.altitude = 0;
    this.fuel = this.tune.tank;
    this.driven = false;
    this.len = built.len;
    this.wid = built.wid;
    this.hgt = built.hgt;
    this.wheels = built.wheels;
    this.wheelSpin = 0;

    this._place();
  }

  get pos() {
    return { x: this.x, y: this.y, z: this.z };
  }

  _place() {
    const t = this.tune;
    if (t.domain === 'air') {
      const g = heightAt(this.x, this.z);
      // parked aircraft sit on the apron; only the driven one climbs
      this.y = g + (this.driven ? Math.max(this.altitude, 12) : 0.05);
    } else if (t.domain === 'water') {
      this.y = Math.max(heightAt(this.x, this.z), WATER_LEVEL) + 0.2;
    } else if (t.domain === 'rail') {
      this.y = heightAt(this.x, this.z) + 0.1;
    } else {
      this.y = heightAt(this.x, this.z) + 0.05;
    }
    // orient to the ground so wheels sit on the slope
    const pitch = this._groundPitch();
    const roll = this._groundRoll();
    this.mesh.position.set(this.x, this.y, this.z);
    this.mesh.rotation.set(0, this.yaw, 0);
    if (t.domain === 'ground' || t.domain === 'rail') {
      this.mesh.rotation.x = pitch;
      this.mesh.rotation.z = roll;
    }
    this.mesh.updateMatrix();
  }

  _groundPitch() {
    const t = this.tune;
    if (t.domain !== 'ground' && t.domain !== 'rail') return 0;
    const half = Math.max(0.6, this.len * 0.42);
    const dx = Math.sin(this.yaw) * half;
    const dz = Math.cos(this.yaw) * half;
    const hF = heightAt(this.x + dx, this.z + dz);
    const hB = heightAt(this.x - dx, this.z - dz);
    return -Math.atan2(hF - hB, half * 2) * 0.85;
  }

  _groundRoll() {
    const t = this.tune;
    if (t.domain !== 'ground' && t.domain !== 'rail') return 0;
    const half = Math.max(0.4, this.wid * 0.42);
    const dx = Math.cos(this.yaw) * half;
    const dz = -Math.sin(this.yaw) * half;
    const hL = heightAt(this.x + dx, this.z + dz);
    const hR = heightAt(this.x - dx, this.z - dz);
    return Math.atan2(hL - hR, half * 2) * 0.85;
  }

  /** Advance one frame. `input` is the merged keyboard/touch state. */
  update(dt, input) {
    const t = this.tune;
    const drive = this.driven;

    // ---- throttle / brake ------------------------------------------------
    let throttle = 0;
    let steer = 0;
    let lift = 0;

    if (drive && input) {
      throttle = clamp(input.moveY, -1, 1);
      steer = clamp(input.moveX, -1, 1);
      lift = input.lift || 0;
      if (input.brake) throttle = 0;
    }

    // ---- surface ---------------------------------------------------------
    let surface = 1;
    if (t.domain === 'ground') {
      surface = lerp(0.55, 1.0, roadFactorAt(this.x, this.z));
      const s = slopeAt(this.x, this.z);
      surface *= clamp(1.15 - s * 0.9, 0.35, 1.15);
    }

    // ---- longitudinal ----------------------------------------------------
    const maxSpeed = t.maxSpeed * surface;
    const accel = t.accel * (throttle >= 0 ? 1 : 1.4);
    const target = throttle * maxSpeed;

    if (this.fuel <= 0 && t.tank > 0) {
      // out of fuel: coast to a stop
      this.speed -= Math.sign(this.speed) * t.accel * 0.9 * dt;
      if (Math.abs(this.speed) < 0.05) this.speed = 0;
    } else if (throttle !== 0) {
      const dv = target - this.speed;
      const step = accel * dt * (throttle > 0 ? 1 : 1);
      if (Math.abs(dv) <= step) this.speed = target;
      else this.speed += Math.sign(dv) * step;
    } else {
      // engine braking / rolling resistance
      const decel = t.accel * (t.domain === 'air' ? 0.25 : 0.7) * dt;
      if (Math.abs(this.speed) <= decel) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * decel;
    }

    // fuel burn only while actually moving under power
    if (t.tank > 0 && Math.abs(this.speed) > 0.4 && throttle !== 0) {
      this.fuel = Math.max(0, this.fuel - t.burn * Math.abs(throttle) * dt * 3);
    }

    // ---- steering --------------------------------------------------------
    if (Math.abs(this.speed) > 0.05) {
      const speedFactor = clamp(1.2 - Math.abs(this.speed) / (t.maxSpeed * 2.2), 0.35, 1.2);
      this.yaw += steer * t.turn * speedFactor * dt * Math.sign(this.speed);
    }

    // ---- integrate -------------------------------------------------------
    const dirX = Math.sin(this.yaw);
    const dirZ = Math.cos(this.yaw);
    this.x += dirX * this.speed * dt;
    this.z += dirZ * this.speed * dt;

    if (t.domain === 'air') {
      this.altitude += (lift * 14 - this.speed * 0.02) * dt;
      this.altitude = clamp(this.altitude, 8, 900);
    }

    // ---- keep it in the world -------------------------------------------
    if (t.domain === 'ground' || t.domain === 'rail') {
      // don't let ground vehicles drive into deep water
      const h = heightAt(this.x, this.z);
      if (h < WATER_LEVEL - 0.6) {
        this.x -= dirX * this.speed * dt;
        this.z -= dirZ * this.speed * dt;
        this.speed *= 0.2;
      }
    }

    // ---- visuals ---------------------------------------------------------
    this.wheelSpin += this.speed * dt;
    this._place();

    return this;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.material.dispose();
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// The system
// ─────────────────────────────────────────────────────────────────────────────

const CELL = 380;          // spawn cell size in metres
const ACTIVE_RADIUS = 500; // keep vehicles within this of the player
const SLOTS = 14;          // vehicles kept alive around the player

/** Cheap deterministic hash → float in [0,1). */
function rand(a, b, c) {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Which category a slot in a given cell is likely to hold. */
function categoryForSlot(cat, r1, r2, r3) {
  // Near cities the mix leans towards people-movers; in the open it is trucks,
  // buses and the occasional aircraft or boat.
  if (cat === 'city') {
    const pool = ['car', 'car', 'car', 'auto', 'motorcycle', 'motorcycle', 'bus', 'truck', 'bicycle', 'animal'];
    return pool[Math.floor(r1 * pool.length)];
  }
  if (cat === 'road') {
    const pool = ['truck', 'truck', 'bus', 'car', 'car', 'motorcycle', 'tractor'];
    return pool[Math.floor(r1 * pool.length)];
  }
  if (cat === 'water') {
    return ['water', 'water', 'water'][Math.floor(r1 * 3)];
  }
  const pool = ['car', 'motorcycle', 'truck', 'tractor', 'construction', 'animal', 'bicycle', 'bus', 'airplane', 'helicopter'];
  return pool[Math.floor(r1 * pool.length)];
}

export class VehicleSystem {
  constructor(scene) {
    this.scene = scene;
    this.vehicles = [];
    this.active = null;      // the vehicle the player is driving
    this._cellCache = new Map();
    this._lastCell = { x: NaN, z: NaN };
  }

  /** All vehicles currently spawned, nearest first. */
  sorted(pos) {
    const out = this.vehicles.slice();
    out.sort((a, b) => {
      const da = (a.x - pos.x) ** 2 + (a.z - pos.z) ** 2;
      const db = (b.x - pos.x) ** 2 + (b.z - pos.z) ** 2;
      return da - db;
    });
    return out;
  }

  /** Closest vehicle the player could step into. */
  nearestDriveable(pos, range = 5) {
    let best = null;
    let bestD = range * range;
    for (const v of this.vehicles) {
      if (v.driven) continue;
      if (v.tune.domain === 'static') continue;
      const d = (v.x - pos.x) ** 2 + (v.z - pos.z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  /** Spawn / despawn to keep SLOTS vehicles around the player. */
  refresh(pos) {
    const cx = Math.floor(pos.x / CELL);
    const cz = Math.floor(pos.z / CELL);

    // drop anything that has drifted out of range
    for (let i = this.vehicles.length - 1; i >= 0; i--) {
      const v = this.vehicles[i];
      if (v.driven) continue;
      if ((v.x - pos.x) ** 2 + (v.z - pos.z) ** 2 > ACTIVE_RADIUS * ACTIVE_RADIUS * 2.6) {
        v.dispose();
        this.vehicles.splice(i, 1);
      }
    }

    if (this.vehicles.length >= SLOTS) return;

    // deterministic candidate slots in the 3x3 cell neighbourhood
    const wanted = [];
    for (let ox = -1; ox <= 1; ox++) {
      for (let oz = -1; oz <= 1; oz++) {
        const gx = cx + ox;
        const gz = cz + oz;
        for (let s = 0; s < 3; s++) {
          const r1 = rand(gx, gz, s * 7 + 1);
          const r2 = rand(gx, gz, s * 7 + 2);
          const r3 = rand(gx, gz, s * 7 + 3);
          const px = (gx + 0.15 + r1 * 0.7) * CELL;
          const pz = (gz + 0.15 + r2 * 0.7) * CELL;
          const d2 = (px - pos.x) ** 2 + (pz - pos.z) ** 2;
          if (d2 > ACTIVE_RADIUS * ACTIVE_RADIUS) continue;
          wanted.push({ px, pz, r3, d2, gx, gz, s });
        }
      }
    }
    wanted.sort((a, b) => a.d2 - b.d2);

    for (const w of wanted) {
      if (this.vehicles.length >= SLOTS) break;
      if (this._taken(w.px, w.pz)) continue;

      const h = heightAt(w.px, w.pz);
      const onWater = h < WATER_LEVEL;
      const near = nearestCity(w.px, w.pz);
      const cityDist = near.distance;

      let where;
      if (onWater) where = 'water';
      else if (cityDist < 2600) where = 'city';
      else if (roadFactorAt(w.px, w.pz) > 0.35) where = 'road';
      else where = 'wild';

      const cat = categoryForSlot(where, w.r3, w.r1, w.r2);
      const pool = VEHICLES_BY_CAT[cat];
      if (!pool || !pool.length) continue;

      // pick deterministically from the category
      const pick = pool[Math.floor(rand(w.gx, w.gz, w.s * 13 + 5) * pool.length) % pool.length];
      const tune = tuningFor(pick);

      // domain sanity: a ship cannot spawn on a mountain, and a jet needs an
      // airfield rather than the middle of a Thar dune
      if (tune.domain === 'water' && !onWater) continue;
      if (tune.domain !== 'water' && onWater) continue;
      if (tune.domain === 'air' && cityDist > 14000) continue;
      if (tune.domain === 'rail' && cityDist > 40000) continue;

      const yaw = rand(w.gx, w.gz, w.s * 17 + 9) * Math.PI * 2;
      const v = new Vehicle(pick, this.scene, w.px, w.pz, yaw);
      this.vehicles.push(v);
    }
  }

  _taken(x, z) {
    for (const v of this.vehicles) {
      if ((v.x - x) ** 2 + (v.z - z) ** 2 < 64) return true;
    }
    return false;
  }

  /** Step into the nearest vehicle. Returns the vehicle or null. */
  enter(pos) {
    if (this.active) return null;
    const v = this.nearestDriveable(pos, 6);
    if (!v) return null;
    v.driven = true;
    if (v.tune.domain === 'air') {
      v.altitude = 70;
      v.speed = v.tune.maxSpeed * 0.55;
    }
    this.active = v;
    return v;
  }

  /** Get out, placing the player beside the vehicle. */
  exit() {
    const v = this.active;
    if (!v) return null;
    if (v.tune.domain === 'air' && v.altitude > 4) {
      return { blocked: true };
    }
    v.driven = false;
    this.active = null;
    // step out to the left of the vehicle
    const ox = Math.cos(v.yaw) * (v.wid / 2 + 1.2);
    const oz = -Math.sin(v.yaw) * (v.wid / 2 + 1.2);
    return { x: v.x + ox, z: v.z + oz };
  }

  /**
   * Update every spawned vehicle; only the driven one takes input.
   *
   * Parked machines are placed once at spawn and then left alone — the terrain
   * under them never moves, so re-evaluating `heightAt` for fourteen vehicles
   * every frame would be pure waste. The spawn ring is also only rebuilt a
   * couple of times a second; the player cannot walk far enough in 16 ms for
   * it to matter.
   */
  update(dt, pos, input) {
    this._refreshTimer = (this._refreshTimer || 0) - dt;
    if (this._refreshTimer <= 0) {
      this._refreshTimer = 0.4;
      this.refresh(pos);
    }

    for (const v of this.vehicles) {
      if (v === this.active) v.update(dt, input);
    }

    // refuel at a city
    if (this.active) {
      const near = nearestCity(this.active.x, this.active.z);
      if (near.distance < 900 && this.active.tune.tank > 0) {
        this.active.fuel = Math.min(this.active.tune.tank, this.active.fuel + this.active.tune.tank * 0.35 * dt);
      }
    }
  }

  /** Speed in km/h of the driven vehicle (0 when on foot). */
  get speedKmh() {
    return this.active ? Math.abs(this.active.speed) * 3.6 : 0;
  }

  /** 0..1 fuel fraction of the driven vehicle. */
  get fuelFraction() {
    const v = this.active;
    if (!v || !v.tune.tank) return -1;
    return v.fuel / v.tune.tank;
  }

  dispose() {
    for (const v of this.vehicles) v.dispose();
    this.vehicles.length = 0;
    this.active = null;
  }
}

/** Convenience: the whole roster, for menus and tests. */
export { VEHICLES, VEHICLES_BY_CAT, vehicleById };
