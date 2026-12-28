/**
 * Objective / quest chain.
 *
 * A short authored chain to teach the mechanics, then an endless procedural
 * tier so there is always something to walk towards.
 */

import { heightAt, WATER_LEVEL } from './terrain.js';

const AUTHORED = [
  {
    id: 'first-crystals',
    title: 'Shuruaat',
    desc: '3 crystal jama karo',
    hint: 'Harey pahadion me chamakti crystal milti hain',
    type: 'collect',
    target: 3,
  },
  {
    id: 'climb',
    title: 'Pahad ki Choti',
    desc: '40 m ki unchai tak pahuncho',
    hint: 'Seedhi chadne ke bajay dhal se lado',
    type: 'altitude',
    target: 40,
  },
  {
    id: 'journey',
    title: 'Safar',
    desc: '600 m safar tay karo',
    hint: 'Shift dabao ya sprint button dabao',
    type: 'distance',
    target: 600,
  },
  {
    id: 'coast',
    title: 'Dariya ka Kinara',
    desc: 'Samundar ke 10 m paas pahuncho',
    hint: 'Dhyaan se kheench ke nishaan dekho',
    type: 'nearWater',
    target: 10,
  },
  {
    id: 'collector',
    title: 'Crystal Collector',
    desc: 'Kul 10 crystal jama karo',
    hint: 'Har chunk me 0-2 crystal hote hain',
    type: 'collect',
    target: 10,
  },
  {
    id: 'runner',
    title: 'Speed Runner',
    desc: 'Sprint karte hue 400 m bago',
    hint: 'Stamina khatam hone se pehle ruko',
    type: 'sprintDistance',
    target: 400,
  },
  {
    id: 'peak',
    title: 'Sabse Uncha',
    desc: '60 m ki unchai pahuncho',
    hint: 'Himani se bhare pahad sabse unche hote hain',
    type: 'altitude',
    target: 60,
  },
];

export class QuestSystem {
  constructor() {
    this.index = 0;
    this.collected = 0;
    this.sprintDistance = 0;
    this.endlessTier = 0;
    this.completed = [];
    this._waterTimer = 0;
    this._nearWater = false;
    this._events = [];
  }

  get current() {
    if (this.index < AUTHORED.length) return AUTHORED[this.index];
    // endless: escalating crystal hunts
    const tier = this.endlessTier;
    const target = 14 + tier * 4;
    return {
      id: `endless-${tier}`,
      title: `Shikar ${tier + 1}`,
      desc: `${target} crystal jama karo`,
      hint: 'Kitna bhi door chali jao, duniya khatam nahi hoti',
      type: 'collect',
      target,
    };
  }

  get total() {
    return AUTHORED.length;
  }

  get progress() {
    const q = this.current;
    switch (q.type) {
      case 'collect':
        return this.collected;
      case 'altitude':
        return this._maxAlt;
      case 'distance':
        return this._distance;
      case 'sprintDistance':
        return this.sprintDistance;
      case 'nearWater':
        return this._nearWater ? q.target : 0;
      default:
        return 0;
    }
  }

  /** Fraction 0..1 for the progress bar. */
  get fraction() {
    const q = this.current;
    return Math.max(0, Math.min(1, this.progress / q.target));
  }

  update(state, dt) {
    this._maxAlt = state.maxAltitude;
    this._distance = state.distance;

    if (state.sprinting) this.sprintDistance += state.speed * dt;

    // water proximity is expensive-ish, so sample it 4x/second
    this._waterTimer -= dt;
    if (this._waterTimer <= 0) {
      this._waterTimer = 0.25;
      this._nearWater = this._checkWater(state.x, state.z);
    }

    if (this.progress >= this.current.target) this._advance();

    const events = this._events;
    this._events = [];
    return events;
  }

  _checkWater(x, z) {
    const R = 14;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (heightAt(x + Math.cos(a) * R, z + Math.sin(a) * R) < WATER_LEVEL + 1.5) return true;
    }
    return heightAt(x, z) < WATER_LEVEL + 2;
  }

  _advance() {
    const q = this.current;
    this.completed.push(q.id);
    this._events.push({ type: 'questComplete', quest: q });

    if (this.index < AUTHORED.length) {
      this.index++;
    } else {
      this.endlessTier++;
      // reset the counter so the next tier starts from zero
      this.collected = 0;
      this.sprintDistance = 0;
    }
  }

  addCrystals(n = 1) {
    this.collected += n;
  }
}
