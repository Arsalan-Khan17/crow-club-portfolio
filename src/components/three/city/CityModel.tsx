"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { applyLightmaps, hingeOn, setEnvIntensity } from "../shared/lightmaps";
import { useArrivalScene } from "@/store/useArrivalScene";
import { CANAL_BAKED, CANAL_LIGHTMAPS, CANAL_MODEL } from "@/data/assets";
import { DOOR_ARRIVE, DOOR_ENTER } from "./CityCameraRig";

export { CANAL_MODEL };
const BAKED = CANAL_BAKED;
/** Inward swing of the Crow Club's door when fully open (radians). */
const DOOR_OPEN = THREE.MathUtils.degToRad(96);
/** Hinge line of the Crow Club door (build_canal.py: Blender (-0.575, 80.255, 2.05)). */
const DOOR_HINGE = new THREE.Vector3(-.575, 2.05, -80.255);

export function CityModel() {
  const gltf = useGLTF(CANAL_MODEL);
  const city = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
  const door = useRef<THREE.Object3D | null>(null);
  const glow = useRef<THREE.MeshStandardMaterial | null>(null);
  const inside = useRef<THREE.PointLight>(null);
  // Ready once the lightmaps are on and a few frames have actually been drawn.
  const lit = useRef(false);
  const framesSinceLit = useRef(0);
  const setCanalReady = useArrivalScene((state) => state.setCanalReady);

  useEffect(() => {
    door.current = city.getObjectByName("Club_Door_Hinge") ?? hingeOn(city, "Club_Door", DOOR_HINGE);
    city.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if ((object.material as THREE.Material).name === "Club_Glow") glow.current = object.material as THREE.MeshStandardMaterial;
      // The canal surface is redrawn by <CanalWater /> with live reflections.
      if (object.name.startsWith("Water")) object.visible = false;
      const material = object.material as THREE.MeshStandardMaterial;
      // The fanlight over the Club's door: candle-warm, not white.
      if (material.name === "Club_Fanlight") {
        material.emissive.set("#ffae5c");
        material.emissiveIntensity = 1.15;
      }
      if (material.name === "Window_Glass") {
        material.roughness = .05;
        material.metalness = .1;
      }
      // People on the quays: near-black silhouettes, faces lost under the brims.
      if (/^Person_/.test(object.name) || /^Person_/.test(object.parent?.name ?? "")) {
        const dark = material.clone();
        dark.color.multiplyScalar(material.name === "Figure_Skin" ? .15 : .35);
        dark.envMapIntensity = .06;
        object.material = dark;
      }
      // The portico is lit live; keep its stone in the same key as the baked facade.
      if (material.name === "Club_Stone" && !object.name.startsWith("Block_")) {
        const stone = material.clone();
        stone.color.multiplyScalar(.5);
        object.material = stone;
      }
      // Static architecture: no shadow maps needed, the bake carries them.
      object.castShadow = false;
      object.receiveShadow = false;
      if (object.name.startsWith("Club_Door") || object.parent?.name === "Club_Door") return;
      object.matrixAutoUpdate = false;
      object.updateMatrix();
    });
    setEnvIntensity(city, .35);
    applyLightmaps(city, CANAL_LIGHTMAPS, BAKED)
      .catch((error) => console.error("lightmaps", error))
      .finally(() => { lit.current = true; });
  }, [city]);

  // The door swings in as the camera arrives on the quay; the vestibule
  // behind it brightens so the doorway reads as warm light spilling out.
  useFrame((_, delta) => {
    if (lit.current && framesSinceLit.current < 4) {
      framesSinceLit.current += 1;
      if (framesSinceLit.current === 4) setCanalReady(true);
    }
    const progress = useArrivalScene.getState().progress;
    const open = THREE.MathUtils.smootherstep(progress, DOOR_ARRIVE + .005, DOOR_ENTER - .005);
    if (door.current) door.current.rotation.y = THREE.MathUtils.damp(door.current.rotation.y, open * DOOR_OPEN, 6, delta);
    const light = .25 + .75 * open;
    if (glow.current) glow.current.emissiveIntensity = 1.6 + 3.4 * light;
    if (inside.current) inside.current.intensity = 14 * light;
  });

  return <>
    <primitive object={city} />
    <pointLight ref={inside} position={[0, 4.3, -81.6]} color="#ffb06a" intensity={4} distance={7} decay={2} />
  </>;
}

useGLTF.preload(CANAL_MODEL);
