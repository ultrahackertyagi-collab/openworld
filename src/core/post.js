/**
 * Post-processing: motion blur and colour grading.
 *
 * Two passes, both cheap:
 *
 *   Motion blur — an afterimage pass. It blends a fraction of the previous
 *   frame into the current one, which smears fast movement the way a real
 *   shutter does. A true velocity-buffer blur would need a second render pass
 *   and a depth read; this gets 80% of the look for one texture blend.
 *
 *   Colour grading — lift / gamma / gain, saturation, contrast, a vignette and
 *   a touch of film grain. This is what makes a flat-shaded low-poly world stop
 *   looking like a wireframe test and start looking like a photograph.
 *
 * The whole chain is optional: it costs one extra full-screen pass per effect,
 * which is a real cost on a Mali GPU, so the low quality tier runs without it.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AfterimagePass } from 'three/examples/jsm/postprocessing/AfterimagePass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/** Colour grading shader. Operates in linear space, before tone mapping. */
const GradeShader = {
  name: 'OpenworldGrade',
  uniforms: {
    tDiffuse: { value: null },
    uLift: { value: new THREE.Vector3(0.0, 0.0, 0.0) },
    uGamma: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uGain: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    uSaturation: { value: 1.06 },
    uContrast: { value: 1.05 },
    uVignette: { value: 0.30 },
    uGrain: { value: 0.035 },
    uAberration: { value: 0.0016 },
    uTime: { value: 0 },
    uWarmth: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec3 uLift;
    uniform vec3 uGamma;
    uniform vec3 uGain;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uAberration;
    uniform float uTime;
    uniform float uWarmth;
    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 fromCenter = uv - 0.5;
      float r2 = dot(fromCenter, fromCenter);

      // chromatic aberration: only at the edges, and only slightly
      vec2 offset = fromCenter * r2 * uAberration * 4.0;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + offset).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - offset).b;

      // lift / gamma / gain, per channel
      col = max(col + uLift, 0.0);
      col = pow(col, uGamma);
      col *= uGain;

      // warm or cool the whole image
      col.r += uWarmth * 0.045;
      col.b -= uWarmth * 0.045;

      // saturation around the luma
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // contrast around mid grey
      col = (col - 0.5) * uContrast + 0.5;

      // vignette
      float vig = smoothstep(0.85, 0.25, r2 * 1.6);
      col *= mix(1.0, vig, uVignette);

      // fine grain, animated so it reads as film rather than a static pattern
      float g = hash(uv * 1024.0 + fract(uTime) * 91.7) - 0.5;
      col += g * uGrain;

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};

/**
 * Build the post-processing chain.
 *
 * @param {THREE.WebGLRenderer} renderer
 * @param {THREE.Scene} scene
 * @param {THREE.Camera} camera
 * @param {object} [opts]
 * @param {boolean} [opts.motionBlur]
 * @param {number}  [opts.motionBlurDamp]  0..1, higher = longer trails
 * @param {boolean} [opts.grade]
 */
export function createPost(renderer, scene, camera, opts = {}) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  let blurPass = null;
  if (opts.motionBlur !== false) {
    blurPass = new AfterimagePass(opts.motionBlurDamp ?? 0.72);
    composer.addPass(blurPass);
  }

  let gradePass = null;
  if (opts.grade !== false) {
    gradePass = new ShaderPass(GradeShader);
    composer.addPass(gradePass);
  }

  // OutputPass applies the renderer's tone mapping and output colour space.
  // Without it the composer's linear render target would be written to the
  // canvas un-converted and the whole image would look washed out.
  composer.addPass(new OutputPass());

  return {
    composer,
    blurPass,
    gradePass,
    render(dt) {
      if (gradePass) gradePass.uniforms.uTime.value += dt;
      composer.render(dt);
    },
    setSize(w, h) {
      composer.setSize(w, h);
    },
    setPixelRatio(r) {
      composer.setPixelRatio(r);
    },
    /** Turn the chain off without rebuilding it (used by the low quality tier). */
    setEnabled(on) {
      if (blurPass) blurPass.enabled = on;
      if (gradePass) gradePass.enabled = on;
    },
    dispose() {
      composer.dispose?.();
    },
  };
}

/**
 * Grade presets. Each one is a small nudge to the same shader, so switching
 * between them costs nothing.
 */
export const GRADE_PRESETS = {
  neutral: { lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], sat: 1.0, contrast: 1.0, vignette: 0.18, grain: 0.02, warmth: 0.0 },
  vivid: { lift: [0.004, 0.004, 0.008], gamma: [0.98, 0.99, 1.02], gain: [1.05, 1.03, 0.98], sat: 1.16, contrast: 1.09, vignette: 0.26, grain: 0.03, warmth: 0.25 },
  cinematic: { lift: [0.012, 0.010, 0.016], gamma: [1.02, 1.0, 0.98], gain: [1.02, 1.0, 1.0], sat: 0.92, contrast: 1.12, vignette: 0.38, grain: 0.05, warmth: 0.1 },
  warm: { lift: [0.02, 0.008, 0.0], gamma: [0.97, 1.0, 1.03], gain: [1.06, 1.0, 0.94], sat: 1.08, contrast: 1.06, vignette: 0.24, grain: 0.035, warmth: 0.6 },
};

/** Apply a preset to a grade pass. */
export function applyGrade(gradePass, preset) {
  if (!gradePass) return;
  const u = gradePass.uniforms;
  const p = GRADE_PRESETS[preset] || GRADE_PRESETS.neutral;
  u.uLift.value.set(p.lift[0], p.lift[1], p.lift[2]);
  u.uGamma.value.set(p.gamma[0], p.gamma[1], p.gamma[2]);
  u.uGain.value.set(p.gain[0], p.gain[1], p.gain[2]);
  u.uSaturation.value = p.sat;
  u.uContrast.value = p.contrast;
  u.uVignette.value = p.vignette;
  u.uGrain.value = p.grain;
  u.uWarmth.value = p.warmth;
}
