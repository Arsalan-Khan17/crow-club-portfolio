"use client";

import { useEffect, useMemo } from "react";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { family, finish, useFontsReady } from "./cardTexture";
import { burnEdges, fibres, foxing, seeded } from "./agedPaper";
import { canvas } from "./dossierTextures";

/** Versioned: models are cached a day in the browser (next.config.ts); bump on each rebuild. */
export const CANE_MODEL = "/models/cane.glb?v=1";

/**
 * The cane (tools/blender/build_cane.py): its foot at the model's origin, the
 * shaft up +y, the crow's head on top (its centre HEAD_Y up) looking along -z.
 */
const HEAD_Y = .899;
const SHAFT_R = .0111, HEAD_R = .0195; // the shaft's radius at the foot; the head's half-width, lying on its side

/**
 * In the story it lies on the table at the hero's end, along its near edge on
 * his left (three.js: he sits at x -1.62 facing +x; the camera on him looks
 * from the Merchant's end, over this edge), its foot by his hand and the crow's
 * head down the table: clear of the tool roll
 * (z within .43, even laid aside) and the ledger; the pocket watch moved off
 * this edge for it (RoomModel).
 */
const STORY_HEAD = new THREE.Vector3(-.29, .7802, -.5);

/** The tag's lines (the site has no on-screen captions on the table: this is the cane's). */
export const CANE_TAG = { title: "The cane", lines: ["Ebony, and a crow's head in silver.", "After Kaz Brekker's, of Six of Crows."] };
const TAG_W = .124, TAG_H = .062, TAG_TURN = .12;

/** A pawnbroker's tag: card, a punched and ringed hole, the lines in a quick hand. */
function tagTexture() {
  const w = 880, h = 440;
  const [element, c] = canvas(w, h);
  c.fillStyle = "#d8c49a";
  c.fillRect(0, 0, w, h);
  fibres(c, w, h, 5, 500, [90, 60, 25], .1);
  foxing(c, w, h, 9, 10, [120, 74, 30]);
  // Its corners clipped, as tags are; the hole at the left, ringed.
  c.globalCompositeOperation = "destination-out";
  for (const [x, y] of [[0, 0], [0, h]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 80, y); c.lineTo(x, y === 0 ? 80 : h - 80); c.closePath(); c.fill(); }
  c.beginPath(); c.arc(62, h / 2, 17, 0, Math.PI * 2); c.fill();
  c.globalCompositeOperation = "source-over";
  c.strokeStyle = "rgba(120, 95, 55, .9)";
  c.lineWidth = 9;
  c.beginPath(); c.arc(62, h / 2, 26, 0, Math.PI * 2); c.stroke();
  burnEdges(c, w, h, 31, [95, 62, 25], 40, .5);
  const r = seeded(77);
  c.fillStyle = "#2b1a0b";
  c.font = `76px ${family("--font-display")}`;
  c.fillText(CANE_TAG.title, 130, 120);
  c.font = `52px ${family("--font-hand")}`;
  CANE_TAG.lines.forEach((line, i) => {
    let size = 52;
    while (c.measureText(line).width > w - 170 && size > 30) { size -= 2; c.font = `${size}px ${family("--font-hand")}`; }
    c.fillText(line, 132 + (r() - .5) * 8, 230 + i * 92);
  });
  return finish(element);
}

/** A string from the tag's hole to the shaft, slack on the felt (in the lying cane's frame). */
function stringGeometry(from: THREE.Vector3, to: THREE.Vector3) {
  const mid = from.clone().lerp(to, .5).add(new THREE.Vector3(-.006, -.002, .008));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to]), 24, .0005, 5, false);
}

/**
 * On the tavern table (/table): the middle of the head and its tag (what the camera frames when
 * it is picked up), and which way the cane runs (turn, radians). The head lies HEAD_AT from there.
 */
const HEAD_AT = new THREE.Vector3(.058, 0, -.005);
export type CaneOnTable = { x: number; z: number; turn: number };

export function Cane3D({ table }: { table?: CaneOnTable } = {}) {
  const gltf = useGLTF(CANE_MODEL);
  const cane = useMemo(() => {
    const copy = gltf.scene.clone(true);
    copy.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.receiveShadow = true;
      // The room's image light is dim: let the silver catch more of it, or it reads as pewter.
      const material = node.material as THREE.MeshStandardMaterial;
      // And cool it a shade: under the room's warm lamps, plain silver reads as brass.
      if (material.metalness > .5) { material.envMapIntensity = 2.2; material.color.set("#d9e1ee"); }
    });
    return copy;
  }, [gltf.scene]);
  useEffect(() => () => { document.body.style.cursor = ""; }, []);
  const fontsReady = useFontsReady();
  const onTable = !!table;
  const tag = useMemo(() => { void fontsReady; return onTable ? tagTexture() : null; }, [fontsReady, onTable]);
  useEffect(() => () => tag?.dispose(), [tag]);
  // The tag lies by the head on the near side; its string runs from the hole back to the shaft,
  // away from the writing (forward, it crossed the title).
  const TAG_AT = useMemo(() => new THREE.Vector3(-.075, .0004, .036), []);
  // The hole (62 px in from the tag's left edge of 880, halfway down), turned with the tag (.12 rad).
  const hole = useMemo(() => {
    const x = -TAG_W / 2 + TAG_W * 62 / 880;
    return new THREE.Vector3(TAG_AT.x + x * Math.cos(TAG_TURN), .0012, TAG_AT.z - x * Math.sin(TAG_TURN));
  }, [TAG_AT]);
  const string = useMemo(() => stringGeometry(hole, new THREE.Vector3(TAG_AT.x - TAG_W / 2 - .03, SHAFT_R + .002, .006)), [TAG_AT, hole]);
  useEffect(() => () => string.dispose(), [string]);

  // Lying on the planks, the head at the origin on its side (eye up), the shaft running back along
  // local -x to the foot, tipped a hair so both the head and the ferrule touch the felt.
  const tip = (HEAD_R - SHAFT_R) / HEAD_Y;
  const lying = <group position={[-HEAD_Y, SHAFT_R, 0]} rotation-z={-Math.PI / 2 + tip}>
    <primitive object={cane} />
  </group>;

  if (table) {
    return <group position={[table.x, .7802, table.z]} rotation-y={table.turn}><group position={HEAD_AT}>
      {lying}
      {tag && <mesh position={TAG_AT} rotation={[-Math.PI / 2, 0, TAG_TURN]} receiveShadow>
        <planeGeometry args={[TAG_W, TAG_H]} />
        <meshStandardMaterial map={tag} transparent alphaTest={.5} roughness={.9} />
      </mesh>}
      <mesh geometry={string} castShadow>
        <meshStandardMaterial color="#6d5a3f" roughness={.95} />
      </mesh>
    </group></group>;
  }
  // The story: the foot by the hero's hand, the shaft running down the table to the head, the beak off the edge.
  return <group position={STORY_HEAD}>{lying}</group>;
}

useGLTF.preload(CANE_MODEL);
