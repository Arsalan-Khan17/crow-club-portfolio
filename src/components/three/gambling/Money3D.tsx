"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { PAYMENT, TAKE } from "@/data/story";
import { family, finish } from "./cardTexture";
import { fibres, foxing, seeded } from "./agedPaper";
import { canvas } from "./dossierTextures";
import { PUSH_FROM_X, pushedAt, pushU } from "./merchantPush";

// A banknote 15.6 x 6.8 cm; a bundle of them 1.8 cm thick under a paper band.
const NL = .156, NW = .068, BUNDLE = .018, FELT = .7804;
/** The bundles in the stack: offsets (along, across) and a twist, so it reads as handled money. */
const STACK: [number, number, number][] = [[0, 0, 0], [.006, -.004, .05], [-.004, .003, -.04]];

// Shoved by the Merchant's left hand (merchantPush) down the table along z .2 (clear of the jug at
// (.95, .35)), over the plans, to just within the hero's reach (PAYMENT); he reaches, draws it in over
// his tool roll to his edge and into his coat (TAKE).
const FROM = new THREE.Vector3(PUSH_FROM_X, FELT, .2);
const REST = new THREE.Vector3(-.66, FELT, .22);
const DRAWN = new THREE.Vector3(-1.08, FELT + .03, .22);
const POCKET = new THREE.Vector3(-1.42, FELT + .2, .2);
/** The plans lie between (x -.53 .. .43, z .04 .. .54): the stack rides on their paper. */
const onPlans = (x: number, z: number) => x > -.53 && x < .43 && z > .04 && z < .54;
const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };

/** A note's face: engraved in a dull green and sepia, a frame, rosettes, the value in each corner. */
function noteTexture() {
  const w = 1024, h = 446;
  const [element, c] = canvas(w, h);
  c.fillStyle = "#cfc9a4";
  c.fillRect(0, 0, w, h);
  fibres(c, w, h, 11, 500, [70, 80, 50], .1);
  foxing(c, w, h, 23, 8, [110, 90, 40]);
  const ink = "rgba(48, 66, 44, .85)";
  c.strokeStyle = ink;
  c.lineWidth = 3;
  c.strokeRect(22, 22, w - 44, h - 44);
  c.lineWidth = 1.2;
  c.strokeRect(34, 34, w - 68, h - 68);
  // Guilloche: interlaced rings along the frame.
  for (let x = 50; x < w - 40; x += 18) for (const y of [28, h - 28]) { c.beginPath(); c.ellipse(x, y, 10, 5, 0, 0, Math.PI * 2); c.stroke(); }
  // A central rosette of overlapping ellipses, and fine hatching behind it.
  const cx = w / 2, cy = h / 2;
  c.save();
  c.beginPath(); c.ellipse(cx, cy, 170, 120, 0, 0, Math.PI * 2); c.clip();
  c.strokeStyle = "rgba(48, 66, 44, .35)";
  for (let y = cy - 130; y < cy + 130; y += 5) { c.beginPath(); c.moveTo(cx - 180, y); c.lineTo(cx + 180, y + 18); c.stroke(); }
  c.restore();
  c.strokeStyle = ink;
  for (let k = 0; k < 24; k += 1) { c.beginPath(); c.ellipse(cx, cy, 120, 46, (k / 24) * Math.PI, 0, Math.PI * 2); c.stroke(); }
  c.lineWidth = 2.5;
  c.beginPath(); c.ellipse(cx, cy, 170, 120, 0, 0, Math.PI * 2); c.stroke();
  // The value, in each corner, and the house that issued it.
  c.fillStyle = ink;
  c.font = `64px ${family("--font-display")}`;
  for (const [x, y] of [[60, 110], [w - 175, 110], [60, h - 50], [w - 175, h - 50]]) c.fillText("100", x, y);
  c.font = `600 26px ${family("--font-sans")}`;
  const title = "BANK OF KERCH";
  c.fillText(title, cx - c.measureText(title).width / 2, 78);
  const value = "ONE HUNDRED KRUGE";
  c.font = `600 22px ${family("--font-sans")}`;
  c.fillText(value, cx - c.measureText(value).width / 2, h - 58);
  // Handled: a soft grime toward the edges.
  const grime = c.createRadialGradient(cx, cy, h * .3, cx, cy, w * .62);
  grime.addColorStop(0, "rgba(60, 50, 20, 0)");
  grime.addColorStop(1, "rgba(60, 50, 20, .28)");
  c.fillStyle = grime;
  c.fillRect(0, 0, w, h);
  return finish(element);
}

/** The bundle's sides: the edges of a hundred notes, not quite square. */
function edgeTexture() {
  const [element, c] = canvas(256, 64);
  c.fillStyle = "#c9c19a";
  c.fillRect(0, 0, 256, 64);
  const r = seeded(37);
  for (let y = 0; y < 64; y += 1.5) {
    c.strokeStyle = `rgba(80, 75, 50, ${.15 + r() * .3})`;
    c.beginPath(); c.moveTo(0, y); c.lineTo(256, y + (r() - .5)); c.stroke();
  }
  return finish(element);
}

/** The band round a bundle: plain paper, a red stamp. */
function bandTexture() {
  const [element, c] = canvas(128, 256);
  c.fillStyle = "#e6dcc0";
  c.fillRect(0, 0, 128, 256);
  c.strokeStyle = "rgba(140, 40, 30, .8)";
  c.lineWidth = 3;
  c.strokeRect(18, 70, 92, 116);
  c.fillStyle = "rgba(140, 40, 30, .8)";
  c.font = `600 30px ${family("--font-sans")}`;
  c.save(); c.translate(64, 128); c.rotate(-Math.PI / 2); c.fillText("10 000", -50, 10); c.restore();
  return finish(element);
}

/** The Merchant's payment: banknotes in three banded bundles (story PAYMENT, TAKE). */
export function Money3D() {
  const parts = useMemo(() => {
    const note = noteTexture(), edge = edgeTexture(), band = bandTexture();
    const side = new THREE.MeshStandardMaterial({ map: edge, roughness: .9 });
    const top = new THREE.MeshStandardMaterial({ map: note, roughness: .85 });
    // BoxGeometry faces: +x, -x, +y, -y, +z, -z.
    const bundle = new THREE.BoxGeometry(NL, BUNDLE, NW);
    const strap = new THREE.BoxGeometry(.03, BUNDLE + .0012, NW + .0012);
    return { note, edge, band, side, top, bundle, strap, strapMaterial: new THREE.MeshStandardMaterial({ map: band, roughness: .8 }) };
  }, []);
  useEffect(() => () => {
    for (const item of [parts.note, parts.edge, parts.band, parts.side, parts.top, parts.bundle, parts.strap, parts.strapMaterial]) item.dispose();
  }, [parts]);
  const group = useRef<THREE.Group>(null);

  useFrame(() => {
    const stack = group.current;
    if (!stack) return;
    const p = useCardScene.getState().progress;
    if (p < PAYMENT[0] || p > TAKE[1]) { stack.visible = false; return; }
    stack.scale.setScalar(1);
    const u = pushU(p, PAYMENT);
    if (u >= 0 || p < TAKE[0]) {
      // Shoved down the table: under his hand, out, and sliding on to rest within the hero's reach.
      const pushed = pushedAt(u < 0 ? 1 : u, FROM, REST, stack.position);
      stack.visible = pushed.visible;
      stack.rotation.y = (FROM.x - stack.position.x) * .25;
    } else {
      // Taken: his hand comes down on it (reach), draws it in over his roll (back), and it goes into his coat.
      const v = pushU(p, TAKE);
      stack.visible = true;
      if (v < .25) stack.position.copy(REST);
      else if (v < .55) stack.position.lerpVectors(REST, DRAWN, ease((v - .25) / .3));
      else {
        const s = ease((v - .55) / .3);
        stack.position.lerpVectors(DRAWN, POCKET, s);
        stack.scale.setScalar(Math.max(1 - s, .001));
      }
    }
    if (onPlans(stack.position.x, stack.position.z)) stack.position.y += .005;
  });

  return <group ref={group} visible={false}>
    {STACK.map(([along, across, twist], level) => <group key={level} position={[along, BUNDLE / 2 + level * BUNDLE, across]} rotation-y={twist}>
      <mesh geometry={parts.bundle} material={[parts.side, parts.side, parts.top, parts.side, parts.side, parts.side]} castShadow receiveShadow />
      <mesh geometry={parts.strap} material={parts.strapMaterial} castShadow />
    </group>)}
  </group>;
}
