import type * as THREE from "three";

/**
 * Production settings for every canvas's renderer. three.js checks each shader program
 * after compiling it by asking the driver for its link status, which waits for the
 * compile to finish on the main thread: about 7 s on the tavern table (CPU profile,
 * unthrottled desktop, 2026-11-26). Production skips the check; development keeps it,
 * so shader errors are still reported where they are fixed.
 */
export function tuneRenderer(gl: THREE.WebGLRenderer) {
  gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
}
