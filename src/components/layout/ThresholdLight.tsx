"use client";

import { useArrivalScene } from "@/store/useArrivalScene";

const smooth = (edge0: number, edge1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * The doorway handoff. As the camera pushes into the Crow Club's lit vestibule
 * the frame washes to warm light; the canal is swapped for the room under it,
 * and the light ebbs as the room's door swings open. One continuous move, no
 * page sliding past.
 */
export function ThresholdLight() {
  const progress = useArrivalScene((state) => state.progress);
  const handoff = useArrivalScene((state) => state.handoff);
  const rise = smooth(.9, .985, progress);
  const ebb = 1 - smooth(.1, .7, handoff);
  const opacity = Math.min(rise, ebb);
  if (opacity <= .001) return null;
  return <div className="threshold-light" aria-hidden="true" style={{ opacity }} />;
}
