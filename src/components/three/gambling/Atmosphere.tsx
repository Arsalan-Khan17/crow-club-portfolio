"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { lampMatrix } from "./lampSwing";

// Just under the lamp shade (three.js coords); the shade bottom is at y ~ 1.73.
export const LAMP_Y = 1.69;

function seeded(index: number, salt: number) {
  const value = Math.sin(index * 17.43 + salt * 91.17) * 16293.31;
  return value - Math.floor(value);
}

const SHAFT_VERTEX = /* glsl */ `
  varying float vHeight;
  varying vec3 vNormalV;
  varying vec3 vView;
  void main() {
    vHeight = uv.y;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = normalize(-mv.xyz);
    vNormalV = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mv;
  }`;
const SHAFT_FRAGMENT = /* glsl */ `
  uniform float uStrength;
  varying float vHeight;
  varying vec3 vNormalV;
  varying vec3 vView;
  void main() {
    // Brightest near the shade, fading toward the felt; soft at the silhouette edges.
    float rim = pow(abs(dot(vNormalV, vView)), 1.6);
    float fall = pow(vHeight, 1.8);
    gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * uStrength * rim * fall, 1.0);
  }`;

/** Smoky light shaft under the card-table lamp plus dust drifting through it. */
export function Atmosphere() {
  const points = useRef<THREE.Points>(null);
  const hung = useRef<THREE.Group>(null);
  const shaft = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uStrength: { value: .07 } }, vertexShader: SHAFT_VERTEX, fragmentShader: SHAFT_FRAGMENT,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }), []);
  const { positions, seeds } = useMemo(() => {
    const count = 220;
    const values = new Float32Array(count * 3);
    const seedValues = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      for (let channel = 0; channel < 3; channel += 1) seedValues[index * 3 + channel] = seeded(index, channel + 1);
    }
    return { positions: values, seeds: seedValues };
  }, []);

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    // The shaft hangs from the lamp: it swings with it (lampSwing).
    if (hung.current) lampMatrix(hung.current.matrix);
    const attribute = points.current?.geometry.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!attribute) return;
    const array = attribute.array as Float32Array;
    for (let index = 0; index < positions.length / 3; index += 1) {
      const a = seeds[index * 3], b = seeds[index * 3 + 1], c = seeds[index * 3 + 2];
      const height = ((b + time * (.006 + a * .01)) % 1);
      const y = .8 + height * (LAMP_Y - .85);
      const spread = .25 + (1 - height) * .7; // cone widens toward the table
      array[index * 3] = (a - .5) * 2 * spread * 1.4 + Math.sin(time * .2 + c * 9) * .03;
      array[index * 3 + 1] = y;
      array[index * 3 + 2] = (c - .5) * 2 * spread * .75 + Math.cos(time * .17 + a * 7) * .03;
    }
    attribute.needsUpdate = true;
  });

  return <group ref={hung} matrixAutoUpdate={false}>
    <mesh position={[0, (LAMP_Y + .8) / 2, 0]} scale={[1.55, 1, .85]} material={shaft}>
      <cylinderGeometry args={[.42, 1.0, LAMP_Y - .8, 48, 1, true]} />
    </mesh>
    <points ref={points} frustumCulled={false}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#e8c79a" size={.0045} transparent opacity={.55} depthWrite={false} sizeAttenuation blending={THREE.AdditiveBlending} />
    </points>
  </group>;
}
