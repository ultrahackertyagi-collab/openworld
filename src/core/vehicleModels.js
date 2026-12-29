/**
 * 3D silhouettes for every vehicle kind in the roster.
 *
 * A "kind" is a *shape family*: one hatchback recipe serves 372 cars, one
 * motorcycle recipe serves 268 bikes. Each recipe is a small builder that
 * emits merged geometry with baked vertex colours, so a vehicle costs exactly
 * ONE draw call and no textures.
 *
 * Recipes are pure functions of a colour set, so the same recipe can render a
 * red Splendor and a black Splendor without duplicating buffers. Geometry is
 * cached per (kind + colour set) by the caller.
 *
 * Every recipe returns:
 *   geo    – merged, painted BufferGeometry, origin at the ground contact point
 *   wheels – [{x,y,z,r,w}] used for suspension placement and spin animation
 *   len / wid / hgt – bounding box, used for collision and camera framing
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from './props.js';

const TYRE = [0.06, 0.07, 0.08];
const GLASS = [0.34, 0.54, 0.72];
const METAL = [0.56, 0.58, 0.63];
const DARK = [0.13, 0.14, 0.16];
const WOOD = [0.45, 0.31, 0.18];
const CANVAS = [0.86, 0.80, 0.66];
const RUST = [0.55, 0.28, 0.16];
const WHITE = [0.92, 0.92, 0.93];

/** Small geometry accumulator with bottom-anchored boxes/cylinders. */
class B {
  constructor(c) {
    this.c = c;
    this.p = [];
    this.w = [];
  }
  _add(g, col) {
    this.p.push(paint(g, col[0], col[1], col[2]));
    return this;
  }
  /** Box whose BOTTOM sits at y. */
  box(w, h, d, x, y, z, col, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y + h / 2, z);
    return this._add(g, col);
  }
  /** Box CENTRED at y. */
  ctr(w, h, d, x, y, z, col, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (ry) g.rotateY(ry);
    g.translate(x, y, z);
    return this._add(g, col);
  }
  /** Cylinder, axis Y, BOTTOM at y. */
  cyl(r, h, x, y, z, col, seg = 10, rx = 0, rz = 0) {
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y + h / 2, z);
    return this._add(g, col);
  }
  /** Cylinder, axis Y, CENTRED at y. */
  cylC(r, h, x, y, z, col, seg = 10, rx = 0, rz = 0) {
    const g = new THREE.CylinderGeometry(r, r, h, seg, 1);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    return this._add(g, col);
  }
  cone(r, h, x, y, z, col, seg = 10, rx = 0) {
    const g = new THREE.ConeGeometry(r, h, seg, 1);
    if (rx) g.rotateX(rx);
    g.translate(x, y + h / 2, z);
    return this._add(g, col);
  }
  sph(r, x, y, z, col, seg = 10) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(4, Math.floor(seg / 2)));
    g.translate(x, y, z);
    return this._add(g, col);
  }
  /** Road wheel: tyre (axis X) + hub. Registered for spin animation. */
  wheel(x, y, z, r, w) {
    this.w.push({ x, y, z, r, w });
    const t = new THREE.CylinderGeometry(r, r, w, 12, 1);
    t.rotateZ(Math.PI / 2);
    t.translate(x, y, z);
    this.p.push(paint(t, TYRE[0], TYRE[1], TYRE[2]));
    const hub = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w + 0.02, 8, 1);
    hub.rotateZ(Math.PI / 2);
    hub.translate(x, y, z);
    this.p.push(paint(hub, METAL[0], METAL[1], METAL[2]));
    return this;
  }
  /** Rail bogie / small caster. */
  roller(x, y, z, r) {
    this.wheel(x, y, z, r, 0.22);
    return this;
  }
  done() {
    const geo = mergeGeometries(this.p, false);
    geo.computeVertexNormals();
    // size comes from the real geometry, not from where the wheels happen to be
    geo.computeBoundingBox();
    const size = new THREE.Vector3();
    geo.boundingBox.getSize(size);
    return {
      geo,
      wheels: this.w,
      len: Math.max(0.5, size.x),
      wid: Math.max(0.5, size.z),
      hgt: Math.max(0.5, size.y),
    };
  }
}

/** Four road wheels at the corners of a body of the given footprint. */
function roadWheels(b, len, wid, r, inset = 0.72) {
  const x = len / 2 - (len * (1 - inset)) / 2;
  const z = wid / 2 - 0.18;
  const y = r;
  b.wheel(x, y, z, r, 0.3);
  b.wheel(x, y, -z, r, 0.3);
  b.wheel(-x, y, z, r, 0.3);
  b.wheel(-x, y, -z, r, 0.3);
}

// ─────────────────────────────────────────────────────────────────────────────
// Families — parameterised builders that many kinds share.
// ─────────────────────────────────────────────────────────────────────────────

/** A car: hood, cabin, roof, glass, wheels. Tuned per body style. */
function carBody(c, o) {
  const b = new B(c);
  const L = o.len, W = o.wid, H = o.hgt;
  const r = o.wheelR || Math.max(0.30, H * 0.22);
  const belt = o.belt ?? H * 0.52;
  const nose = o.nose ?? 0.30;
  const tail = o.tail ?? 0.22;
  const cabinF = o.cabinF ?? 0.16;
  const cabinR = o.cabinR ?? 0.34;

  // lower body
  b.box(L, belt - r, W, 0, r, 0, c.paint);
  // hood / bonnet
  b.box(L * nose, Math.max(0.08, belt - r - 0.10), W * 0.96, L / 2 - L * nose / 2, r + (belt - r) - Math.max(0.08, belt - r - 0.10) - 0.02, 0, c.paint);
  // cabin shell
  const cabL = L * (1 - nose - tail);
  b.box(cabL, o.roofH ?? H * 0.34, W * 0.94, L / 2 - L * nose - cabL / 2, belt, 0, c.paint);
  // glass band
  b.box(cabL * 1.01, (o.roofH ?? H * 0.34) * 0.62, W * 0.955, L / 2 - L * nose - cabL / 2, belt + (o.roofH ?? H * 0.34) * 0.16, 0, GLASS);
  // roof
  b.box(cabL * 0.98, 0.06, W * 0.96, L / 2 - L * nose - cabL / 2, belt + (o.roofH ?? H * 0.34), 0, c.accent);
  // boot / rear deck
  b.box(L * tail, 0.16, W * 0.92, -L / 2 + L * tail / 2, belt - 0.16, 0, c.paint);
  // bumpers
  b.box(0.14, 0.16, W, L / 2 - 0.05, r * 0.9, 0, DARK);
  b.box(0.14, 0.16, W, -L / 2 + 0.05, r * 0.9, 0, DARK);
  // headlights + tail lights
  b.ctr(0.06, 0.10, 0.22, L / 2 - 0.03, belt - 0.16, W * 0.30, WHITE);
  b.ctr(0.06, 0.10, 0.22, L / 2 - 0.03, belt - 0.16, -W * 0.30, WHITE);
  b.ctr(0.06, 0.10, 0.20, -L / 2 + 0.03, belt - 0.14, W * 0.32, [0.75, 0.12, 0.10]);
  b.ctr(0.06, 0.10, 0.20, -L / 2 + 0.03, belt - 0.14, -W * 0.32, [0.75, 0.12, 0.10]);
  roadWheels(b, L, W, r, o.wheelInset ?? 0.80);
  const d = b.done();
  return { ...d, seatH: belt + 0.2 };
}

/** A motorcycle / scooter. `style` picks the silhouette. */
function twoWheeler(c, o) {
  const b = new B(c);
  const L = o.len, r = o.wheelR;
  const style = o.style || 'standard';
  const tankY = r + 0.30;

  b.wheel(L / 2 - 0.05, r, 0, r, 0.14);
  b.wheel(-L / 2 + 0.05, r, 0, r, 0.14);

  if (style === 'scooter') {
    b.box(L * 0.62, 0.26, 0.34, 0, r + 0.16, 0, c.paint);
    b.box(L * 0.30, 0.52, 0.30, -L * 0.10, r + 0.30, 0, c.paint);
    b.box(L * 0.16, 0.44, 0.16, -L * 0.26, r + 0.34, 0, c.paint);
    b.ctr(0.05, 0.62, 0.05, -L * 0.30, r + 0.86, 0, DARK);
    b.ctr(0.30, 0.05, 0.30, -L * 0.30, r + 1.16, 0, c.accent);
    b.box(L * 0.22, 0.10, 0.28, L * 0.20, r + 0.34, 0, DARK);
    if (o.apron) b.box(0.10, 0.52, 0.42, L * 0.30, r + 0.20, 0, c.paint);
  } else if (style === 'cruiser') {
    b.box(L * 0.66, 0.20, 0.16, 0, r + 0.34, 0, c.paint);
    b.sph(0.20, L * 0.10, r + 0.52, 0, c.paint, 8);
    b.box(L * 0.30, 0.12, 0.26, -L * 0.16, r + 0.44, 0, DARK);
    b.ctr(0.06, 0.30, 0.06, -L * 0.30, r + 0.62, 0, DARK);
    b.ctr(0.06, 0.72, 0.06, -L * 0.34, r + 0.86, 0, METAL);
    b.ctr(0.44, 0.05, 0.05, -L * 0.34, r + 1.20, 0, METAL);
    b.box(0.10, 0.34, 0.10, L * 0.24, r + 0.34, 0, METAL);
  } else if (style === 'sport') {
    b.box(L * 0.70, 0.26, 0.22, 0, r + 0.40, 0, c.paint);
    b.box(L * 0.34, 0.16, 0.20, L * 0.14, r + 0.60, 0, c.paint);
    b.box(L * 0.30, 0.10, 0.22, -L * 0.18, r + 0.52, 0, DARK);
    b.ctr(0.05, 0.62, 0.05, -L * 0.28, r + 0.90, 0, METAL);
    b.ctr(0.34, 0.05, 0.05, -L * 0.28, r + 1.20, 0, METAL);
    b.box(0.16, 0.30, 0.30, L * 0.26, r + 0.46, 0, c.accent);
  } else if (style === 'adventure') {
    b.box(L * 0.66, 0.24, 0.20, 0, r + 0.42, 0, c.paint);
    b.box(L * 0.28, 0.14, 0.22, L * 0.16, r + 0.60, 0, c.paint);
    b.box(L * 0.30, 0.12, 0.24, -L * 0.16, r + 0.52, 0, DARK);
    b.ctr(0.05, 0.70, 0.05, -L * 0.30, r + 0.94, 0, METAL);
    b.ctr(0.48, 0.05, 0.05, -L * 0.30, r + 1.28, 0, METAL);
    b.box(L * 0.10, 0.22, 0.24, L * 0.30, r + 0.56, 0, DARK);
    if (o.rack) b.box(L * 0.16, 0.04, 0.34, -L * 0.30, r + 0.60, 0, METAL);
  } else {
    // standard commuter bike
    b.box(L * 0.62, 0.22, 0.18, 0, r + 0.36, 0, c.paint);
    b.sph(0.17, L * 0.10, r + 0.50, 0, c.paint, 8);
    b.box(L * 0.26, 0.10, 0.24, -L * 0.16, r + 0.44, 0, DARK);
    b.ctr(0.05, 0.60, 0.05, -L * 0.30, r + 0.80, 0, METAL);
    b.ctr(0.36, 0.05, 0.05, -L * 0.30, r + 1.10, 0, METAL);
  }
  return b.done();
}

/** A bus / coach / van body. */
function busBody(c, o) {
  const b = new B(c);
  const L = o.len, W = o.wid, H = o.hgt;
  const r = o.wheelR || 0.52;
  const floor = o.floor ?? r + 0.34;
  const bodyH = H - floor;

  b.box(L, bodyH, W, 0, floor, 0, c.paint);
  // window band
  b.box(L * 0.94, bodyH * 0.34, W + 0.02, 0, floor + bodyH * 0.42, 0, GLASS);
  // skirt
  b.box(L, floor - r * 0.7, W * 0.98, 0, r * 0.7, 0, DARK);
  // roof unit / AC
  if (o.roofUnit) b.box(L * 0.42, 0.20, W * 0.62, -L * 0.10, floor + bodyH, 0, WHITE);
  // windscreen
  b.box(0.06, bodyH * 0.40, W * 0.92, L / 2 - 0.02, floor + bodyH * 0.42, 0, GLASS);
  // destination board
  b.ctr(0.05, 0.16, W * 0.7, L / 2 - 0.02, floor + bodyH * 0.82, 0, WHITE);
  // bumper + lights
  b.box(0.16, 0.26, W, L / 2 - 0.06, r * 0.8, 0, DARK);
  b.ctr(0.06, 0.14, 0.26, L / 2 - 0.03, floor + 0.16, W * 0.34, WHITE);
  b.ctr(0.06, 0.14, 0.26, L / 2 - 0.03, floor + 0.16, -W * 0.34, WHITE);
  // wheels: 2 axles, or 3 for coaches
  const ax = L / 2 - L * 0.20;
  b.wheel(ax, r, W / 2 - 0.22, r, 0.34);
  b.wheel(ax, r, -W / 2 + 0.22, r, 0.34);
  b.wheel(-ax, r, W / 2 - 0.22, r, 0.34);
  b.wheel(-ax, r, -W / 2 + 0.22, r, 0.34);
  if (o.tridem) {
    b.wheel(-ax * 0.55, r, W / 2 - 0.22, r, 0.34);
    b.wheel(-ax * 0.55, r, -W / 2 + 0.22, r, 0.34);
  }
  return b.done();
}

/** Truck: cab + load bed / box. */
function truckBody(c, o) {
  const b = new B(c);
  const L = o.len, W = o.wid, H = o.hgt;
  const r = o.wheelR || 0.52;
  const cabL = o.cabL ?? L * 0.30;
  const cabH = o.cabH ?? H * 0.62;
  const chassis = r + 0.10;

  // chassis rail
  b.box(L, 0.18, W * 0.9, 0, chassis, 0, DARK);
  // cab
  b.box(cabL, cabH, W, L / 2 - cabL / 2, chassis + 0.18, 0, c.paint);
  b.box(cabL * 0.98, cabH * 0.46, W * 0.96, L / 2 - cabL / 2, chassis + 0.18 + cabH * 0.44, 0, GLASS);
  b.box(0.06, cabH * 0.5, W * 0.9, L / 2 - 0.02, chassis + 0.18 + cabH * 0.42, 0, GLASS);
  // grille + bumper
  b.ctr(0.06, 0.30, W * 0.8, L / 2 - 0.02, chassis + 0.40, 0, DARK);
  b.box(0.14, 0.22, W, L / 2 - 0.05, chassis + 0.02, 0, METAL);
  b.ctr(0.06, 0.12, 0.20, L / 2 - 0.02, chassis + 0.62, W * 0.36, WHITE);
  b.ctr(0.06, 0.12, 0.20, L / 2 - 0.02, chassis + 0.62, -W * 0.36, WHITE);
  // load area
  const loadL = L - cabL - 0.2;
  const loadX = -L / 2 + loadL / 2;
  if (o.load === 'bed') {
    b.box(loadL, 0.14, W * 0.96, loadX, chassis + 0.18, 0, METAL);
    b.box(loadL, 0.34, 0.10, loadX, chassis + 0.32, W / 2 - 0.05, c.accent);
    b.box(loadL, 0.34, 0.10, loadX, chassis + 0.32, -W / 2 + 0.05, c.accent);
    b.box(0.10, 0.34, W, -L / 2 + 0.05, chassis + 0.32, 0, c.accent);
  } else if (o.load === 'box') {
    b.box(loadL, H * 0.62, W * 0.98, loadX, chassis + 0.18, 0, c.accent);
    b.box(loadL * 0.98, 0.08, W, loadX, chassis + 0.18 + H * 0.62, 0, DARK);
  } else if (o.load === 'tank') {
    const th = Math.min(H * 0.55, W * 0.9);
    b.cylC(th / 2, loadL * 0.94, loadX, chassis + 0.18 + th / 2, 0, c.accent, 14, Math.PI / 2);
    b.cylC(th / 2 + 0.04, 0.10, loadX - loadL * 0.30, chassis + 0.18 + th / 2, 0, DARK, 14, Math.PI / 2);
    b.cylC(th / 2 + 0.04, 0.10, loadX + loadL * 0.30, chassis + 0.18 + th / 2, 0, DARK, 14, Math.PI / 2);
  } else if (o.load === 'tipper') {
    b.box(loadL, 0.10, W * 0.96, loadX, chassis + 0.30, 0, c.accent);
    b.box(loadL, H * 0.42, 0.10, loadX, chassis + 0.36, W / 2 - 0.05, c.accent);
    b.box(loadL, H * 0.42, 0.10, loadX, chassis + 0.36, -W / 2 + 0.05, c.accent);
    b.box(0.10, H * 0.42, W, -L / 2 + 0.05, chassis + 0.36, 0, c.accent);
  } else if (o.load === 'dump') {
    b.box(loadL, H * 0.50, W * 0.96, loadX, chassis + 0.22, 0, c.accent);
    b.box(loadL * 0.9, H * 0.10, W * 0.98, loadX, chassis + 0.22 + H * 0.50, 0, DARK);
  } else if (o.load === 'trailer') {
    b.box(loadL, 0.12, W, loadX, chassis + 0.24, 0, c.accent);
    b.box(loadL * 0.96, 0.06, W * 0.98, loadX, chassis + 0.36, 0, DARK);
    for (let i = 0; i < 3; i++) b.box(0.06, 0.28, W * 0.9, loadX - loadL / 2 + 0.4 + i * (loadL / 3.4), chassis + 0.24, 0, METAL);
  } else if (o.load === 'crane') {
    b.box(loadL * 0.7, 0.5, W * 0.5, loadX, chassis + 0.18, 0, c.accent);
    b.ctr(0.16, 0.16, 0.16, loadX + 0.4, chassis + 0.70, 0, METAL);
    b.ctr(0.12, 0.12, loadL * 0.5, loadX - 0.6, chassis + 0.80, 0, c.accent);
  }
  // wheels
  const ax = L / 2 - L * 0.16;
  b.wheel(ax, r, W / 2 - 0.24, r, 0.34);
  b.wheel(ax, r, -W / 2 + 0.24, r, 0.34);
  b.wheel(-ax * 0.9, r, W / 2 - 0.24, r, 0.34);
  b.wheel(-ax * 0.9, r, -W / 2 + 0.24, r, 0.34);
  if (o.tandem) {
    b.wheel(-ax * 0.55, r, W / 2 - 0.24, r, 0.34);
    b.wheel(-ax * 0.55, r, -W / 2 + 0.24, r, 0.34);
  }
  if (o.tridem) {
    b.wheel(-ax * 0.3, r, W / 2 - 0.24, r, 0.34);
    b.wheel(-ax * 0.3, r, -W / 2 + 0.24, r, 0.34);
  }
  return b.done();
}

/** Aircraft: fuselage along X, wings along Z. */
function planeBody(c, o) {
  const b = new B(c);
  const L = o.len, W = o.wingspan, H = o.hgt;
  const fuselageR = o.fuselageR ?? H * 0.34;
  const wingY = o.wingY ?? H * 0.52;
  const wingX = o.wingX ?? 0;

  // fuselage (nose to tail)
  b.cylC(fuselageR, L * 0.72, 0, H * 0.46, 0, c.paint, 12, 0, Math.PI / 2);
  b.cone(fuselageR, L * 0.22, L * 0.36, H * 0.46, 0, c.paint, 12, Math.PI / 2);
  b.cylC(fuselageR * 0.55, L * 0.28, -L * 0.44, H * 0.46, 0, c.paint, 10, 0, Math.PI / 2);
  // cockpit glass
  b.ctr(L * 0.16, fuselageR * 0.9, fuselageR * 1.7, L * 0.28, H * 0.46 + fuselageR * 0.32, 0, GLASS);
  // wings
  b.box(L * 0.20, 0.14, W, wingX, wingY, 0, c.paint);
  // winglets
  if (o.winglets) {
    b.box(0.10, 0.30, 0.10, wingX + L * 0.04, wingY + 0.22, W / 2 - 0.05, c.paint);
    b.box(0.10, 0.30, 0.10, wingX + L * 0.04, wingY + 0.22, -W / 2 + 0.05, c.paint);
  }
  // tailplane
  b.box(L * 0.10, 0.10, W * 0.34, -L * 0.42, H * 0.46 + fuselageR * 0.6, 0, c.paint);
  // vertical fin
  b.box(L * 0.14, H * 0.55, 0.10, -L * 0.42, H * 0.46, 0, c.accent);
  // engines
  if (o.engines === 'underwing') {
    for (const s of [-1, 1]) {
      b.cylC(fuselageR * 0.55, L * 0.16, wingX + L * 0.02, wingY - 0.28, s * W * 0.28, DARK, 10, 0, Math.PI / 2);
    }
  } else if (o.engines === 'nose') {
    b.cylC(fuselageR * 0.5, L * 0.14, L * 0.40, H * 0.46, 0, DARK, 10, 0, Math.PI / 2);
  } else if (o.engines === 'rear') {
    for (const s of [-1, 1]) {
      b.cylC(fuselageR * 0.45, L * 0.18, -L * 0.34, H * 0.46 + fuselageR * 0.9, s * fuselageR * 1.2, DARK, 10, 0, Math.PI / 2);
    }
  }
  // landing gear (visible when parked)
  if (o.gear) {
    b.wheel(L * 0.22, 0.30, 0, 0.30, 0.16);
    b.wheel(-L * 0.20, 0.24, W * 0.14, 0.24, 0.14);
    b.wheel(-L * 0.20, 0.24, -W * 0.14, 0.24, 0.14);
  }
  return b.done();
}

/** Helicopter: cabin, mast, main rotor, tail boom, tail rotor. */
function heliBody(c, o) {
  const b = new B(c);
  const L = o.len, W = o.rotorR * 2, H = o.hgt;
  const bodyY = H * 0.52;
  const bodyR = o.bodyR ?? H * 0.30;

  // cabin
  b.cylC(bodyR, L * 0.46, L * 0.06, bodyY, 0, c.paint, 10, 0, Math.PI / 2);
  b.sph(bodyR, L * 0.28, bodyY, 0, c.paint, 10);
  b.ctr(L * 0.20, bodyR * 0.9, bodyR * 1.5, L * 0.26, bodyY + bodyR * 0.22, 0, GLASS);
  // tail boom
  b.cylC(bodyR * 0.42, L * 0.52, -L * 0.30, bodyY, 0, c.paint, 8, 0, Math.PI / 2);
  b.box(0.12, H * 0.42, 0.10, -L * 0.50, bodyY, 0, c.accent);
  // tail rotor
  b.ctr(0.05, o.rotorR * 0.9, 0.05, -L * 0.52, bodyY + H * 0.10, 0, DARK);
  // skids
  for (const s of [-1, 1]) {
    b.ctr(L * 0.42, 0.07, 0.07, L * 0.02, H * 0.16, s * bodyR * 0.9, METAL);
    b.ctr(0.06, H * 0.36, 0.06, L * 0.16, H * 0.30, s * bodyR * 0.9, METAL);
    b.ctr(0.06, H * 0.36, 0.06, -L * 0.12, H * 0.30, s * bodyR * 0.9, METAL);
  }
  // mast + main rotor
  b.cylC(0.06, H * 0.34, 0, bodyY + bodyR, 0, METAL, 6);
  b.ctr(0.10, 0.08, W, 0, bodyY + bodyR + H * 0.34, 0, DARK);
  b.ctr(W, 0.08, 0.10, 0, bodyY + bodyR + H * 0.34, 0, DARK);
  if (o.rotors2) {
    b.ctr(0.10, 0.08, W * 0.94, 0, bodyY + bodyR + H * 0.40, 0, DARK);
    b.ctr(W * 0.94, 0.08, 0.10, 0, bodyY + bodyR + H * 0.40, 0, DARK);
  }
  return b.done();
}

/** Rocket: stacked stages, nose cone, fins. */
function rocketBody(c, o) {
  const b = new B(c);
  const H = o.hgt, R = o.rad;
  const stages = o.stages || 2;
  const segH = H / stages;

  for (let i = 0; i < stages; i++) {
    const r = R * (1 - i * 0.12);
    b.cylC(r, segH * 0.94, 0, segH * i + segH * 0.5, 0, i === 0 ? c.paint : WHITE, 14);
    b.cylC(r + 0.02, 0.06, 0, segH * (i + 1), 0, DARK, 14);
  }
  // nose cone
  b.cone(R * 0.88, H * 0.16, 0, H, 0, c.accent, 14);
  // fins
  const finN = o.fins ?? 4;
  for (let i = 0; i < finN; i++) {
    const a = (i / finN) * Math.PI * 2;
    const fx = Math.cos(a) * R * 1.5;
    const fz = Math.sin(a) * R * 1.5;
    b.box(0.06, H * 0.16, R * 0.9, fx, H * 0.02, fz, c.accent, -a);
  }
  // engine bells
  const bells = o.bells ?? 1;
  for (let i = 0; i < bells; i++) {
    const a = bells === 1 ? 0 : (i / bells) * Math.PI * 2;
    const rr = bells === 1 ? 0 : R * 0.5;
    b.cone(R * 0.28, H * 0.05, Math.cos(a) * rr, -H * 0.02, Math.sin(a) * rr, METAL, 10, Math.PI);
  }
  return b.done();
}

/** Ship hull: pointed bow at +X. */
function shipBody(c, o) {
  const b = new B(c);
  const L = o.len, W = o.wid, H = o.hgt;
  const deck = o.deck ?? H * 0.55;

  // hull
  b.box(L * 0.72, deck * 0.7, W, -L * 0.14, 0, 0, c.paint);
  b.cone(W * 0.5, L * 0.28, L * 0.36, deck * 0.15, 0, c.paint, 4, 0);
  b.box(L * 0.72, deck * 0.3, W * 1.02, -L * 0.14, deck * 0.7, 0, c.accent);
  // deck house
  if (o.house) {
    b.box(L * (o.houseL ?? 0.34), deck * 0.9, W * 0.8, -L * 0.20, deck, 0, WHITE);
    b.box(L * (o.houseL ?? 0.34) * 0.98, deck * 0.30, W * 0.84, -L * 0.20, deck + deck * 0.5, 0, GLASS);
    if (o.funnel) {
      b.cylC(0.22, deck * 0.6, -L * 0.24, deck + deck * 0.9, 0, c.accent, 8);
    }
  }
  // masts / cranes
  if (o.mast) {
    b.ctr(0.08, deck * 1.6, 0.08, L * 0.18, deck + deck * 0.8, 0, METAL);
  }
  if (o.containers) {
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        b.box(L * 0.16, deck * 0.5, W * 0.34, -L * 0.30 + i * L * 0.18, deck + deck * 0.5, (j - 0.5) * W * 0.38, j ? c.accent : DARK);
      }
    }
  }
  return b.done();
}

// ─────────────────────────────────────────────────────────────────────────────
// The recipe table. key = kind from src/data/vehicles.js
// ─────────────────────────────────────────────────────────────────────────────

export const RECIPES = {
  // ── animal & hand drawn ────────────────────────────────────────────────
  cartAnimal: (c) => {
    const b = new B(c);
    b.box(1.9, 0.10, 1.05, 0, 0.72, 0, WOOD);
    b.box(1.9, 0.30, 0.06, 0, 0.82, 0.50, WOOD);
    b.box(1.9, 0.30, 0.06, 0, 0.82, -0.50, WOOD);
    b.box(0.06, 0.30, 1.05, -0.95, 0.82, 0, WOOD);
    b.ctr(0.08, 1.6, 0.08, 1.4, 0.80, 0.42, WOOD);
    b.ctr(0.08, 1.6, 0.08, 1.4, 0.80, -0.42, WOOD);
    // yoke + bullock silhouette
    b.ctr(0.10, 0.10, 1.2, 2.5, 1.05, 0, WOOD);
    b.box(1.1, 0.62, 0.44, 3.0, 0.72, 0, [0.55, 0.47, 0.38]);
    b.sph(0.24, 3.55, 1.02, 0, [0.55, 0.47, 0.38], 8);
    b.ctr(0.05, 0.28, 0.05, 3.6, 1.30, 0.12, [0.4, 0.36, 0.32]);
    b.ctr(0.05, 0.28, 0.05, 3.6, 1.30, -0.12, [0.4, 0.36, 0.32]);
    for (const s of [-1, 1]) {
      b.ctr(0.08, 0.72, 0.08, 2.6, 0.36, s * 0.16, [0.5, 0.42, 0.34]);
      b.ctr(0.08, 0.72, 0.08, 3.35, 0.36, s * 0.16, [0.5, 0.42, 0.34]);
    }
    b.wheel(0.1, 0.42, 0.62, 0.42, 0.10);
    b.wheel(0.1, 0.42, -0.62, 0.42, 0.10);
    return b.done();
  },
  cartCamel: (c) => {
    const b = new B(c);
    b.box(1.8, 0.10, 1.0, 0, 0.74, 0, WOOD);
    b.box(1.8, 0.34, 0.06, 0, 0.84, 0.48, WOOD);
    b.box(1.8, 0.34, 0.06, 0, 0.84, -0.48, WOOD);
    b.ctr(0.08, 1.7, 0.08, 1.35, 0.82, 0.40, WOOD);
    b.ctr(0.08, 1.7, 0.08, 1.35, 0.82, -0.40, WOOD);
    b.box(1.1, 0.60, 0.42, 2.9, 0.90, 0, [0.78, 0.66, 0.48]);
    b.sph(0.30, 3.5, 1.32, 0, [0.78, 0.66, 0.48], 8);
    b.ctr(0.10, 1.1, 0.10, 2.75, 0.90, 0.20, [0.72, 0.60, 0.44]);
    b.ctr(0.10, 1.1, 0.10, 2.75, 0.90, -0.20, [0.72, 0.60, 0.44]);
    b.ctr(0.09, 0.7, 0.09, 2.6, 0.20, 0.18, [0.72, 0.60, 0.44]);
    b.ctr(0.09, 0.7, 0.09, 3.2, 0.20, 0.18, [0.72, 0.60, 0.44]);
    b.wheel(0.05, 0.44, 0.60, 0.44, 0.10);
    b.wheel(0.05, 0.44, -0.60, 0.44, 0.10);
    return b.done();
  },
  tonga: (c) => {
    const b = new B(c);
    b.box(1.5, 0.14, 0.95, 0, 0.78, 0, c.paint);
    b.box(1.5, 0.44, 0.06, 0, 0.92, 0.46, c.paint);
    b.box(1.5, 0.44, 0.06, 0, 0.92, -0.46, c.paint);
    b.box(0.06, 0.44, 0.95, -0.72, 0.92, 0, c.paint);
    b.box(1.2, 0.06, 0.9, 0.1, 1.22, 0, c.accent);
    for (const s of [-1, 1]) b.ctr(0.06, 0.9, 0.06, -0.5, 1.22, s * 0.4, c.paint);
    // canopy
    b.box(1.3, 0.05, 0.9, 0, 2.10, 0, CANVAS);
    for (const s of [-1, 1]) b.ctr(0.06, 1.4, 0.06, 0.55, 1.22, s * 0.42, c.paint);
    // horse
    b.box(1.0, 0.56, 0.40, 2.0, 0.86, 0, [0.42, 0.32, 0.26]);
    b.sph(0.22, 2.55, 1.16, 0, [0.42, 0.32, 0.26], 8);
    b.ctr(0.06, 0.30, 0.06, 2.62, 1.42, 0.11, [0.3, 0.24, 0.2]);
    b.ctr(0.06, 0.30, 0.06, 2.62, 1.42, -0.11, [0.3, 0.24, 0.2]);
    for (const s of [-1, 1]) {
      b.ctr(0.08, 0.86, 0.08, 1.7, 0.43, s * 0.15, [0.4, 0.30, 0.24]);
      b.ctr(0.08, 0.86, 0.08, 2.3, 0.43, s * 0.15, [0.4, 0.30, 0.24]);
    }
    b.wheel(0, 0.44, 0.60, 0.44, 0.08);
    b.wheel(0, 0.44, -0.60, 0.44, 0.08);
    return b.done();
  },
  thela: (c) => {
    const b = new B(c);
    b.box(1.1, 0.10, 0.70, 0, 0.62, 0, WOOD);
    b.box(1.1, 0.22, 0.05, 0, 0.72, 0.33, WOOD);
    b.box(1.1, 0.22, 0.05, 0, 0.72, -0.33, WOOD);
    b.box(0.05, 0.22, 0.70, 0.52, 0.72, 0, WOOD);
    for (const s of [-1, 1]) b.ctr(0.06, 0.9, 0.06, -0.45, 0.62, s * 0.28, WOOD);
    // load
    b.box(0.30, 0.26, 0.30, 0.15, 0.72, 0, [0.86, 0.55, 0.16]);
    b.box(0.26, 0.24, 0.26, -0.18, 0.72, 0.10, [0.72, 0.28, 0.22]);
    b.wheel(0.35, 0.30, 0.34, 0.30, 0.08);
    b.wheel(0.35, 0.30, -0.34, 0.30, 0.08);
    b.wheel(-0.45, 0.22, 0.30, 0.22, 0.07);
    b.wheel(-0.45, 0.22, -0.30, 0.22, 0.07);
    return b.done();
  },
  rickshawHand: (c) => {
    const b = new B(c);
    b.box(1.1, 0.10, 0.95, 0, 0.66, 0, c.paint);
    b.box(0.10, 0.62, 0.95, -0.52, 0.76, 0, c.paint);
    for (const s of [-1, 1]) b.ctr(0.06, 0.06, 1.2, -0.9, 0.98, s * 0.42, WOOD);
    b.box(1.0, 0.10, 0.85, 0, 1.02, 0, c.accent);
    for (const s of [-1, 1]) b.ctr(0.05, 0.9, 0.05, 0.4, 0.98, s * 0.40, c.paint);
    b.wheel(0.05, 0.34, 0.56, 0.34, 0.08);
    b.wheel(0.05, 0.34, -0.56, 0.34, 0.08);
    return b.done();
  },
  rickshawCycle: (c) => {
    const b = new B(c);
    // rear passenger cab
    b.box(1.30, 0.12, 1.05, -0.45, 0.42, 0, c.paint);
    b.box(0.08, 0.72, 1.05, -1.05, 0.54, 0, c.paint);
    for (const s of [-1, 1]) {
      b.ctr(0.06, 0.06, 0.90, -0.45, 1.22, s * 0.50, c.paint);
      b.ctr(0.06, 1.30, 0.06, -1.05, 0.54, s * 0.50, c.paint);
    }
    b.box(1.30, 0.06, 1.05, -0.45, 1.28, 0, CANVAS);
    b.box(0.10, 0.44, 0.90, 0.15, 0.54, 0, c.accent);
    // front cycle
    b.wheel(0.85, 0.34, 0, 0.34, 0.07);
    b.ctr(0.06, 0.06, 1.30, 0.10, 0.86, 0, METAL);
    b.ctr(0.06, 0.72, 0.06, -0.10, 0.34, 0, METAL);
    b.ctr(0.06, 0.06, 0.60, 0.85, 1.16, 0, METAL);
    b.wheel(-0.85, 0.36, 0.56, 0.36, 0.07);
    b.wheel(-0.85, 0.36, -0.56, 0.36, 0.07);
    return b.done();
  },
  rickshawE: (c) => {
    const b = new B(c);
    b.box(2.05, 0.30, 1.20, 0, 0.34, 0, c.paint);
    b.box(1.70, 1.20, 1.16, 0, 0.64, 0, c.paint);
    b.box(1.66, 0.62, 1.20, 0, 1.10, 0, GLASS);
    b.box(1.72, 0.10, 1.20, 0, 1.84, 0, c.accent);
    b.box(0.30, 0.42, 1.10, 1.02, 0.62, 0, c.accent);
    b.ctr(0.10, 0.34, 0.34, 1.16, 0.86, 0.42, WHITE);
    b.ctr(0.10, 0.34, 0.34, 1.16, 0.86, -0.42, WHITE);
    b.wheel(0.72, 0.28, 0.58, 0.28, 0.16);
    b.wheel(0.72, 0.28, -0.58, 0.28, 0.16);
    b.wheel(-0.72, 0.28, 0.58, 0.28, 0.16);
    b.wheel(-0.72, 0.28, -0.58, 0.28, 0.16);
    return b.done();
  },
  mountAnimal: (c) => {
    const b = new B(c);
    b.box(1.5, 0.85, 0.70, 0, 0.90, 0, [0.52, 0.50, 0.48]);
    b.sph(0.42, 0.95, 1.35, 0, [0.52, 0.50, 0.48], 8);
    b.ctr(0.14, 1.3, 0.14, 1.05, 0.90, 0, [0.52, 0.50, 0.48]);
    b.ctr(0.34, 0.22, 0.34, 1.18, 0.42, 0, [0.42, 0.40, 0.38]);
    for (const s of [-1, 1]) {
      b.ctr(0.16, 0.92, 0.16, 0.45, 0.46, s * 0.24, [0.48, 0.46, 0.44]);
      b.ctr(0.16, 0.92, 0.16, -0.45, 0.46, s * 0.24, [0.48, 0.46, 0.44]);
    }
    b.ctr(0.10, 0.55, 0.10, -0.95, 1.25, 0, [0.42, 0.40, 0.38]);
    // howdah
    b.box(0.95, 0.10, 0.85, 0, 1.78, 0, c.accent);
    b.box(0.85, 0.42, 0.08, 0, 1.88, 0.40, c.paint);
    b.box(0.85, 0.42, 0.08, 0, 1.88, -0.40, c.paint);
    b.box(0.08, 0.42, 0.85, -0.42, 1.88, 0, c.paint);
    return b.done();
  },

  // ── bicycle ────────────────────────────────────────────────────────────
  bicycle: (c) => {
    const b = new B(c);
    b.wheel(0.52, 0.34, 0, 0.34, 0.06);
    b.wheel(-0.52, 0.34, 0, 0.34, 0.06);
    b.ctr(0.05, 0.05, 1.04, 0, 0.34, 0, c.paint);
    b.ctr(0.05, 0.05, 0.58, 0.20, 0.34, 0, c.paint);
    b.ctr(0.05, 0.62, 0.05, -0.12, 0.34, 0, c.paint);
    b.ctr(0.05, 0.60, 0.05, 0.34, 0.34, 0, c.paint);
    b.ctr(0.05, 0.05, 0.44, 0.42, 0.94, 0, METAL);
    b.box(0.22, 0.06, 0.12, -0.16, 0.90, 0, DARK);
    b.ctr(0.04, 0.30, 0.04, 0.02, 0.34, 0, METAL);
    return b.done();
  },
  bicycleMt: (c) => {
    const b = new B(c);
    b.wheel(0.56, 0.37, 0, 0.37, 0.08);
    b.wheel(-0.56, 0.37, 0, 0.37, 0.08);
    b.ctr(0.05, 0.05, 1.10, 0, 0.37, 0, c.paint);
    b.ctr(0.05, 0.05, 0.62, 0.22, 0.37, 0, c.paint);
    b.ctr(0.05, 0.66, 0.05, -0.14, 0.37, 0, c.paint);
    b.ctr(0.05, 0.64, 0.05, 0.36, 0.37, 0, c.paint);
    b.ctr(0.06, 0.06, 0.60, 0.44, 1.02, 0, DARK);
    b.box(0.24, 0.07, 0.14, -0.18, 0.96, 0, DARK);
    return b.done();
  },
  bicycleCity: (c) => {
    const b = new B(c);
    b.wheel(0.54, 0.35, 0, 0.35, 0.06);
    b.wheel(-0.54, 0.35, 0, 0.35, 0.06);
    b.ctr(0.05, 0.05, 1.06, 0, 0.35, 0, c.paint);
    b.ctr(0.05, 0.05, 0.60, 0.20, 0.35, 0, c.paint);
    b.ctr(0.05, 0.64, 0.05, -0.12, 0.35, 0, c.paint);
    b.ctr(0.05, 0.62, 0.05, 0.34, 0.35, 0, c.paint);
    b.ctr(0.05, 0.05, 0.50, 0.42, 0.98, 0, METAL);
    b.box(0.22, 0.06, 0.13, -0.16, 0.94, 0, DARK);
    b.box(0.26, 0.04, 0.20, -0.52, 0.62, 0, c.accent);
    return b.done();
  },
  bicycleFold: (c) => {
    const b = new B(c);
    b.wheel(0.36, 0.24, 0, 0.24, 0.05);
    b.wheel(-0.36, 0.24, 0, 0.24, 0.05);
    b.ctr(0.05, 0.05, 0.72, 0, 0.24, 0, c.paint);
    b.ctr(0.05, 0.50, 0.05, -0.10, 0.24, 0, c.paint);
    b.ctr(0.05, 0.48, 0.05, 0.26, 0.24, 0, c.paint);
    b.ctr(0.05, 0.05, 0.36, 0.30, 0.74, 0, METAL);
    b.box(0.16, 0.05, 0.10, -0.14, 0.72, 0, DARK);
    return b.done();
  },
  bicycleCargo: (c) => {
    const b = new B(c);
    b.wheel(0.70, 0.36, 0, 0.36, 0.07);
    b.wheel(-0.50, 0.36, 0, 0.36, 0.07);
    b.ctr(0.05, 0.05, 1.30, 0, 0.36, 0, c.paint);
    b.ctr(0.05, 0.05, 0.80, 0.30, 0.36, 0, c.paint);
    b.ctr(0.05, 0.66, 0.05, -0.16, 0.36, 0, c.paint);
    b.ctr(0.05, 0.60, 0.05, 0.36, 0.36, 0, c.paint);
    b.ctr(0.06, 0.06, 0.56, 0.44, 1.00, 0, METAL);
    b.box(0.60, 0.34, 0.52, 0.52, 0.44, 0, c.accent);
    b.box(0.58, 0.06, 0.50, 0.52, 0.78, 0, DARK);
    return b.done();
  },
  bicycleTandem: (c) => {
    const b = new B(c);
    b.wheel(0.72, 0.36, 0, 0.36, 0.06);
    b.wheel(-0.72, 0.36, 0, 0.36, 0.06);
    b.ctr(0.05, 0.05, 1.50, 0, 0.36, 0, c.paint);
    b.ctr(0.05, 0.64, 0.05, -0.28, 0.36, 0, c.paint);
    b.ctr(0.05, 0.62, 0.05, 0.30, 0.36, 0, c.paint);
    b.ctr(0.05, 0.60, 0.05, 0.02, 0.36, 0, c.paint);
    b.ctr(0.05, 0.05, 0.44, 0.42, 0.94, 0, METAL);
    b.ctr(0.05, 0.05, 0.44, -0.20, 0.94, 0, METAL);
    b.box(0.20, 0.06, 0.12, -0.32, 0.90, 0, DARK);
    b.box(0.20, 0.06, 0.12, 0.02, 0.90, 0, DARK);
    return b.done();
  },
  bicycleKids: (c) => {
    const b = new B(c);
    b.wheel(0.26, 0.18, 0, 0.18, 0.05);
    b.wheel(-0.26, 0.18, 0, 0.18, 0.05);
    b.ctr(0.04, 0.04, 0.54, 0, 0.18, 0, c.paint);
    b.ctr(0.04, 0.36, 0.04, -0.08, 0.18, 0, c.paint);
    b.ctr(0.04, 0.34, 0.04, 0.18, 0.18, 0, c.paint);
    b.ctr(0.04, 0.04, 0.28, 0.22, 0.54, 0, METAL);
    b.box(0.12, 0.04, 0.08, -0.10, 0.52, 0, DARK);
    return b.done();
  },
  bicycleTri: (c) => {
    const b = new B(c);
    b.wheel(0.42, 0.32, 0, 0.32, 0.06);
    b.wheel(-0.40, 0.30, 0.34, 0.30, 0.06);
    b.wheel(-0.40, 0.30, -0.34, 0.30, 0.06);
    b.ctr(0.05, 0.05, 0.86, 0, 0.32, 0, c.paint);
    b.ctr(0.05, 0.60, 0.05, -0.12, 0.32, 0, c.paint);
    b.ctr(0.05, 0.05, 0.68, -0.40, 0.32, 0, c.paint);
    b.ctr(0.05, 0.05, 0.40, 0.36, 0.88, 0, METAL);
    b.box(0.22, 0.06, 0.12, -0.16, 0.84, 0, DARK);
    b.box(0.50, 0.24, 0.60, -0.42, 0.50, 0, c.accent);
    return b.done();
  },
  bicycleE: (c) => {
    const b = new B(c);
    b.wheel(0.54, 0.35, 0, 0.35, 0.07);
    b.wheel(-0.54, 0.35, 0, 0.35, 0.07);
    b.ctr(0.06, 0.06, 1.08, 0, 0.35, 0, c.paint);
    b.ctr(0.06, 0.05, 0.62, 0.22, 0.35, 0, c.paint);
    b.ctr(0.06, 0.64, 0.06, -0.14, 0.35, 0, c.paint);
    b.ctr(0.06, 0.62, 0.06, 0.34, 0.35, 0, c.paint);
    b.ctr(0.05, 0.05, 0.48, 0.42, 0.98, 0, METAL);
    b.box(0.24, 0.07, 0.13, -0.18, 0.94, 0, DARK);
    b.box(0.34, 0.16, 0.12, 0.02, 0.30, 0, c.accent);
    return b.done();
  },
  bicycleFixie: (c) => {
    const b = new B(c);
    b.wheel(0.52, 0.34, 0, 0.34, 0.05);
    b.wheel(-0.52, 0.34, 0, 0.34, 0.05);
    b.ctr(0.04, 0.04, 1.02, 0, 0.34, 0, c.paint);
    b.ctr(0.04, 0.04, 0.56, 0.20, 0.34, 0, c.paint);
    b.ctr(0.04, 0.62, 0.04, -0.12, 0.34, 0, c.paint);
    b.ctr(0.04, 0.60, 0.04, 0.32, 0.34, 0, c.paint);
    b.ctr(0.04, 0.04, 0.42, 0.40, 0.92, 0, METAL);
    b.box(0.20, 0.05, 0.10, -0.16, 0.88, 0, DARK);
    return b.done();
  },

  // ── motorcycle & scooter ───────────────────────────────────────────────
  motoStandard: (c) => twoWheeler(c, { len: 2.05, wheelR: 0.31, style: 'standard' }),
  motoSport: (c) => twoWheeler(c, { len: 2.00, wheelR: 0.31, style: 'sport' }),
  motoCruiser: (c) => twoWheeler(c, { len: 2.20, wheelR: 0.33, style: 'cruiser' }),
  motoAdventure: (c) => twoWheeler(c, { len: 2.25, wheelR: 0.36, style: 'adventure', rack: true }),
  scooter: (c) => twoWheeler(c, { len: 1.80, wheelR: 0.26, style: 'scooter' }),
  scooterMax: (c) => twoWheeler(c, { len: 1.95, wheelR: 0.29, style: 'scooter', apron: true }),
  scooterSport: (c) => twoWheeler(c, { len: 1.86, wheelR: 0.27, style: 'scooter' }),
  scooterE: (c) => twoWheeler(c, { len: 1.80, wheelR: 0.26, style: 'scooter' }),

  // ── auto-rickshaw ──────────────────────────────────────────────────────
  autoRickshaw: (c) => {
    const b = new B(c);
    b.box(1.95, 0.26, 1.32, 0, 0.34, 0, c.paint);
    b.box(1.30, 0.94, 1.30, -0.24, 0.60, 0, c.paint);
    b.box(1.24, 0.58, 1.34, -0.24, 1.06, 0, GLASS);
    b.box(1.32, 0.10, 1.32, -0.24, 1.64, 0, c.accent);
    b.box(0.62, 0.86, 1.10, 0.72, 0.60, 0, c.paint);
    b.box(0.06, 0.44, 1.02, 1.02, 0.94, 0, GLASS);
    b.ctr(0.10, 0.20, 0.30, 1.06, 0.80, 0.40, WHITE);
    b.ctr(0.10, 0.20, 0.30, 1.06, 0.80, -0.40, WHITE);
    b.wheel(0.66, 0.30, 0.60, 0.30, 0.18);
    b.wheel(0.66, 0.30, -0.60, 0.30, 0.18);
    b.wheel(-0.66, 0.32, 0.66, 0.32, 0.18);
    b.wheel(-0.66, 0.32, -0.66, 0.32, 0.18);
    return b.done();
  },
  autoCargo: (c) => {
    const b = new B(c);
    b.box(1.95, 0.26, 1.40, 0, 0.34, 0, c.paint);
    b.box(1.10, 0.90, 1.30, 0.42, 0.60, 0, c.paint);
    b.box(1.06, 0.52, 1.34, 0.42, 1.06, 0, GLASS);
    b.box(1.12, 0.10, 1.32, 0.42, 1.56, 0, c.accent);
    b.box(0.86, 0.66, 1.36, -0.60, 0.60, 0, c.accent);
    b.box(0.84, 0.06, 1.34, -0.60, 1.26, 0, DARK);
    b.wheel(0.70, 0.30, 0.62, 0.30, 0.18);
    b.wheel(0.70, 0.30, -0.62, 0.30, 0.18);
    b.wheel(-0.70, 0.32, 0.68, 0.32, 0.18);
    b.wheel(-0.70, 0.32, -0.68, 0.32, 0.18);
    return b.done();
  },

  // ── car ────────────────────────────────────────────────────────────────
  hatchback: (c) => carBody(c, { len: 3.7, wid: 1.62, hgt: 1.52, nose: 0.26, tail: 0.24, wheelR: 0.30 }),
  sedan: (c) => carBody(c, { len: 4.5, wid: 1.72, hgt: 1.48, nose: 0.30, tail: 0.26, wheelR: 0.32 }),
  suv: (c) => carBody(c, { len: 4.6, wid: 1.85, hgt: 1.78, nose: 0.28, tail: 0.20, wheelR: 0.40, roofH: 0.62 }),
  mpv: (c) => carBody(c, { len: 4.7, wid: 1.85, hgt: 1.82, nose: 0.22, tail: 0.14, wheelR: 0.38, roofH: 0.70 }),
  jeep: (c) => {
    const b = new B(c);
    b.box(3.9, 0.86, 1.72, 0, 0.42, 0, c.paint);
    b.box(3.5, 0.52, 1.74, 0, 1.28, 0, c.paint);
    b.box(3.2, 0.40, 1.76, 0, 1.80, 0, c.paint);
    b.box(3.0, 0.34, 1.70, 0, 1.60, 0, GLASS);
    b.box(0.10, 0.60, 1.60, 1.94, 1.30, 0, c.accent);
    b.ctr(0.06, 0.22, 0.34, 1.96, 0.86, 0.56, WHITE);
    b.ctr(0.06, 0.22, 0.34, 1.96, 0.86, -0.56, WHITE);
    b.ctr(0.08, 0.10, 1.10, 1.98, 0.50, 0, METAL);
    b.wheel(1.30, 0.42, 0.82, 0.42, 0.30);
    b.wheel(1.30, 0.42, -0.82, 0.42, 0.30);
    b.wheel(-1.30, 0.42, 0.82, 0.42, 0.30);
    b.wheel(-1.30, 0.42, -0.82, 0.42, 0.30);
    return b.done();
  },
  luxurySedan: (c) => carBody(c, { len: 5.1, wid: 1.90, hgt: 1.50, nose: 0.32, tail: 0.24, wheelR: 0.35, roofH: 0.48 }),
  sportsCar: (c) => carBody(c, { len: 4.4, wid: 1.90, hgt: 1.24, nose: 0.34, tail: 0.18, wheelR: 0.34, roofH: 0.40, belt: 0.60 }),
  hypercar: (c) => carBody(c, { len: 4.6, wid: 2.00, hgt: 1.16, nose: 0.36, tail: 0.16, wheelR: 0.35, roofH: 0.36, belt: 0.56 }),

  // ── bus ────────────────────────────────────────────────────────────────
  busCity: (c) => busBody(c, { len: 11.5, wid: 2.50, hgt: 3.10, wheelR: 0.52, floor: 0.90, roofUnit: true }),
  busCoach: (c) => busBody(c, { len: 12.5, wid: 2.55, hgt: 3.70, wheelR: 0.52, floor: 0.72, roofUnit: true, tridem: true }),
  busElectric: (c) => busBody(c, { len: 12.0, wid: 2.55, hgt: 3.20, wheelR: 0.52, floor: 0.80, roofUnit: true }),
  busSleeper: (c) => busBody(c, { len: 13.5, wid: 2.55, hgt: 3.90, wheelR: 0.52, floor: 0.70, roofUnit: true, tridem: true }),
  schoolBus: (c) => {
    const b = new B(c);
    b.box(9.0, 1.90, 2.30, 0, 0.72, 0, [0.95, 0.72, 0.05]);
    b.box(8.6, 0.60, 2.32, 0, 1.52, 0, GLASS);
    b.box(9.0, 0.14, 2.32, 0, 2.62, 0, [0.95, 0.72, 0.05]);
    b.box(0.30, 0.30, 2.10, 4.4, 1.10, 0, [0.85, 0.85, 0.86]);
    b.ctr(0.08, 0.20, 0.34, 4.56, 1.30, 0.72, WHITE);
    b.ctr(0.08, 0.20, 0.34, 4.56, 1.30, -0.72, WHITE);
    b.wheel(3.2, 0.50, 1.00, 0.50, 0.32);
    b.wheel(3.2, 0.50, -1.00, 0.50, 0.32);
    b.wheel(-3.0, 0.50, 1.00, 0.50, 0.32);
    b.wheel(-3.0, 0.50, -1.00, 0.50, 0.32);
    return b.done();
  },
  miniBus: (c) => {
    const b = new B(c);
    b.box(5.4, 1.42, 2.00, 0, 0.56, 0, c.paint);
    b.box(5.2, 0.52, 2.02, 0, 1.44, 0, GLASS);
    b.box(5.4, 0.10, 2.02, 0, 1.98, 0, c.accent);
    b.box(0.24, 0.26, 1.90, 2.68, 0.70, 0, DARK);
    b.ctr(0.06, 0.14, 0.26, 2.70, 0.96, 0.62, WHITE);
    b.ctr(0.06, 0.14, 0.26, 2.70, 0.96, -0.62, WHITE);
    b.wheel(1.75, 0.36, 0.86, 0.36, 0.24);
    b.wheel(1.75, 0.36, -0.86, 0.36, 0.24);
    b.wheel(-1.75, 0.36, 0.86, 0.36, 0.24);
    b.wheel(-1.75, 0.36, -0.86, 0.36, 0.24);
    return b.done();
  },
  busVintage: (c) => {
    const b = new B(c);
    b.box(9.5, 1.50, 2.30, 0, 0.74, 0, c.paint);
    b.box(9.0, 0.52, 2.32, 0, 1.52, 0, GLASS);
    b.box(9.5, 0.14, 2.32, 0, 2.24, 0, c.accent);
    b.box(0.20, 0.34, 2.20, 4.6, 1.10, 0, DARK);
    b.wheel(3.0, 0.48, 1.00, 0.48, 0.28);
    b.wheel(3.0, 0.48, -1.00, 0.48, 0.28);
    b.wheel(-3.0, 0.48, 1.00, 0.48, 0.28);
    b.wheel(-3.0, 0.48, -1.00, 0.48, 0.28);
    return b.done();
  },

  // ── truck ──────────────────────────────────────────────────────────────
  truckLight: (c) => truckBody(c, { len: 4.6, wid: 1.70, hgt: 2.20, wheelR: 0.34, cabL: 1.9, cabH: 1.35, load: 'bed' }),
  truckHeavy: (c) => truckBody(c, { len: 8.2, wid: 2.40, hgt: 3.00, wheelR: 0.50, cabL: 2.4, cabH: 1.95, load: 'box', tandem: true }),
  truckTipper: (c) => truckBody(c, { len: 7.6, wid: 2.40, hgt: 3.10, wheelR: 0.52, cabL: 2.3, cabH: 1.95, load: 'tipper', tandem: true }),
  truckTanker: (c) => truckBody(c, { len: 8.6, wid: 2.40, hgt: 3.20, wheelR: 0.52, cabL: 2.4, cabH: 1.95, load: 'tank', tridem: true }),
  truckTrailer: (c) => truckBody(c, { len: 12.0, wid: 2.50, hgt: 3.00, wheelR: 0.52, cabL: 2.4, cabH: 1.95, load: 'trailer', tridem: true }),
  truckDumper: (c) => truckBody(c, { len: 7.8, wid: 2.60, hgt: 3.40, wheelR: 0.62, cabL: 2.3, cabH: 2.05, load: 'dump', tandem: true }),
  truckVintage: (c) => {
    const b = new B(c);
    b.box(2.2, 1.35, 2.00, 2.6, 0.62, 0, c.paint);
    b.box(2.1, 0.60, 2.02, 2.6, 1.30, 0, GLASS);
    b.box(0.16, 0.34, 1.90, 3.7, 0.86, 0, METAL);
    b.box(4.4, 0.16, 2.20, -1.4, 0.62, 0, METAL);
    b.box(4.2, 0.44, 0.10, -1.4, 0.78, 1.06, c.accent);
    b.box(4.2, 0.44, 0.10, -1.4, 0.78, -1.06, c.accent);
    b.wheel(2.6, 0.48, 0.92, 0.48, 0.26);
    b.wheel(2.6, 0.48, -0.92, 0.48, 0.26);
    b.wheel(-2.4, 0.48, 0.96, 0.48, 0.26);
    b.wheel(-2.4, 0.48, -0.96, 0.48, 0.26);
    b.wheel(-1.2, 0.48, 0.96, 0.48, 0.26);
    b.wheel(-1.2, 0.48, -0.96, 0.48, 0.26);
    return b.done();
  },

  // ── tractor & farm ─────────────────────────────────────────────────────
  tractor: (c) => {
    const b = new B(c);
    b.box(1.50, 0.62, 0.90, 0.30, 0.72, 0, c.paint);
    b.box(0.90, 0.80, 0.86, -0.55, 0.72, 0, c.paint);
    b.box(0.86, 0.72, 0.10, -0.55, 1.52, 0.40, c.accent);
    b.box(0.86, 0.72, 0.10, -0.55, 1.52, -0.40, c.accent);
    b.box(0.10, 0.72, 0.86, -0.96, 1.52, 0, c.accent);
    b.cylC(0.06, 0.60, -0.86, 2.24, 0.36, METAL, 6);
    b.cylC(0.06, 0.60, -0.86, 2.24, -0.36, METAL, 6);
    b.box(0.30, 0.30, 0.10, -0.55, 1.10, 0.46, DARK);
    b.wheel(0.72, 0.36, 0.48, 0.36, 0.26);
    b.wheel(0.72, 0.36, -0.48, 0.36, 0.26);
    b.wheel(-0.62, 0.66, 0.56, 0.66, 0.34);
    b.wheel(-0.62, 0.66, -0.56, 0.66, 0.34);
    return b.done();
  },
  tractorMini: (c) => {
    const b = new B(c);
    b.box(1.10, 0.50, 0.72, 0.20, 0.56, 0, c.paint);
    b.box(0.66, 0.56, 0.68, -0.42, 0.56, 0, c.paint);
    b.box(0.64, 0.44, 0.10, -0.42, 1.12, 0.32, c.accent);
    b.box(0.64, 0.44, 0.10, -0.42, 1.12, -0.32, c.accent);
    b.wheel(0.54, 0.28, 0.38, 0.28, 0.20);
    b.wheel(0.54, 0.28, -0.38, 0.28, 0.20);
    b.wheel(-0.46, 0.44, 0.44, 0.44, 0.26);
    b.wheel(-0.46, 0.44, -0.44, 0.44, 0.26);
    return b.done();
  },
  powerTiller: (c) => {
    const b = new B(c);
    b.box(0.90, 0.42, 0.56, 0, 0.40, 0, c.paint);
    b.ctr(0.06, 1.20, 0.06, -0.70, 0.86, 0.30, METAL);
    b.ctr(0.06, 1.20, 0.06, -0.70, 0.86, -0.30, METAL);
    b.ctr(0.06, 0.06, 0.70, -0.70, 1.46, 0, DARK);
    b.wheel(0.30, 0.30, 0.30, 0.30, 0.14);
    b.wheel(0.30, 0.30, -0.30, 0.30, 0.14);
    b.wheel(-0.36, 0.28, 0.30, 0.28, 0.14);
    b.wheel(-0.36, 0.28, -0.30, 0.28, 0.14);
    return b.done();
  },
  harvester: (c) => {
    const b = new B(c);
    b.box(3.20, 1.50, 2.10, 0, 0.86, 0, c.paint);
    b.box(1.50, 1.00, 1.90, 1.90, 0.86, 0, c.accent);
    b.box(2.20, 0.60, 2.40, 2.80, 0.60, 0, c.accent);
    b.box(0.90, 0.90, 1.60, -1.20, 2.36, 0, GLASS);
    b.box(1.60, 0.10, 1.70, -1.20, 3.26, 0, c.paint);
    b.wheel(1.20, 0.62, 1.00, 0.62, 0.40);
    b.wheel(1.20, 0.62, -1.00, 0.62, 0.40);
    b.wheel(-1.10, 0.52, 0.94, 0.52, 0.34);
    b.wheel(-1.10, 0.52, -0.94, 0.52, 0.34);
    return b.done();
  },
  farmImplement: (c) => {
    const b = new B(c);
    b.box(1.60, 0.10, 1.30, 0, 0.50, 0, METAL);
    b.box(1.50, 0.34, 0.10, 0, 0.60, 0.62, c.accent);
    b.box(1.50, 0.34, 0.10, 0, 0.60, -0.62, c.accent);
    b.ctr(0.08, 0.08, 1.60, 0.9, 0.62, 0, METAL);
    for (let i = 0; i < 5; i++) b.cone(0.06, 0.30, -0.6 + i * 0.30, 0.22, 0, METAL, 6, Math.PI);
    b.wheel(0.50, 0.28, 0.62, 0.28, 0.10);
    b.wheel(0.50, 0.28, -0.62, 0.28, 0.10);
    return b.done();
  },
  tractorE: (c) => {
    const b = new B(c);
    b.box(1.50, 0.62, 0.90, 0.30, 0.72, 0, c.paint);
    b.box(0.90, 0.80, 0.86, -0.55, 0.72, 0, c.paint);
    b.box(0.86, 0.72, 0.10, -0.55, 1.52, 0.40, c.accent);
    b.box(0.86, 0.72, 0.10, -0.55, 1.52, -0.40, c.accent);
    b.box(0.10, 0.72, 0.86, -0.96, 1.52, 0, c.accent);
    b.box(1.20, 0.22, 0.70, 0.20, 1.36, 0, DARK);
    b.wheel(0.72, 0.36, 0.48, 0.36, 0.26);
    b.wheel(0.72, 0.36, -0.48, 0.36, 0.26);
    b.wheel(-0.62, 0.66, 0.56, 0.66, 0.34);
    b.wheel(-0.62, 0.66, -0.56, 0.66, 0.34);
    return b.done();
  },

  // ── construction ───────────────────────────────────────────────────────
  jcb: (c) => {
    const b = new B(c);
    b.box(2.60, 0.60, 1.70, 0, 0.56, 0, c.paint);
    b.box(1.50, 1.10, 1.60, -0.30, 1.16, 0, c.paint);
    b.box(1.40, 0.60, 1.64, -0.30, 1.86, 0, GLASS);
    b.box(1.44, 0.10, 1.66, -0.30, 2.46, 0, c.accent);
    b.ctr(0.30, 0.30, 0.30, 1.40, 0.86, 0, c.accent);
    b.ctr(0.22, 0.22, 2.40, 1.60, 0.96, 0, c.accent, 0, Math.PI / 2);
    b.ctr(0.20, 0.20, 0.90, 2.90, 1.60, 0, c.accent, 0, Math.PI / 2.4);
    b.box(0.50, 0.36, 1.00, 3.20, 0.62, 0, METAL);
    b.ctr(0.20, 0.20, 2.30, -2.10, 0.90, 0, c.accent, 0, Math.PI / 2);
    b.box(0.80, 0.44, 1.30, -3.10, 0.56, 0, METAL);
    b.wheel(1.20, 0.52, 0.86, 0.52, 0.40);
    b.wheel(1.20, 0.52, -0.86, 0.52, 0.40);
    b.wheel(-1.20, 0.52, 0.86, 0.52, 0.40);
    b.wheel(-1.20, 0.52, -0.86, 0.52, 0.40);
    return b.done();
  },
  excavator: (c) => {
    const b = new B(c);
    b.box(3.00, 0.44, 2.20, 0, 0.30, 0, DARK);
    b.box(2.20, 1.10, 1.90, 0, 0.74, 0, c.paint);
    b.box(1.20, 1.30, 1.60, 0.50, 1.84, 0, c.paint);
    b.box(1.10, 0.90, 1.64, 0.50, 2.30, 0, GLASS);
    b.box(1.14, 0.10, 1.66, 0.50, 3.20, 0, c.accent);
    // boom
    b.ctr(0.28, 0.28, 3.20, 2.10, 2.00, 0, c.accent, 0, Math.PI / 3.2);
    b.ctr(0.24, 0.24, 1.60, 3.60, 2.60, 0, c.accent, 0, Math.PI / 2.1);
    b.box(0.60, 0.50, 1.10, 4.10, 0.80, 0, METAL);
    for (const s of [-1, 1]) {
      b.ctr(0.10, 0.10, 3.40, 0, 0.42, s * 0.95, METAL);
    }
    b.wheel(1.10, 0.36, 1.02, 0.36, 0.24);
    b.wheel(1.10, 0.36, -1.02, 0.36, 0.24);
    b.wheel(-1.10, 0.36, 1.02, 0.36, 0.24);
    b.wheel(-1.10, 0.36, -1.02, 0.36, 0.24);
    return b.done();
  },
  bulldozer: (c) => {
    const b = new B(c);
    b.box(3.20, 0.90, 2.20, 0, 0.44, 0, c.paint);
    b.box(1.60, 1.30, 1.70, -0.30, 1.34, 0, c.paint);
    b.box(1.50, 0.90, 1.74, -0.30, 1.90, 0, GLASS);
    b.box(1.54, 0.10, 1.76, -0.30, 2.80, 0, c.accent);
    // blade
    b.box(0.30, 1.30, 3.20, 2.10, 0.20, 0, c.accent);
    b.box(0.20, 0.30, 3.10, 2.30, 1.30, 0, DARK);
    for (const s of [-1, 1]) {
      b.ctr(0.16, 0.16, 1.60, 1.60, 0.80, s * 0.80, METAL, 0, Math.PI / 2.6);
      b.ctr(0.14, 0.90, 0.60, -1.40, 0.44, s * 1.10, DARK);
    }
    b.wheel(1.10, 0.40, 1.06, 0.40, 0.30);
    b.wheel(1.10, 0.40, -1.06, 0.40, 0.30);
    b.wheel(-1.20, 0.40, 1.06, 0.40, 0.30);
    b.wheel(-1.20, 0.40, -1.06, 0.40, 0.30);
    return b.done();
  },
  loader: (c) => {
    const b = new B(c);
    b.box(3.00, 1.10, 2.20, -0.20, 0.60, 0, c.paint);
    b.box(1.40, 1.20, 1.70, -0.60, 1.70, 0, c.paint);
    b.box(1.30, 0.80, 1.74, -0.60, 2.20, 0, GLASS);
    b.box(1.34, 0.10, 1.76, -0.60, 3.00, 0, c.accent);
    b.ctr(0.24, 0.24, 2.60, 1.40, 1.40, 0, c.accent, 0, Math.PI / 3);
    b.box(1.60, 1.00, 2.60, 2.90, 0.50, 0, METAL);
    b.wheel(1.30, 0.62, 1.06, 0.62, 0.42);
    b.wheel(1.30, 0.62, -1.06, 0.62, 0.42);
    b.wheel(-1.30, 0.62, 1.06, 0.62, 0.42);
    b.wheel(-1.30, 0.62, -1.06, 0.62, 0.42);
    return b.done();
  },
  pickNCarry: (c) => {
    const b = new B(c);
    b.box(2.60, 0.70, 1.70, 0, 0.52, 0, c.paint);
    b.box(1.30, 1.10, 1.50, -0.60, 1.22, 0, c.paint);
    b.box(1.20, 0.70, 1.54, -0.60, 1.90, 0, GLASS);
    b.box(1.24, 0.10, 1.56, -0.60, 2.60, 0, c.accent);
    b.ctr(0.14, 0.14, 3.40, 1.20, 1.40, 0, c.accent, 0, Math.PI / 2.2);
    b.box(0.34, 0.34, 0.34, 2.70, 0.70, 0, METAL);
    b.wheel(1.10, 0.44, 0.84, 0.44, 0.30);
    b.wheel(1.10, 0.44, -0.84, 0.44, 0.30);
    b.wheel(-1.10, 0.44, 0.84, 0.44, 0.30);
    b.wheel(-1.10, 0.44, -0.84, 0.44, 0.30);
    return b.done();
  },
  crane: (c) => {
    const b = new B(c);
    b.box(3.20, 0.80, 2.30, 0, 0.60, 0, c.paint);
    b.box(1.50, 1.30, 1.80, 0.60, 1.40, 0, c.paint);
    b.box(1.40, 0.90, 1.84, 0.60, 2.00, 0, GLASS);
    b.box(1.44, 0.10, 1.86, 0.60, 2.90, 0, c.accent);
    b.ctr(0.30, 0.30, 7.00, 0.60, 1.80, 0, c.accent, 0, Math.PI / 2.4);
    b.ctr(0.10, 0.10, 0.10, 4.10, 3.20, 0, METAL);
    b.wheel(1.60, 0.52, 1.04, 0.52, 0.34);
    b.wheel(1.60, 0.52, -1.04, 0.52, 0.34);
    b.wheel(0.20, 0.52, 1.04, 0.52, 0.34);
    b.wheel(0.20, 0.52, -1.04, 0.52, 0.34);
    b.wheel(-1.60, 0.52, 1.04, 0.52, 0.34);
    b.wheel(-1.60, 0.52, -1.04, 0.52, 0.34);
    return b.done();
  },
  roadRoller: (c) => {
    const b = new B(c);
    b.box(2.80, 1.00, 1.80, 0, 0.70, 0, c.paint);
    b.box(1.30, 1.10, 1.50, -0.60, 1.70, 0, c.paint);
    b.box(1.20, 0.70, 1.54, -0.60, 2.30, 0, GLASS);
    b.box(1.24, 0.10, 1.56, -0.60, 3.00, 0, c.accent);
    b.cylC(0.55, 2.00, 1.90, 0.55, 0, METAL, 12, 0, Math.PI / 2);
    b.wheel(-0.90, 0.46, 0.80, 0.46, 0.34);
    b.wheel(-0.90, 0.46, -0.80, 0.46, 0.34);
    b.wheel(-0.10, 0.46, 0.80, 0.46, 0.34);
    b.wheel(-0.10, 0.46, -0.80, 0.46, 0.34);
    return b.done();
  },
  paver: (c) => {
    const b = new B(c);
    b.box(3.40, 0.80, 2.20, 0, 0.56, 0, c.paint);
    b.box(1.20, 1.10, 1.60, -0.60, 1.36, 0, c.paint);
    b.box(1.10, 0.60, 1.64, -0.60, 1.96, 0, GLASS);
    b.box(1.14, 0.10, 1.66, -0.60, 2.56, 0, c.accent);
    b.box(1.20, 0.70, 2.60, -1.90, 0.40, 0, c.accent);
    b.box(0.90, 0.30, 2.40, -1.90, 1.10, 0, DARK);
    b.wheel(1.10, 0.42, 0.94, 0.42, 0.30);
    b.wheel(1.10, 0.42, -0.94, 0.42, 0.30);
    b.wheel(-0.90, 0.42, 0.94, 0.42, 0.30);
    b.wheel(-0.90, 0.42, -0.94, 0.42, 0.30);
    return b.done();
  },
  concreteMixer: (c) => {
    const b = new B(c);
    b.box(3.00, 0.70, 2.10, 0, 0.56, 0, c.paint);
    b.box(1.60, 1.30, 1.90, 0.60, 1.26, 0, c.paint);
    b.box(1.50, 0.90, 1.94, 0.60, 1.86, 0, GLASS);
    b.box(1.54, 0.10, 1.96, 0.60, 2.76, 0, c.accent);
    b.cylC(0.72, 2.80, -1.10, 1.60, 0, c.accent, 12, 0, Math.PI / 2.6);
    b.cylC(0.20, 1.40, -2.40, 0.60, 0, DARK, 8, 0, Math.PI / 2);
    b.wheel(1.60, 0.50, 1.00, 0.50, 0.32);
    b.wheel(1.60, 0.50, -1.00, 0.50, 0.32);
    b.wheel(-0.40, 0.50, 1.00, 0.50, 0.32);
    b.wheel(-0.40, 0.50, -1.00, 0.50, 0.32);
    b.wheel(-1.40, 0.50, 1.00, 0.50, 0.32);
    b.wheel(-1.40, 0.50, -1.00, 0.50, 0.32);
    return b.done();
  },
  forklift: (c) => {
    const b = new B(c);
    b.box(1.80, 0.70, 1.20, -0.30, 0.36, 0, c.accent);
    b.box(1.00, 1.00, 1.10, -0.70, 1.06, 0, c.paint);
    b.box(0.90, 0.70, 1.14, -0.70, 1.66, 0, GLASS);
    for (const s of [-1, 1]) b.ctr(0.06, 2.20, 0.06, 0.70, 0.60, s * 0.52, METAL);
    b.box(1.20, 0.06, 1.16, 1.20, 0.36, 0, METAL);
    b.wheel(0.60, 0.26, 0.52, 0.26, 0.20);
    b.wheel(0.60, 0.26, -0.52, 0.26, 0.20);
    b.wheel(-0.70, 0.24, 0.50, 0.24, 0.20);
    b.wheel(-0.70, 0.24, -0.50, 0.24, 0.20);
    return b.done();
  },
  telehandler: (c) => {
    const b = new B(c);
    b.box(2.80, 0.80, 2.00, 0, 0.56, 0, c.accent);
    b.box(1.20, 1.30, 1.60, -0.80, 1.36, 0, c.paint);
    b.box(1.10, 0.90, 1.64, -0.80, 1.96, 0, GLASS);
    b.ctr(0.26, 0.26, 4.40, 1.20, 1.90, 0, c.accent, 0, Math.PI / 2.3);
    b.box(1.20, 0.60, 1.80, 3.00, 1.20, 0, METAL);
    b.wheel(1.20, 0.50, 0.94, 0.50, 0.34);
    b.wheel(1.20, 0.50, -0.94, 0.50, 0.34);
    b.wheel(-1.20, 0.50, 0.94, 0.50, 0.34);
    b.wheel(-1.20, 0.50, -0.94, 0.50, 0.34);
    return b.done();
  },
  skidSteer: (c) => {
    const b = new B(c);
    b.box(1.80, 0.90, 1.50, 0, 0.40, 0, c.paint);
    b.box(1.00, 1.00, 1.30, -0.30, 1.30, 0, c.paint);
    b.box(0.90, 0.70, 1.34, -0.30, 1.90, 0, GLASS);
    b.box(0.90, 0.40, 1.40, 1.10, 0.30, 0, METAL);
    b.wheel(0.70, 0.30, 0.70, 0.30, 0.26);
    b.wheel(0.70, 0.30, -0.70, 0.30, 0.26);
    b.wheel(-0.70, 0.30, 0.70, 0.30, 0.26);
    b.wheel(-0.70, 0.30, -0.70, 0.30, 0.26);
    return b.done();
  },
  compactor: (c) => {
    const b = new B(c);
    b.box(1.00, 0.60, 0.70, 0, 0.30, 0, c.paint);
    b.ctr(0.06, 1.00, 0.06, -0.50, 0.90, 0.24, METAL);
    b.ctr(0.06, 1.00, 0.06, -0.50, 0.90, -0.24, METAL);
    b.ctr(0.06, 0.06, 0.60, -0.50, 1.40, 0, DARK);
    b.box(0.50, 0.14, 0.70, 0.10, 0.20, 0, METAL);
    b.wheel(0.30, 0.16, 0.26, 0.16, 0.10);
    b.wheel(0.30, 0.16, -0.26, 0.16, 0.10);
    return b.done();
  },
  pilingRig: (c) => {
    const b = new B(c);
    b.box(3.60, 0.80, 2.40, 0, 0.60, 0, c.accent);
    b.box(1.60, 1.30, 1.80, -1.20, 1.40, 0, c.paint);
    b.box(1.50, 0.90, 1.84, -1.20, 2.00, 0, GLASS);
    b.ctr(0.20, 0.20, 8.00, 1.20, 1.40, 0, c.accent, 0, Math.PI / 2.05);
    b.ctr(0.16, 0.16, 0.16, 5.10, 1.40, 0, METAL);
    b.wheel(1.80, 0.52, 1.10, 0.52, 0.34);
    b.wheel(1.80, 0.52, -1.10, 0.52, 0.34);
    b.wheel(-1.80, 0.52, 1.10, 0.52, 0.34);
    b.wheel(-1.80, 0.52, -1.10, 0.52, 0.34);
    return b.done();
  },

  // ── train ──────────────────────────────────────────────────────────────
  trainElectric: (c) => {
    const b = new B(c);
    b.box(18.0, 2.80, 3.20, 0, 1.20, 0, c.paint);
    b.box(17.4, 1.00, 3.24, 0, 2.80, 0, GLASS);
    b.box(18.0, 0.30, 3.24, 0, 4.00, 0, c.accent);
    b.box(1.40, 1.20, 2.20, 9.20, 1.20, 0, DARK);
    b.cylC(0.06, 1.60, 7.0, 4.30, 0, METAL, 6);
    b.cylC(0.06, 1.60, 5.0, 4.30, 0, METAL, 6);
    for (const s of [-1, 1]) {
      b.ctr(0.06, 0.06, 3.40, 0, 3.40, s * 1.60, METAL);
    }
    b.roller(7.0, 0.42, 1.10, 0.42);
    b.roller(7.0, 0.42, -1.10, 0.42);
    b.roller(5.0, 0.42, 1.10, 0.42);
    b.roller(5.0, 0.42, -1.10, 0.42);
    b.roller(-7.0, 0.42, 1.10, 0.42);
    b.roller(-7.0, 0.42, -1.10, 0.42);
    b.roller(-5.0, 0.42, 1.10, 0.42);
    b.roller(-5.0, 0.42, -1.10, 0.42);
    return b.done();
  },
  trainDiesel: (c) => {
    const b = new B(c);
    b.box(17.0, 2.70, 3.10, 0, 1.20, 0, c.paint);
    b.box(16.4, 0.90, 3.14, 0, 2.70, 0, GLASS);
    b.box(17.0, 0.30, 3.14, 0, 3.90, 0, c.accent);
    b.cylC(0.30, 1.20, -2.0, 4.20, 0, DARK, 8);
    b.cylC(0.30, 1.20, -1.0, 4.20, 0, DARK, 8);
    b.box(2.0, 1.4, 2.4, 8.6, 1.20, 0, c.accent);
    b.roller(6.8, 0.42, 1.06, 0.42);
    b.roller(6.8, 0.42, -1.06, 0.42);
    b.roller(4.8, 0.42, 1.06, 0.42);
    b.roller(4.8, 0.42, -1.06, 0.42);
    b.roller(-6.8, 0.42, 1.06, 0.42);
    b.roller(-6.8, 0.42, -1.06, 0.42);
    b.roller(-4.8, 0.42, 1.06, 0.42);
    b.roller(-4.8, 0.42, -1.06, 0.42);
    return b.done();
  },
  trainHighSpeed: (c) => {
    const b = new B(c);
    b.box(24.0, 2.90, 3.30, 0, 1.20, 0, c.paint);
    b.box(23.4, 1.10, 3.34, 0, 2.90, 0, GLASS);
    b.box(24.0, 0.30, 3.34, 0, 4.10, 0, c.accent);
    b.cone(1.65, 3.0, 13.4, 1.20, 0, c.accent, 4);
    b.cone(1.65, 3.0, -13.4, 1.20, 0, c.accent, 4);
    for (const s of [-1, 1]) b.ctr(0.06, 0.06, 3.50, 0, 3.50, s * 1.65, METAL);
    for (const x of [9.5, 7.0, -7.0, -9.5]) {
      b.roller(x, 0.42, 1.14, 0.42);
      b.roller(x, 0.42, -1.14, 0.42);
    }
    return b.done();
  },
  metro: (c) => {
    const b = new B(c);
    b.box(21.0, 2.70, 2.90, 0, 1.10, 0, c.paint);
    b.box(20.4, 0.90, 2.94, 0, 2.60, 0, GLASS);
    b.box(21.0, 0.28, 2.94, 0, 3.60, 0, c.accent);
    b.ctr(0.10, 0.10, 2.90, 10.4, 2.60, 0, c.accent);
    for (const x of [8.0, 6.0, -6.0, -8.0]) {
      b.roller(x, 0.40, 1.02, 0.40);
      b.roller(x, 0.40, -1.02, 0.40);
    }
    return b.done();
  },
  tram: (c) => {
    const b = new B(c);
    b.box(12.0, 2.30, 2.40, 0, 0.90, 0, c.paint);
    b.box(11.4, 0.80, 2.44, 0, 2.20, 0, GLASS);
    b.box(12.0, 0.24, 2.44, 0, 3.20, 0, c.accent);
    b.cylC(0.05, 1.20, 0, 3.44, 0, METAL, 6);
    b.roller(4.6, 0.36, 0.84, 0.36);
    b.roller(4.6, 0.36, -0.84, 0.36);
    b.roller(-4.6, 0.36, 0.84, 0.36);
    b.roller(-4.6, 0.36, -0.84, 0.36);
    return b.done();
  },
  toyTrain: (c) => {
    const b = new B(c);
    b.box(4.20, 1.30, 1.50, 0, 0.60, 0, c.paint);
    b.box(2.20, 1.10, 1.54, -1.0, 1.90, 0, GLASS);
    b.box(4.20, 0.16, 1.54, 0, 3.00, 0, c.accent);
    b.cylC(0.34, 1.20, 1.0, 1.90, 0, c.accent, 8);
    b.roller(1.30, 0.30, 0.56, 0.30);
    b.roller(1.30, 0.30, -0.56, 0.30);
    b.roller(-1.30, 0.30, 0.56, 0.30);
    b.roller(-1.30, 0.30, -0.56, 0.30);
    return b.done();
  },
  trainVintage: (c) => {
    const b = new B(c);
    b.box(16.0, 2.40, 3.00, 0, 1.10, 0, c.paint);
    b.box(15.4, 0.90, 3.04, 0, 2.50, 0, GLASS);
    b.box(16.0, 0.26, 3.04, 0, 3.50, 0, c.accent);
    b.roller(6.4, 0.40, 1.02, 0.40);
    b.roller(6.4, 0.40, -1.02, 0.40);
    b.roller(-6.4, 0.40, 1.02, 0.40);
    b.roller(-6.4, 0.40, -1.02, 0.40);
    return b.done();
  },
  trainFreight: (c) => {
    const b = new B(c);
    b.box(13.0, 0.40, 2.80, 0, 0.70, 0, DARK);
    b.box(12.0, 1.80, 2.70, 0, 1.10, 0, c.paint);
    b.box(12.2, 0.12, 2.74, 0, 2.90, 0, c.accent);
    b.roller(5.0, 0.38, 0.94, 0.38);
    b.roller(5.0, 0.38, -0.94, 0.38);
    b.roller(-5.0, 0.38, 0.94, 0.38);
    b.roller(-5.0, 0.38, -0.94, 0.38);
    return b.done();
  },
  trainCoach: (c) => {
    const b = new B(c);
    b.box(23.0, 2.60, 3.10, 0, 1.10, 0, c.paint);
    b.box(22.4, 0.90, 3.14, 0, 2.50, 0, GLASS);
    b.box(23.0, 0.28, 3.14, 0, 3.60, 0, c.accent);
    for (const x of [9.6, 7.2, -7.2, -9.6]) {
      b.roller(x, 0.40, 1.06, 0.40);
      b.roller(x, 0.40, -1.06, 0.40);
    }
    return b.done();
  },
  trainMono: (c) => {
    const b = new B(c);
    b.box(14.0, 2.40, 2.60, 0, 1.00, 0, c.paint);
    b.box(13.4, 0.80, 2.64, 0, 2.30, 0, GLASS);
    b.box(14.0, 0.24, 2.64, 0, 3.30, 0, c.accent);
    b.roller(5.0, 0.40, 0, 0.40);
    b.roller(-5.0, 0.40, 0, 0.40);
    return b.done();
  },
  trainMaglev: (c) => {
    const b = new B(c);
    b.box(26.0, 2.60, 3.00, 0, 1.00, 0, c.paint);
    b.box(25.4, 1.00, 3.04, 0, 2.50, 0, GLASS);
    b.box(26.0, 0.26, 3.04, 0, 3.60, 0, c.accent);
    b.cone(1.5, 3.6, 14.6, 1.00, 0, c.accent, 4);
    return b.done();
  },
  trainSteam: (c) => {
    const b = new B(c);
    b.box(9.0, 1.20, 2.20, 0, 0.70, 0, c.paint);
    b.cylC(0.90, 5.0, 0.6, 1.90, 0, c.paint, 12, 0, Math.PI / 2);
    b.cylC(0.30, 0.90, 2.4, 3.00, 0, DARK, 8);
    b.box(1.60, 1.60, 2.00, -2.6, 1.30, 0, c.accent);
    b.roller(3.0, 0.52, 0.96, 0.52);
    b.roller(3.0, 0.52, -0.96, 0.52);
    b.roller(1.2, 0.52, 0.96, 0.52);
    b.roller(1.2, 0.52, -0.96, 0.52);
    b.roller(-2.6, 0.44, 0.96, 0.44);
    b.roller(-2.6, 0.44, -0.96, 0.44);
    return b.done();
  },

  // ── water ──────────────────────────────────────────────────────────────
  boat: (c) => {
    const b = new B(c);
    b.box(3.20, 0.40, 1.20, 0, 0.10, 0, c.paint);
    b.cone(0.60, 1.20, 2.10, 0.10, 0, c.paint, 4);
    b.box(2.60, 0.16, 0.30, 0, 0.50, 0, WOOD);
    for (const s of [-1, 1]) b.ctr(0.05, 0.05, 2.20, 0, 0.56, s * 0.58, WOOD);
    return b.done();
  },
  ferry: (c) => shipBody(c, { len: 22, wid: 7.0, hgt: 5.0, deck: 2.4, house: true, houseL: 0.42, funnel: true, mast: true }),
  catamaran: (c) => {
    const b = new B(c);
    for (const s of [-1, 1]) {
      b.box(14.0, 1.20, 1.60, 0, 0.30, s * 2.0, c.paint);
      b.cone(0.80, 2.0, 7.8, 0.30, s * 2.0, c.paint, 4);
    }
    b.box(9.0, 2.20, 5.60, -0.6, 1.50, 0, WHITE);
    b.box(8.4, 0.80, 5.64, -0.6, 2.90, 0, GLASS);
    b.box(9.2, 0.20, 5.64, -0.6, 3.90, 0, c.accent);
    return b.done();
  },
  houseboat: (c) => {
    const b = new B(c);
    b.box(9.0, 0.60, 3.40, 0, 0.10, 0, WOOD);
    b.cone(1.70, 2.0, 5.2, 0.10, 0, WOOD, 4);
    b.box(7.4, 1.60, 3.00, -0.6, 0.70, 0, CANVAS);
    b.box(7.2, 0.70, 3.04, -0.6, 1.80, 0, GLASS);
    b.box(7.6, 0.16, 3.10, -0.6, 2.60, 0, c.accent);
    b.ctr(0.08, 1.40, 0.08, 3.6, 0.70, 0.0, WOOD);
    return b.done();
  },
  trawler: (c) => {
    const b = new B(c);
    b.box(8.0, 1.20, 3.00, 0, 0.20, 0, c.paint);
    b.cone(1.50, 2.4, 5.0, 0.20, 0, c.paint, 4);
    b.box(2.80, 1.60, 2.60, -1.6, 1.40, 0, WHITE);
    b.box(2.70, 0.70, 2.64, -1.6, 2.60, 0, GLASS);
    b.ctr(0.10, 2.20, 0.10, -1.6, 3.00, 0, METAL);
    b.ctr(2.40, 0.10, 0.10, -1.6, 4.20, 0, METAL);
    b.box(1.60, 0.30, 2.20, 2.4, 1.40, 0, c.accent);
    return b.done();
  },
  shipCargo: (c) => shipBody(c, { len: 90, wid: 18, hgt: 16, deck: 8, house: true, houseL: 0.20, funnel: true, containers: true }),
  cruiseShip: (c) => shipBody(c, { len: 110, wid: 20, hgt: 26, deck: 14, house: true, houseL: 0.62, funnel: true, mast: true }),
  navalVessel: (c) => {
    const b = new B(c);
    b.box(48, 4.0, 8.0, 0, 0.6, 0, c.paint);
    b.cone(4.0, 9.0, 28, 0.6, 0, c.paint, 4);
    b.box(14, 4.0, 6.0, -8, 4.6, 0, c.accent);
    b.box(13, 1.2, 6.2, -8, 7.4, 0, GLASS);
    b.ctr(0.30, 7.0, 0.30, -8, 8.6, 0, METAL);
    b.box(3.0, 1.4, 3.0, 6, 4.6, 0, DARK);
    b.box(2.0, 1.0, 2.0, -16, 4.6, 0, DARK);
    return b.done();
  },
  coastGuard: (c) => {
    const b = new B(c);
    b.box(26, 2.6, 5.0, 0, 0.5, 0, c.paint);
    b.cone(2.5, 5.0, 15, 0.5, 0, c.paint, 4);
    b.box(8.0, 2.4, 4.0, -4, 3.1, 0, WHITE);
    b.box(7.6, 0.8, 4.1, -4, 5.0, 0, GLASS);
    b.ctr(0.16, 3.6, 0.16, -4, 5.8, 0, METAL);
    return b.done();
  },
  kayak: (c) => {
    const b = new B(c);
    b.box(3.40, 0.26, 0.62, 0, 0.10, 0, c.paint);
    b.cone(0.31, 0.90, 2.10, 0.10, 0, c.paint, 6);
    b.cone(0.31, 0.90, -2.10, 0.10, 0, c.paint, 6);
    b.ctr(0.05, 0.05, 2.20, 0, 0.34, 0, WOOD);
    return b.done();
  },
  jetSki: (c) => {
    const b = new B(c);
    b.box(2.80, 0.50, 1.10, 0, 0.16, 0, c.paint);
    b.cone(0.55, 1.0, 1.80, 0.16, 0, c.paint, 6);
    b.box(1.10, 0.40, 0.80, -0.30, 0.66, 0, DARK);
    b.ctr(0.06, 0.60, 0.06, 0.60, 0.86, 0, METAL);
    b.ctr(0.36, 0.06, 0.06, 0.60, 1.16, 0, METAL);
    return b.done();
  },
  hovercraft: (c) => {
    const b = new B(c);
    b.box(9.0, 0.90, 5.0, 0, 0.50, 0, c.paint);
    b.box(8.6, 0.30, 5.2, 0, 1.40, 0, c.accent);
    b.box(4.0, 1.60, 3.6, -1.2, 1.70, 0, WHITE);
    b.box(3.8, 0.80, 3.64, -1.2, 2.60, 0, GLASS);
    b.cylC(1.20, 0.30, 2.6, 2.20, 1.6, DARK, 12, Math.PI / 2);
    b.cylC(1.20, 0.30, 2.6, 2.20, -1.6, DARK, 12, Math.PI / 2);
    return b.done();
  },
  yacht: (c) => {
    const b = new B(c);
    b.box(9.0, 0.90, 3.2, 0, 0.20, 0, WHITE);
    b.cone(1.6, 2.6, 5.6, 0.20, 0, WHITE, 4);
    b.box(4.0, 1.40, 2.6, -1.6, 1.10, 0, WHITE);
    b.box(3.8, 0.60, 2.64, -1.6, 2.00, 0, GLASS);
    b.box(4.2, 0.12, 2.7, -1.6, 2.70, 0, c.accent);
    return b.done();
  },

  // ── airplane ───────────────────────────────────────────────────────────
  planeSmall: (c) => planeBody(c, { len: 8.5, wingspan: 11.0, hgt: 2.8, fuselageR: 0.80, wingY: 1.55, engines: 'nose', gear: true, winglets: false }),
  planeRegional: (c) => planeBody(c, { len: 22, wingspan: 27, hgt: 6.5, fuselageR: 1.5, wingY: 3.4, engines: 'underwing', gear: true, winglets: true }),
  planeAirliner: (c) => planeBody(c, { len: 38, wingspan: 35, hgt: 11, fuselageR: 2.4, wingY: 5.6, engines: 'underwing', gear: true, winglets: true }),
  planeJet: (c) => planeBody(c, { len: 20, wingspan: 19, hgt: 5.5, fuselageR: 1.2, wingY: 2.8, engines: 'rear', gear: true, winglets: true }),
  planeCargo: (c) => planeBody(c, { len: 34, wingspan: 40, hgt: 11, fuselageR: 2.6, wingY: 5.6, engines: 'underwing', gear: true, winglets: false }),
  planeFighter: (c) => {
    const b = new B(c);
    const L = 15;
    b.cylC(0.75, L * 0.62, 0, 2.2, 0, c.paint, 10, 0, Math.PI / 2);
    b.cone(0.75, L * 0.30, L * 0.46, 2.2, 0, c.paint, 10, Math.PI / 2);
    b.ctr(L * 0.22, 0.70, 1.5, L * 0.30, 2.5, 0, GLASS);
    // delta wing
    b.box(L * 0.30, 0.14, 9.0, -L * 0.10, 2.2, 0, c.paint);
    b.box(L * 0.14, 0.12, 3.4, -L * 0.40, 2.2, 0, c.paint);
    b.box(L * 0.22, 1.9, 0.12, -L * 0.38, 2.2, 0, c.accent);
    b.cylC(0.40, 1.2, -L * 0.55, 2.2, 0, DARK, 10, 0, Math.PI / 2);
    for (const s of [-1, 1]) {
      b.ctr(0.5, 0.3, 1.6, -L * 0.10, 2.05, s * 2.6, DARK);
    }
    return b.done();
  },
  planeTransport: (c) => planeBody(c, { len: 30, wingspan: 40, hgt: 11, fuselageR: 2.4, wingY: 6.2, engines: 'underwing', gear: true, winglets: false }),
  planeTrainer: (c) => planeBody(c, { len: 9.5, wingspan: 10.5, hgt: 3.2, fuselageR: 0.85, wingY: 1.7, engines: 'nose', gear: true, winglets: false }),
  drone: (c) => {
    const b = new B(c);
    b.ctr(0.60, 0.20, 0.60, 0, 0.30, 0, c.paint);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = Math.cos(a) * 0.55, z = Math.sin(a) * 0.55;
      b.ctr(0.50, 0.05, 0.05, x / 2, 0.32, z / 2, METAL, -a);
      b.cylC(0.26, 0.03, x, 0.38, z, DARK, 10);
    }
    b.sph(0.10, 0, 0.18, 0.10, DARK, 8);
    return b.done();
  },
  glider: (c) => {
    const b = new B(c);
    b.cylC(0.42, 6.4, 0, 1.10, 0, c.paint, 10, 0, Math.PI / 2);
    b.ctr(1.4, 0.60, 1.0, 1.6, 1.35, 0, GLASS);
    b.box(1.0, 0.10, 15.0, -0.4, 1.40, 0, WHITE);
    b.box(0.8, 0.08, 3.0, -3.0, 1.20, 0, WHITE);
    b.box(1.0, 1.10, 0.10, -3.0, 1.10, 0, c.accent);
    return b.done();
  },
  planeVintage: (c) => {
    const b = new B(c);
    b.box(9.0, 1.20, 1.40, 0, 1.20, 0, c.paint);
    b.box(9.0, 0.90, 1.60, 0, 2.20, 0, c.paint);
    b.cone(0.70, 1.0, 4.9, 1.20, 0, c.paint, 10, Math.PI / 2);
    b.ctr(1.4, 0.8, 1.2, 2.6, 2.60, 0, GLASS);
    b.box(2.4, 0.16, 12.0, 0.6, 2.60, 0, c.accent);
    b.box(2.0, 0.14, 5.0, -3.4, 2.40, 0, c.accent);
    b.box(1.8, 1.6, 0.14, -3.4, 1.20, 0, c.accent);
    b.wheel(2.2, 0.42, 0, 0.42, 0.16);
    b.wheel(-2.4, 0.34, 1.4, 0.34, 0.14);
    b.wheel(-2.4, 0.34, -1.4, 0.34, 0.14);
    return b.done();
  },
  hotAirBalloon: (c) => {
    const b = new B(c);
    b.sph(3.6, 0, 9.0, 0, c.paint, 14);
    b.sph(1.2, 0, 6.0, 0, c.paint, 10);
    b.box(1.8, 1.1, 1.4, 0, 3.0, 0, WOOD);
    for (const s of [-1, 1]) {
      b.ctr(0.04, 3.0, 0.04, s * 0.8, 4.1, 0, METAL);
      b.ctr(0.04, 3.0, 0.04, 0, 4.1, s * 0.6, METAL);
    }
    return b.done();
  },

  // ── helicopter ─────────────────────────────────────────────────────────
  heliLight: (c) => heliBody(c, { len: 9.5, rotorR: 5.0, hgt: 2.8, bodyR: 0.85 }),
  heliUtility: (c) => heliBody(c, { len: 13.0, rotorR: 7.0, hgt: 3.8, bodyR: 1.15 }),
  heliHeavy: (c) => heliBody(c, { len: 20.0, rotorR: 11.0, hgt: 5.2, bodyR: 1.7, rotors2: true }),
  heliAttack: (c) => heliBody(c, { len: 15.5, rotorR: 8.0, hgt: 3.6, bodyR: 1.0 }),
  heliVintage: (c) => heliBody(c, { len: 10.0, rotorR: 5.5, hgt: 2.6, bodyR: 0.9 }),

  // ── rocket ─────────────────────────────────────────────────────────────
  rocketSmall: (c) => rocketBody(c, { hgt: 24, rad: 0.55, stages: 2, fins: 4, bells: 1 }),
  rocketLight: (c) => rocketBody(c, { hgt: 34, rad: 1.0, stages: 3, fins: 4, bells: 1 }),
  rocketMedium: (c) => rocketBody(c, { hgt: 44, rad: 1.4, stages: 4, fins: 6, bells: 1 }),
  rocketHeavy: (c) => rocketBody(c, { hgt: 52, rad: 2.0, stages: 3, fins: 4, bells: 2 }),
  rocketTest: (c) => {
    const b = new B(c);
    b.cylC(0.75, 6.0, 0, 0.75, 0, c.paint, 12, 0, Math.PI / 2);
    b.cone(0.75, 1.4, 3.7, 0.75, 0, c.paint, 12, Math.PI / 2);
    b.box(0.12, 1.6, 5.0, -2.4, 0.75, 0, c.accent);
    b.box(1.4, 0.10, 3.0, -1.0, 0.75, 0, c.accent);
    b.cylC(0.30, 0.8, -3.6, 0.75, 0, DARK, 10, 0, Math.PI / 2);
    return b.done();
  },
  spacecraft: (c) => {
    const b = new B(c);
    b.box(2.4, 2.0, 2.4, 0, 1.0, 0, WHITE);
    b.box(2.6, 0.3, 2.6, 0, 3.0, 0, c.accent);
    for (const s of [-1, 1]) {
      b.box(7.0, 0.08, 2.4, s * 4.8, 1.6, 0, [0.14, 0.20, 0.45]);
      b.box(0.12, 0.12, 2.4, s * 1.6, 1.6, 0, METAL);
    }
    b.ctr(0.10, 1.6, 0.10, 0, 4.0, 0, METAL);
    b.sph(0.35, 0, 4.9, 0, METAL, 8);
    return b.done();
  },
  lunarRover: (c) => {
    const b = new B(c);
    b.box(2.6, 0.5, 1.4, 0, 0.55, 0, WHITE);
    b.box(1.2, 0.6, 1.2, 0.3, 1.05, 0, c.paint);
    b.ctr(0.08, 0.9, 0.08, 0.8, 1.65, 0, METAL);
    b.sph(0.16, 0.8, 2.2, 0, DARK, 8);
    for (const s of [-1, 1]) {
      b.wheel(0.9, 0.30, s * 0.85, 0.30, 0.18);
      b.wheel(-0.9, 0.30, s * 0.85, 0.30, 0.18);
    }
    return b.done();
  },
  rocketMissile: (c) => {
    const b = new B(c);
    b.cylC(0.55, 10.0, 0, 0.55, 0, c.paint, 12, 0, Math.PI / 2);
    b.cone(0.55, 1.6, 5.8, 0.55, 0, c.accent, 12, Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      b.box(0.06, 1.2, 0.5, Math.cos(a) * 0.75, 0.55, Math.sin(a) * 0.75, c.accent, -a);
    }
    b.ctr(0.10, 0.10, 0.10, -4.6, 0.55, 0, DARK);
    return b.done();
  },
  rocketSat: (c) => {
    const b = new B(c);
    b.box(1.0, 1.0, 1.0, 0, 0.5, 0, WHITE);
    for (const s of [-1, 1]) {
      b.box(2.6, 0.06, 1.0, s * 1.9, 1.0, 0, [0.14, 0.20, 0.45]);
    }
    b.ctr(0.06, 0.6, 0.06, 0, 1.3, 0, METAL);
    return b.done();
  },
  rocketSound: (c) => {
    const b = new B(c);
    b.cylC(0.14, 2.6, 0, 0.14, 0, c.paint, 10, 0, Math.PI / 2);
    b.cone(0.14, 0.5, 1.55, 0.14, 0, c.accent, 10, Math.PI / 2);
    b.ctr(0.03, 0.5, 0.5, -1.2, 0.14, 0, c.accent);
    b.ctr(0.03, 0.5, 0.5, -1.2, 0.14, 0, c.accent, 0);
    return b.done();
  },
  rocketLaunch: (c) => {
    const b = new B(c);
    b.box(3.0, 0.6, 3.0, 0, 0, 0, DARK);
    b.cylC(0.7, 3.0, 0, 0.6, 0, METAL, 10);
    b.box(0.5, 1.2, 0.5, 1.8, 0.6, 0, c.accent);
    b.box(0.5, 1.2, 0.5, -1.8, 0.6, 0, c.accent);
    b.cylC(0.5, 1.0, 0, 3.6, 0, c.accent, 10);
    return b.done();
  },
};

/** Kinds that are pure props (no driving physics, no wheels to spin). */
export const PROP_KINDS = new Set([
  'spacecraft', 'lunarRover', 'rocketSat', 'rocketLaunch', 'rocketSound', 'rocketMissile',
  'trainElectric', 'trainDiesel', 'trainHighSpeed', 'metro', 'tram', 'toyTrain',
  'trainVintage', 'trainFreight', 'trainCoach', 'trainMono', 'trainMaglev', 'trainSteam',
  'shipCargo', 'cruiseShip', 'navalVessel', 'coastGuard', 'ferry', 'catamaran', 'houseboat',
  'trawler', 'yacht', 'hovercraft', 'planeAirliner', 'planeCargo', 'planeTransport',
]);

/** Kinds that fly (need altitude, not ground contact). */
export const AIR_KINDS = new Set([
  'planeSmall', 'planeRegional', 'planeAirliner', 'planeJet', 'planeCargo', 'planeFighter',
  'planeTransport', 'planeTrainer', 'drone', 'glider', 'planeVintage', 'hotAirBalloon',
  'heliLight', 'heliUtility', 'heliHeavy', 'heliAttack', 'heliVintage',
]);

/** Kinds that float on water. */
export const WATER_KINDS = new Set([
  'boat', 'ferry', 'catamaran', 'houseboat', 'trawler', 'shipCargo', 'cruiseShip',
  'navalVessel', 'coastGuard', 'kayak', 'jetSki', 'hovercraft', 'yacht',
]);

/** Kinds that ride rails. */
export const RAIL_KINDS = new Set([
  'trainElectric', 'trainDiesel', 'trainHighSpeed', 'metro', 'tram', 'toyTrain',
  'trainVintage', 'trainFreight', 'trainCoach', 'trainMono', 'trainMaglev', 'trainSteam',
]);

/** Kinds that are not driveable at all (display only). */
export const DISPLAY_KINDS = new Set([
  'spacecraft', 'lunarRover', 'rocketSat', 'rocketLaunch', 'rocketSound', 'rocketMissile',
  'rocketSmall', 'rocketLight', 'rocketMedium', 'rocketHeavy', 'rocketTest',
]);

export function hasRecipe(kind) {
  return !!RECIPES[kind];
}

export function buildVehicleGeometry(kind, colours) {
  const fn = RECIPES[kind];
  if (!fn) return null;
  return fn(colours);
}

export const RECIPE_KINDS = Object.keys(RECIPES);
