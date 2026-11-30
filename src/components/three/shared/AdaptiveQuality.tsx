"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { useCardScene, type Quality } from "@/store/useCardScene";

const lower: Record<Quality, Quality> = { high: "medium", medium: "low", low: "low" };

/**
 * Steps rendering quality down when the device can't hold ~28 fps (measured,
 * not guessed from the GPU name). Starts at High on desktop, Low on phones.
 */
export function AdaptiveQuality() {
  const setQuality = useCardScene((state) => state.setQuality);
  return <PerformanceMonitor
    bounds={() => [28, 58]}
    flipflops={2}
    onDecline={() => setQuality(lower[useCardScene.getState().quality])}
  />;
}
