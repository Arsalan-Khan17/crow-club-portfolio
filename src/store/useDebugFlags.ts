import { create } from "zustand";

/**
 * Development-only switches for profiling (scripts/profile-qa.mjs drives them
 * through window.__kd). In production builds nothing is exposed and every
 * flag stays at its default, so the shipped scene is unaffected.
 */
type DebugFlags = { reflect: boolean; halos: boolean; rain: boolean; post: boolean; adaptive: boolean };

/** Dev-only: expose a renderer so profiling can count frames per canvas. */
export function registerRenderer(name: string, gl: { info: { render: { frame: number } } }) {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined") return;
  const registry = ((window as unknown as { __kdRenderers?: Record<string, unknown> }).__kdRenderers ??= {});
  registry[name] = gl;
}

export const useDebugFlags = create<DebugFlags & { set: (flags: Partial<DebugFlags>) => void }>((set) => ({
  reflect: true, halos: true, rain: true, post: true, adaptive: true,
  set: (flags) => set(flags),
}));
