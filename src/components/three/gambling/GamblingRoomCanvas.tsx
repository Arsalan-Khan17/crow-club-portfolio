"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";
import { Environment, Loader } from "@react-three/drei";
import { RoomModel } from "./RoomModel";
import { Actors } from "./Actors";
import { Ledger3D } from "./Ledger3D";
import { Blueprint3D } from "./Blueprint3D";
import { Strongbox3D } from "./Strongbox3D";
import { VisitingCard3D } from "./VisitingCard3D";
import { DossierEnvelope3D } from "./DossierEnvelope3D";
import { ToolKit3D } from "./ToolKit3D";
import { Cane3D } from "./Cane3D";
import { Job3D } from "./Job3D";
import { WindowRain } from "./WindowRain";
import { Money3D } from "./Money3D";
import { WindowCrow } from "./WindowCrow";
import { TableCandle } from "./TableCandle";
import { CameraRig } from "./CameraRig";
import { Atmosphere, LAMP_Y } from "./Atmosphere";
import { PostFX } from "../shared/PostFX";
import { tuneRenderer } from "../shared/renderer";
import { SceneBoundary } from "../shared/SceneBoundary";
import { AdaptiveQuality } from "../shared/AdaptiveQuality";
import { Warmup } from "../shared/Warmup";
import { useSettled } from "@/hooks/useSettled";
import { Precompile } from "../shared/Precompile";
import { useCardScene } from "@/store/useCardScene";
import { EPILOGUE } from "@/data/story";
import { lampMatrix } from "./lampSwing";
import { registerRenderer, useDebugFlags } from "@/store/useDebugFlags";

/**
 * Real-time lights mirror the baked ones so the unbaked table, furniture,
 * cards and chips sit in the same light as the light-mapped walls.
 */
export function RoomLights({ shadows, minimal }: { shadows: boolean; minimal: boolean }) {
  // In the epilogue the card-table lamp is turned down as the camera leaves.
  const key = useRef<THREE.SpotLight>(null);
  const fill = useRef<THREE.PointLight>(null);
  // Candles and lanterns flicker: two incommensurate sines plus a fast wobble.
  const flames = useRef<(THREE.PointLight | null)[]>([]);
  const swing = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    flames.current.forEach((light, index) => {
      if (!light) return;
      const base = light.userData.base as number;
      const flicker = 1 + .09 * Math.sin(t * 7.3 + index * 1.7) + .06 * Math.sin(t * 13.1 + index * 4.1) + .04 * Math.sin(t * 23.7 + index);
      light.intensity = base * flicker;
    });
    const [d0, d1] = EPILOGUE.crane;
    const progress = useCardScene.getState().progress;
    // The lamp burns a little lower through the evening, then is turned down as the camera leaves.
    const dim = (1 - .1 * THREE.MathUtils.smoothstep(progress, 0, d0)) * (1 - .6 * THREE.MathUtils.smoothstep(progress, d0, d1));
    if (key.current) key.current.intensity = 5.4 * dim;
    if (fill.current) fill.current.intensity = .25 * dim;
    // The lights hang in the lamp: they swing with it (lampSwing), the key's pool rocking on the felt.
    lampMatrix(swing);
    if (key.current) {
      key.current.position.set(0, LAMP_Y, 0).applyMatrix4(swing);
      key.current.target.position.set(0, .78, 0).applyMatrix4(swing);
      key.current.target.updateMatrixWorld();
    }
    if (fill.current) fill.current.position.set(0, LAMP_Y - .05, 0).applyMatrix4(swing);
  });
  return <>
    {/* The caged card-table lamp: the key light and the only shadow caster. */}
    <spotLight
      ref={key}
      position={[0, LAMP_Y, 0]} target-position={[0, .78, 0]} angle={1.0} penumbra={.75}
      intensity={5.4} distance={6} decay={2} color="#ffb070" castShadow={shadows}
      shadow-mapSize={[2048, 2048]} shadow-bias={-.00012} shadow-normalBias={.01} shadow-radius={4}
    />
    <pointLight ref={fill} position={[0, LAMP_Y - .05, 0]} intensity={.25} distance={2.2} decay={2} color="#ffb070" />
    {/* Secondary lights are already in the shell's bake; on the low tier the
        props near them go without, saving per-pixel light evaluation. */}
    {!minimal && <>
    {/* Candelabra on the console and the candle on the cabinet. */}
    <pointLight ref={(light) => { flames.current[0] = light; }} userData={{ base: 1.2 }} position={[-4.2, 1.75, -1.7]} intensity={1.2} distance={3} decay={2} color="#ff9a4a" />
    <pointLight ref={(light) => { flames.current[1] = light; }} userData={{ base: .6 }} position={[4.05, 2.62, -2.0]} intensity={.6} distance={2} decay={2} color="#ff9a4a" />
    {/* The three wall lanterns: they rim the figures standing near them. */}
    <pointLight ref={(light) => { flames.current[2] = light; }} userData={{ base: .8 }} position={[-2.5, 2.29, -3.84]} intensity={.8} distance={2.4} decay={2} color="#ff9a4a" />
    <pointLight ref={(light) => { flames.current[3] = light; }} userData={{ base: .8 }} position={[.18, 2.37, -3.84]} intensity={.8} distance={2.4} decay={2} color="#ff9a4a" />
    <pointLight ref={(light) => { flames.current[4] = light; }} userData={{ base: .8 }} position={[4.34, 2.29, -.72]} intensity={.8} distance={1.8} decay={2} color="#ff9a4a" />
    {/* The hall: a warm pool over each of the other tables and along the bar,
        enough to pick the crowd's coats out of the dark. */}
    {[[8.6, 1.4], [9.6, 6.6], [3.4, 7.1], [-1.5, 6.9]].map(([x, z]) => <pointLight key={`${x}${z}`} position={[x, 1.55, z]} intensity={3.4} distance={3.8} decay={2} color="#ffa860" />)}
    <pointLight position={[12.4, 2.3, 2.5]} intensity={3} distance={5} decay={2} color="#ff9a4a" />
    {/* Moonlight through the window. */}
    <spotLight position={[1.9, 4.1, -5.2]} target-position={[1.4, 0, -1.8]} angle={.5} penumbra={.9} intensity={11} distance={12} decay={2} color="#8fa8e0" />
    </>}
  </>;
}

export function GamblingRoomCanvas({ active }: { active: boolean }) {
  const quality = useCardScene((state) => state.quality);
  const flags = useDebugFlags();
  // Starts at High (Low on phones) and steps down automatically; see AdaptiveQuality.
  const tier = quality;
  const settled = useSettled(active, 3500);
  // The room is fill-rate bound (lightmapped shell + PBR props + AO): medium stays near 1x.
  const dpr: [number, number] = tier === "high" ? [1, 1.75] : tier === "medium" ? [1, 1.1] : [.8, 1];
  return <div className="room-canvas" aria-hidden="true">
    <Canvas onCreated={({ gl }) => { tuneRenderer(gl); registerRenderer("room", gl); }} frameloop={active ? "always" : "demand"} flat dpr={dpr} shadows={tier !== "low"} camera={{ position: [8.0, 1.66, 10.95], fov: 52, near: .02, far: 40 }} gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}>
      <color attach="background" args={["#030303"]} />
      <SceneBoundary label="room"><Suspense fallback={null}>
        <Environment files="/hdri/warm_bar_256.hdr" environmentIntensity={.07} environmentRotation={[0, 2.2, 0]} />
        <RoomLights shadows={tier !== "low"} minimal={tier === "low"} />
        <RoomModel />
        <Actors />
        <Ledger3D />
        <Blueprint3D />
        <Strongbox3D />
        <VisitingCard3D />
        <DossierEnvelope3D />
        <Precompile />
        {!active && <Warmup />}
        <ToolKit3D />
        <Cane3D />
        <Job3D />
        <WindowRain />
        <Money3D />
        <WindowCrow />
        <TableCandle light={tier !== "low"} />
        {tier !== "low" && <Atmosphere />}
        {flags.post && <PostFX quality={tier} aoRadius={.45} bloom={.7} />}
      </Suspense></SceneBoundary>
      <CameraRig />
      {/* Quality only adapts once the room has settled: its first frames are
          always slow and must not knock it down a tier mid-transition. */}
      {settled && flags.adaptive && <AdaptiveQuality />}
    </Canvas>
    <Loader dataInterpolation={(progress) => `Preparing the room · ${progress.toFixed(0)}%`} />
  </div>;
}
