"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";
import { useCardScene } from "@/store/useCardScene";
import { BLUEPRINTS } from "@/data/story";
import { KIT_CLEAR_X } from "./ToolKit3D";
import { useFontsReady } from "./cardTexture";
import { panels } from "@/data/plans";
import { ROUTES, SHEET_H, SHEET_W, TURN_NOTES, blueprintTexture, ringTexture, routeTexture } from "./blueprintTexture";
import { SHEETS } from "@/data/plans";

// Each sheet: 96 cm by 50 cm, over the front of the planks (y = .78), clear of
// the ledger behind it and the chips to the right; the dealt cards lie under
// the first, and each later sheet lies over the one before (LAYER apart).
export const BW = .96, BH = BW * SHEET_H / SHEET_W;
const TOP = .7838, LAYER = .0016, X0 = -.53, ZC = .29;
const FROM_X = KIT_CLEAR_X + .02; // the roll comes from the hero's end, past his open tool roll
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };

/** Canvas px on the sheet to table coordinates (the sheet's top edge is the far side). */
export function sheetPoint(px: number, py: number) {
  return new THREE.Vector3(X0 + px / SHEET_W * BW, TOP, ZC - BH / 2 + py / SHEET_H * BH);
}

/**
 * A route as a flat ribbon of wax pencil on the sheet (strokes in sheet px,
 * resampled every few px with a hand's wobble), its quads in drawing order
 * so a draw range draws it in. Returns the geometry and its index count.
 */
function routeGeometry(strokes: [number, number][][], y: number) {
  const WIDTH = 9, STEP = 5, U = 1 / 160;
  const positions: number[] = [], uvs: number[] = [], index: number[] = [];
  let travelled = 0, seed = 0;
  for (const stroke of strokes) {
    const points: [number, number][] = [];
    for (let k = 1; k < stroke.length; k += 1) {
      const [ax, ay] = stroke[k - 1], [bx, by] = stroke[k];
      const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / STEP));
      for (let j = k === 1 ? 0 : 1; j <= steps; j += 1) points.push([ax + (bx - ax) * j / steps, ay + (by - ay) * j / steps]);
    }
    const first = positions.length / 3;
    points.forEach(([x, py], i) => {
      const [nx, ny] = points[Math.min(i + 1, points.length - 1)], [px, qy] = points[Math.max(i - 1, 0)];
      const dx = nx - px, dy = ny - qy, length = Math.hypot(dx, dy) || 1;
      // Pressure: thin at the ends of a stroke, a slow wobble across it.
      seed += 1;
      const ends = Math.min(1, i / 4, (points.length - 1 - i) / 4) * .55 + .45;
      const half = WIDTH / 2 * ends * (1 + .12 * Math.sin(seed * .7));
      const drift = 1.4 * Math.sin(seed * .23) + .8 * Math.sin(seed * .61);
      const ox = -dy / length, oy = dx / length;
      if (i > 0) travelled += Math.hypot(x - points[i - 1][0], py - points[i - 1][1]);
      for (const side of [-1, 1]) {
        const at = sheetPoint(x + ox * (drift + side * half), py + oy * (drift + side * half));
        positions.push(at.x, y, at.z);
        uvs.push(travelled * U, side < 0 ? 0 : 1);
      }
      if (i > 0) {
        const a = first + (i - 1) * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return { geometry, count: index.length };
}

/** Which plan (if any) a point on a sheet is over. */
function panelAt(sheet: ReturnType<typeof panels>, uv: THREE.Vector2 | undefined) {
  if (!uv) return null;
  const x = uv.x * SHEET_W, y = (1 - uv.y) * SHEET_H;
  return sheet.find((panel) => x >= panel.x && x <= panel.x + panel.w && y >= panel.y && y <= panel.y + panel.h) ?? null;
}

/** Which way (if any) a point on a sheet turns the set: over its "sheet n" notes. */
function turnAt(sheetIndex: number, uv: THREE.Vector2 | undefined) {
  if (!uv) return 0;
  const x = uv.x * SHEET_W, y = (1 - uv.y) * SHEET_H;
  const over = ([x0, y0, x1, y1]: readonly number[]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
  if (over(TURN_NOTES.prev) && sheetIndex > 0) return -1;
  if (over(TURN_NOTES.next) && sheetIndex < BLUEPRINTS.length - 1) return 1;
  return 0;
}

/**
 * The blueprints of past jobs (story BLUEPRINTS): the hero rolls each sheet
 * over and unrolls it across the table, then rings each plan in red wax
 * pencil as he talks it through. Each plan is a link to its live site.
 */
/**
 * Laid out on the tavern table (/table): each sheet already unrolled, centred
 * at (x, z), turned and scaled down to fit; its plans link only while that
 * sheet is the one being read (live), so a click elsewhere picks it up.
 */
export type SheetOnTable = { x: number; z: number; turn: number; scale: number; live: boolean };

/** onTurn (the table): a click on a sheet's "sheet n" note, to read that sheet. */
export function Blueprint3D({ table, only, onTurn }: { table?: SheetOnTable[]; only?: number; onTurn?: (sheet: number) => void } = {}) {
  return <>{BLUEPRINTS.map((_, index) => {
    if (only !== undefined && index !== only) return null;
    const sheet = <BlueprintSheet key={index} index={index} table={table?.[index]} onTurn={onTurn} />;
    const place = table?.[index];
    if (!place) return sheet;
    // Move the sheet's centre (X0 + BW / 2, ZC) to the table spot; flat, so y is not scaled.
    return <group key={index} position={[place.x, 0, place.z]} rotation-y={place.turn} scale={[place.scale, 1, place.scale]}>
      <group position={[-(X0 + BW / 2), 0, -ZC]}>{sheet}</group>
    </group>;
  })}</>;
}

function BlueprintSheet({ index: sheetIndex, table, onTurn }: { index: number; table?: SheetOnTable; onTurn?: (sheet: number) => void }) {
  const fontsReady = useFontsReady();
  const timing = BLUEPRINTS[sheetIndex];
  const top = TOP + sheetIndex * LAYER;
  const plans = useMemo(() => panels(sheetIndex), [sheetIndex]);
  const sheet = useMemo(() => { void fontsReady; return blueprintTexture(sheetIndex); }, [fontsReady, sheetIndex]);
  const ring = useMemo(() => ringTexture(), []);
  useEffect(() => () => { sheet.dispose(); ring.dispose(); }, [sheet, ring]);
  // The inside sheet: the way in, drawn over it in red as each plan is talked through.
  const inside = SHEETS[sheetIndex].kind === "inside";
  const route = useMemo(() => inside ? { texture: routeTexture(), lines: ROUTES.map((strokes) => routeGeometry(strokes, top + .0009)) } : null, [inside, top]);
  useEffect(() => () => { route?.texture.dispose(); route?.lines.forEach((line) => line.geometry.dispose()); }, [route]);
  const routes = useRef<(THREE.Mesh | null)[]>([]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(BW, BH), []);
  const rollGeometry = useMemo(() => new THREE.CylinderGeometry(1, 1, BH + .006, 28, 1), []);
  const ringGeometry = useMemo(() => new THREE.PlaneGeometry(1, 1), []);
  const paper = useRef<THREE.Mesh>(null);
  const roll = useRef<THREE.Mesh>(null);
  const marks = useRef<(THREE.Mesh | null)[]>([]);
  const unrolled = useRef(false);
  // Ring placement: centred on each plan's panel, a little larger than it.
  const ringPlaces = useMemo(() => plans.map((panel) => ({
    centre: sheetPoint(panel.x + panel.w / 2, panel.y + panel.h / 2),
    size: [panel.w / SHEET_W * BW * 1.06, panel.h / SHEET_H * BH * 1.04] as const,
  })), [plans]);

  useFrame(() => {
    const p = useCardScene.getState().progress;
    const [u0, u1] = timing.unroll;
    const shown = table ? true : p >= u0 - .002;
    const travel = table ? 1 : ease((p - u0) / ((u1 - u0) * .35));
    const spread = table ? 1 : ease((p - u0 - (u1 - u0) * .35) / ((u1 - u0) * .65));
    unrolled.current = spread > .98;
    const sheetMesh = paper.current, rollMesh = roll.current;
    if (sheetMesh) {
      sheetMesh.visible = shown && spread > .002;
      sheetMesh.scale.x = Math.max(spread, .001);
      sheetMesh.position.x = X0 + BW * spread / 2;
      // Reveal the drawing rather than squash it: the texture is cropped to
      // the unrolled length (map and emissive map are the same texture).
      const map = (sheetMesh.material as THREE.MeshStandardMaterial).map;
      if (map) map.repeat.x = Math.max(spread, .001);
    }
    if (rollMesh) {
      // The roll thins as it unwinds and is gone once the sheet lies flat.
      const radius = .011 + (1 - spread) * .013;
      rollMesh.visible = shown && spread < .995;
      rollMesh.scale.set(radius, 1, radius);
      rollMesh.position.set(THREE.MathUtils.lerp(FROM_X, X0, travel) + BW * spread, top + radius, ZC);
    }
    timing.marks.forEach(([m0, m1], index) => {
      const mark = marks.current[index];
      if (!mark) return;
      const fade = Math.min(clamp((p - m0) / .006), clamp((m1 + .004 - p) / .01));
      // The ring stays on the sheet once drawn, as wax pencil would.
      const material = mark.material as THREE.MeshBasicMaterial;
      material.opacity = table ? .7 : p > m1 ? .7 : fade * .95;   // on paper, red wax pencil stays strong
      mark.visible = unrolled.current && (table ? true : p >= m0);
      const grow = .92 + .08 * ease((p - m0) / .01);
      mark.scale.set(ringPlaces[index].size[0] * grow, ringPlaces[index].size[1] * grow, 1);
      // The route through this plan: drawn in over the first part of its line, then left.
      const line = route?.lines[index], mesh = routes.current[index];
      if (!line || !mesh) return;
      const drawn = table ? 1 : clamp((p - m0 - .002) / ((m1 - m0) * .6));
      mesh.visible = unrolled.current && drawn > 0;
      line.geometry.setDrawRange(0, Math.floor(drawn * line.count / 6) * 6);
    });
  });

  const hover = (event: ThreeEvent<PointerEvent>) => {
    if (!unrolled.current || (table && !table.live)) return;
    event.stopPropagation(); // the sheet on top answers, not the ones under it
    document.body.style.cursor = panelAt(plans, event.uv)?.href || (onTurn && turnAt(sheetIndex, event.uv)) ? "pointer" : "";
  };
  const open = (event: ThreeEvent<MouseEvent>) => {
    if (!unrolled.current || (table && !table.live)) return;
    const turn = onTurn ? turnAt(sheetIndex, event.uv) : 0;
    if (turn) { event.stopPropagation(); onTurn!(sheetIndex + turn); return; }
    const panel = panelAt(plans, event.uv);
    if (!panel?.href) return; // the first project's inside plans are drawings, not links
    event.stopPropagation();
    window.open(panel.href, "_blank", "noopener");
  };

  return <group>
    <mesh ref={paper} geometry={geometry} rotation-x={-Math.PI / 2} position={[X0, top, ZC]} receiveShadow visible={false}
      onPointerMove={hover} onPointerLeave={() => { document.body.style.cursor = ""; }} onClick={open}>
      <meshStandardMaterial map={sheet} emissiveMap={sheet} emissive="#ffffff" emissiveIntensity={.16} roughness={.92} />
    </mesh>
    <mesh ref={roll} geometry={rollGeometry} rotation-x={Math.PI / 2} castShadow visible={false}>
      <meshStandardMaterial color="#c9ad7c" roughness={.9} />
    </mesh>
    {ringPlaces.map((place, index) => <mesh key={index} ref={(mesh) => { marks.current[index] = mesh; }} geometry={ringGeometry}
      rotation-x={-Math.PI / 2} position={[place.centre.x, top + .0008, place.centre.z]} visible={false} renderOrder={2}>
      <meshBasicMaterial map={ring} transparent depthWrite={false} toneMapped={false} opacity={0} />
    </mesh>)}
    {route?.lines.map((line, index) => <mesh key={`route${index}`} ref={(mesh) => { routes.current[index] = mesh; }} geometry={line.geometry} visible={false} renderOrder={3}>
      <meshBasicMaterial map={route.texture} transparent opacity={.85} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>)}
  </group>;
}

