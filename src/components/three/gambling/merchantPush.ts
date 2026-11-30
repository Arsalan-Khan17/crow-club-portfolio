import * as THREE from "three";
import { JOB, PAYMENT } from "@/data/story";

/**
 * The Merchant pushing something across the table to the hero (his actor's
 * push_* poses, build_figures.py): his hand comes down on it, shoves it out at
 * arm's length, and lets it go; it slides on to where it rests while his hand
 * comes back. One timing for the hand (Actors) and the thing pushed (Job3D,
 * PaymentChips), so the two stay together.
 *
 * He sits at x 1.62 facing -x: his hand comes down ~.52 m out (x ~1.1) and
 * reaches ~.8 m (x ~.82); his right hand is on the -z side, his left on +z.
 */
export const MERCHANT_PUSHES: { window: [number, number]; hand: "r" | "l" }[] = [
  { window: JOB.down, hand: "l" },   // the job note, down the table to the hero
  { window: PAYMENT, hand: "l" },    // the money
];

/** Where the pushed thing is when his hand comes down on it, and when he lets it go (x; z is the hand's lane). */
export const PUSH_FROM_X = 1.06, PUSH_LET_GO_X = .78;

const ease = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * (3 - 2 * t); };
/** Phases of a push over its window (u 0..1). */
const REACH = .25, OUT = .55, BACK = .8;

/** The hand's pose weights at u: coming down on it (reach), shoving it out (out), then back to rest. */
export function pushPose(u: number) {
  if (u < 0 || u > 1) return { reach: 0, out: 0 };
  if (u < REACH) return { reach: ease(u / REACH), out: 0 };
  if (u < OUT) { const s = ease((u - REACH) / (OUT - REACH)); return { reach: 1 - s, out: s }; }
  if (u < BACK) return { reach: 0, out: 1 - ease((u - OUT) / (BACK - OUT)) };
  return { reach: 0, out: 0 };
}

/**
 * Where the pushed thing is at u, from under his hand (from) to its rest (to): it appears under his
 * hand as it comes down (he brings it from his coat or his bank), moves with the hand, then slides on.
 */
export function pushedAt(u: number, from: THREE.Vector3, to: THREE.Vector3, out: THREE.Vector3) {
  const letGo = new THREE.Vector3(PUSH_LET_GO_X, from.y, THREE.MathUtils.lerp(from.z, to.z, (from.x - PUSH_LET_GO_X) / Math.max(from.x - to.x, 1e-3)));
  if (u < REACH) return { visible: u >= REACH * .7, position: out.copy(from) };
  if (u < OUT) return { visible: true, position: out.lerpVectors(from, letGo, ease((u - REACH) / (OUT - REACH))) };
  // Let go: it slides on, slowing as the felt takes it.
  const s = Math.min(1, (u - OUT) / (1 - OUT));
  return { visible: true, position: out.lerpVectors(letGo, to, 1 - (1 - s) * (1 - s)) };
}

/** Progress through a push window (or -1 outside it). */
export const pushU = (progress: number, window: [number, number]) =>
  progress < window[0] || progress > window[1] ? -1 : (progress - window[0]) / (window[1] - window[0]);
