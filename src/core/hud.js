/**
 * DOM overlay: objectives, compass, minimap, inventory, toasts, settings and
 * the touch controls.
 *
 * Kept out of the WebGL canvas on purpose: text stays crisp at any resolution
 * and it costs zero GPU time.
 */

import { heightAt, colorAt, biomeAt, WATER_LEVEL } from './terrain.js';
import { clamp } from './noise.js';
import { AIR_KINDS, WATER_KINDS } from './vehicleModels.js';

/** One glyph per vehicle category, so the panel reads at a glance. */
const CATEGORY_ICONS = {
  animal: '🐂', bicycle: '🚲', motorcycle: '🏍️', auto: '🛺', car: '🚗',
  bus: '🚌', truck: '🚚', tractor: '🚜', construction: '🚧', train: '🚆',
  water: '⛴️', airplane: '✈️', helicopter: '🚁', rocket: '🚀',
};

const $ = (id) => document.getElementById(id);

const TIPS = [
  'Duniya anant hai — jitna chalaoge, utni nayi zameen milegi',
  'Sprint se stamina khatam hoti hai, thoda ruko',
  'Himani wale pahad sabse unche hote hain',
  'Pani me tum bachte ho, chal sakte ho',
  'Crystal har chunk me 0-2 hote hain',
  'Settings me quality ghata ke fps badha sakte ho',
];

export class Hud {
  constructor() {
    this.el = {
      loading: $('loading'),
      loadFill: $('load-fill'),
      loadPct: $('load-pct'),
      loadTip: $('load-tip'),
      hud: $('hud'),
      objTitle: $('obj-title'),
      objDesc: $('obj-desc'),
      objHint: $('obj-hint'),
      objFill: $('obj-fill'),
      objStep: $('obj-step'),
      stats: $('stats'),
      region: $('region'),
      compass: $('compass'),
      minimap: $('minimap'),
      invCrystals: $('inv-crystals'),
      invDistance: $('inv-distance'),
      invAltitude: $('inv-altitude'),
      staminaFill: $('stamina-fill'),
      staminaWrap: $('stamina'),
      toasts: $('toasts'),
      settings: $('settings'),
      settingsBtn: $('settings-btn'),
      qualityRow: $('quality-row'),
      timeSlider: $('time-slider'),
      sensSlider: $('sens-slider'),
      pauseBtn: $('pause-btn'),
      resumeBtn: $('resume-btn'),
      hint: $('hint'),
      vehPanel: $('vehicle-panel'),
      vehIcon: $('veh-icon'),
      vehName: $('veh-name'),
      vehSpeed: $('veh-speed'),
      vehFuelFill: $('veh-fuel-fill'),
      vehFuelLabel: $('veh-fuel-label'),
      vehKeys: $('veh-keys'),
      touchControls: $('touch-controls'),
      joyBase: $('joy-base'),
      joyKnob: $('joy-knob'),
      jumpBtn: $('btn-jump'),
      sprintBtn: $('btn-sprint'),
      mapScreen: $('map-screen'),
      mapCanvas: $('map-canvas'),
      mapBtn: $('map-btn'),
      mapClose: $('map-close'),
      mapTravel: $('map-travel'),
      mapCenter: $('map-center'),
      mapPlace: $('map-place'),
      mapDetail: $('map-detail'),
      compassCtx: null,
      miniCtx: null,
    };

    this.el.compassCtx = this.el.compass.getContext('2d');
    this.el.miniCtx = this.el.minimap.getContext('2d');

    this._miniTimer = 0;
    this._compassTimer = 0;
    this._toastTimer = 0;
    this._tipIndex = 0;
    this._lastStats = '';

    this._bindSettings();
  }

  // ------------------------------------------------------------- loading --
  setLoading(pct, label) {
    const p = clamp(pct, 0, 1);
    this.el.loadFill.style.width = `${(p * 100).toFixed(1)}%`;
    this.el.loadPct.textContent = `${Math.round(p * 100)}%`;
    if (label) this.el.loadTip.textContent = label;
  }

  hideLoading() {
    this.el.loading.classList.add('hidden');
    setTimeout(() => this.el.loading.remove(), 700);
  }

  rotateTip() {
    this._tipIndex = (this._tipIndex + 1) % TIPS.length;
    this.el.loadTip.textContent = TIPS[this._tipIndex];
  }

  // -------------------------------------------------------------- toasts --
  toast(message, kind = 'info', ms = 2600) {
    const node = document.createElement('div');
    node.className = `toast ${kind}`;
    node.textContent = message;
    this.el.toasts.appendChild(node);
    requestAnimationFrame(() => node.classList.add('show'));
    setTimeout(() => {
      node.classList.remove('show');
      setTimeout(() => node.remove(), 400);
    }, ms);
    // keep the stack short
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  // ------------------------------------------------------------ settings --
  _bindSettings() {
    this.el.settingsBtn.addEventListener('click', () => this.toggleSettings());
    this.el.pauseBtn.addEventListener('click', () => {
      this.toggleSettings(false);
      this.onPause?.(true);
    });
    this.el.resumeBtn.addEventListener('click', () => {
      this.toggleSettings(false);
      this.onPause?.(false);
    });
  }

  toggleSettings(force) {
    const open = force ?? !this.el.settings.classList.contains('open');
    this.el.settings.classList.toggle('open', open);
    if (open) this.onPause?.(true);
    else this.onPause?.(false);
  }

  buildQualityButtons(levels, activeIndex, onPick) {
    this.el.qualityRow.innerHTML = '';
    levels.forEach((lvl, i) => {
      const btn = document.createElement('button');
      btn.className = 'qbtn' + (i === activeIndex ? ' active' : '');
      btn.textContent = lvl.label;
      btn.addEventListener('click', () => {
        onPick(i);
        this.buildQualityButtons(levels, i, onPick);
      });
      this.el.qualityRow.appendChild(btn);
    });
    const auto = document.createElement('button');
    auto.className = 'qbtn' + (activeIndex === -1 ? ' active' : '');
    auto.textContent = 'Auto';
    auto.addEventListener('click', () => {
      onPick(-1);
      this.buildQualityButtons(levels, -1, onPick);
    });
    this.el.qualityRow.appendChild(auto);
  }

  // ------------------------------------------------------------- update ---
  updateObjective(quest, progress, fraction, index, total) {
    this.el.objTitle.textContent = quest.title;
    this.el.objDesc.textContent = quest.desc;
    this.el.objHint.textContent = quest.hint || '';
    this.el.objFill.style.width = `${(fraction * 100).toFixed(1)}%`;
    const shown = Math.min(progress, quest.target);
    this.el.objStep.textContent =
      index < total ? `${index + 1}/${total} · ${Math.floor(shown)}/${quest.target}` : `∞ · ${Math.floor(shown)}/${quest.target}`;
  }

  /**
   * @param {string} [region] the region the player is standing in, from
   *   terrain.regionAt. It is the one piece of information a 3,000 km map
   *   cannot give you: which part of it you are actually on.
   */
  updateStats(state, perf, stats, sky, region) {
    const line = `${perf.fps.toFixed(0)} fps · ${stats.calls} calls · ${(stats.triangles / 1000).toFixed(0)}k tri`;
    if (line !== this._lastStats) {
      this.el.stats.innerHTML =
        `<span class="stat">${line}</span>` +
        `<span class="stat">${sky.clock} · Din ${sky.dayCount}${sky.isNight ? ' 🌙' : ' ☀️'}</span>` +
        `<span class="stat">X ${state.x.toFixed(0)} · Z ${state.z.toFixed(0)} · Y ${state.y.toFixed(0)}</span>`;
      this._lastStats = line;
    }
    if (region && region !== this._lastRegion) {
      this.el.region.textContent = region;
      this.el.region.classList.remove('pop');
      // restart the animation so it fires on every change, not just the first
      void this.el.region.offsetWidth;
      this.el.region.classList.add('pop');
      this._lastRegion = region;
    }
  }

  updateInventory(state, crystals) {
    this.el.invCrystals.textContent = `${crystals}`;
    this.el.invDistance.textContent = `${(state.distance / 1000).toFixed(2)} km`;
    this.el.invAltitude.textContent = `${state.maxAltitude.toFixed(0)} m`;
  }

  updateStamina(value, visible) {
    this.el.staminaWrap.classList.toggle('visible', visible);
    this.el.staminaFill.style.width = `${(value * 100).toFixed(1)}%`;
    this.el.staminaFill.classList.toggle('low', value < 0.25);
  }

  // ------------------------------------------------------------- compass --
  /**
   * @param {number} camYaw camera orbit yaw
   * @param {{x:number,z:number}} state player position
   * @param {{x:number,z:number}|null} target optional crystal to point at
   */
  drawCompass(camYaw, state, target) {
    const ctx = this.el.compassCtx;
    const w = this.el.compass.width;
    const h = this.el.compass.height;
    ctx.clearRect(0, 0, w, h);

    // heading in degrees. camYaw = PI means facing +Z, which we call north.
    const heading = ((-camYaw * 180) / Math.PI + 180 + 360) % 360;
    const pxPerDeg = w / 120; // a 120 degree window

    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let deg = -60; deg <= 60; deg += 5) {
      const abs = ((heading + deg) % 360 + 360) % 360;
      const x = w / 2 + deg * pxPerDeg;
      const major = abs % 45 < 2.5 || abs % 45 > 42.5;
      const fade = 1 - Math.abs(deg) / 70;

      ctx.globalAlpha = clamp(fade, 0, 1) * (major ? 1 : 0.45);
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 0.5, major ? 20 : 26, 1, major ? 14 : 8);

      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[(Math.round(abs / 45) * 45) % 360];
      if (major && label && Math.abs(((abs % 45) + 45) % 45) < 2.5) {
        ctx.globalAlpha = clamp(fade, 0, 1);
        ctx.fillText(label, x, 11);
      }
    }

    // crystal bearing marker
    if (target && state) {
      const dx = target.x - state.x;
      const dz = target.z - state.z;
      const dist = Math.hypot(dx, dz);
      let bearing = (Math.atan2(-dx, dz) * 180) / Math.PI;
      bearing = (bearing + 360) % 360;
      let rel = bearing - heading;
      while (rel > 180) rel -= 360;
      while (rel < -180) rel += 360;

      if (Math.abs(rel) <= 62) {
        const x = w / 2 + rel * pxPerDeg;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#8ef4ff';
        ctx.fillRect(x - 1, 18, 2, 18);
        ctx.beginPath();
        ctx.moveTo(x, 15);
        ctx.lineTo(x + 4, 9);
        ctx.lineTo(x - 4, 9);
        ctx.closePath();
        ctx.fill();

        ctx.font = '700 10px system-ui, sans-serif';
        ctx.fillText(`${Math.round(dist)}m`, x, h - 4);
      }
    }

    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(w / 2, h - 1);
    ctx.lineTo(w / 2 - 5, h - 9);
    ctx.lineTo(w / 2 + 5, h - 9);
    ctx.closePath();
    ctx.fill();
  }

  // ------------------------------------------------------------- minimap --
  drawMinimap(state, world, crystals) {
    const ctx = this.el.miniCtx;
    const size = this.el.minimap.width;
    const half = size / 2;
    const span = 170; // metres shown across the map
    const step = span / 26;

    ctx.clearRect(0, 0, size, size);

    // terrain + water in a single pass (one height sample per cell)
    const cell = size / 26;
    for (let iz = 0; iz < 26; iz++) {
      for (let ix = 0; ix < 26; ix++) {
        const wx = state.x + (ix - 12.5) * step;
        const wz = state.z + (iz - 12.5) * step;
        const h = heightAt(wx, wz);
        const c = colorAt(wx, wz, h);
        ctx.fillStyle = `rgb(${(c.r * 255) | 0},${(c.g * 255) | 0},${(c.b * 255) | 0})`;
        ctx.fillRect(ix * cell, iz * cell, cell + 1, cell + 1);
        if (h < WATER_LEVEL) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = '#2f6f8f';
          ctx.fillRect(ix * cell, iz * cell, cell + 1, cell + 1);
          ctx.globalAlpha = 1;
        }
      }
    }

    // crystals
    ctx.fillStyle = '#8ef4ff';
    for (const it of crystals) {
      const dx = (it.x - state.x) / span + 0.5;
      const dz = (it.z - state.z) / span + 0.5;
      if (dx < 0 || dx > 1 || dz < 0 || dz > 1) continue;
      ctx.beginPath();
      ctx.arc(dx * size, dz * size, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // player arrow
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-state.camYaw + Math.PI);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // frame
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
  }

  // ------------------------------------------------------------- map screen --

  /** Show or hide the national map. Returns whether it is now open. */
  toggleMap(force) {
    const open = force ?? this.el.mapScreen.hidden;
    this.el.mapScreen.hidden = !open;
    if (open) this.el.mapBtn.classList.add('active');
    else this.el.mapBtn.classList.remove('active');
    return open;
  }

  isMapOpen() {
    return !this.el.mapScreen.hidden;
  }

  /** Text for the selected place, under the map. */
  setMapSelection(place, distanceKm, locked) {
    if (!place) {
      this.el.mapPlace.textContent = 'Koi jagah chuno';
      this.el.mapDetail.textContent = '';
      this.el.mapTravel.disabled = true;
      return;
    }
    this.el.mapPlace.textContent = place.name;
    const bits = [];
    if (place.state) bits.push(place.state);
    if (place.kind === 'city') bits.push(['', 'Metro', 'Bada shahar', 'Shahar'][place.tier] || 'Shahar');
    if (place.h !== undefined) bits.push(`${Math.round(place.h)} m unchaai`);
    if (distanceKm !== null && distanceKm !== undefined) bits.push(`${Math.round(distanceKm)} km door`);
    this.el.mapDetail.textContent = locked ? 'Yahan tum abhi tak nahi pahunche' : bits.join(' · ');
    this.el.mapTravel.disabled = !!locked;
  }

  // ---------------------------------------------------------- touch input --
  showTouchControls(show) {
    this.el.touchControls.classList.toggle('visible', show);
  }

  setJoystick(active, ox, oy, dx, dy) {
    const base = this.el.joyBase;
    const knob = this.el.joyKnob;
    if (!active) {
      base.classList.remove('active');
      knob.style.transform = 'translate(-50%, -50%)';
      return;
    }
    base.classList.add('active');
    base.style.left = `${ox}px`;
    base.style.top = `${oy}px`;
    const R = 62;
    const len = Math.hypot(dx, dy) || 1;
    const cl = Math.min(len, R);
    const kx = (dx / len) * cl;
    const ky = (dy / len) * cl;
    knob.style.transform = `translate(calc(-50% + ${kx}px), calc(-50% + ${ky}px))`;
  }

  /**
   * Show or hide the driving panel.
   *
   * `vehicle` is the roster record (or null when on foot). `fuelFraction` of
   * -1 means the machine has no tank (bicycle, bullock cart, electric), in
   * which case the fuel row is hidden rather than showing an empty bar.
   */
  setVehicle(vehicle, speedKmh = 0, fuelFraction = -1) {
    const el = this.el;
    if (!el.vehPanel) return;
    if (!vehicle) {
      el.vehPanel.hidden = true;
      return;
    }
    el.vehPanel.hidden = false;
    const icon = CATEGORY_ICONS[vehicle.cat] || '🚗';
    if (el.vehIcon.textContent !== icon) el.vehIcon.textContent = icon;
    if (el.vehName.textContent !== vehicle.name) el.vehName.textContent = vehicle.name;
    el.vehSpeed.textContent = String(Math.round(speedKmh));

    if (fuelFraction >= 0) {
      el.vehFuelFill.parentElement.hidden = false;
      el.vehFuelFill.style.width = `${Math.round(fuelFraction * 100)}%`;
      el.vehFuelLabel.textContent = `Fuel ${Math.round(fuelFraction * 100)}%`;
    } else {
      el.vehFuelFill.parentElement.hidden = true;
      el.vehFuelLabel.textContent = '';
    }

    const domain = vehicle.kind;
    el.vehKeys.textContent = AIR_KINDS.has(domain)
      ? 'W/S · A/D · Space ooncha · Shift neeche · E se utaro'
      : WATER_KINDS.has(domain)
        ? 'W/S · A/D · E se utaro'
        : 'W/S · A/D · Space brake · E se utaro';
  }

  /** "E dabao" style prompt shown when standing next to a vehicle. */
  setVehiclePrompt(text) {
    const el = this.el;
    if (!el.vehPanel) return;
    if (!text) {
      el.vehPanel.hidden = true;
      return;
    }
    el.vehPanel.hidden = false;
    el.vehIcon.textContent = '🔑';
    el.vehName.textContent = text;
    el.vehSpeed.textContent = '';
    el.vehFuelFill.parentElement.hidden = true;
    el.vehFuelLabel.textContent = '';
    el.vehKeys.textContent = '';
  }

  showHint(text, ms = 6000) {
    this.el.hint.textContent = text;
    this.el.hint.classList.add('visible');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => this.el.hint.classList.remove('visible'), ms);
  }
}

export { TIPS };
