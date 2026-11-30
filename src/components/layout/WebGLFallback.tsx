"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * The story needs WebGL. Where the browser has none (old devices, locked-down
 * corporate machines, some privacy modes), send the visitor to the short
 * version instead of leaving them in front of a black page.
 */
export function WebGLFallback() {
  const router = useRouter();
  useEffect(() => {
    let supported = false;
    try {
      const canvas = document.createElement("canvas");
      supported = !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
    } catch {
      supported = false;
    }
    if (!supported) router.replace("/brief");
  }, [router]);
  return null;
}
