"use client";

import { useThree } from "@react-three/fiber";
import { useEffect } from "react";

/**
 * Compile every material in the scene up front, off the critical path
 * (KHR_parallel_shader_compile where available), instead of stalling the
 * main thread the first time each object is drawn. Mount inside the scene's
 * <Suspense> so it runs once the models have loaded.
 *
 * `onDone` lets a canvas hold its render loop until the compile is done: a
 * frame drawn before then waits on the driver for every unfinished program
 * (on the tavern table, ~7 s of main thread in a CPU profile). It is also
 * called after a few seconds regardless, so a slow driver never holds the
 * scene back for good.
 */
export function Precompile({ onDone }: { onDone?: () => void } = {}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    let cancelled = false;
    const done = () => { if (!cancelled) { onDone?.(); invalidate(); } };
    const failsafe = window.setTimeout(done, 8000);
    gl.compileAsync(scene, camera).catch(() => {}).finally(() => { window.clearTimeout(failsafe); done(); });
    return () => { cancelled = true; window.clearTimeout(failsafe); };
  }, [gl, scene, camera, invalidate, onDone]);
  return null;
}
