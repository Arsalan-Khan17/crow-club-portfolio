"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import toolroll from "@/data/toolroll.json";
import { KIT } from "@/data/story";
import { useCardScene } from "@/store/useCardScene";
import { TOOLROLL_MODEL } from "@/components/tavern/ToolRoll";

const MODEL = TOOLROLL_MODEL;
const FELT = .7802;
/**
 * Where the roll lies unrolled (three.js coords): at the hero's end, turned so
 * its tools point at the Merchant (+x) and their pocket marks face the hero; the roll's
 * own x runs across the table (+z), so it unrolls from the front to the back.
 */
export const KIT_AT = { x: -.62, z: 0 };
/**
 * Where it lies, still open, after the strongbox and to the end of the story:
 * drawn back to his end of the table (which ends at x -1.274), tools showing.
 * Everything he pushes over later starts just past its tips (KIT_CLEAR_X).
 */
const ASIDE_X = -1.01;     // its near edge (Blender y -.26) then lies at -1.27, the table ending at -1.274
/** The roll's half depth (along the table, tips toward the Merchant) is about .22: past this x, it is clear. */
export const KIT_CLEAR_X = ASIDE_X + .23;
const [W] = toolroll.size;
const X0 = -W / 2, X1 = W / 2;
const R = .05, R_END = .022;          // the closed roll's radius, and what is left of it unrolled
/**
 * How far a tool slides out of its pocket (toward the viewer), all the way
 * out; its tip stays in the pocket. A hair of lift keeps it clear of the leather's wrinkles.
 */
const SLIDE = .042, CLEAR = .0025;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const span = ([a, b]: [number, number], p: number) => ease((p - a) / (b - a));

/** Each pair's place on the table (world z of its two tools, and x along them), for the camera. */
export const KIT_PAIRS = [0, 1, 2, 3].map((k) => {
  const [a, b] = [toolroll.tools[2 * k], toolroll.tools[2 * k + 1]];
  return { z: KIT_AT.z + (a.x + b.x) / 2, x: KIT_AT.x + ((a.handleY + b.handleY) / 2 + .19) / 2 };
});

/**
 * Act II's tool roll (story KIT). the hero sets it down rolled and tied at the
 * front of his end of the table; it rolls away from him, its radius shrinking
 * as it lays the leather out, and the flat roll and its tools are revealed
 * behind it (a clipping plane following the roll). Each skills line slides its
 * pair of tools from their pockets; a click picks one up and opens its card.
 * After the strongbox he draws it back, open, to his end, where it stays.
 */
export function ToolKit3D() {
  const gltf = useGLTF(MODEL);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), []);
  // Our own copy, materials included: the clipping plane must not reach the table page's roll.
  const scene = useMemo(() => {
    const copy = gltf.scene.clone(true);
    copy.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      node.material = (node.material as THREE.Material).clone();
    });
    return copy;
  }, [gltf.scene]);
  useEffect(() => {
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      // Everything laid out flat is clipped; the closed roll (and its straps) is not.
      let closed = false;
      for (let n: THREE.Object3D | null = node; n; n = n.parent) if (n.name === "Roll_Closed") closed = true;
      // clipShadows: what is not yet laid out casts no shadow either.
      if (!closed) Object.assign(node.material as THREE.Material, { clippingPlanes: [plane], clipShadows: true });
    });
  }, [plane, scene]);
  const parts = useMemo(() => ({
    closed: scene.getObjectByName("Roll_Closed"),
    endPieces: ["Roll_End", "Roll_Tie", "Roll_Tie2", "Roll_Buckle"].map((name) => scene.getObjectByName(name)).filter(Boolean) as THREE.Object3D[],
    tools: toolroll.tools.map((_, index) => {
      const node = scene.getObjectByName(`Tool_${index}`);
      return { node, rest: node ? node.position.clone() : new THREE.Vector3() };
    }),
  }), [scene]);
  const group = useRef<THREE.Group>(null);
  // Moved every frame through a ref (the hook rules forbid mutating memo values).
  const clip = useRef(plane);
  const live = useRef(parts);
  const lifts = useRef(toolroll.tools.map(() => 0));
  const setHovered = useCardScene((state) => state.setHoveredCard);
  const setSelected = useCardScene((state) => state.setSelectedCard);

  useFrame(({ gl }, delta) => {
    gl.localClippingEnabled = true; // the unrolling reveals the roll through a clipping plane
    const root = group.current;
    if (!root) return;
    const state = useCardScene.getState();
    const p = state.progress;
    root.visible = p >= KIT.unroll[0] - .001;
    if (!root.visible) return;
    // Unrolled share (0 rolled, 1 flat): it stays open once laid out.
    const u = span(KIT.unroll, p);
    const { closed, endPieces, tools } = live.current;
    // Set down from his hand at the start; drawn back, open, to his end after the strongbox.
    const drop = 1 - ease((p - KIT.unroll[0]) / ((KIT.unroll[1] - KIT.unroll[0]) * .2));
    const aside = span(KIT.aside, p);
    root.rotation.y = -Math.PI / 2;
    root.position.set(THREE.MathUtils.lerp(KIT_AT.x, ASIDE_X, aside), FELT + drop * .07 + Math.sin(aside * Math.PI) * .004, KIT_AT.z);
    // The roll's leading edge, in its own x: what lies between it and X1 is laid
    // out. The world plane's normal is the roll's +x, so that side is kept.
    const lead = X1 - u * (X1 - X0);
    root.updateMatrixWorld();
    const cut = clip.current;
    cut.normal.set(1, 0, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion()));
    cut.constant = -cut.normal.dot(new THREE.Vector3(lead, 0, 0).applyMatrix4(root.matrixWorld));
    if (u >= .999) cut.constant = 1e3; // all laid out: clip nothing
    if (closed) {
      const radius = 1 - (1 - R_END / R) * u;
      closed.visible = u < .999;
      closed.position.set(lead, R * radius, 0);
      closed.scale.set(radius, radius, 1);
      closed.rotation.z = (X1 - lead) / R;
    }
    for (const piece of endPieces) piece.visible = u >= .999;
    // Each line slides its pair partly out; a picked tool, further; one under the pointer, a little.
    const pair = KIT.pairs.findIndex(([a, b]) => p >= a && p < b);
    tools.forEach(({ node, rest }, index) => {
      if (!node) return;
      const target = state.selectedCard === index ? 1 : pair === index >> 1 ? .6 : state.hoveredCard === index ? .3 : 0;
      lifts.current[index] = THREE.MathUtils.damp(lifts.current[index], target, 5, delta);
      const out = lifts.current[index];
      // Blender's +y (into the pocket) is three's -z here: out of the pocket is +z.
      node.position.set(rest.x, rest.y + out * CLEAR, rest.z + out * SLIDE);
    });
  });

  const toolOf = (object: THREE.Object3D | null) => {
    for (let node = object; node; node = node.parent) {
      const match = /^Tool_(\d)$/.exec(node.name);
      if (match) return Number(match[1]);
    }
    return -1;
  };
  const laidOut = () => {
    const p = useCardScene.getState().progress;
    return p >= KIT.unroll[1] && p < KIT.aside[0];
  };

  return <group ref={group} visible={false}>
    <primitive object={scene}
      onPointerOver={(event: ThreeEvent<PointerEvent>) => { const index = toolOf(event.object); if (index < 0 || !laidOut()) return; event.stopPropagation(); setHovered(index); document.body.style.cursor = "pointer"; }}
      onPointerOut={() => { setHovered(null); document.body.style.cursor = ""; }}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        const index = toolOf(event.object);
        if (index < 0 || !laidOut()) return;
        event.stopPropagation();
        const current = useCardScene.getState().selectedCard;
        setSelected(current === index ? null : index);
      }} />
  </group>;
}

useGLTF.preload(MODEL);
