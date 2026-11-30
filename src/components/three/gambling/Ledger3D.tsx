"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { experience } from "@/data/dossier";
import { LEDGER_3D } from "@/data/story";
import { KIT_CLEAR_X } from "./ToolKit3D";
import { useFontsReady } from "./cardTexture";
import { contentsPage, coverTexture, crowEmblem, jobPage, schoolPage } from "./dossierTextures";

// A folio ledger: each page 30 x 40 cm; the spine runs along z. Felt (planks) at y = .78.
const PW = .3, PD = .4, TOP = .7805;
/** Where the open book's spine rests (three.js coords), between the two players. */
const REST = new THREE.Vector3(.05, TOP, -.2);
const FROM_X = KIT_CLEAR_X; // pushed over from the hero's end, past his open tool roll (the book's spine leads)
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

const pageGeometry = new THREE.PlaneGeometry(PW, PD);
/** Plane lying face up with its spine edge on the pivot (x = 0 -> +x). */
function face(texture: THREE.Texture, up: boolean, roughness = .9, lift = .0004) {
  const mesh = new THREE.Mesh(pageGeometry, new THREE.MeshStandardMaterial({ map: texture, roughness }));
  mesh.rotation.x = up ? -Math.PI / 2 : Math.PI / 2;
  mesh.position.set(PW / 2, up ? lift : -lift, 0);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  if (!up) {
    // Seen after the leaf has turned over the spine: rotate the art 180 degrees.
    texture.center.set(.5, .5);
    texture.rotation = Math.PI;
  }
  return mesh;
}

/**
 * The ledger of past jobs (src/data/dossier.ts), as a real book on the table.
 * Scroll drives it: the hero pushes it over from his end, the leather cover opens
 * on the index pasted inside, then one page turns over the spine per house;
 * the last turn reveals the schooling folio.
 */
/** Laid out on the tavern table (/table): where it lies, and how many leaves are turned. */
export type LedgerOnTable = { x: number; z: number; turn: number; page: number };

export function Ledger3D({ table }: { table?: LedgerOnTable } = {}) {
  const fontsReady = useFontsReady();
  const [crow, setCrow] = useState<HTMLImageElement | null>(null);
  useEffect(() => { crowEmblem().then(setCrow).catch(() => undefined); }, []);

  const book = useMemo(() => {
    void fontsReady;
    const group = new THREE.Group();
    // Cover: leather outside, the index pasted on the inside.
    const cover = new THREE.Group();
    cover.add(face(coverTexture(crow), true, .55, .0024), face(contentsPage(0), false, .9, .0024));
    const board = new THREE.Mesh(new THREE.BoxGeometry(PW + .012, .004, PD + .014), new THREE.MeshStandardMaterial({ color: "#2a170d", roughness: .55 }));
    board.position.x = PW / 2;
    board.castShadow = true;
    cover.add(board);
    group.add(cover);
    // Leaves: one per house, then the schooling folio. Each back carries the
    // index forward with the next house marked, so the left page stays the index.
    const count = experience.length + 1;
    const leaves = Array.from({ length: count }, (_, k) => {
      const leaf = new THREE.Group();
      leaf.add(face(k < experience.length ? jobPage(k) : schoolPage(), true), face(contentsPage(Math.min(k + 1, count - 1)), false));
      group.add(leaf);
      return leaf;
    });
    // The page block and the back board under the right-hand pages.
    const block = new THREE.Mesh(new THREE.BoxGeometry(PW - .004, .012, PD - .006), new THREE.MeshStandardMaterial({ color: "#e4d3ad", roughness: .95 }));
    block.position.set(PW / 2, .006, 0);
    block.receiveShadow = true;
    const back = board.clone();
    back.position.set(PW / 2, -.001, 0);
    group.add(block, back);
    return { group, cover, leaves };
  }, [fontsReady, crow]);

  const root = useRef<THREE.Group>(null);
  const live = useRef<typeof book | null>(null);
  // On the table, each leaf eases toward turned or not (0..1).
  const flips = useRef<number[]>([]);
  useEffect(() => {
    const holder = root.current;
    if (!holder) return;
    const built = book;
    live.current = built;
    holder.add(built.group);
    return () => {
      live.current = null;
      holder.remove(built.group);
      built.group.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const m = o.material as THREE.MeshStandardMaterial;
          m.map?.dispose();
          m.dispose();
        }
      });
    };
  }, [book]);

  useFrame((_, delta) => {
    const holder = root.current;
    const book = live.current;
    if (!holder || !book) return;
    if (table) {
      // Open on the table; leaves turn as the reader asks (table.page).
      holder.visible = true;
      holder.position.set(table.x, REST.y, table.z);
      holder.rotation.y = table.turn;
      book.cover.position.y = .002;
      book.cover.rotation.z = Math.PI;
      const count = book.leaves.length;
      book.leaves.forEach((leaf, k) => {
        const flip = flips.current[k] = THREE.MathUtils.damp(flips.current[k] ?? 0, k < table.page ? 1 : 0, 5, delta);
        const rise = Math.sin(flip * Math.PI) * .02; // a leaf arcs up as it turns
        leaf.position.y = (flip < .5 ? .0125 + (count - k) * .0004 : .0054 + k * .0004) + rise;
        leaf.rotation.z = flip * Math.PI;
        leaf.visible = true;
      });
      return;
    }
    const p = useCardScene.getState().progress;
    const [a0, a1] = LEDGER_3D.arrive;
    holder.visible = p >= a0 - .002;
    if (!holder.visible) return;
    const slide = ease((p - a0) / (a1 - a0));
    holder.position.set(THREE.MathUtils.lerp(FROM_X, REST.x, slide), REST.y + Math.sin(slide * Math.PI) * .01, REST.z);
    holder.rotation.y = (1 - slide) * -.35;

    const open = ease((p - LEDGER_3D.open[0]) / (LEDGER_3D.open[1] - LEDGER_3D.open[0]));
    const count = book.leaves.length;
    // Closed cover sits above every leaf; open, it lies under the turned leaves on the left.
    book.cover.position.y = open < .5 ? .0135 + count * .0004 : .002;
    book.cover.rotation.z = open * Math.PI;

    const [p0, p1] = LEDGER_3D.pages;
    const share = (p1 - p0) / experience.length;
    book.leaves.forEach((leaf, k) => {
      let at = -1;
      if (k < experience.length - 1) at = p0 + share * (k + 1);
      else if (k === experience.length - 1) at = LEDGER_3D.school;
      const flip = at < 0 ? 0 : ease((p - at) / LEDGER_3D.turn + .5);
      // Unturned leaves stack on the right (lower index on top); turned ones on
      // the left (later turns on top), all above the open cover, whose pasted
      // index lies at .0044 (it used to cover the first two turns' indexes).
      // Swap stacks when the leaf is upright.
      leaf.position.y = flip < .5 ? .0125 + (count - k) * .0004 : .0054 + k * .0004;
      leaf.rotation.z = flip * Math.PI;
      leaf.visible = open > .02 || k === 0; // hidden under the closed cover anyway
    });
  });

  return <group ref={root} />;
}
