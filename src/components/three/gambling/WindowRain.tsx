"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Rain on the private room's window, so the canal's weather follows the
 * visitor in: beads on the glass and drops running down it, leaving trails,
 * lit by the moon outside. The window is in the back wall (build_room.py:
 * WIN_X 1.9, WIN_W 1.5, sill WIN_Z .85, WIN_H 2.55; its glass at Blender
 * y 4.13, three.js z -4.13); the rain lies just on the room's side of it.
 */
const W = 1.5, H = 2.55, X = 1.9, Y = .85 + H / 2, Z = -4.12;

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uSize;
  varying vec2 vUv;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  // A bead: its rim catches the light, its middle is clear.
  float bead(vec2 d, float r) {
    float l = length(d) / r;
    return smoothstep(1.0, .75, l) * (.35 + .65 * smoothstep(.35, .95, l));
  }

  // Beads that sit on the glass, in cells (cell size in metres).
  float beads(vec2 p, float cell, float seed) {
    vec2 id = floor(p / cell), f = fract(p / cell) - .5;
    float h = hash(id + seed);
    if (h < .55) return 0.0;
    vec2 at = (vec2(hash(id + seed + 1.3), hash(id + seed + 2.7)) - .5) * .6;
    return bead((f - at) * cell, cell * (.08 + .14 * hash(id + seed + 4.1)));
  }

  // Drops running down in columns, each with a trail of beads left above it.
  float runs(vec2 p, float column, float seed) {
    float id = floor(p.x / column);
    float h = hash(vec2(id, seed));
    if (h < .4) return 0.0;
    float x = (fract(p.x / column) - .5 - (hash(vec2(id, seed + 3.1)) - .5) * .5) * column;
    float speed = .12 + .25 * hash(vec2(id, seed + 5.7));
    float span = uSize.y + .6;
    // The drop's height: falls, wobbling sideways a little, wraps to the top.
    float y = span - mod(uTime * speed + h * span, span) - .3;
    x += sin(p.y * 9.0 + id) * .004;
    float drop = bead(vec2(x, (p.y - y) * .8), .006 + .004 * h);
    float above = p.y - y;
    float trail = 0.0;
    if (above > 0.0 && above < .35) {
      float k = fract(above / .03);
      trail = bead(vec2(x, (k - .5) * .03), .0025) * (1.0 - above / .35);
    }
    return max(drop, trail * .8);
  }

  void main() {
    vec2 p = vUv * uSize;
    float a = beads(p, .028, 1.0) * .8 + beads(p, .016, 7.0) * .5 + runs(p, .07, 3.0) + runs(p + vec2(.031, 0.0), .09, 9.0);
    // Moonlight: cool, brighter toward the top of the window.
    vec3 colour = vec3(.62, .72, .9) * (.6 + .4 * vUv.y);
    gl_FragColor = vec4(colour, clamp(a, 0.0, 1.0) * .32);
  }`;

export function WindowRain() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uSize: { value: new THREE.Vector2(W, H) } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
  }), []);
  useEffect(() => () => material.dispose(), [material]);
  const mesh = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (mesh.current) (mesh.current.material as THREE.ShaderMaterial).uniforms.uTime.value = clock.elapsedTime;
  });
  return <mesh ref={mesh} position={[X, Y, Z]} material={material} renderOrder={3}>
    <planeGeometry args={[W, H]} />
  </mesh>;
}
