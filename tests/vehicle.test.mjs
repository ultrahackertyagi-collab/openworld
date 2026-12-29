/**
 * Vehicle roster and driving tests.
 *
 * The roster is the product: 1,500+ real machines, each one a distinct entry
 * with a real brand and model name. The driving tests below check that the
 * physics actually moves a machine, that fuel runs out, and that each domain
 * (ground, air, water, rail) does something sensible.
 *
 * No WebGL needed: a vehicle is a merged geometry plus a mesh, and the scene is
 * stubbed, so all of this runs in plain Node.
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import {
  VEHICLES, VEHICLES_BY_CAT, CATEGORIES, CATEGORY_COUNTS, TOTAL_VEHICLES,
  vehicleById,
} from '../src/data/vehicles.js';
import { RECIPES, AIR_KINDS, WATER_KINDS, RAIL_KINDS, DISPLAY_KINDS, buildVehicleGeometry } from '../src/core/vehicleModels.js';
import { Vehicle, VehicleSystem, tuningFor, paletteFor } from '../src/core/vehicle.js';
import { heightAt, WATER_LEVEL, findSpawn, roadFactorAt } from '../src/core/terrain.js';
import { lonLatToWorld } from '../src/core/geo.js';
import { MAJOR } from '../src/data/roads.js';

const stubScene = { add() {}, remove() {} };

/** A vehicle with a specific kind, for driving tests. */
function make(kind, x, z, yaw = 0) {
  const spec = VEHICLES.find((v) => v.kind === kind);
  assert.ok(spec, `roster should contain a ${kind}`);
  return new Vehicle(spec, stubScene, x, z, yaw);
}

test('the roster covers the whole Indian transport spectrum', () => {
  assert.ok(TOTAL_VEHICLES > 1000, `expected 1,000+ vehicles, got ${TOTAL_VEHICLES}`);
  assert.equal(CATEGORIES.length, 14, 'fourteen categories');

  for (const c of CATEGORIES) {
    assert.ok(CATEGORY_COUNTS[c.id] > 0, `${c.id} should not be empty`);
  }

  // the endpoints the brief asked for
  assert.ok(VEHICLES.some((v) => v.name.includes('Bullock Cart')), 'a bullock cart exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('PSLV')), 'a PSLV exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('GSLV')), 'a GSLV exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('Vande Bharat')), 'a Vande Bharat exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('Tejas')), 'a Tejas fighter exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('Tata Ace')), 'a Tata Ace exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('Activa')), 'an Activa exists');
  assert.ok(VEHICLES.some((v) => v.name.includes('Mahindra Thar')), 'a Thar exists');
});

test('every vehicle is a real, distinct machine', () => {
  const names = new Set();
  for (const v of VEHICLES) {
    assert.ok(v.brand && v.model, `missing brand/model: ${v.id}`);
    assert.ok(v.name.length > 2, `name too short: ${v.name}`);
    assert.ok(!names.has(v.name), `duplicate vehicle name: ${v.name}`);
    names.add(v.name);
    assert.ok(CATEGORIES.some((c) => c.id === v.cat), `unknown category ${v.cat} on ${v.name}`);
    assert.ok(v.tier >= 1 && v.tier <= 5, `tier out of range on ${v.name}`);
  }
  assert.equal(names.size, VEHICLES.length);
});

test('every kind in the roster has a 3D silhouette', () => {
  const kinds = new Set(VEHICLES.map((v) => v.kind));
  for (const k of kinds) {
    assert.ok(RECIPES[k], `no geometry recipe for kind ${k}`);
  }
  // and every recipe is used by something
  for (const k of Object.keys(RECIPES)) {
    assert.ok(kinds.has(k), `recipe ${k} is never used`);
  }
});

test('every silhouette builds real geometry', () => {
  const colours = { paint: [0.8, 0.2, 0.2], accent: [0.2, 0.2, 0.8], glass: [0.3, 0.4, 0.5] };
  for (const k of Object.keys(RECIPES)) {
    const built = buildVehicleGeometry(k, colours);
    assert.ok(built, `recipe ${k} returned nothing`);
    assert.ok(built.geo.attributes.position.count > 0, `${k} has no vertices`);
    assert.ok(built.geo.attributes.color, `${k} has no vertex colours`);
    assert.ok(built.len > 0.3 && built.wid > 0.2 && built.hgt > 0.2,
      `${k} has a degenerate size: ${built.len}x${built.wid}x${built.hgt}`);
    // a vehicle must not be absurdly huge
    assert.ok(built.len < 400, `${k} is ${built.len} m long`);
  }
});

test('geometry scales with the machine it represents', () => {
  const colours = { paint: [1, 0, 0], accent: [0, 0, 1], glass: [0, 0, 0] };
  const size = (k) => buildVehicleGeometry(k, colours);

  const hatch = size('hatchback');
  const hyper = size('hypercar');
  const bus = size('busCoach');
  const plane = size('planeAirliner');
  const rocket = size('rocketHeavy');
  const bike = size('motoStandard');

  assert.ok(hatch.len > 3 && hatch.len < 5, `hatchback ${hatch.len} m`);
  assert.ok(hyper.hgt < hatch.hgt, 'a hypercar is lower than a hatchback');
  assert.ok(bus.len > 10 && bus.len < 16, `coach ${bus.len} m`);
  assert.ok(bus.hgt > hatch.hgt, 'a coach is taller than a car');
  assert.ok(plane.len > 25, `airliner ${plane.len} m`);
  assert.ok(rocket.hgt > 40, `heavy rocket ${rocket.hgt} m`);
  assert.ok(bike.len < 3, `motorcycle ${bike.len} m`);
  assert.ok(bike.wid < 1.2, `motorcycle ${bike.wid} m wide`);
});

test('tuning is sane for every vehicle', () => {
  const domains = new Set();
  for (const v of VEHICLES) {
    const t = tuningFor(v);
    domains.add(t.domain);
    assert.ok(t.maxSpeed > 0, `${v.name} has no top speed`);
    assert.ok(t.maxSpeed < 400, `${v.name} top speed ${t.maxSpeed} m/s is absurd`);
    assert.ok(t.accel > 0, `${v.name} cannot accelerate`);
    assert.ok(t.turn > 0, `${v.name} cannot steer`);
    assert.ok(t.tank >= 0, `${v.name} has a negative tank`);
  }
  assert.deepEqual([...domains].sort(), ['air', 'ground', 'rail', 'static', 'water']);
});

test('faster machines are faster', () => {
  const top = (k) => {
    const spec = VEHICLES.find((v) => v.kind === k);
    return tuningFor(spec).maxSpeed;
  };
  assert.ok(top('hypercar') > top('hatchback'), 'a hypercar beats a hatchback');
  assert.ok(top('hatchback') > top('autoRickshaw'), 'a car beats an auto');
  assert.ok(top('autoRickshaw') > top('cartAnimal'), 'an auto beats a bullock cart');
  assert.ok(top('planeFighter') > top('planeAirliner'), 'a fighter beats an airliner');
  assert.ok(top('trainHighSpeed') > top('tractor'), 'a fast train beats a tractor');
  assert.ok(top('shipCargo') < top('jetSki'), 'a cargo ship is slower than a jet ski');
});

test('palettes are brand-aware', () => {
  const isro = paletteFor(VEHICLES.find((v) => v.model === 'PSLV'));
  assert.deepEqual(isro.paint, [0.93, 0.93, 0.94], 'ISRO hardware is white');

  const rail = paletteFor(VEHICLES.find((v) => v.model === 'WAP-5'));
  assert.notDeepEqual(rail.paint, isro.paint, 'railways have their own livery');

  const navy = paletteFor(VEHICLES.find((v) => v.model === 'INS Vikrant'));
  assert.ok(navy.paint[0] < 0.35, 'naval vessels are grey');

  for (const v of VEHICLES) {
    const p = paletteFor(v);
    assert.ok(p.paint && p.accent && p.glass, `${v.name} has an incomplete palette`);
  }
});

test('a car drives when you hold throttle', () => {
  const s = findSpawn();
  const v = make('hatchback', s.x, s.z, 0);
  const input = { moveX: 0, moveY: 1, brake: false, lift: 0 };
  v.driven = true;

  const startX = v.x;
  const startZ = v.z;
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 5; i++) v.update(dt, input);

  const travelled = Math.hypot(v.x - startX, v.z - startZ);
  assert.ok(travelled > 40, `a car should cover more than 40 m in 5 s, got ${travelled.toFixed(1)}`);
  assert.ok(v.speed > 5, `car should be moving, speed ${v.speed.toFixed(1)} m/s`);
  assert.ok(v.speed <= v.tune.maxSpeed * 1.05, 'car should not exceed its top speed');
  assert.equal(Number.isFinite(v.x), true);
  assert.equal(Number.isFinite(v.y), true);
});

test('steering turns the vehicle', () => {
  const s = findSpawn();
  const v = make('sedan', s.x, s.z, 0);
  v.driven = true;
  const dt = 1 / 60;

  // get up to speed first
  for (let i = 0; i < 120; i++) v.update(dt, { moveX: 0, moveY: 1, brake: false, lift: 0 });
  const yaw0 = v.yaw;
  for (let i = 0; i < 60; i++) v.update(dt, { moveX: 1, moveY: 1, brake: false, lift: 0 });

  assert.ok(Math.abs(v.yaw - yaw0) > 0.2, `steering should change yaw (${yaw0} -> ${v.yaw})`);
});

test('ground vehicles stay on the ground', () => {
  const s = findSpawn();
  const v = make('suv', s.x, s.z, 0.6);
  v.driven = true;
  const dt = 1 / 60;

  for (let i = 0; i < 60 * 4; i++) {
    v.update(dt, { moveX: 0.2, moveY: 1, brake: false, lift: 0 });
    const ground = heightAt(v.x, v.z);
    const gap = v.y - ground;
    assert.ok(gap > -1.5, `vehicle sank into the terrain (gap ${gap.toFixed(2)})`);
    assert.ok(gap < 3, `vehicle floated off the terrain (gap ${gap.toFixed(2)})`);
    assert.ok(Number.isFinite(v.y), 'y became NaN');
  }
});

test('fuel burns down and stops the vehicle', () => {
  const s = findSpawn();
  const v = make('hatchback', s.x, s.z, 0);
  v.driven = true;
  v.fuel = 0.6; // nearly empty
  const dt = 1 / 60;

  for (let i = 0; i < 60 * 20; i++) v.update(dt, { moveX: 0, moveY: 1, brake: false, lift: 0 });

  assert.equal(v.fuel, 0, 'the tank should run dry');
  assert.ok(Math.abs(v.speed) < 1, `an empty tank should stop the car (speed ${v.speed.toFixed(2)})`);
});

test('bicycles and bullock carts need no fuel', () => {
  for (const k of ['bicycle', 'bicycleE', 'cartAnimal', 'tonga', 'rickshawCycle', 'rickshawE']) {
    const spec = VEHICLES.find((v) => v.kind === k);
    const t = tuningFor(spec);
    assert.equal(t.tank, 0, `${spec.name} should not have a tank`);
    assert.equal(t.burn, 0, `${spec.name} should not burn fuel`);
  }
});

test('aircraft climb and stay in the air', () => {
  const s = findSpawn();
  const v = make('planeAirliner', s.x, s.z, 0);
  v.driven = true;
  v.altitude = 60;
  v.speed = v.tune.maxSpeed * 0.5;
  const dt = 1 / 60;

  for (let i = 0; i < 60 * 4; i++) v.update(dt, { moveX: 0, moveY: 1, brake: false, lift: 1 });

  assert.ok(v.altitude > 60, `the plane should climb (altitude ${v.altitude.toFixed(0)})`);
  assert.ok(v.y > heightAt(v.x, v.z) + 20, 'the plane should be well above the ground');
});

test('water vehicles float on water', () => {
  // find somewhere wet: the sea off Mumbai
  const p = lonLatToWorld(72.60, 18.60);
  const ground = heightAt(p.x, p.z);
  assert.ok(ground < WATER_LEVEL, 'test point should be sea');

  const v = make('ferry', p.x, p.z, 0);
  v.driven = true;
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 3; i++) v.update(dt, { moveX: 0, moveY: 1, brake: false, lift: 0 });

  assert.ok(v.y >= WATER_LEVEL - 0.5, `the ferry should sit on the water (y ${v.y.toFixed(1)})`);
});

test('display-only hardware cannot be driven', () => {
  const s = findSpawn();
  const vs = new VehicleSystem(stubScene);
  const sat = make('spacecraft', s.x, s.z, 0);
  vs.vehicles.push(sat);
  assert.equal(vs.nearestDriveable({ x: s.x, z: s.z }, 50), null,
    'a satellite is not something you drive');
});

test('enter and exit move the player', () => {
  const s = findSpawn();
  const vs = new VehicleSystem(stubScene);
  const car = make('hatchback', s.x + 2, s.z, 0);
  vs.vehicles.push(car);

  const entered = vs.enter({ x: s.x, z: s.z });
  assert.ok(entered, 'should get into the car');
  assert.equal(vs.active, car);
  assert.equal(car.driven, true);

  const out = vs.exit();
  assert.ok(out && !out.blocked, 'should step out');
  assert.equal(vs.active, null);
  assert.equal(car.driven, false);
  // stepped out beside the car, not inside it
  assert.ok(Math.hypot(out.x - car.x, out.z - car.z) > 1, 'should be outside the vehicle');
});

test('spawning is deterministic and bounded', () => {
  const s = findSpawn();
  const a = new VehicleSystem(stubScene);
  a.refresh({ x: s.x, z: s.z });
  const first = a.vehicles.map((v) => `${v.spec.name}@${v.x.toFixed(1)},${v.z.toFixed(1)}`).sort();

  const b = new VehicleSystem(stubScene);
  b.refresh({ x: s.x, z: s.z });
  const second = b.vehicles.map((v) => `${v.spec.name}@${v.x.toFixed(1)},${v.z.toFixed(1)}`).sort();

  assert.deepEqual(first, second, 'the same cell should spawn the same machines');
  assert.ok(a.vehicles.length <= 14, 'no more than the slot budget');
  assert.ok(a.vehicles.length > 0, 'something should spawn near the player');
});

test('vehicles stay within their ring and do not pile up', () => {
  const s = findSpawn();
  const vs = new VehicleSystem(stubScene);
  const pos = { x: s.x, z: s.z };
  for (let i = 0; i < 40; i++) {
    vs.update(1 / 60, pos, { moveX: 0, moveY: 0, brake: false, lift: 0 });
    pos.x += 12;
  }
  assert.ok(vs.vehicles.length <= 14, `vehicle count grew to ${vs.vehicles.length}`);
  for (const v of vs.vehicles) {
    const d = Math.hypot(v.x - pos.x, v.z - pos.z);
    assert.ok(d < 1400, `a vehicle was left ${d.toFixed(0)} m behind`);
  }
});

test('roads are faster than open ground', () => {
  // a point exactly on a national-highway vertex must score full surface;
  // the middle of the Thar must score nothing
  const nh = MAJOR[0];
  const mid = nh[Math.floor(nh.length / 2)];
  const onRoad = lonLatToWorld(mid[0], mid[1]);
  const road = roadFactorAt(onRoad.x, onRoad.z);

  const thar = lonLatToWorld(71.5, 27.0);
  const wild = roadFactorAt(thar.x, thar.z);

  assert.ok(road >= 0 && road <= 1, `road factor out of range: ${road}`);
  assert.ok(wild >= 0 && wild <= 1, `road factor out of range: ${wild}`);
  assert.ok(road > 0.9, `a highway vertex should be full surface, got ${road.toFixed(2)}`);
  assert.ok(wild < road, 'the desert should be worse than a national highway');
});

test('the roster is indexed for lookup', () => {
  const v = vehicleById(VEHICLES[0].id);
  assert.ok(v, 'lookup by id works');
  assert.equal(v.id, VEHICLES[0].id);
  assert.equal(vehicleById('nope'), null);
  for (const c of CATEGORIES) {
    assert.ok(VEHICLES_BY_CAT[c.id].length > 0, `${c.id} is empty`);
  }
});

test('the kind sets do not overlap in contradictory ways', () => {
  for (const k of AIR_KINDS) {
    assert.ok(!WATER_KINDS.has(k), `${k} cannot be both air and water`);
    assert.ok(!RAIL_KINDS.has(k), `${k} cannot be both air and rail`);
  }
  for (const k of WATER_KINDS) assert.ok(!RAIL_KINDS.has(k), `${k} cannot be both water and rail`);
  for (const k of DISPLAY_KINDS) {
    assert.ok(!AIR_KINDS.has(k), `${k} is display-only`);
    assert.ok(!WATER_KINDS.has(k), `${k} is display-only`);
  }
});

test('every category has a sensible mix of kinds', () => {
  // a category with one silhouette for 300 vehicles would look like clones
  for (const c of CATEGORIES) {
    const kinds = new Set(VEHICLES_BY_CAT[c.id].map((v) => v.kind));
    assert.ok(kinds.size >= 1, `${c.id} has no kinds`);
  }
  assert.ok(new Set(VEHICLES_BY_CAT.car.map((v) => v.kind)).size >= 6, 'cars need several body styles');
  assert.ok(new Set(VEHICLES_BY_CAT.motorcycle.map((v) => v.kind)).size >= 6, 'bikes need several styles');
  assert.ok(new Set(VEHICLES_BY_CAT.truck.map((v) => v.kind)).size >= 5, 'trucks need several bodies');
  assert.ok(new Set(VEHICLES_BY_CAT.rocket.map((v) => v.kind)).size >= 5, 'rockets need several shapes');
});

test('a rocket is much taller than a bus', () => {
  const colours = { paint: [1, 1, 1], accent: [1, 0.5, 0], glass: [0, 0, 0] };
  const rocket = buildVehicleGeometry('rocketHeavy', colours);
  const bus = buildVehicleGeometry('busCoach', colours);
  assert.ok(rocket.hgt > bus.hgt * 8, `rocket ${rocket.hgt} m vs bus ${bus.hgt} m`);
});

test('no vehicle is spawned on the wrong surface', () => {
  const s = findSpawn();
  const vs = new VehicleSystem(stubScene);
  vs.refresh({ x: s.x, z: s.z });
  for (const v of vs.vehicles) {
    const ground = heightAt(v.x, v.z);
    const onWater = ground < WATER_LEVEL;
    if (v.tune.domain === 'water') assert.ok(onWater, `${v.spec.name} spawned on land`);
    else if (v.tune.domain === 'ground') assert.ok(!onWater, `${v.spec.name} spawned in the sea`);
  }
});
