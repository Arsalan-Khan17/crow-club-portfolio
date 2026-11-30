import { preload } from "react-dom";
import { CardSceneExperience } from "@/components/layout/CardSceneExperience";
import { CityArrival } from "@/components/sections/CityArrival";
import { ThresholdLight } from "@/components/layout/ThresholdLight";
import { InspirationNotice } from "@/components/layout/InspirationNotice";
import { SceneIndex } from "@/components/layout/SceneIndex";
import { WebGLFallback } from "@/components/layout/WebGLFallback";
import { CANAL_BAKED, CANAL_LIGHTMAPS, CANAL_MODEL, CANAL_SKY } from "@/data/assets";

export default function Home() {
  // Start the canal's downloads from the HTML's head, alongside the scripts, rather than
  // once three.js has loaded and run. Same request mode and credentials as three's
  // loaders (fetch, same-origin; images with crossOrigin "anonymous"), so they are reused.
  preload(CANAL_MODEL, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "high" });
  preload(CANAL_SKY, { as: "fetch", crossOrigin: "anonymous" });
  for (const name of CANAL_BAKED) preload(`${CANAL_LIGHTMAPS}/low/${name}.webp`, { as: "image", crossOrigin: "anonymous" });
  return <><WebGLFallback /><InspirationNotice /><CityArrival /><ThresholdLight /><CardSceneExperience /><SceneIndex /></>;
}
