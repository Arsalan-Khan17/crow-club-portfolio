"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { CANDLE_OUT, EPILOGUE } from "@/data/story";

// A tallow candle in a pewter dish at the Merchant's near corner, clear of
// the blueprints (x < .43), the jug (.95, .35) and the strongbox's path
// (z -.23..-.01). Felt (planks) at y = .78.
const AT = new THREE.Vector3(.7, .7802, .46);
const R = .021, TALL = .17, STUB = .045, DISH = .008;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** The smoke after the flame goes out: puffs from the wick, rising and curling for a few seconds. */
const PUFFS = 40, SMOKE_S = 6;
const SMOKE_VERTEX = /* glsl */ `
  attribute float alpha;
  attribute float size;
  varying float vAlpha;
  void main() {
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * 300.0 / -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const SMOKE_FRAGMENT = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.0;
    float a = vAlpha * smoothstep(1.0, 0.0, d);
    if (a < .003) discard;
    gl_FragColor = vec4(vec3(.78, .76, .72), a);
  }`;

/**
 * The candle burns down across the evening: full height as the Merchant
 * starts talking, a stub by the time the camera leaves the table, so the
 * night visibly passes and the candle doubles as a quiet progress bar. Its
 * wax pool spreads as it goes. The flame flickers; on the low tier it gives
 * no light of its own (one less light for every lit material on a phone).
 */
export function TableCandle({ light, at = AT }: { light: boolean; at?: THREE.Vector3 }) {
  const smoke = useRef<THREE.Points>(null);
  const snuffed = useRef<number | null>(null);
  const puffs = useMemo(() => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3));
    geometry.setAttribute("alpha", new THREE.BufferAttribute(new Float32Array(PUFFS), 1));
    geometry.setAttribute("size", new THREE.BufferAttribute(new Float32Array(PUFFS), 1));
    const material = new THREE.ShaderMaterial({ vertexShader: SMOKE_VERTEX, fragmentShader: SMOKE_FRAGMENT, transparent: true, depthWrite: false });
    return { geometry, material };
  }, []);
  useEffect(() => () => { puffs.geometry.dispose(); puffs.material.dispose(); }, [puffs]);
  const wax = useRef<THREE.Mesh>(null);
  const pool = useRef<THREE.Mesh>(null);
  const flame = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const halo = useMemo(() => {
    const size = 64, canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const g = canvas.getContext("2d")!;
    const gradient = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255, 200, 120, .55)");
    gradient.addColorStop(.35, "rgba(255, 150, 70, .16)");
    gradient.addColorStop(1, "rgba(255, 120, 50, 0)");
    g.fillStyle = gradient;
    g.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, []);
  useEffect(() => () => halo.dispose(), [halo]);

  useFrame(({ clock }) => {
    const progress = useCardScene.getState().progress;
    const burnt = clamp(progress / EPILOGUE.crane[0]);
    // Out as the camera cranes away (the story only: on the tavern table progress stays 0).
    const out = progress >= CANDLE_OUT;
    if (out && snuffed.current === null) snuffed.current = clock.elapsedTime;
    if (!out) snuffed.current = null;
    const since = snuffed.current === null ? -1 : clock.elapsedTime - snuffed.current;
    // The flame gutters for a moment (shrinking, flaring once), then is gone.
    const gutter = since < 0 ? 1 : since < .5 ? (1 - since / .5) * (1 + .4 * Math.sin(since * 40)) : 0;
    const height = THREE.MathUtils.lerp(TALL, STUB, burnt);
    if (wax.current) {
      wax.current.scale.y = height;
      wax.current.position.y = DISH + height / 2;
    }
    if (pool.current) pool.current.scale.setScalar(THREE.MathUtils.lerp(1, 1.9, burnt));
    const t = clock.elapsedTime;
    const flicker = 1 + .1 * Math.sin(t * 7.9) + .06 * Math.sin(t * 15.3 + 1.2) + .04 * Math.sin(t * 27.1);
    if (flame.current) {
      flame.current.position.y = DISH + height + .004;
      flame.current.visible = gutter > 0;
      flame.current.scale.set(Math.max(gutter, .001), flicker * Math.max(gutter, .001), Math.max(gutter, .001));
      flame.current.rotation.z = Math.sin(t * 2.3) * .06;
    }
    if (glow.current) glow.current.intensity = .32 * flicker * gutter;
    // Smoke: each puff leaves the wick in turn over the first seconds, rises, curls and thins.
    const cloud = smoke.current;
    if (cloud) {
      cloud.visible = since >= 0 && since < SMOKE_S + 3;
      if (cloud.visible) {
        cloud.position.y = DISH + height + .006;
        const position = puffs.geometry.getAttribute("position") as THREE.BufferAttribute;
        const alpha = puffs.geometry.getAttribute("alpha") as THREE.BufferAttribute;
        const size = puffs.geometry.getAttribute("size") as THREE.BufferAttribute;
        for (let i = 0; i < PUFFS; i += 1) {
          const age = since - (i / PUFFS) * SMOKE_S * .7;
          if (age < 0 || age > 3) { alpha.setX(i, 0); continue; }
          const rise = age * .09 + age * age * .02;
          const curl = Math.sin(age * 2.3 + i * .4) * .012 * (1 + age), drift = Math.cos(age * 1.7 + i * .7) * .008 * (1 + age);
          position.setXYZ(i, curl, rise, drift);
          // Thickest just after the flame goes; each puff fades as it widens.
          alpha.setX(i, .38 * Math.min(1, age * 4) * (1 - age / 3) * (1 - .6 * i / PUFFS));
          size.setX(i, .006 + age * .02);
        }
        position.needsUpdate = alpha.needsUpdate = size.needsUpdate = true;
      }
    }
  });

  return <group position={at}>
    {/* Pewter dish with a raised rim, and the spreading wax pool in it. */}
    <mesh position-y={DISH / 2} castShadow receiveShadow>
      <cylinderGeometry args={[.052, .056, DISH, 28]} />
      <meshStandardMaterial color="#5d5a55" roughness={.45} metalness={.8} />
    </mesh>
    <mesh position-y={DISH + .002}>
      <torusGeometry args={[.05, .0035, 6, 28]} />
      <meshStandardMaterial color="#6a665f" roughness={.4} metalness={.8} />
    </mesh>
    <mesh ref={pool} position-y={DISH + .0006} rotation-x={-Math.PI / 2} receiveShadow>
      <circleGeometry args={[.024, 20]} />
      <meshStandardMaterial color="#d9c9a3" roughness={.35} />
    </mesh>
    {/* The candle: a unit-height cylinder scaled to what is left of it. */}
    <mesh ref={wax} castShadow receiveShadow>
      <cylinderGeometry args={[R, R * 1.06, 1, 20]} />
      <meshStandardMaterial color="#e6d8b5" roughness={.55} emissive="#ff9a4a" emissiveIntensity={.05} />
    </mesh>
    <group ref={flame}>
      <mesh position-y={.012} scale={[.006, .016, .006]}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#ffd89a" toneMapped={false} />
      </mesh>
      <mesh position-y={.007} scale={[.0035, .007, .0035]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshBasicMaterial color="#fff4dc" toneMapped={false} />
      </mesh>
      <sprite position-y={.014} scale={[.09, .09, 1]}>
        <spriteMaterial map={halo} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={.8} />
      </sprite>
      {light && <pointLight ref={glow} position-y={.03} color="#ff9a4a" intensity={.32} distance={1.4} decay={2} />}
    </group>
    <points ref={smoke} geometry={puffs.geometry} material={puffs.material} visible={false} frustumCulled={false} />
  </group>;
}
