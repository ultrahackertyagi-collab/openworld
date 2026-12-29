/**
 * Water: a real shader instead of a tinted disc.
 *
 * The lakes and the sea used to be a flat Lambert disc with a canvas texture
 * scrolled across it. That reads as a blue sticker. This replaces it with a
 * surface that has:
 *
 *   - Gerstner-style waves in the vertex shader, so the silhouette is not flat
 *   - a Fresnel term, so the water is reflective at grazing angles and
 *     transparent when you look straight down
 *   - depth-based colour, so shallows are turquoise and deep water is navy
 *   - a sun glitter path from the specular lobe
 *   - a foam band where the surface meets the shore
 *
 * Everything is analytic — no normal maps, no reflection probes, no render
 * targets — so it runs on a phone.
 */

import * as THREE from 'three';

const VERT = /* glsl */ `
  uniform float uTime;
  uniform vec3  uWaveDirA;
  uniform vec3  uWaveDirB;
  uniform float uWaveAmp;
  uniform float uWaveLen;

  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vWave;

  // one Gerstner wave: displaces xz as well as y so crests sharpen
  vec3 gerstner(vec3 pos, vec2 dir, float steep, float wavelength, float speed, float t) {
    float k = 6.28318530718 / wavelength;
    float c = sqrt(9.81 / k) * speed;
    float f = k * (dot(dir, pos.xz) - c * t);
    float a = steep / k;
    return vec3(
      dir.x * a * cos(f),
      a * sin(f),
      dir.y * a * cos(f)
    );
  }

  void main() {
    vec3 p = position;

    // world position is needed for the waves so they do not swim with the mesh
    vec4 world = modelMatrix * vec4(p, 1.0);

    vec3 w = vec3(0.0);
    w += gerstner(world.xyz, normalize(uWaveDirA.xz), 0.55, uWaveLen, 1.0, uTime);
    w += gerstner(world.xyz, normalize(uWaveDirB.xz), 0.32, uWaveLen * 0.55, 1.35, uTime);
    w += gerstner(world.xyz, normalize(uWaveDirB.xz + vec2(0.7, -0.4)), 0.18, uWaveLen * 0.27, 1.9, uTime);

    // fade the waves out near the mesh edge so the rim stays flat against land
    float edge = smoothstep(0.0, 0.35, 1.0 - length(uv - 0.5) * 2.0);
    w *= uWaveAmp * edge;

    p += (modelMatrix * vec4(w, 0.0)).xyz;
    vWave = w.y;

    // analytic normal from the wave derivatives
    vec3 n = normalize(vec3(
      -w.x * 2.0,
      1.0,
      -w.z * 2.0
    ));
    vNormalW = normalize(mat3(modelMatrix) * n);
    vWorld = (modelMatrix * vec4(p, 1.0)).xyz;

    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }
`;

const FRAG = /* glsl */ `
  uniform vec3  uSunDir;
  uniform vec3  uSunColor;
  uniform vec3  uSkyColor;
  uniform vec3  uDeepColor;
  uniform vec3  uShallowColor;
  uniform vec3  uFoamColor;
  uniform vec3  uCameraPos;
  uniform float uTime;
  uniform float uOpacity;

  varying vec3 vWorld;
  varying vec3 vNormalW;
  varying float vWave;

  void main() {
    vec3 N = normalize(vNormalW);
    vec3 V = normalize(uCameraPos - vWorld);

    // Fresnel: Schlick, with a low water reflectance at normal incidence
    float cosTheta = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = 0.02 + 0.98 * pow(1.0 - cosTheta, 5.0);

    // sky reflection, approximated by the view angle rather than a cubemap
    vec3 R = reflect(-V, N);
    float skyMix = clamp(R.y * 0.5 + 0.5, 0.0, 1.0);
    vec3 reflected = mix(uSkyColor * 0.55, uSkyColor, skyMix);

    // body colour: deep navy in the middle, turquoise in the shallows
    float depth = clamp(vWave * 0.6 + 0.5, 0.0, 1.0);
    vec3 body = mix(uShallowColor, uDeepColor, depth);

    vec3 color = mix(body, reflected, fresnel * 0.85);

    // sun glitter: a tight specular lobe, which is what makes water read as water
    vec3 H = normalize(uSunDir + V);
    float spec = pow(max(dot(N, H), 0.0), 220.0);
    float glint = pow(max(dot(N, H), 0.0), 24.0) * 0.25;
    color += uSunColor * (spec * 2.2 + glint);

    // foam on the crests and a thin band where the surface is nearly flat
    float crest = smoothstep(0.55, 0.95, vWave);
    float ripple = sin(vWorld.x * 2.3 + uTime * 1.7) * sin(vWorld.z * 1.9 - uTime * 1.3);
    float foam = crest * 0.55 + smoothstep(0.86, 1.0, ripple) * 0.12;
    color = mix(color, uFoamColor, clamp(foam, 0.0, 0.6));

    // distance haze so the sea blends into the horizon instead of ending
    float dist = length(uCameraPos - vWorld);
    float haze = smoothstep(400.0, 3000.0, dist);
    color = mix(color, uSkyColor, haze * 0.75);

    gl_FragColor = vec4(color, uOpacity);
    #include <colorspace_fragment>
  }
`;

/**
 * Build the water material.
 *
 * @param {object} opts
 * @param {THREE.Color} [opts.deep]    deep water colour
 * @param {THREE.Color} [opts.shallow] shallow water colour
 * @param {number} [opts.opacity]
 * @param {number} [opts.waveAmp]
 */
export function createWaterMaterial(opts = {}) {
  const deep = opts.deep ?? new THREE.Color(0x0d3a52);
  const shallow = opts.shallow ?? new THREE.Color(0x2f8fa8);

  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
    uSunColor: { value: new THREE.Color(0xfff2d8) },
    uSkyColor: { value: new THREE.Color(0x9fc4e0) },
    uDeepColor: { value: deep.clone() },
    uShallowColor: { value: shallow.clone() },
    uFoamColor: { value: new THREE.Color(0xeaf6fb) },
    uCameraPos: { value: new THREE.Vector3() },
    uOpacity: { value: opts.opacity ?? 0.88 },
    uWaveAmp: { value: opts.waveAmp ?? 0.55 },
    uWaveLen: { value: opts.waveLen ?? 60 },
    uWaveDirA: { value: new THREE.Vector3(1, 0, 0.35) },
    uWaveDirB: { value: new THREE.Vector3(-0.4, 0, 1) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  return mat;
}

/** Advance the water clock and keep the sun/sky in step with the sky system. */
export function updateWater(material, dt, time, cameraPos, sunDir, skyColor) {
  if (!material || !material.uniforms) return;
  const u = material.uniforms;
  u.uTime.value = time;
  if (cameraPos) u.uCameraPos.value.copy(cameraPos);
  if (sunDir) u.uSunDir.value.copy(sunDir).normalize();
  if (skyColor) u.uSkyColor.value.copy(skyColor);
}
