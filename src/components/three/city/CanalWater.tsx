"use client";

import { MeshReflectorMaterial, useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef, type ComponentRef } from "react";
import * as THREE from "three";
import type { Quality } from "@/store/useCardScene";

/**
 * Blue-black canal water: a planar reflection of the lit facades, broken up by a
 * slowly drifting ripple normal map so lamp reflections smear into streaks.
 */
export function CanalWater({ quality }: { quality: Quality }) {
  const normal = useTexture("/textures/water_normal.png", (texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(18, 44);
    texture.colorSpace = THREE.NoColorSpace;
  });
  const drift = useRef(normal);
  const surface = useRef<ComponentRef<typeof MeshReflectorMaterial>>(null);
  useFrame(({ scene }, delta) => {
    drift.current.offset.x += delta * .004;
    drift.current.offset.y += delta * .011;
    // Inheriting scene.environment makes three.js use the scene's intensity
    // and ignore envMapIntensity: the grey night sky then washed the whole
    // canal pale at grazing angles. Holding the map on the material itself
    // lets the water keep only a faint sheen and stay blue-black.
    const material = surface.current;
    if (material && scene.environment && material.envMap !== scene.environment) {
      material.envMap = scene.environment;
      material.needsUpdate = true;
    }
  });
  // Measured on an Intel UHD iGPU: the reflection pass is the second-largest
  // cost after post-processing, so medium/low trade resolution for frame rate.
  const resolution = quality === "high" ? 1024 : quality === "medium" ? 384 : 256;
  return <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
    <planeGeometry args={[90, 220]} />
    <MeshReflectorMaterial
      ref={surface}
      resolution={resolution}
      mirror={.25}
      blur={[90, 30]}
      mixBlur={.9}
      mixStrength={3.8}
      mixContrast={1.25}
      depthScale={0}
      distortion={.22}
      distortionMap={normal}
      normalMap={normal}
      normalScale={new THREE.Vector2(.18, .18)}
      color="#1d3a5c"
      roughness={.18}
      metalness={0}
      envMapIntensity={.08}
    />
  </mesh>;
}
