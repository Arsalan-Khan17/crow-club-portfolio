"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { useCardScene } from "@/store/useCardScene";
import { CROW_OFF } from "@/data/story";

/** Versioned: models are cached a day in the browser (next.config.ts); bump on each rebuild. */
export const CROW_MODEL = "/models/crow.glb?v=1";

/**
 * A crow on the window's outer ledge, in the rain, all evening (tools/blender/build_crow.py:
 * a raven, "stand" and "fly" clips). The window is in the back wall (build_room.py: WIN_X 1.9,
 * sill WIN_Z .85, frame .08; glass at three.js z -4.13, the reveal out to -4.25): it stands
 * outside the glass in the left pane (the hall's cabinet hides the right one from the door), turned toward the table. As the camera cranes
 * away at the end (story CROW_OFF) it takes off, up and away over the canal, in real time.
 */
const PERCH = new THREE.Vector3(1.4, .93, -4.21);
const TABLE = new THREE.Vector3(0, 1, 0);
const FLIGHT_S = 2.6;

export function WindowCrow() {
  const gltf = useGLTF(CROW_MODEL);
  const crow = useMemo(() => SkeletonUtils.clone(gltf.scene), [gltf.scene]);
  const mixer = useMemo(() => new THREE.AnimationMixer(crow), [crow]);
  const actions = useMemo(() => {
    const clip = (name: string) => gltf.animations.find((item) => item.name === name);
    const stand = clip("stand"), fly = clip("fly");
    return { stand: stand ? mixer.clipAction(stand) : null, fly: fly ? mixer.clipAction(fly) : null };
  }, [gltf.animations, mixer]);
  const holder = useRef<THREE.Group>(null);
  const flying = useRef<number | null>(null);
  // Which way the model faces (from its body toward its beak), so it can be turned to the table.
  const facing = useMemo(() => {
    crow.updateMatrixWorld(true);
    const beak = crow.getObjectByName("beak");
    const centre = new THREE.Box3().setFromObject(crow).getCenter(new THREE.Vector3());
    const tip = beak ? beak.getWorldPosition(new THREE.Vector3()) : centre.clone().add(new THREE.Vector3(0, 0, 1));
    return Math.atan2(tip.x - centre.x, tip.z - centre.z);
  }, [crow]);

  useEffect(() => {
    crow.traverse((node) => { if (node instanceof THREE.Mesh) { node.castShadow = false; node.frustumCulled = false; } });
    actions.stand?.reset().play();
    return () => { mixer.stopAllAction(); };
  }, [crow, actions, mixer]);

  useFrame(({ clock }, delta) => {
    const bird = holder.current;
    if (!bird) return;
    mixer.update(Math.min(delta, 1 / 20));
    const past = useCardScene.getState().progress >= CROW_OFF;
    if (past && flying.current === null) {
      flying.current = clock.elapsedTime;
      if (actions.stand && actions.fly) actions.stand.crossFadeTo(actions.fly.reset().play(), .25, false);
    }
    if (!past && flying.current !== null) {
      // Scrolled back: on the ledge again.
      flying.current = null;
      actions.fly?.stop();
      actions.stand?.reset().play();
    }
    const toTable = Math.atan2(TABLE.x - PERCH.x, TABLE.z - PERCH.z);
    if (flying.current === null) {
      bird.visible = true;
      bird.position.copy(PERCH);
      // Turned to the table, glancing about now and then.
      bird.rotation.y = toTable - facing + Math.sin(clock.elapsedTime * .7) * .25 * Math.max(0, Math.sin(clock.elapsedTime * .23));
      return;
    }
    // Away: a hop and a climb out over the water, banking to the right.
    const s = (clock.elapsedTime - flying.current) / FLIGHT_S;
    bird.visible = s < 1;
    const away = Math.min(s, 1);
    bird.position.set(PERCH.x + away * away * 2.2, PERCH.y + away * 1.6 + Math.sin(Math.min(away * 4, 1) * Math.PI) * .12, PERCH.z - away * 3.2);
    bird.rotation.y = THREE.MathUtils.lerp(toTable - facing, Math.atan2(2.2, -3.2) - facing, Math.min(away * 3, 1));
  });

  return <group ref={holder}><primitive object={crow} /></group>;
}

useGLTF.preload(CROW_MODEL);
