"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { SAFE } from "@/data/story";
import { family, finish, useFontsReady } from "./cardTexture";

// An iron strongbox, 22 cm wide, 17 deep, 14 tall; its dial faces the hero (-x).
const W = .22, D = .17, H = .14, T = .012, FELT = .7802;
const DIAL_R = .043, DIAL_MAX = 400; // the dial reads 0..400 ms round its face
const FROM = new THREE.Vector3(1.28, FELT, -.12);   // from the Merchant's end
const REST = new THREE.Vector3(.08, FELT, -.12);    // between them, dial to the hero
const AWAY = new THREE.Vector3(.98, FELT, -.21);    // back by the Merchant, open (clear of the jug at .72, -.36)
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** The dial face: ms graduations, brass on blackened steel. */
function dialTexture() {
  const size = 512, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const centre = size / 2;
  const bg = g.createRadialGradient(centre * .8, centre * .7, 20, centre, centre, centre);
  bg.addColorStop(0, "#2a2724");
  bg.addColorStop(1, "#0c0b0a");
  g.fillStyle = bg;
  g.fillRect(0, 0, size, size);
  g.strokeStyle = "#c9a45c";
  g.lineWidth = 10;
  g.beginPath(); g.arc(centre, centre, centre - 8, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#e6cf98";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const text = family("--font-sans");
  for (let v = 0; v < DIAL_MAX; v += 10) {
    // Clockwise from the top: the value v sits at angle v / DIAL_MAX of a turn.
    const a = v / DIAL_MAX * Math.PI * 2 - Math.PI / 2;
    const major = v % 50 === 0;
    const r0 = centre - 18, r1 = r0 - (major ? 34 : 18);
    g.strokeStyle = major ? "#e6cf98" : "#a88a52";
    g.lineWidth = major ? 5 : 3;
    g.beginPath(); g.moveTo(centre + Math.cos(a) * r0, centre + Math.sin(a) * r0); g.lineTo(centre + Math.cos(a) * r1, centre + Math.sin(a) * r1); g.stroke();
    if (major) {
      g.save();
      g.translate(centre + Math.cos(a) * (r1 - 34), centre + Math.sin(a) * (r1 - 34));
      g.rotate(a + Math.PI / 2);
      g.font = `600 36px ${text}`;
      g.fillText(String(v), 0, 0);
      g.restore();
    }
  }
  return finish(c);
}

/** The fixed hub over the dial's centre: what it measures, upright. */
function hubTexture() {
  const size = 256, c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const centre = size / 2;
  const bg = g.createRadialGradient(centre * .8, centre * .7, 10, centre, centre, centre);
  bg.addColorStop(0, "#c9a45c");
  bg.addColorStop(1, "#6e5228");
  g.fillStyle = bg;
  g.beginPath(); g.arc(centre, centre, centre, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#1a120a";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `600 30px ${family("--font-sans")}`;
  g.fillText("CORE API", centre, centre - 30);
  g.font = `64px ${family("--font-display")}`;
  g.fillText("ms", centre, centre + 26);
  return finish(c);
}

/**
 * The strongbox (story SAFE): the Merchant slides it across; the hero turns
 * the dial from 320 to 210 (the core API's response time before and after
 * his Redis and query work, from the CV); the lid springs open on a warm
 * glow; then it goes back to the Merchant's end and stays there, open.
 */
/** Laid out on the tavern table (/table): open, the dial at the new response time. */
export type OnTable = { x: number; z: number; turn: number };

export function Strongbox3D({ table }: { table?: OnTable } = {}) {
  const fontsReady = useFontsReady();
  const face = useMemo(() => { void fontsReady; return dialTexture(); }, [fontsReady]);
  const hub = useMemo(() => { void fontsReady; return hubTexture(); }, [fontsReady]);
  useEffect(() => () => { face.dispose(); hub.dispose(); }, [face, hub]);
  const dialLight = useRef<THREE.PointLight>(null);
  const box = useRef<THREE.Group>(null);
  const dial = useRef<THREE.Mesh>(null);
  const lid = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  const iron = useMemo(() => new THREE.MeshStandardMaterial({ color: "#23211e", roughness: .55, metalness: .85 }), []);
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#9c7a44", roughness: .38, metalness: 1 }), []);
  const rivets = useMemo(() => {
    const list: [number, number, number][] = [];
    for (const z of [-W / 2 + .014, W / 2 - .014]) for (const y of [.018, H / 2, H - .018]) list.push([-D / 2 - .002, y, z]);
    return list;
  }, []);

  useFrame(() => {
    const group = box.current;
    if (!group) return;
    if (table) {
      group.visible = true;
      group.position.set(table.x, FELT, table.z);
      group.rotation.y = table.turn;
      if (dial.current) dial.current.rotation.z = SAFE.to / DIAL_MAX * Math.PI * 2;
      if (lid.current) lid.current.rotation.z = -1.75;
      if (glow.current) glow.current.intensity = .35;
      if (dialLight.current) dialLight.current.intensity = .22;
      return;
    }
    const p = useCardScene.getState().progress;
    group.visible = p >= SAFE.slide[0] - .002;
    if (!group.visible) return;
    const slide = ease((p - SAFE.slide[0]) / (SAFE.slide[1] - SAFE.slide[0]));
    const away = ease((p - SAFE.away[0]) / (SAFE.away[1] - SAFE.away[0]));
    group.position.lerpVectors(FROM, REST, slide).lerp(AWAY, away);
    group.rotation.y = THREE.MathUtils.lerp(.25, 0, slide) + away * .35;
    // The dial turns down from the old response time to the new, with a
    // little overshoot-and-settle at each end like a hand on a combination.
    const turn = ease((p - SAFE.dial[0]) / (SAFE.dial[1] - SAFE.dial[0]));
    const value = THREE.MathUtils.lerp(SAFE.from, SAFE.to, turn) + Math.sin(turn * Math.PI * 3) * 6 * (1 - turn);
    if (dial.current) dial.current.rotation.z = value / DIAL_MAX * Math.PI * 2;
    const open = ease((p - SAFE.lid[0]) / (SAFE.lid[1] - SAFE.lid[0]));
    if (lid.current) lid.current.rotation.z = -open * 1.75;
    if (glow.current) glow.current.intensity = open * .35;
    // A warm wash on the dial while the hero works it (the lamp is overhead).
    const working = Math.min(ease((p - SAFE.slide[1]) / .006), 1 - away);
    if (dialLight.current) dialLight.current.intensity = working * .22;
  });

  const panel = (size: [number, number, number], position: [number, number, number], key: string) =>
    <mesh key={key} material={iron} position={position} castShadow receiveShadow><boxGeometry args={size} /></mesh>;

  return <group ref={box} visible={false}>
    {/* An open-topped iron box: floor and four walls. */}
    {panel([D, T, W], [0, T / 2, 0], "floor")}
    {panel([T, H, W], [-D / 2 + T / 2, H / 2, 0], "front")}
    {panel([T, H, W], [D / 2 - T / 2, H / 2, 0], "back")}
    {panel([D, H, T], [0, H / 2, -W / 2 + T / 2], "left")}
    {panel([D, H, T], [0, H / 2, W / 2 - T / 2], "right")}
    {/* Brass corner straps and rivets. */}
    {[-1, 1].map((s) => <mesh key={`strap${s}`} material={brass} position={[-D / 2 - .001, H / 2, s * (W / 2 - .004)]}><boxGeometry args={[.004, H, .012]} /></mesh>)}
    {rivets.map((r, i) => <mesh key={`rivet${i}`} material={brass} position={r}><sphereGeometry args={[.0045, 8, 6]} /></mesh>)}
    {/* Inside: a warm gleam once the lid is up. */}
    <mesh position={[0, T + .001, 0]} rotation-x={-Math.PI / 2}><planeGeometry args={[D - 2 * T, W - 2 * T]} /><meshStandardMaterial color="#3a2a14" emissive="#ffb35c" emissiveIntensity={.5} roughness={.6} /></mesh>
    <pointLight ref={glow} position={[0, H * .7, 0]} color="#ffc070" intensity={0} distance={.5} decay={2} />
    <pointLight ref={dialLight} position={[-D / 2 - .22, H * .9, .06]} color="#ffcf8a" intensity={0} distance={.6} decay={2} />
    {/* The lid, hinged along the back top edge. */}
    <group ref={lid} position={[D / 2, H, 0]}>
      <mesh material={iron} position={[-D / 2, T / 2, 0]} castShadow><boxGeometry args={[D + .006, T, W + .006]} /></mesh>
      <mesh material={brass} position={[-D + .01, T + .003, 0]}><boxGeometry args={[.02, .006, .05]} /></mesh>
    </group>
    {/* The dial on the front, facing the hero, with a brass index at the top. */}
    <group position={[-D / 2 - .003, H / 2, 0]} rotation-y={-Math.PI / 2}>
      <mesh material={brass} position-z={-.002} rotation-x={Math.PI / 2}><cylinderGeometry args={[DIAL_R + .005, DIAL_R + .005, .006, 40]} /></mesh>
      <mesh ref={dial} position-z={.002}><circleGeometry args={[DIAL_R, 48]} /><meshStandardMaterial map={face} roughness={.45} metalness={.35} /></mesh>
      <mesh material={brass} position={[0, DIAL_R + .007, .003]} rotation-z={Math.PI}><coneGeometry args={[.006, .012, 3]} /></mesh>
      <mesh position-z={.004}><circleGeometry args={[DIAL_R * .42, 32]} /><meshStandardMaterial map={hub} roughness={.35} metalness={.6} /></mesh>
    </group>
  </group>;
}
