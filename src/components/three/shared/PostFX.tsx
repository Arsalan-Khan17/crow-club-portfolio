"use client";

import { Bloom, EffectComposer, N8AO, Noise, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { BlendFunction, ToneMappingMode } from "postprocessing";
import type { Quality } from "@/store/useCardScene";

type Props = {
  quality: Quality;
  /**
   * World-space AO radius in metres, or null to skip screen-space AO. Fully
   * light-baked scenes already carry Cycles AO, so SSAO there is mostly cost.
   */
  aoRadius: number | null;
  bloom?: number;
};

/**
 * Shared cinematic stack. Lamps and lit windows are HDR emitters (> 1.0),
 * so bloom thresholds on luminance rather than blooming the whole frame.
 * AgX matches the Blender renders the scenes were lit against.
 */
export function PostFX({ quality, aoRadius, bloom = .85 }: Props) {
  const low = quality === "low";
  return <EffectComposer multisampling={0} enableNormalPass={false}>
    {!low && aoRadius !== null ? <N8AO aoRadius={aoRadius} distanceFalloff={aoRadius * .5} intensity={2.2} quality={quality === "high" ? "high" : "medium"} halfRes={quality !== "high"} /> : <></>}
    {/* Glow is low-frequency by nature: half-res bloom looks the same and was a top cost on iGPUs. */}
    <Bloom mipmapBlur intensity={bloom} luminanceThreshold={.9} luminanceSmoothing={.25} radius={.72} resolutionScale={quality === "high" ? 1 : .5} />
    <ToneMapping mode={ToneMappingMode.AGX} />
    {!low ? <SMAA /> : <></>}
    <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={.16} />
    <Vignette eskil={false} offset={.22} darkness={.72} />
  </EffectComposer>;
}
