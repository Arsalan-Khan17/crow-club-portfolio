"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Prepares an idle (frameloop "demand") canvas as soon as it has loaded,
 * while the visitor is still on the opening notice / title card: textures are
 * uploaded to the GPU one at a time (no single long stall), then a few frames
 * are rendered so shader programs and shadow maps exist before the Club's
 * door opens.
 */
export function Warmup({ delay = 300, frames = 4 }: { delay?: number; frames?: number }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const timers: number[] = [];
    const textures = new Set<THREE.Texture>();
    scene.traverse((object) => {
      const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    let at = delay;
    for (const texture of textures) {
      timers.push(window.setTimeout(() => gl.initTexture(texture), at));
      at += 60;
    }
    for (let i = 0; i < frames; i += 1) timers.push(window.setTimeout(() => invalidate(), at + 200 + i * 300));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [gl, scene, invalidate, delay, frames]);
  return null;
}
