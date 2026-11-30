"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { DOSSIER } from "@/data/story";
import { KIT_CLEAR_X } from "./ToolKit3D";
import { useFontsReady } from "./cardTexture";
import { ENVELOPE_H, ENVELOPE_W, ENVELOPE_SEAL, crowEmblem, envelopeTexture } from "./dossierTextures";
import { WaxSeal3D } from "./WaxSeal3D";
import { download } from "./download";

// A long envelope, 17 cm wide. Planks at y = .78.
const EW = .17, EH = EW * ENVELOPE_H / ENVELOPE_W, TOP = .781;
const FROM = new THREE.Vector3(KIT_CLEAR_X + .1, TOP, .12);  // from the hero's hand, past his open tool roll
const REST = new THREE.Vector3(-.38, TOP, -.17);
/** The seal, at the tip of the flap (texture px to the envelope's frame: across, and toward its foot). */
const SEAL_AT: [number, number, number] = [(ENVELOPE_SEAL.x / ENVELOPE_W - .5) * EW, .0007, (ENVELOPE_SEAL.y / ENVELOPE_H - .5) * EH];  // beside the visiting card, clear of it
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/**
 * The full dossier: a parchment envelope under the Crow Club's wax seal (WaxSeal3D) that
 * the hero slides over after his card. Clicking it downloads the CV (PDF).
 */
/** Laid out on the tavern table (/table): where it lies. */
export type EnvelopeOnTable = { x: number; z: number; turn: number };

export function DossierEnvelope3D({ table }: { table?: EnvelopeOnTable } = {}) {
  const fontsReady = useFontsReady();
  const [crow, setCrow] = useState<HTMLImageElement | null>(null);
  useEffect(() => { crowEmblem().then(setCrow).catch(() => undefined); }, []);
  const texture = useMemo(() => { void fontsReady; return envelopeTexture(); }, [fontsReady]);
  useEffect(() => () => texture.dispose(), [texture]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(EW, EH), []);
  const group = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);
  const lift = useRef(0);

  useFrame((_, delta) => {
    const item = group.current;
    if (!item) return;
    const p = useCardScene.getState().progress;
    const [s0, s1] = DOSSIER.slide;
    item.visible = table ? true : p >= s0 - .002;
    if (!item.visible) return;
    const slide = table ? 1 : ease((p - s0) / (s1 - s0));
    if (table) item.position.set(table.x, TOP, table.z);
    else item.position.lerpVectors(FROM, REST, slide);
    // Carried over the knife and the visiting card, then set down.
    item.position.y += (1 - slide) * .06 + Math.sin(slide * Math.PI) * .025;
    // Lifts a touch under the pointer, as if picked at by a corner.
    lift.current = THREE.MathUtils.damp(lift.current, hovered ? .008 : 0, 10, delta);
    item.position.y += lift.current;
    item.rotation.y = table ? table.turn : THREE.MathUtils.lerp(.5, .14, slide);
  });

  return <group ref={group}>
    <mesh geometry={geometry} rotation-x={-Math.PI / 2} position-y={.0006} castShadow receiveShadow
      onPointerEnter={(event: ThreeEvent<PointerEvent>) => { event.stopPropagation(); setHovered(true); document.body.style.cursor = "pointer"; }}
      onPointerLeave={() => { setHovered(false); document.body.style.cursor = ""; }}
      onClick={(event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); download(); }}>
      <meshStandardMaterial map={texture} roughness={.85} />
    </mesh>
    <WaxSeal3D crow={crow} at={SEAL_AT} />
  </group>;
}
