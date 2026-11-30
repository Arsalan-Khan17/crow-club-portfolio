"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { APPROVE, JOB, LINES, PUSHES, TAKE, type Speaker } from "@/data/story";
import { MERCHANT_PUSHES, pushPose, pushU } from "./merchantPush";

/** Versioned: models are cached a day in the browser (next.config.ts); bump on each rebuild. */
export const ACTORS_MODEL = "/models/actors.glb?v=4";

/** Where the two sit (three.js coords): at the ends of the tavern table, facing each other. */
const SEATS: Record<Speaker, { node: string; x: number; yaw: number; phase: number }> = {
  merchant: { node: "Actor_Merchant", x: 1.62, yaw: -Math.PI / 2, phase: 3.1 },
  arsalan: { node: "Actor_Arsalan", x: -1.62, yaw: Math.PI / 2, phase: 0 },
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** Triangle bump: 0 outside [a, c], 1 at b. */
const bump = (u: number, a: number, b: number, c: number) => u <= a || u >= c ? 0 : u < b ? (u - a) / (b - a) : (c - u) / (c - b);

type Rig = { meshes: THREE.Mesh[]; phase: number; talk: number; deal: number };

/**
 * The Merchant and the hero (tools/blender/build_figures.py "actors"): one
 * seated mesh each with morph targets for key poses: rest, glances left and
 * right, a raised hand and a nod while talking, and for the hero a reach
 * (pick, lift, flick). Idle glances run on time; the talking pose blends in on
 * the speaker's lines (story LINES); the reach is scrubbed from scroll over
 * each push (story PUSHES: the tool roll, the ledger, the card, the dossier).
 */
export function Actors() {
  const gltf = useGLTF(ACTORS_MODEL);
  const root = useMemo(() => gltf.scene, [gltf.scene]);
  const rigs = useRef<Partial<Record<Speaker, Rig>>>({});
  const stage = useRef<THREE.Group>(null);

  useEffect(() => {
    const group = stage.current;
    if (!group) return;
    const placed: THREE.Group[] = [];
    for (const [who, seat] of Object.entries(SEATS) as [Speaker, typeof SEATS[Speaker]][]) {
      const actor = root.getObjectByName(seat.node);
      if (!actor) continue;
      const pivot = new THREE.Group();
      pivot.position.set(seat.x, 0, 0);
      pivot.rotation.y = seat.yaw;
      pivot.add(actor);
      group.add(pivot);
      placed.push(pivot);
      const meshes: THREE.Mesh[] = [];
      actor.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
        const material = (object.material as THREE.MeshStandardMaterial).clone();
        material.color.multiplyScalar(material.name === "Figure_Skin" ? .09 : .45); // hands lit by the lamp must not glow apart from the dark coats
        material.envMapIntensity = .08;
        object.material = material;
        if (object.morphTargetDictionary) meshes.push(object);
      });
      rigs.current[who] = { meshes, phase: seat.phase, talk: 0, deal: 0 };
    }
    const actors = root;
    return () => {
      // Hand the actors back to the loaded scene (effects can re-run in development).
      for (const pivot of placed) {
        for (const child of [...pivot.children]) actors.add(child);
        group.remove(pivot);
      }
    };
  }, [root]);

  useFrame(({ clock }, delta) => {
    const progress = useCardScene.getState().progress;
    const line = LINES.find((item) => progress >= item.from && progress < item.to);
    const time = clock.elapsedTime;
    for (const [who, rig] of Object.entries(rigs.current) as [Speaker, Rig][]) {
      // the hero's reach-and-push: the tool roll out and back, the ledger, the card, the dossier.
      let u = -1;
      // The Merchant's push: the job note (right hand), the money (left).
      let push = { reach: 0, out: 0 }, hand: "r" | "l" = "r";
      // the hero taking the money: reach far out for it, draw it in (the same rhythm as a push).
      let take = { reach: 0, out: 0 };
      // ...and collecting the job note from beside his right hand at the end.
      let collect = { reach: 0, out: 0 };
      if (who === "merchant") {
        for (const item of MERCHANT_PUSHES) {
          const at = pushU(progress, item.window);
          if (at >= 0) { u = at; push = pushPose(at); hand = item.hand; break; }
        }
      }
      let dealing = -1;
      if (who === "arsalan") {
        for (const [from, to] of PUSHES) {
          const at = (progress - from + .006) / (to - from + .006);
          if (at >= 0 && at <= 1) { dealing = at; break; }
        }
        const taking = pushU(progress, TAKE), collecting = pushU(progress, JOB.pocket);
        if (taking >= 0) take = pushPose(taking);
        if (collecting >= 0) collect = pushPose(collecting);
        u = dealing >= 0 ? dealing : taking >= 0 ? taking : collecting;
      }
      // The Merchant over the opened strongbox: sat back, nodding slowly.
      const approve = who === "merchant" ? bump((progress - APPROVE[0]) / (APPROVE[1] - APPROVE[0]), 0, .55, 1) : 0;
      rig.deal = THREE.MathUtils.damp(rig.deal, u >= 0 ? 1 : 0, 14, delta);
      rig.talk = THREE.MathUtils.damp(rig.talk, line?.speaker === who && u < 0 ? 1 : 0, 3, delta);
      const free = (1 - rig.deal) * (1 - rig.talk * .6);
      const t = time + rig.phase;
      // Slow glances: left, back, right, back over ~11 s.
      const glance = Math.sin(t * Math.PI * 2 / 11);
      const weights: Record<string, number> = {
        look_l: Math.pow(clamp(glance), 1.6) * .9 * free,
        look_r: Math.pow(clamp(-glance), 1.6) * .9 * free,
        talk_up: rig.talk * (1 - rig.deal) * (.78 + .22 * Math.sin(t * 3.9)),
        talk_nod: rig.talk * (1 - rig.deal) * Math.pow(clamp(Math.sin(t * 4.6)), 2) * .55,
        deal_pick: dealing >= 0 ? bump(dealing, 0, .28, .48) : 0,
        deal_lift: dealing >= 0 ? bump(dealing, .2, .45, .6) : 0,
        deal_flick: dealing >= 0 ? bump(dealing, .45, .6, 1) : 0,
        take_reach: take.reach,
        take_back: take.out,
        collect_reach: collect.reach,
        collect_back: collect.out,
        approve: approve * (.8 + .2 * Math.sin(t * 2.6)),
        push_r_reach: hand === "r" ? push.reach : 0,
        push_r_out: hand === "r" ? push.out : 0,
        push_l_reach: hand === "l" ? push.reach : 0,
        push_l_out: hand === "l" ? push.out : 0,
      };
      for (const mesh of rig.meshes) {
        const dictionary = mesh.morphTargetDictionary!;
        const influences = mesh.morphTargetInfluences!;
        for (const [name, weight] of Object.entries(weights)) {
          const index = dictionary[name];
          if (index !== undefined) influences[index] = weight;
        }
      }
    }
  });

  return <group ref={stage} />;
}

useGLTF.preload(ACTORS_MODEL);
