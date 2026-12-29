/**
 * Wind, as a vertex-shader effect.
 *
 * Trees and grass are instanced boxes and cones with baked vertex colours. To
 * make them move you would normally skin every vertex on the CPU, which is far
 * too slow for thousands of instances. Instead the sway is computed in the
 * vertex shader from the vertex's own height: the base stays planted, the top
 * moves most, and a per-instance phase offset stops the whole forest swaying in
 * lockstep.
 *
 * The displacement is a sum of two travelling sine waves plus a slow noise
 * term, which is enough to read as wind without looking like a sine wave.
 */

import * as THREE from 'three';

/**
 * Attach a wind effect to a material.
 *
 * Works on any material whose vertex shader includes `<begin_vertex>` (all the
 * built-in Three materials do). Returns the uniform object so the caller can
 * advance `time` once per frame.
 *
 * @param {THREE.Material} material
 * @param {object} opts
 * @param {number} [opts.strength]  metres of sway at the top of a unit-tall mesh
 * @param {number} [opts.height]    world height at which sway reaches full strength
 * @param {number} [opts.speed]     wave speed
 * @param {THREE.Vector2} [opts.direction]  wind direction in the XZ plane
 */
export function applyWind(material, opts = {}) {
  const strength = opts.strength ?? 0.35;
  const height = opts.height ?? 6;
  const speed = opts.speed ?? 1.4;
  const dir = opts.direction ?? new THREE.Vector2(0.86, 0.5);

  const uniforms = {
    uWindTime: { value: 0 },
    uWindStrength: { value: strength },
    uWindHeight: { value: height },
    uWindSpeed: { value: speed },
    uWindDir: { value: dir.clone().normalize() },
  };

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = uniforms.uWindTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uWindHeight = uniforms.uWindHeight;
    shader.uniforms.uWindSpeed = uniforms.uWindSpeed;
    shader.uniforms.uWindDir = uniforms.uWindDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uWindTime;
        uniform float uWindStrength;
        uniform float uWindHeight;
        uniform float uWindSpeed;
        uniform vec2 uWindDir;
        `,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          // world position of this vertex, before the instance matrix is applied
          #ifdef USE_INSTANCING
            vec3 windWorld = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          #else
            vec3 windWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
          #endif

          // sway grows with height: 0 at the root, 1 at the top of the mesh
          float h = clamp(transformed.y / max(uWindHeight, 0.001), 0.0, 1.0);
          float bend = h * h;

          // two travelling waves along the wind direction, plus a slow gust
          float phase = dot(windWorld.xz, uWindDir) * 0.22;
          float wave = sin(uWindTime * uWindSpeed + phase)
                     + 0.5 * sin(uWindTime * uWindSpeed * 1.7 + phase * 2.3 + 1.7);
          float gust = sin(uWindTime * 0.31 + windWorld.x * 0.05 + windWorld.z * 0.07);

          vec2 sway = uWindDir * (wave * 0.6 + gust * 0.4) * uWindStrength * bend;

          transformed.x += sway.x;
          transformed.z += sway.y;
          // a little vertical drop as the tree leans, so it does not stretch
          transformed.y -= abs(sway.x) * 0.06;
        }
        `,
      );
  };

  // without this, two materials with the same shader source would share a
  // program and only the first one's uniforms would be used
  material.customProgramCacheKey = () => 'openworld-wind-v1';

  return uniforms;
}

/** Advance every wind uniform set by one frame. */
export function tickWind(sets, dt, time) {
  for (const u of sets) {
    u.uWindTime.value = time;
  }
}
