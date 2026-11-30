"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { JOB } from "@/data/story";
import { finish } from "./cardTexture";
import { burnEdges, fibres, foxing, seeded } from "./agedPaper";
import { canvas, grain } from "./dossierTextures";
import { PUSH_FROM_X, pushedAt, pushU } from "./merchantPush";

// A folded note, 15 cm by 9.5 cm, seen from its back: the flap, and the Merchant's seal.
const NW = .15, NH = .095, FELT = .7804;
// Pushed by the Merchant's left hand (merchantPush) down the table, past the jug and the candle, to
// rest by the hero's right hand: beyond the tool roll (z within .43, wherever it lies), short of the
// pocket watch (-1.1, .49) and clear of where the plans' roll starts (x from -.78).
const FROM = new THREE.Vector3(PUSH_FROM_X, FELT, .2);
const REST = new THREE.Vector3(-.9, FELT, .5);
const DRAWN = new THREE.Vector3(-1.14, FELT + .03, .24);   // drawn in under his hand (where his collect_back pose puts it)...
const POCKET = new THREE.Vector3(-1.46, FELT + .2, .3);    // ...and into his coat
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** The note's back: heavy laid paper folded in three, its flap shut under black wax pressed with a merchant's scales. */
function jobTexture() {
  const w = 900, h = 570;
  const [element, c] = canvas(w, h);
  c.fillStyle = "#e1d3b0";
  c.fillRect(0, 0, w, h);
  grain(c, w, h, 14, 41);
  // Laid lines, as in rag paper held to the light.
  c.strokeStyle = "rgba(120, 95, 60, .06)";
  c.lineWidth = 1;
  for (let y = 0; y < h; y += 7) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  fibres(c, w, h, 3, 400, [100, 70, 35], .08);
  foxing(c, w, h, 17, 12, [120, 74, 30]);
  // The folds: the flap's edge across the upper third, a crease below.
  const r = seeded(29);
  c.fillStyle = "rgba(90, 62, 30, .12)";
  c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h * .42); c.lineTo(0, h * .42); c.fill();
  c.strokeStyle = "rgba(70, 45, 20, .45)";
  c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(4, h * .42); for (let x = 0; x <= w; x += 30) c.lineTo(x, h * .42 + (r() - .5) * 2); c.stroke();
  c.strokeStyle = "rgba(255, 248, 225, .35)";
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, h * .72); c.lineTo(w, h * .72 + 3); c.stroke();
  burnEdges(c, w, h, 47, [95, 62, 25], 45, .5);
  // The seal: black wax, uneven, over the flap's edge.
  const sx = w / 2, sy = h * .42;
  c.fillStyle = "#141110";
  c.beginPath();
  for (let i = 0; i <= 40; i += 1) {
    const a = (i / 40) * Math.PI * 2, rad = 74 + Math.sin(i * 2.3) * 5 + Math.cos(i * 4.9) * 4;
    const x = sx + Math.cos(a) * rad, y = sy + Math.sin(a) * rad;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.fill();
  const shine = c.createRadialGradient(sx - 22, sy - 26, 4, sx, sy, 80);
  shine.addColorStop(0, "rgba(255, 255, 255, .22)");
  shine.addColorStop(1, "rgba(0, 0, 0, 0)");
  c.fillStyle = shine;
  c.beginPath(); c.arc(sx, sy, 76, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "rgba(255, 255, 255, .14)";
  c.lineWidth = 3;
  c.beginPath(); c.arc(sx, sy, 55, 0, Math.PI * 2); c.stroke();
  // A merchant's scales, pressed in: post, beam, two pans on their cords.
  c.strokeStyle = "rgba(255, 255, 255, .26)";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(sx, sy - 34); c.lineTo(sx, sy + 30);
  c.moveTo(sx - 18, sy + 30); c.lineTo(sx + 18, sy + 30);
  c.moveTo(sx - 34, sy - 22); c.lineTo(sx + 34, sy - 22);
  for (const side of [-1, 1]) {
    c.moveTo(sx + side * 34, sy - 22); c.lineTo(sx + side * 24, sy + 4);
    c.moveTo(sx + side * 34, sy - 22); c.lineTo(sx + side * 44, sy + 4);
    c.moveTo(sx + side * 20, sy + 4); c.quadraticCurveTo(sx + side * 34, sy + 18, sx + side * 48, sy + 4);
  }
  c.stroke();
  return finish(element);
}

/** The job: set down by the Merchant in Act I, unopened all evening, pocketed by the hero at the end (story JOB). */
export function Job3D() {
  const texture = useMemo(() => jobTexture(), []);
  useEffect(() => () => texture.dispose(), [texture]);
  const group = useRef<THREE.Group>(null);

  useFrame(() => {
    const note = group.current;
    if (!note) return;
    const p = useCardScene.getState().progress;
    const [d0, d1] = JOB.down, [k0, k1] = JOB.pocket;
    note.visible = p >= d0 - .002 && p < k1;
    if (!note.visible) return;
    if (p < k0) {
      // Set down under his hand, pushed out, and let go to slide to its rest.
      const u = pushU(p, [d0, d1]);
      const pushed = pushedAt(u < 0 ? 1 : u, FROM, REST, note.position);
      note.visible = pushed.visible;
      note.rotation.y = .3;
      note.scale.setScalar(1);
      return;
    }
    // Collected: his hand comes down on it (reach), draws it in (back), and it goes into his coat.
    const v = pushU(p, [k0, k1]);
    note.rotation.y = .3;
    if (v < .25) { note.position.copy(REST); note.scale.setScalar(1); }
    else if (v < .55) { note.position.lerpVectors(REST, DRAWN, ease((v - .25) / .3)); note.scale.setScalar(1); }
    else {
      const s = ease((v - .55) / .3);
      note.position.lerpVectors(DRAWN, POCKET, s);
      note.scale.setScalar(Math.max(1 - s, .001));
    }
  });

  return <group ref={group} visible={false}>
    <mesh rotation-x={-Math.PI / 2} position-y={.0004} castShadow receiveShadow>
      <planeGeometry args={[NW, NH]} />
      <meshStandardMaterial map={texture} roughness={.88} />
    </mesh>
  </group>;
}
