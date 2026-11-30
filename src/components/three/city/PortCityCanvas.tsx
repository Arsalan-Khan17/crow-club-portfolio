"use client";

import { Canvas } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import { Suspense, useCallback, useState } from "react";
import { CityModel } from "./CityModel";
import { CANAL_SKY } from "@/data/assets";
import { tuneRenderer } from "../shared/renderer";
import { CityCameraRig } from "./CityCameraRig";
import { CityAtmosphere } from "./CityAtmosphere";
import { CanalWater } from "./CanalWater";
import { CanalMist } from "./CanalMist";
import { PostFX } from "../shared/PostFX";
import { SceneBoundary } from "../shared/SceneBoundary";
import { AdaptiveQuality } from "../shared/AdaptiveQuality";
import { useSettled } from "@/hooks/useSettled";
import { Precompile } from "../shared/Precompile";
import { useCardScene } from "@/store/useCardScene";
import { registerRenderer, useDebugFlags } from "@/store/useDebugFlags";

export function PortCityCanvas({ active }: { active: boolean }) {
  const quality = useCardScene((state) => state.quality);
  const flags = useDebugFlags();
  // Starts at High (Low on phones) and steps down automatically; see AdaptiveQuality.
  const tier = quality;
  const settled = useSettled(active, 2500);
  const dpr: [number, number] = tier === "high" ? [1, 1.75] : tier === "medium" ? [1, 1.25] : [.8, 1];
  const [compiled, setCompiled] = useState(false);
  const markCompiled = useCallback(() => setCompiled(true), []);
  return <Canvas
    // Held until every shader has compiled in parallel (Precompile), then drawn while on screen.
    frameloop={active && compiled ? "always" : "never"}
    onCreated={({ gl }) => { tuneRenderer(gl); registerRenderer("canal", gl); }}
    flat
    dpr={dpr}
    camera={{ position: [0, 15.5, 96], fov: 42, near: .2, far: 420 }}
    gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
  >
    <fogExp2 attach="fog" args={["#05080b", .0115]} />
    <SceneBoundary label="canal"><Suspense fallback={null}>
      {/* Night sky for the backdrop and specular only; the bake carries the light. */}
      <Environment files={CANAL_SKY} background backgroundIntensity={.075} environmentIntensity={.28} backgroundRotation={[0, 1.2, 0]} environmentRotation={[0, 1.2, 0]} />
      {/* Real-time light for the unbaked props (ships, lamps, cargo). */}
      <directionalLight position={[-30, 60, 40]} intensity={.22} color="#9fb4dd" />
      <pointLight position={[-21, 8.5, 66]} intensity={60} distance={30} decay={2} color="#ffaa66" />
      <pointLight position={[21.5, 8.5, 32]} intensity={60} distance={30} decay={2} color="#ffaa66" />
      <pointLight position={[0, 6.5, -78]} intensity={28} distance={16} decay={2} color="#ffb070" />
      {/* The Club's steps: the gas posts light the portico, balcony and the people at the door. */}
      <pointLight position={[-1.75, 4.9, -78.55]} intensity={4} distance={6} decay={2} color="#ffb070" />
      <pointLight position={[1.75, 4.9, -78.55]} intensity={4} distance={6} decay={2} color="#ffb070" />
      <CityModel />
      <Precompile onDone={markCompiled} />
      {flags.reflect && <CanalWater quality={tier} />}
      <CityAtmosphere quality={tier} halos={flags.halos} rain={flags.rain} />
      {tier === "high" && <CanalMist />}
      {flags.post && <PostFX quality={tier} aoRadius={null} bloom={1.05} />}
    </Suspense></SceneBoundary>
    <CityCameraRig />
    {settled && flags.adaptive && <AdaptiveQuality />}
  </Canvas>;
}
