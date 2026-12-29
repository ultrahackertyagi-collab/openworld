/**
 * Sky, sun, moon, stars and the day/night cycle.
 *
 * The gradient is one shader on a big inverted sphere: a handful of ALU ops
 * per pixel instead of a cubemap lookup, which matters a lot on Mali GPUs.
 */

import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './noise.js';

const VERT = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 bottomColor;
  uniform vec3 sunDir;
  uniform vec3 sunColor;
  uniform float sunGlow;

  // atmospheric scattering parameters, driven from the sun elevation
  uniform float uRayleigh;
  uniform float uMie;
  uniform float uTurbidity;
  uniform float uSunElev;
  uniform float uNight;

  varying vec3 vDir;

  // Rayleigh phase: symmetric, strongest at 90 degrees to the sun
  const float RAYLEIGH_PHASE = 0.0596831; // 3 / (16 pi)

  // Henyey-Greenstein phase for the Mie (aerosol) lobe
  float miePhase(float cosTheta, float g) {
    float g2 = g * g;
    float d = 1.0 + g2 - 2.0 * g * cosTheta;
    return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(d, 0.0001), 1.5));
  }

  void main() {
    vec3 d = normalize(vDir);
    vec3 s = normalize(sunDir);

    float cosTheta = dot(d, s);
    float sunUp = clamp(uSunElev, -1.0, 1.0);

    // --- optical depth -----------------------------------------------------
    // A flat-earth approximation of the air mass along the view ray. The
    // horizon term keeps the denominator from going to zero when looking
    // straight along the ground, which is what makes sunsets red.
    // Air mass along the view ray and along the sun ray. The small constant in
    // the denominator is what stops the horizon going infinite, and it is also
    // why sunsets are red: at a low sun the path is ~30x longer, so blue is
    // scattered away long before it reaches you.
    float viewY = max(d.y, -0.08);
    float sunY = max(s.y, -0.08);
    float airView = 1.0 / (viewY + 0.02);
    float airSun = 1.0 / (sunY + 0.02);

    // Scattering coefficients. The blue channel scatters most, which is what
    // makes the sky blue; the aerosol term (Mie) is kept comparable rather than
    // dominant so the colour survives instead of washing out to grey.
    vec3 betaR = vec3(5.8, 13.5, 33.1) * 1.0e-3 * uRayleigh;
    float betaM = 21e-6 * 200.0 * uMie * uTurbidity;

    vec3 betaTotal = betaR + vec3(betaM);
    vec3 extinction = exp(-betaTotal * airView);

    float phaseR = RAYLEIGH_PHASE * (1.0 + cosTheta * cosTheta);
    float phaseM = miePhase(cosTheta, 0.76);

    vec3 scatter = (betaR * phaseR + betaM * phaseM) / max(betaTotal, vec3(0.0001));

    // the sun's own light is attenuated along its path to the viewer
    vec3 sunAtten = exp(-betaTotal * airSun);
    vec3 inScatter = scatter * (1.0 - extinction) * sunAtten * 2.0;

    // --- compose -----------------------------------------------------------
    // The palette still drives the overall grade (day blue, dusk orange,
    // night navy); scattering supplies the directional variation on top.
    float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 grade = mix(bottomColor, topColor, pow(h, 0.72));

    vec3 col = grade * (0.30 + 0.50 * (1.0 - extinction)) + inScatter;

    // the sun disc and its halo
    float s2 = max(cosTheta, 0.0);
    col += sunColor * pow(s2, 900.0) * 14.0 * sunGlow;
    col += sunColor * pow(s2, 12.0) * 0.30 * sunGlow;
    col += sunColor * pow(s2, 3.0) * 0.06 * sunGlow;

    // horizon glow, warm at dawn and dusk
    col += sunColor * pow(max(0.0, 1.0 - abs(d.y)), 4.0) * 0.07 * sunGlow;

    // night: the scattering term must not wash out the stars
    col *= mix(1.0, 0.06, uNight);
    col += grade * uNight * 0.9;

    gl_FragColor = vec4(col, 1.0);
  }
`;

/** Colour palettes keyed by sun elevation. */
const DAY = { top: [0.24, 0.48, 0.78], bottom: [0.72, 0.86, 0.95], fog: [0.78, 0.88, 0.95] };
const DUSK = { top: [0.13, 0.16, 0.36], bottom: [1.0, 0.56, 0.3], fog: [0.92, 0.6, 0.42] };
const NIGHT = { top: [0.015, 0.02, 0.05], bottom: [0.05, 0.08, 0.16], fog: [0.03, 0.05, 0.1] };

const WHITE = new THREE.Color(1, 1, 1);

function mix3(a, b, t, out) {
  out[0] = lerp(a[0], b[0], t);
  out[1] = lerp(a[1], b[1], t);
  out[2] = lerp(a[2], b[2], t);
  return out;
}

export class Sky {
  /**
   * @param {THREE.Scene} scene
   * @param {number} dayLength seconds for a full 24h cycle
   */
  constructor(scene, dayLength = 480) {
    this.scene = scene;
    this.dayLength = dayLength;

    /** 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset. */
    this.timeOfDay = 0.32;
    this.paused = false;
    this.dayCount = 1;

    this.sunDir = new THREE.Vector3(0, 1, 0);
    this._top = new THREE.Color();
    this._bottom = new THREE.Color();
    this._fog = new THREE.Color();

    this.uniforms = {
      topColor: { value: new THREE.Color(0x3f7fbf) },
      bottomColor: { value: new THREE.Color(0xbfe0f0) },
      sunDir: { value: this.sunDir },
      sunColor: { value: new THREE.Color(0xffe9c0) },
      sunGlow: { value: 1 },
      uRayleigh: { value: 1.0 },
      uMie: { value: 0.6 },
      uTurbidity: { value: 2.0 },
      uSunElev: { value: 0.5 },
      uNight: { value: 0.0 },
    };

    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: VERT,
      fragmentShader: FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });

    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), mat);
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);

    // --- lights -----------------------------------------------------------
    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x4a5a3a, 0.75);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff0d8, 1.35);
    this.sun.position.set(60, 120, 40);
    scene.add(this.sun);
    scene.add(this.sun.target);

    // --- stars ------------------------------------------------------------
    const starCount = 500;
    const positions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      // upper hemisphere only, on a big sphere
      const u = Math.random();
      const v = Math.random() * 0.85;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(1 - v);
      const r = 820;
      positions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.cos(phi) * r;
      positions[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 2.4,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    scene.add(this.stars);

    // --- moon -------------------------------------------------------------
    this.moon = new THREE.Mesh(
      new THREE.SphereGeometry(14, 12, 8),
      new THREE.MeshBasicMaterial({ color: 0xe8eeff, fog: false })
    );
    this.moon.frustumCulled = false;
    scene.add(this.moon);

    scene.fog = new THREE.Fog(0xcfe4ee, 40, 240);
    this._apply();
  }

  /** Sun elevation in radians: -PI/2 (midnight) .. +PI/2 (noon). */
  get sunElevation() {
    return Math.sin((this.timeOfDay - 0.25) * Math.PI * 2) * (Math.PI / 2);
  }

  /** 1 at noon, 0 at night. */
  get dayness() {
    return smoothstep(-0.12, 0.28, Math.sin((this.timeOfDay - 0.25) * Math.PI * 2));
  }

  get isNight() {
    return Math.sin((this.timeOfDay - 0.25) * Math.PI * 2) < -0.04;
  }

  /** Human readable clock, e.g. "06:24". */
  get clock() {
    const total = this.timeOfDay * 24 * 60;
    const h = Math.floor(total / 60) % 24;
    const m = Math.floor(total % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  setTimeOfDay(t) {
    this.timeOfDay = ((t % 1) + 1) % 1;
    this._apply();
  }

  update(dt, cameraPos) {
    if (!this.paused) {
      const prev = this.timeOfDay;
      this.timeOfDay = (this.timeOfDay + dt / this.dayLength) % 1;
      if (this.timeOfDay < prev) this.dayCount++;
    }
    this._apply(cameraPos);
  }

  _apply(cameraPos) {
    const t = this.timeOfDay;
    const ang = (t - 0.25) * Math.PI * 2;
    const elev = Math.sin(ang);
    const cosE = Math.cos(ang);

    // Sun travels on a tilted circle so shadows are not perfectly north-south.
    this.sunDir.set(cosE * 0.55, elev, cosE * 0.83).normalize();
    const sunUp = clamp(elev, -1, 1);

    // --- palette ----------------------------------------------------------
    const dayness = smoothstep(-0.05, 0.45, sunUp);
    const duskness = smoothstep(0.32, 0.0, Math.abs(sunUp)) * smoothstep(-0.35, 0.05, sunUp);

    const topA = mix3(DUSK.top, DAY.top, dayness, [0, 0, 0]);
    const botA = mix3(DUSK.bottom, DAY.bottom, dayness, [0, 0, 0]);
    const fogA = mix3(DUSK.fog, DAY.fog, dayness, [0, 0, 0]);

    const nightness = smoothstep(0.06, -0.3, sunUp);
    mix3(topA, NIGHT.top, nightness, topA);
    mix3(botA, NIGHT.bottom, nightness, botA);
    mix3(fogA, NIGHT.fog, nightness, fogA);

    this._top.setRGB(topA[0], topA[1], topA[2]);
    this._bottom.setRGB(botA[0], botA[1], botA[2]);
    this._fog.setRGB(fogA[0], fogA[1], fogA[2]);

    this.uniforms.topColor.value.copy(this._top);
    this.uniforms.bottomColor.value.copy(this._bottom);
    this.uniforms.sunGlow.value = clamp(smoothstep(-0.22, 0.06, sunUp), 0, 1);

    // --- scattering -------------------------------------------------------
    // Rayleigh scattering is what makes the sky blue and the sunset red; it
    // strengthens as the sun drops because the light then travels through much
    // more atmosphere. Mie scattering is the haze around the sun.
    this.uniforms.uSunElev.value = sunUp;
    this.uniforms.uNight.value = nightness;
    this.uniforms.uRayleigh.value = lerp(2.6, 1.0, smoothstep(-0.05, 0.5, sunUp));
    this.uniforms.uMie.value = lerp(1.4, 0.35, smoothstep(-0.1, 0.6, sunUp));
    this.uniforms.uTurbidity.value = lerp(3.4, 1.6, smoothstep(-0.1, 0.55, sunUp));

    // Warm at the horizon, white when high.
    const warm = 1 - smoothstep(0.02, 0.5, sunUp);
    this.uniforms.sunColor.value.setRGB(1, lerp(0.98, 0.62, warm), lerp(0.92, 0.34, warm));

    // --- lights -----------------------------------------------------------
    const sunI = clamp(sunUp * 1.5, 0, 1.25);
    this.sun.intensity = 0.12 + sunI * 1.15;
    this.sun.color.setRGB(1, lerp(0.97, 0.66, warm), lerp(0.9, 0.42, warm));

    this.hemi.intensity = 0.2 + dayness * 0.62;
    this.hemi.color.copy(this._top).lerp(WHITE, 0.55);
    this.hemi.groundColor.setRGB(
      lerp(0.06, 0.36, dayness),
      lerp(0.09, 0.4, dayness),
      lerp(0.12, 0.24, dayness)
    );

    // --- fog + background -------------------------------------------------
    this.scene.fog.color.copy(this._fog);
    this.scene.background = this._fog;

    // --- stars & moon -----------------------------------------------------
    this.starMat.opacity = clamp(smoothstep(0.12, -0.22, sunUp), 0, 0.95);
    this.stars.rotation.y = t * Math.PI * 2 * 0.5;

    this.moon.position.copy(this.sunDir).multiplyScalar(-820);
    this.moon.visible = this.moon.position.y > -200;

    if (cameraPos) {
      this.mesh.position.copy(cameraPos);
      this.stars.position.copy(cameraPos);
      this.moon.position.add(cameraPos);
      this.sun.position.copy(cameraPos).addScaledVector(this.sunDir, 160);
      this.sun.target.position.copy(cameraPos);
      this.sun.target.updateMatrixWorld();
    }

    this._sunUp = sunUp;
    this._dayness = dayness;
    this._duskness = duskness;
  }
}
