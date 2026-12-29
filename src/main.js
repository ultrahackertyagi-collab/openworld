/**
 * Openworld — a stylised open-world exploration game.
 *
 * Runs in any modern browser, including Android Chrome, and is packaged as an
 * APK later with Capacitor (see README). Everything is procedural: no models,
 * no textures, no network requests beyond the JS bundle itself.
 */

import * as THREE from 'three';
import { Input } from './core/input.js';
import { Hud, TIPS } from './core/hud.js';
import { PerfMonitor, rendererStats } from './core/perf.js';
import { Player } from './core/player.js';
import { QuestSystem } from './core/quests.js';
import { Sky } from './core/sky.js';
import { NpcSystem } from './core/npc.js';
import { VehicleSystem } from './core/vehicle.js';
import { createMaterials, buildBlobShadow } from './core/props.js';
import { createWaterMaterial, updateWater } from './core/water.js';
import { applyWind } from './core/wind.js';
import { createPost, applyGrade, GRADE_PRESETS } from './core/post.js';
import { World, QUALITY_LEVELS } from './core/world.js';
import { findSpawn, heightAt, regionAt, nearestCity, nearestLandmark } from './core/terrain.js';
import { worldToLonLat, lonLatToWorld } from './core/geo.js';
import { MapScreen } from './core/map.js';

const MIN_DELTA = 1 / 240;
const MAX_DELTA = 1 / 20; // never simulate more than 50 ms in one step

class Game {
  constructor() {
    this.hud = new Hud();
    this.canvas = document.getElementById('game');
    this.map = null;
    this.discovered = new Set();
    this.paused = false;
    this.started = false;
    this.qualityIndex = 1;
    this.autoQuality = true;

    this._initRenderer();
    this._initScene();

    this.input = new Input(this.canvas);
    this.input.onJoystick = (active, ox, oy, dx, dy) => this.hud.setJoystick(active, ox, oy, dx, dy);

    this.perf = new PerfMonitor({
      onQualityChange: (level, dir) => {
        this.applyQuality(level, true);
        this.hud.toast(
          dir === 'down' ? `Quality kam ki gayi: ${QUALITY_LEVELS[level].label}` : `Quality badhai gayi: ${QUALITY_LEVELS[level].label}`,
          'info'
        );
      },
    });

    this._bindUi();
    this._bindResize();

    this.clock = new THREE.Clock();
    this._loop = this._loop.bind(this);
  }

  // ---------------------------------------------------------------- setup --
  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    // No tone mapping: the sky shader would not be tone mapped with it, and
    // skipping it is also a real fill-rate win on mobile GPUs.
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = false;
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      64,
      window.innerWidth / window.innerHeight,
      0.1,
      1600
    );
    this.scene.add(this.camera);

    // PBR is only worth its fragment cost on the tiers that can afford it.
    this.materials = createMaterials({ pbr: this.qualityIndex >= 2 });

    // The lake and sea surfaces get a real shader: waves, Fresnel, sun glitter
    // and shore foam. The low tier keeps the cheap tinted disc.
    if (this.qualityIndex >= 1) {
      this.materials.water = createWaterMaterial({ waveAmp: 0.55, opacity: 0.9 });
    }

    // Wind is a vertex-shader effect on the foliage. The uniform set is ticked
    // once per frame from the game loop.
    this.windSets = [
      applyWind(this.materials.trees, { strength: 0.42, height: 7.5, speed: 1.3 }),
      applyWind(this.materials.grass, { strength: 0.10, height: 0.7, speed: 2.1 }),
    ];

    this.sky = new Sky(this.scene, 420);
    this.world = new World(this.scene, this.materials, QUALITY_LEVELS[this.qualityIndex]);
    this.scene.fog.near = QUALITY_LEVELS[this.qualityIndex].fog[0];
    this.scene.fog.far = QUALITY_LEVELS[this.qualityIndex].fog[1];
    this.quests = new QuestSystem();
    this.npcs = new NpcSystem(this.scene, 12);

    // Every vehicle in the roster is simulated through this one system: it
    // spawns a ring of machines around the player, takes input for whichever
    // one is being driven, and keeps the rest parked where they belong.
    this.vehicles = new VehicleSystem(this.scene);

    // Post-processing: motion blur + colour grading. Built here because it
    // needs the renderer, scene and camera to all exist first.
    this.post = createPost(this.renderer, this.scene, this.camera, {
      motionBlur: this.qualityIndex >= 2,
      grade: true,
      motionBlurDamp: 0.7,
    });
    this.post.setSize(window.innerWidth, window.innerHeight);
    applyGrade(this.post.gradePass, 'vivid');

    // Cheap contact shadows: one textured quad under each character. Real
    // shadow maps are far too expensive for a streamed world on a phone.
    const blob = buildBlobShadow();
    this.playerBlob = new THREE.Mesh(blob.geo, blob.mat);
    this.playerBlob.renderOrder = 2;
    this.scene.add(this.playerBlob);
  }

  // ------------------------------------------------------------------ ui --
  _bindUi() {
    const hud = this.hud;

    hud.onPause = (paused) => {
      this.paused = paused;
      if (!paused) this.clock.getDelta(); // drop the time spent in the menu
    };

    hud.buildQualityButtons(QUALITY_LEVELS, this.qualityIndex, (i) => {
      this.autoQuality = i === -1;
      this.perf.autoQuality = this.autoQuality;
      if (i >= 0) this.applyQuality(i, false);
    });

    const timeSlider = document.getElementById('time-slider');
    timeSlider.value = String(Math.round(this.sky.timeOfDay * 1000));
    timeSlider.addEventListener('input', () => {
      this.sky.setTimeOfDay(Number(timeSlider.value) / 1000);
      this._renderOnce();
    });

    const sensSlider = document.getElementById('sens-slider');
    sensSlider.value = '100';
    sensSlider.addEventListener('input', () => {
      this.input.sensitivity = Number(sensSlider.value) / 100;
    });

    const pauseToggle = document.getElementById('pause-toggle');
    pauseToggle.addEventListener('change', () => {
      this.sky.paused = pauseToggle.checked;
    });

    document.getElementById('fullscreen-btn').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else document.documentElement.requestFullscreen?.();
    });

    document.getElementById('respawn-btn').addEventListener('click', () => {
      const s = findSpawn(400);
      this.player.teleport(s.x, s.z);
      this.hud.toast('Wapas spawn point pe', 'info');
      this.hud.toggleSettings(false);
    });

    // touch buttons
    const jump = document.getElementById('btn-jump');
    const sprint = document.getElementById('btn-sprint');
    const press = (el, on, off) => {
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        el.classList.add('pressed');
        on();
      });
      const up = () => {
        el.classList.remove('pressed');
        off?.();
      };
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    press(jump, () => this.input.setJump(true), () => this.input.setJump(false));
    const vehicleBtn = document.getElementById('btn-vehicle');
    if (vehicleBtn) {
      press(vehicleBtn, () => this.input.setInteract(true), () => this.input.setInteract(false));
    }
    press(sprint, () => this.input.setSprint(true), () => this.input.setSprint(false));

    if (this.input.isTouch) {
      hud.showTouchControls(true);
      hud.showHint('Baayin taraf ungli rakh ke chalo · Daayin taraf ghooma ke dekho', 7000);
    } else {
      hud.showHint('WASD chalne · Mouse ghoomne · Shift sprint · Space jump · Esc settings', 8000);
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.hud.isMapOpen()) this.toggleMap(false);
        else this.hud.toggleSettings();
      }
      if (e.key.toLowerCase() === 'm') this.toggleMap();
    });

    // the map screen is built lazily: it costs a 40k-sample relief pass, which
    // is not something to pay for before the player asks for it
    const mapBtn = document.getElementById('map-btn');
    mapBtn.addEventListener('click', () => this.toggleMap());
    document.getElementById('map-close').addEventListener('click', () => this.toggleMap(false));
    document.getElementById('map-travel').addEventListener('click', () => this.fastTravel());
    document.getElementById('map-center').addEventListener('click', () => {
      this.map.selected = null;
      this.map.draw();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.started) {
        this.paused = true;
        this.hud.toggleSettings(true);
      }
    });
  }

  // ------------------------------------------------------------- map screen --

  /**
   * Open or close the national map. The map pauses the simulation while it is
   * up, so the player cannot be eaten by the clock while reading it.
   */
  toggleMap(force) {
    const open = this.hud.toggleMap(force);
    if (open) {
      if (!this.map) {
        const canvas = document.getElementById('map-canvas');
        this.map = new MapScreen(canvas);
        this.map.discovered = this.discovered;
        this.map.onPick = (place) => this._onMapPick(place);
        this.map.buildBase();
      }
      this._syncMap();
      this.map.draw();
      this.paused = true;
    } else if (this.started) {
      this.paused = false;
      this.clock.getDelta(); // drop the time spent reading the map
    }
    return open;
  }

  /** Copy live state into the map: where the player is, what they know. */
  _syncMap() {
    if (!this.map || !this.player) return;
    const s = this.player.state();
    const ll = worldToLonLat(s.x, s.z);
    this.map.player = { lon: ll.lon, lat: ll.lat };
    this.map.discovered = this.discovered;
  }

  /** A place was tapped on the map. */
  _onMapPick(place) {
    if (!place) {
      this.hud.setMapSelection(null);
      return;
    }
    const dist = this.map.distanceTo(place);
    // fast travel is a reward: you have to have stood somewhere before you can
    // jump back to it. The Taj Mahal is always known because that is the spawn.
    const locked = place.kind === 'city' && !this.discovered.has(place.name);
    this.hud.setMapSelection(place, dist, locked);
  }

  /** Teleport to the place selected on the map. */
  fastTravel() {
    if (!this.map || !this.map.selected || !this.player) return;
    const place = this.map.selected;
    if (place.kind === 'city' && !this.discovered.has(place.name)) {
      this.hud.toast('Pehle wahan jao, tab travel kar paoge', 'info');
      return;
    }
    const w = lonLatToWorld(place.lon, place.lat);
    this.player.teleport(w.x, w.z);
    this.world.spawnHint = { x: w.x, z: w.z };
    this.hud.toast(`${place.name} pahunche`, 'quest');
    this.toggleMap(false);
    this.hud.setLoading(0.02, 'Zameen banti hai…');
  }

  /**
   * Remember every place the player walks near. Called from the frame loop;
   * it is cheap because it is one scan over ~110 entries every 2 seconds.
   */
  _trackDiscovery() {
    if (!this.player) return;
    const s = this.player.state();
    const nearCity = nearestCity(s.x, s.z);
    if (nearCity.distance < 4000) this.discovered.add(nearCity.name);
    const nearLandmark = nearestLandmark(s.x, s.z);
    if (nearLandmark.distance < 4000) this.discovered.add(nearLandmark.name);
  }

  _bindResize() {
    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      // wider FOV on portrait phones so you can see where you are going
      this.camera.fov = h > w ? 74 : 64;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      if (this.post) this.post.setSize(w, h);
      this._renderOnce();
    };
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 200));
    resize();
  }

  // -------------------------------------------------------------- quality --
  applyQuality(index, fromAuto) {
    this.qualityIndex = index;
    const q = QUALITY_LEVELS[index];
    this.perf.setLevel(index);
    this.world.setQuality(q);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    if (this.post) {
      this.post.setSize(window.innerWidth, window.innerHeight);
      this.post.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
      // motion blur and grading are the first things to drop on a weak GPU
      this.post.setEnabled(index >= 1);
      if (this.post.blurPass) this.post.blurPass.enabled = index >= 2;
    }
    this.scene.fog.near = q.fog[0];
    this.scene.fog.far = q.fog[1];
    this.npcs.setCount(index === 0 ? 8 : index === 1 ? 12 : 16, this.player.pos.x, this.player.pos.z);
    this.hud.buildQualityButtons(QUALITY_LEVELS, fromAuto ? -1 : index, (i) => {
      this.autoQuality = i === -1;
      this.perf.autoQuality = this.autoQuality;
      if (i >= 0) this.applyQuality(i, false);
    });
    // rebuild the visible world at the new settings
    this.world.prime(this.player.pos.x, this.player.pos.z, null).then(() => this._renderOnce());
  }

  // --------------------------------------------------------------- loading --
  async load() {
    const hud = this.hud;
    let tipTimer = setInterval(() => hud.rotateTip(), 1400);
    hud.setLoading(0.02, TIPS[0]);

    // 1. find a decent place to stand
    await frame();
    const spawn = findSpawn(900);
    hud.setLoading(0.06, 'Zameen banti hai…');
    await frame();

    // 2. player
    this.player = new Player(this.scene, this.world, this.input, spawn);
    this.spawnPoint = spawn;

    // 3. stream in the starting area
    this.world.spawnHint = { x: spawn.x, z: spawn.z };
    await this.world.prime(spawn.x, spawn.z, (p) => {
      hud.setLoading(0.06 + p * 0.78);
    });

    // 3b. the spawn place is always known: it is where the player begins
    this.discovered.add('Taj Mahal');
    this.discovered.add('Agra');

    // 4. villagers
    this.npcs.init(spawn.x, spawn.z);
    hud.setLoading(0.9, 'Log a rahe hain…');
    await frame();

    // 5. compile shaders up front so the first real frame does not hitch
    hud.setLoading(0.95, 'Graphics taiyaar ho rahe hain…');
    await frame();
    this.renderer.compile(this.scene, this.camera);

    hud.setLoading(1, 'Ho gaya!');
    await frame();
    await frame();

    clearInterval(tipTimer);
    hud.hideLoading();
    hud.updateObjective(this.quests.current, 0, 0, 0, this.quests.total);
    hud.toast('Duniya me tumhara swagat hai', 'good', 3200);

    this.started = true;
    this.clock.getDelta();
    this._renderOnce();
    requestAnimationFrame(this._loop);
  }

  // ------------------------------------------------------------- game loop --
  _loop() {
    requestAnimationFrame(this._loop);
    const raw = this.clock.getDelta();
    const dt = Math.min(Math.max(raw, MIN_DELTA), MAX_DELTA);

    if (this.paused) return;

    this.input.pollKeyboard();

    // E steps into the nearest machine, or out of the one you are in
    if (this.input.consumeInteract()) this._toggleVehicle();

    const driving = !!this.vehicles.active;
    if (driving) {
      // the vehicle owns the movement now, so keep the walker still
      this.input.moveX = 0;
      this.input.moveY = 0;
    }

    // simulate
    this.player.update(dt);

    this.vehicles.update(dt, { x: this.player.pos.x, z: this.player.pos.z }, this.input);

    if (this.vehicles.active) {
      // the rider is glued to the seat
      const v = this.vehicles.active;
      this.player.pos.set(v.x, v.y + Math.max(1.0, v.hgt * 0.42), v.z);
      this.player.vel.set(0, 0, 0);
      this.player.mesh.visible = false;
    } else if (!this.player.mesh.visible) {
      this.player.mesh.visible = true;
    }

    const px = this.player.pos.x;
    const pz = this.player.pos.z;

    this.world.update(px, pz, dt);
    this.npcs.update(dt, px, pz);

    // pickups
    const picked = this.world.collectNear(px, this.player.pos.y + 0.9, pz, 2.0);
    if (picked.length) {
      this.quests.addCrystals(picked.length);
      this.hud.toast(`+${picked.length} crystal`, 'good', 1400);
    }

    // objectives
    const events = this.quests.update(this.player.state(), dt);
    for (const ev of events) {
      if (ev.type === 'questComplete') {
        this.hud.toast(`✔ Poora hua: ${ev.quest.title}`, 'quest', 3400);
      }
    }

    // sky + camera
    this.sky.update(dt, this.player.cameraPosition);
    this.camera.position.copy(this.player.cameraPosition);
    this.camera.lookAt(this.player.cameraTarget);

    // blob shadow under the player (the vehicle has its own footprint, so the
    // character shadow only makes sense on foot)
    const gY = heightAt(px, pz);
    const airGap = clamp01((this.player.pos.y - gY) / 6);
    this.playerBlob.position.set(px, gY + 0.04, pz);
    this.playerBlob.scale.setScalar(1 + airGap * 1.4);
    this.playerBlob.material.opacity = driving ? 0 : 0.42 * (1 - airGap * 0.75);

    this._updateHud(dt);

    // --- shader-driven effects -------------------------------------------
    // Wind advances the foliage sway; the water shader needs the camera and
    // the sun so its Fresnel and glitter stay consistent with the sky.
    const now = this.sky.timeOfDay * this.sky.dayLength;
    for (const u of this.windSets) u.uWindTime.value = now;
    updateWater(
      this.materials.water,
      dt,
      now,
      this.camera.position,
      this.sky.sunDir,
      this.sky._top
    );

    // measure with the real delta, not the clamped simulation delta
    this.perf.frame(raw);

    if (this.post) this.post.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  /**
   * Enter the nearest vehicle, or get out of the one being driven.
   *
   * The system keeps a ring of parked machines around the player, so "nearest"
   * is almost always a few metres away in a city and a long walk out in the
   * desert — which is the point: transport is something you have to go find.
   */
  _toggleVehicle() {
    if (this.vehicles.active) {
      const out = this.vehicles.exit();
      if (!out) return;
      if (out.blocked) {
        this.hud.toast('Hawa me se utar nahi sakte — pehle utarо', 'info', 2400);
        return;
      }
      this.player.teleport(out.x, out.z);
      this.player.mesh.visible = true;
      this.hud.setVehicle(null);
      this.hud.toast('Gaadi se utar gaye', 'info', 1600);
      return;
    }

    // make sure there is something to get into before promising it
    this.vehicles.refresh({ x: this.player.pos.x, z: this.player.pos.z });
    const v = this.vehicles.enter(this.player.pos);
    if (!v) {
      this.hud.toast('Paas me koi gaadi nahi', 'info', 1600);
      return;
    }
    // point the camera down the vehicle's nose
    this.player.camYaw = v.yaw;
    this.player.mesh.visible = false;
    this.hud.setVehicle(v.spec, 0, this.vehicles.fuelFraction);
    this.hud.toast(`${v.spec.name} — andar aa gaye`, 'good', 2400);
  }

  _updateHud(dt) {
    const hud = this.hud;
    const state = this.player.state();

    // driving panel, or the "press E" prompt when standing next to a machine
    if (this.vehicles.active) {
      const v = this.vehicles.active;
      hud.setVehicle(v.spec, this.vehicles.speedKmh, this.vehicles.fuelFraction);
    } else {
      const near = this.vehicles.nearestDriveable(this.player.pos, 6);
      hud.setVehiclePrompt(near ? `E — ${near.spec.name}` : null);
    }

    // discovery does not need 60 Hz either
    this._discoverTimer = (this._discoverTimer || 0) - dt;
    if (this._discoverTimer <= 0) {
      this._discoverTimer = 2;
      this._trackDiscovery();
    }

    // compass + minimap do not need 60 Hz
    this._compassTimer = (this._compassTimer || 0) - dt;
    if (this._compassTimer <= 0) {
      this._compassTimer = 0.06;
      const near = this.world.nearestCrystal(state.x, state.z);
      hud.drawCompass(this.player.camYaw, state, near ? near.item : null);
    }

    this._miniTimer = (this._miniTimer || 0) - dt;
    if (this._miniTimer <= 0) {
      this._miniTimer = 0.22;
      const crystals = [];
      for (const chunk of this.world.chunks.values()) {
        for (const it of chunk.crystals) if (!it.collected) crystals.push(it);
      }
      hud.drawMinimap(state, this.world, crystals);
    }

    // regionAt is a handful of point-in-polygon tests, but it only needs to
    // run when the player has moved far enough to have changed region
    this._regionTimer = (this._regionTimer || 0) - dt;
    if (this._regionTimer <= 0) {
      this._regionTimer = 0.5;
      this._currentRegion = regionAt(state.x, state.z, state.y);
    }
    hud.updateStats(state, this.perf, rendererStats(this.renderer), this.sky, this._currentRegion);
    hud.updateInventory(state, this.quests.collected);
    hud.updateObjective(
      this.quests.current,
      this.quests.progress,
      this.quests.fraction,
      this.quests.index,
      this.quests.total
    );
    hud.updateStamina(this.player.stamina, this.player.stamina < 0.999);
  }

  _renderOnce() {
    if (!this.player) return;
    this.camera.position.copy(this.player.cameraPosition);
    this.camera.lookAt(this.player.cameraTarget);
    this.sky.update(0, this.player.cameraPosition);
    if (this.post) this.post.render(0);
    else this.renderer.render(this.scene, this.camera);
  }
}

const frame = () => new Promise((r) => requestAnimationFrame(r));
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

// ---------------------------------------------------------------- boot ----
function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(
      window.WebGLRenderingContext &&
      (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

if (!hasWebGL()) {
  const tip = document.getElementById('load-tip');
  if (tip) {
    tip.textContent =
      'Is browser me WebGL band hai. Chrome kholo aur hardware acceleration on karo.';
  }
  const fill = document.getElementById('load-fill');
  if (fill) fill.style.background = '#f87171';
} else {
  const game = new Game();
  game.load().catch((err) => {
    console.error(err);
    const el = document.getElementById('load-tip');
    if (el) el.textContent = `Load nahi hua: ${err.message}`;
  });
  window.__game = game;
}

// expose for debugging in the browser console
window.__game = game;
