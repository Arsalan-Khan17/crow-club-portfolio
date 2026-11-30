"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { useArrivalScene } from "@/store/useArrivalScene";
import { at, epilogue, plan } from "@/data/story";
import { KIT_AT, KIT_PAIRS } from "./ToolKit3D";

type Shot = { at: number; position: THREE.Vector3; target: THREE.Vector3; fov: number };

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
type Framing = { position: THREE.Vector3; target: THREE.Vector3; fov: number };

/**
 * Camera framings for the story (three.js coords, metres; felt at y = 0.78).
 * The Merchant sits at the head of the table (+x), the hero at the foot (-x);
 * both are staged in tools/blender/build_room.py (seated heads ~1.25 m).
 */
const FRAMINGS: Record<string, Framing> = {
  // Just inside the street door: the hall, its tables and crowd, the bar, and
  // the corner table beyond where the story plays.
  hall: { position: v(8.3, 1.9, 8.5), target: v(2.2, 1.05, 1.6), fov: 50 },
  // Just inside the corner: the table, the two of them, the watchers.
  wide: { position: v(-3.45, 1.72, 2.75), target: v(.2, 1.0, -.35), fov: 46 },
  // Over the hero's right shoulder, onto the Merchant.
  merchant: { position: v(-2.45, 1.36, .62), target: v(1.62, 1.08, -.05), fov: 30 },
  // Over the Merchant's right shoulder, onto the hero.
  arsalan: { position: v(2.45, 1.36, -.62), target: v(-1.62, 1.08, .05), fov: 30 },
  // Over the hero's right shoulder while he deals: his hand and the row of cards.
  dealer: { position: v(-2.2, 1.6, .62), target: v(-.15, .78, .1), fov: 40 },
  // Looking down on the planks as the hand is fanned.
  table: { position: v(.04, 1.36, .78), target: v(0, .78, .2), fov: 36 },
  // Over the open ledger, close enough to read its pages.
  ledger: { position: v(.05, 1.46, .2), target: v(.05, .78, -.2), fov: 38 },
  // Over the front of the table, onto the unrolled blueprint; then close on each plan.
  plan: { position: v(-.05, 1.42, 1.02), target: v(-.05, .78, .3), fov: 40 },
  planL: { position: v(-.28, 1.3, .92), target: v(-.28, .78, .38), fov: 36 },
  planR: { position: v(.17, 1.3, .92), target: v(.17, .78, .38), fov: 36 },
  // Down on the visiting card and the sealed dossier beside it.
  card: { position: v(-.5, 1.16, .16), target: v(-.5, .78, -.1), fov: 34 },
  // Epilogue: craned up over the table, then pulled out toward the hall (below the beams at 3.7 m).
  crane: { position: v(1.0, 2.45, 3.0), target: v(0, .82, 0), fov: 48 },
  craneOut: { position: v(2.6, 3.05, 5.3), target: v(.3, .85, 0), fov: 52 },
  // Over the hero's shoulder, close on the strongbox's dial.
  safe: { position: v(-.58, 1.06, .1), target: v(-.02, .85, -.12), fov: 30 },
  // Act II, the tool roll: over the hero's right shoulder onto the whole roll, then
  // close on each pair of tools as he names it (ToolKit3D KIT_PAIRS).
  kitWide: { position: v(KIT_AT.x - .95, 1.55, KIT_AT.z + .62), target: v(KIT_AT.x + .02, .78, KIT_AT.z), fov: 40 },
  ...Object.fromEntries(KIT_PAIRS.map((pair, k) => [`pair${k}`, { position: v(pair.x - .64, 1.32, pair.z * .45 + .44), target: v(pair.x, .79, pair.z), fov: 25 }])),
  // Side-on two-shot for the handshake lines.
  twoShot: { position: v(.1, 1.3, 2.9), target: v(0, .98, 0), fov: 50 },
};

/**
 * Scroll keyframes. A repeated framing is a held shot: the camera slowly
 * pushes in and drifts around its subject while the line plays. A change of
 * framing is a move: the camera swings on an arc around the table (rising a
 * little mid-move) instead of sliding straight through it, like a dolly on a
 * curved track. Moves land just before each speaker's line (LINES in story.ts).
 */
const KEYS: [number, keyof typeof FRAMINGS][] = ([
  [0, "hall"], [.024, "hall"],
  [.05, "merchant"], [.074, "merchant"],
  [.092, "arsalan"], [.11, "arsalan"],
  [.128, "merchant"], [.205, "merchant"],
  // He asks; only then the roll goes down and opens, and the first pair is named.
  [.212, "kitWide"], [.226, "kitWide"],
  [.234, "pair0"], [.257, "pair0"],
  [.266, "pair1"], [.295, "pair1"],
  [.307, "pair2"], [.34, "pair2"],
  [.352, "pair3"], [.385, "pair3"],
  [.395, "kitWide"], [.412, "kitWide"],
  [.424, "merchant"], [.44, "merchant"],
  [.452, "safe"], [.49, "safe"],
  [.53, "merchant"], [.562, "merchant"],
  [.588, "ledger"], [.735, "ledger"],
  [.752, "merchant"], [.77, "merchant"],
  [.782, "ledger"], [.815, "ledger"],
] as [number, keyof typeof FRAMINGS][]).map(([x, name]) => [at(x), name] as [number, keyof typeof FRAMINGS]).concat(([
  // V. The Scores (story.ts plan()): the Merchant asks; each sheet goes down
  // and each of its plans is taken in turn (left, then right).
  [.025, "merchant"], [.068, "merchant"],
  [.09, "plan"], [.112, "plan"],
  [.125, "planL"], [.18, "planL"],
  [.194, "planR"], [.226, "planR"],
  [.244, "plan"], [.264, "plan"],
  [.275, "planL"], [.3, "planL"],
  [.315, "planR"], [.341, "planR"],
  [.356, "plan"], [.374, "plan"],
  [.385, "planL"], [.421, "planL"],
  [.435, "planR"], [.471, "planR"],
  [.488, "merchant"],
] as [number, keyof typeof FRAMINGS][]).map(([x, name]) => [plan(x), name] as [number, keyof typeof FRAMINGS])).concat(([
  // Straight to the planks before the card leaves his hand, so it is slid
  // and turned in one steady shot rather than mid-swing.
  // Over the hero's shoulder as the Merchant's money comes down the table and he takes it.
  [.861, "merchant"],
  [.867, "dealer"], [.884, "dealer"],
  [.89, "card"], [1, "card"],
] as [number, keyof typeof FRAMINGS][]).map(([x, name]) => [at(x), name] as [number, keyof typeof FRAMINGS])).concat(([
  // Epilogue (story.ts EPILOGUE): up and away from the table, out over the hall.
  [.045, "crane"], [.12, "craneOut"],
] as [number, keyof typeof FRAMINGS][]).map(([x, name]) => [epilogue(x), name] as [number, keyof typeof FRAMINGS]));

/** Held-shot motion per framing: push-in (fraction of the distance to the subject) and orbit drift (radians). */
const HOLD: Record<string, { push: number; drift: number }> = {
  wide: { push: .08, drift: .06 }, hall: { push: .14, drift: .05 }, merchant: { push: .16, drift: .1 }, arsalan: { push: .16, drift: -.1 },
  table: { push: .05, drift: .04 }, kitWide: { push: .06, drift: .03 }, pair0: { push: .1, drift: .02 }, pair1: { push: .1, drift: -.02 }, pair2: { push: .1, drift: .02 }, pair3: { push: .1, drift: -.02 }, safe: { push: .1, drift: .04 }, crane: { push: 0, drift: 0 }, craneOut: { push: 0, drift: 0 }, plan: { push: .06, drift: .03 }, planL: { push: .08, drift: .03 }, planR: { push: .08, drift: -.03 }, dealer: { push: .12, drift: -.06 }, ledger: { push: .05, drift: .02 }, card: { push: .08, drift: .02 }, twoShot: { push: .12, drift: .05 },
};

/** A framing with its hold motion applied; phase -1 = start of the hold, +1 = end. */
function held(name: string, phase: number): Framing {
  const base = FRAMINGS[name];
  const { push, drift } = HOLD[name];
  const offset = base.position.clone().sub(base.target).applyAxisAngle(Y_AXIS, phase * drift / 2);
  const position = base.target.clone().add(offset).lerp(base.target, push * (phase + 1) / 2);
  return { position, target: base.target.clone(), fov: base.fov };
}

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Move between two framings on an arc around the table centre (the y axis). */
function arc(from: THREE.Vector3, to: THREE.Vector3, t: number, out: THREE.Vector3) {
  const ra = Math.hypot(from.x, from.z), rb = Math.hypot(to.x, to.z);
  const turn = wrap(Math.atan2(to.z, to.x) - Math.atan2(from.z, from.x));
  if (ra < .4 || rb < .4) return out.lerpVectors(from, to, t);
  const angle = Math.atan2(from.z, from.x) + turn * t;
  const radius = THREE.MathUtils.lerp(ra, rb, t);
  // Big swings crane up a touch mid-move so they clear the lamp and the backs of the chairs.
  const crane = Math.sin(t * Math.PI) * Math.min(1, Math.abs(turn) / 2) * .28;
  return out.set(Math.cos(angle) * radius, THREE.MathUtils.lerp(from.y, to.y, t) + crane, Math.sin(angle) * radius);
}

export function CameraRig() {
  // Each key's pose: the start of a hold, the end of one, or a plain framing.
  const shots = useMemo<Shot[]>(() => KEYS.map(([at, name], index) => {
    const holdsNext = KEYS[index + 1]?.[1] === name, heldBefore = KEYS[index - 1]?.[1] === name;
    return { at, ...held(name, holdsNext ? -1 : heldBefore ? 1 : 0) };
  }), []);
  // Before the room's own scroll starts, the doorway handoff drives the camera.
  const entry = useMemo(() => ({
    from: new THREE.Vector3(8.0, 1.66, 10.95), fromTarget: new THREE.Vector3(6.4, 1.4, 6.0), fov: 52,
  }), []);
  const position = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3());
  const look = useRef(shots[0].target.clone());
  const reduced = useCardScene((state) => state.reducedMotion);

  useFrame(({ camera, pointer }, delta) => {
    const progress = useCardScene.getState().progress;
    let index = 0;
    while (index < shots.length - 2 && progress > shots[index + 1].at) index += 1;
    const a = shots[index], b = shots[index + 1];
    const holding = KEYS[index][1] === KEYS[index + 1][1];
    // Holds creep at constant speed; moves ease in and out along their arc.
    const local = holding ? THREE.MathUtils.clamp((progress - a.at) / (b.at - a.at), 0, 1) : THREE.MathUtils.smootherstep(progress, a.at, b.at);
    if (holding) position.current.lerpVectors(a.position, b.position, local);
    else arc(a.position, b.position, local, position.current);
    target.current.lerpVectors(a.target, b.target, local);
    let designFov = THREE.MathUtils.lerp(a.fov, b.fov, local);
    const handoff = useArrivalScene.getState().handoff;
    if (progress <= 0 && handoff < 1) {
      const step = THREE.MathUtils.smootherstep(handoff, .3, 1);
      position.current.lerpVectors(entry.from, shots[0].position, step);
      target.current.lerpVectors(entry.fromTarget, shots[0].target, step);
      designFov = THREE.MathUtils.lerp(entry.fov, shots[0].fov, step);
    }
    // Shots are framed for 16:10. On narrower (portrait) screens keep the same
    // horizontal coverage so the table and cards aren't cropped, capped at 75 deg.
    const perspectiveCamera = camera as THREE.PerspectiveCamera;
    const designAspect = 1.6;
    const fov = perspectiveCamera.aspect >= designAspect ? designFov : Math.min(75, THREE.MathUtils.radToDeg(
      2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(designFov) / 2) * designAspect / perspectiveCamera.aspect)));

    if (!reduced) {
      // Hand-held weight: a little pointer parallax plus a slow breathing drift.
      const time = performance.now() / 1000;
      position.current.x += pointer.x * .06 + Math.sin(time * .5) * .006;
      position.current.y += pointer.y * .035 + Math.sin(time * .37) * .004;
    }

    const damping = reduced ? 20 : 3.2;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, position.current.x, damping, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, position.current.y, damping, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, position.current.z, damping, delta);
    look.current.lerp(target.current, 1 - Math.exp(-delta * damping));
    camera.lookAt(look.current);
    const perspective = camera as THREE.PerspectiveCamera;
    if (Math.abs(perspective.fov - fov) > .01) {
      perspective.fov = THREE.MathUtils.damp(perspective.fov, fov, damping, delta);
      perspective.updateProjectionMatrix();
    }
  });
  return null;
}
