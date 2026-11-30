"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { VISITING_CARD } from "@/data/story";
import { KIT_CLEAR_X } from "./ToolKit3D";
import { useFontsReady } from "./cardTexture";
import { CARD_H, CARD_ROWS, CARD_W, cardBack, cardFront, crowEmblem } from "./dossierTextures";
import { download } from "./download";

// A generous visiting card: 16 cm wide. Planks at y = .78.
const CW = .16, CH = CW * CARD_H / CARD_W, TOP = .7812;
const FROM = new THREE.Vector3(KIT_CLEAR_X + .06, TOP, .02);   // from the hero's hand, past his open tool roll
const REST = new THREE.Vector3(-.62, TOP, -.06);  // left on the wood for the Merchant
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** Which contact row (if any) a point on the card face is over. */
function rowAt(uv: THREE.Vector2 | undefined) {
  if (!uv) return null;
  const y = (1 - uv.y) * CARD_H;
  return CARD_ROWS.find((row) => y >= row.top - 6 && y <= row.bottom + 6) ?? null;
}

/**
 * the hero's visiting card: black stock, gold foil, the Crow Club's mark. He
 * slides it across face down, then turns it over; each contact line on the
 * face is a live link (email, LinkedIn, GitHub, and the CV download).
 */
/** Laid out on the tavern table (/table): face up; its lines link only while it is being read (live). */
export type CardOnTable = { x: number; z: number; turn: number; live: boolean };

export function VisitingCard3D({ table }: { table?: CardOnTable } = {}) {
  const fontsReady = useFontsReady();
  const [crow, setCrow] = useState<HTMLImageElement | null>(null);
  useEffect(() => { crowEmblem().then(setCrow).catch(() => undefined); }, []);
  // On the table its back carries a note in his hand (IM Fell, scoped to the tavern page).
  const [hand, setHand] = useState<string | undefined>(undefined);
  const onTable = Boolean(table);
  useEffect(() => {
    if (!onTable) return;
    let alive = true;
    const scope = document.querySelector(".tavern") ?? document.documentElement;
    const fell = getComputedStyle(scope).getPropertyValue("--font-fell").trim();
    if (!fell) return;
    document.fonts.load(`italic 50px ${fell}`).catch(() => undefined).then(() => { if (alive) setHand(fell); });
    return () => { alive = false; };
  }, [onTable]);
  const textures = useMemo(() => { void fontsReady; return { front: cardFront(crow), back: cardBack(crow, hand) }; }, [fontsReady, crow, hand]);
  useEffect(() => () => { textures.front.dispose(); textures.back.dispose(); }, [textures]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(CW, CH), []);
  const card = useRef<THREE.Group>(null);
  const flipper = useRef<THREE.Group>(null);
  const glow = useRef<THREE.PointLight>(null);
  // On the table, while it is being read, a click off its lines turns it over (and back); set down, it lies face up.
  const [over, setOver] = useState(false);
  const live = table?.live ?? false;
  const [wasLive, setWasLive] = useState(live);
  if (live !== wasLive) { setWasLive(live); if (!live) setOver(false); }
  const flipped = useRef(0);

  useFrame((_, delta) => {
    const group = card.current, turn = flipper.current;
    if (!group || !turn) return;
    if (table) {
      group.visible = true;
      // A hair above the dossier envelope (.7816), so the card never ducks under it.
      group.position.set(table.x, TOP + .001, table.z);
      group.rotation.y = table.turn;
      // Turned over by hand: lifted a little at the edge of the turn, over in about half a second.
      flipped.current = THREE.MathUtils.damp(flipped.current, over ? 1 : 0, 7, Math.min(delta, 1 / 30));
      const f = flipped.current;
      turn.position.y = Math.sin(f * Math.PI) * .03;
      turn.rotation.x = f * Math.PI;
      if (glow.current) {
        glow.current.intensity = .3;
        glow.current.position.set(table.x, TOP + .32, table.z + .08);
      }
      return;
    }
    const p = useCardScene.getState().progress;
    const [s0, s1] = VISITING_CARD.slide;
    group.visible = p >= s0 - .002;
    if (!group.visible) return;
    const slide = ease((p - s0) / (s1 - s0));
    group.position.lerpVectors(FROM, REST, slide);
    // Carried in from his hand and set down: it rides above what lies at the hero's end
    // and knife (they sit where it starts) and lands flat on the planks.
    group.position.y += (1 - slide) * .05 + Math.sin(slide * Math.PI) * .02;
    group.rotation.y = THREE.MathUtils.lerp(.6, -.12, slide);
    const flip = ease((p - VISITING_CARD.flip[0]) / (VISITING_CARD.flip[1] - VISITING_CARD.flip[0]));
    turn.position.y = Math.sin(flip * Math.PI) * .035;
    turn.rotation.x = (1 - flip) * Math.PI; // face down until turned
    if (glow.current) glow.current.intensity = flip * .3;
  });

  const hover = (event: ThreeEvent<PointerEvent>) => {
    if (table && !table.live) return;
    document.body.style.cursor = rowAt(event.uv) ? "pointer" : "";
  };
  const open = (event: ThreeEvent<MouseEvent>) => {
    if (table && !table.live) return;
    const row = rowAt(event.uv);
    if (!row) {
      // On the table: anywhere off its lines turns it over.
      if (table) { event.stopPropagation(); setOver(true); }
      return;
    }
    event.stopPropagation();
    if (row.label === "Dossier") download(row.href);
    else if (row.href.startsWith("mailto:")) window.location.href = row.href;
    else window.open(row.href, "_blank", "noopener");
  };

  return <><group ref={card}>
    <group ref={flipper}>
      <mesh geometry={geometry} rotation-x={-Math.PI / 2} position-y={.0003} castShadow receiveShadow
        onPointerMove={hover} onPointerLeave={() => { document.body.style.cursor = ""; }} onClick={open}>
        <meshStandardMaterial map={textures.front} roughness={.62} metalness={0} />
      </mesh>
      <mesh geometry={geometry} rotation-x={Math.PI / 2} position-y={-.0003} castShadow
        onClick={(event: ThreeEvent<MouseEvent>) => { if (!table?.live || !over) return; event.stopPropagation(); setOver(false); }}
        onPointerMove={() => { if (table?.live && over) document.body.style.cursor = "pointer"; }}>
        <meshStandardMaterial map={textures.back} roughness={.5} metalness={.15} />
      </mesh>
    </group>
  </group>
  {/* A warm pool where the card comes to rest, so its gold reads against the black. */}
  <pointLight ref={glow} position={[REST.x, REST.y + .32, REST.z + .08]} color="#ffcf8a" intensity={0} distance={.9} decay={2} />
  </>;
}
