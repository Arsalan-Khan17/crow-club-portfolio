"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { skillCards } from "@/data/skills";
import toolroll from "@/data/toolroll.json";
import { family, finish, useFontsReady } from "../three/gambling/cardTexture";
import { canvas } from "../three/gambling/dossierTextures";
import { burnEdges, foxing, seeded } from "../three/gambling/agedPaper";
import { ROLL, THINGS, type Thing } from "./tableLayout";

const FELT = .7802;
/**
 * The roll's model, shared with the story (ToolKit3D). Models are cached a day in the browser
 * (next.config.ts): bump the version whenever tools/blender/build_toolroll.py is re-run.
 */
export const TOOLROLL_MODEL = "/models/toolroll.glb?v=11";
const MODEL = TOOLROLL_MODEL;

const toTable = (across: number, down: number, portrait: boolean) => (portrait ? { x: down, z: -across } : { x: across, z: down });

/**
 * A flap opening as a sewn one does: stitched flat along its top (SEAM), it bends in a short
 * crease just past the stitching (CREASE) while the rest of the hide stays fairly stiff. It
 * peels up from its free edge, swings over, lagging and flexing against the swing, overshoots
 * and settles leaning back on the tools (OPEN, at the crease), its free end sagging.
 */
const SEAM = .002, CREASE = .009, OPEN = 2.55;
const OPEN_S = 1.05, CLOSE_S = .8;
const { flap } = toolroll;
/**
 * The cloth in each hidden pocket (Blender coordinates; three.js: y -> -z): tucked in behind
 * the pocket front (its lower part hidden, from 4 mm above the front's bottom), showing from
 * the front's mouth up to the pocket's top.
 */
const CLOTH_W = flap.w - .012;
const CLOTH_Y0 = flap.front[0] + .004, CLOTH_Y1 = flap.pocket[1] - .001, MOUTH_Y = flap.front[1];
const CLOTH_H = CLOTH_Y1 - CLOTH_Y0;
/** Where the mouth falls on the cloth, from its top (0) to its bottom (1). */
const MOUTH = (CLOTH_Y1 - MOUTH_Y) / CLOTH_H;
const CLOTH_PX = 768;

/** A satin stitch, as a fill: close diagonal threads, each a shade off, lit along one side. */
function satin(c: CanvasRenderingContext2D, colour: [number, number, number]) {
  const [tile, t] = canvas(16, 16);
  const [r, g, b] = colour;
  t.fillStyle = `rgb(${r * .7}, ${g * .7}, ${b * .7})`;
  t.fillRect(0, 0, 16, 16);
  for (let k = -16; k < 32; k += 3) {
    t.strokeStyle = `rgb(${r}, ${g}, ${b})`;
    t.lineWidth = 2;
    t.beginPath(); t.moveTo(k, 16); t.lineTo(k + 16, 0); t.stroke();
    t.strokeStyle = `rgba(255, 230, 200, .22)`;
    t.lineWidth = .7;
    t.beginPath(); t.moveTo(k - .6, 16); t.lineTo(k + 15.4, 0); t.stroke();
  }
  return c.createPattern(tile, "repeat") ?? `rgb(${r}, ${g}, ${b})`;
}

/**
 * A piece of linen tucked into a hidden pocket: the weave, grime toward its frayed edges, the
 * skill's name embroidered in red thread, and a line about it written in ink that has soaked
 * in and faded in places; below the pocket front's mouth, in its shadow.
 */
function clothTexture(index: number) {
  const card = skillCards[index];
  const w = CLOTH_PX, h = Math.round(CLOTH_PX * CLOTH_H / CLOTH_W), mouth = Math.round(MOUTH * h);
  const [element, c] = canvas(w, h);
  const r = seeded(31 + index * 7);
  // Old linen, handled: not white, and in the pocket's shade.
  c.fillStyle = "#a99a7a";
  c.fillRect(0, 0, w, h);
  // The weave: warp and weft, each thread its own shade, a slub here and there.
  const weave = (alpha: number) => {
    for (let y = 0; y < h; y += 3) {
      const tone = r() < .5 ? 255 : 60;
      c.fillStyle = `rgba(${tone}, ${tone * .9}, ${tone * .75}, ${alpha * (.4 + r() * .8) * (r() < .03 ? 2.5 : 1)})`;
      c.fillRect(0, y, w, 1.4);
    }
    for (let x = 0; x < w; x += 3) {
      const tone = r() < .5 ? 255 : 60;
      c.fillStyle = `rgba(${tone}, ${tone * .9}, ${tone * .75}, ${alpha * (.4 + r() * .8) * (r() < .03 ? 2.5 : 1)})`;
      c.fillRect(x, 0, 1.4, h);
    }
  };
  weave(.16);
  foxing(c, w, h, 41 + index, 10, [110, 80, 40]);
  const display = family("--font-display"), hand = family("--font-hand");
  // The name, embroidered: satin-stitched red thread, raised off the cloth, an outline stitch.
  c.textAlign = "center";
  let size = 104;
  do { c.font = `${size}px ${display}`; size -= 4; } while (c.measureText(card.name).width > w - 140 && size > 50);
  const nameY = Math.round(mouth * .2);
  c.save();
  c.shadowColor = "rgba(30, 10, 5, .55)";
  c.shadowBlur = 4;
  c.shadowOffsetY = 3;
  c.fillStyle = satin(c, [150, 42, 28]);
  c.fillText(card.name, w / 2, nameY);
  c.restore();
  c.strokeStyle = "rgba(60, 14, 8, .8)";
  c.lineWidth = 2;
  c.strokeText(card.name, w / 2, nameY);
  // The line, in ink, on a layer of its own: written, bled, then faded in patches.
  const [ink, k] = canvas(w, h);
  k.textAlign = "center";
  k.fillStyle = "#24160a";
  k.shadowColor = "rgba(36, 22, 10, .6)";
  k.shadowBlur = 2.4;
  let fit = 104;
  const words = card.note.split(" ");
  let lines: string[] = [];
  for (; fit > 40; fit -= 2) {
    k.font = `${fit}px ${hand}`;
    lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (k.measureText(test).width > w - 80 && line) { lines.push(line); line = word; } else line = test;
    }
    if (line) lines.push(line);
    if (nameY + 30 + lines.length * fit * 1.08 < mouth - 22) break;
  }
  lines.forEach((line, i) => k.fillText(line, w / 2 + (r() - .5) * 10, nameY + 24 + (i + 1) * fit * 1.06));
  k.shadowBlur = 0;
  k.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 26; i += 1) {
    const x = r() * w, y = nameY + r() * (mouth - nameY), rad = 8 + r() * 26;
    const fade = k.createRadialGradient(x, y, 0, x, y, rad);
    fade.addColorStop(0, `rgba(0, 0, 0, ${.1 + r() * .22})`);
    fade.addColorStop(1, "rgba(0, 0, 0, 0)");
    k.fillStyle = fade;
    k.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  k.globalCompositeOperation = "source-over";
  c.globalCompositeOperation = "multiply";
  c.drawImage(ink, 0, 0);
  c.globalCompositeOperation = "source-over";
  // The weave again, over thread and ink: they sit in the cloth, not on it.
  weave(.09);
  burnEdges(c, w, h, 51 + index, [80, 60, 32], 60, .55);
  // The pocket front's shadow: a dark lip just above its mouth, and dim below it.
  const lip = c.createLinearGradient(0, mouth - 26, 0, mouth + 4);
  lip.addColorStop(0, "rgba(20, 12, 6, 0)");
  lip.addColorStop(1, "rgba(20, 12, 6, .6)");
  c.fillStyle = lip;
  c.fillRect(0, mouth - 26, w, 30);
  c.fillStyle = "rgba(20, 12, 6, .55)";
  c.fillRect(0, mouth + 4, w, h - mouth - 4);
  // Frayed: the cut edges eaten away unevenly (the bottom is out of sight in the pocket).
  c.globalCompositeOperation = "destination-out";
  for (let p = 0; p < w; p += 3) c.fillRect(p, 0, 3, 2 + r() * r() * 10);
  for (let p = 0; p < h; p += 3) {
    c.fillRect(0, p, 2 + r() * r() * 10, 3);
    c.fillRect(w - 2 - r() * r() * 10, p, 12, 3);
  }
  c.globalCompositeOperation = "source-over";
  return finish(element);
}

/**
 * The weave's relief, as a tiling normal map: threads 4 px apart, over and under in a plain
 * weave, each rounded across its width (so the lamp catches every one).
 */
function weaveNormal() {
  const size = 128, pitch = 4;
  const height = (x: number, y: number) => {
    const i = Math.floor(((x % size) + size) % size / pitch), j = Math.floor(((y % size) + size) % size / pitch);
    const across = (i + j) % 2 === 0 ? (((y % pitch) + pitch) % pitch) / pitch : (((x % pitch) + pitch) % pitch) / pitch;
    return Math.sin(Math.PI * across);
  };
  const [element, c] = canvas(size, size);
  const image = c.createImageData(size, size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const dx = (height(x + 1, y) - height(x - 1, y)) * 1.4, dy = (height(x, y + 1) - height(x, y - 1)) * 1.4;
    const len = Math.hypot(dx, dy, 1), k = (y * size + x) * 4;
    image.data[k] = (-dx / len * .5 + .5) * 255;
    image.data[k + 1] = (dy / len * .5 + .5) * 255;
    image.data[k + 2] = (1 / len * .5 + .5) * 255;
    image.data[k + 3] = 255;
  }
  c.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  // 32 threads to a tile, 0.55 mm a thread.
  texture.repeat.set(CLOTH_W / .0176, CLOTH_H / .0176);
  return texture;
}

/**
 * The cloth's shape: tucked flat under the pocket front, bunching up a little where it comes
 * out of the mouth, a couple of creases across it, and a little give everywhere.
 */
function clothGeometry() {
  const geometry = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 28, 28);
  const position = geometry.getAttribute("position");
  const mouth = MOUTH_Y - (CLOTH_Y0 + CLOTH_Y1) / 2;      // in the plane's y (Blender y about the cloth's middle)
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), y = position.getY(i);
    const out = Math.min(Math.max((y - mouth) / .006, 0), 1);
    let z = .00022 * Math.sin(x * 260 + y * 90) + .00016 * Math.sin(y * 330 - x * 120);
    z += out * out * (3 - 2 * out) * .0007 * (1 - Math.min(Math.max((y - mouth) / .03, 0), 1) * .6);
    for (const [ax, ay, angle, depth] of [[-.006, .008, .5, .00035], [.01, -.002, -.35, .00028]]) {
      const d = (x - ax) * Math.sin(angle) - (y - ay) * Math.cos(angle);
      z += depth * Math.exp(-((d / .0016) ** 2)) * out;
    }
    position.setZ(i, z * (.25 + .75 * out));
  }
  geometry.computeVertexNormals();
  return geometry;
}

type FlapRig = { node: THREE.Object3D; parts: { geometry: THREE.BufferGeometry; base: Float32Array; normals: Float32Array }[]; stud: { node: THREE.Object3D; base: THREE.Vector3 } | null };

/**
 * Ready a flap to bend: its leather (under a child node holding the model's compression
 * transform) is copied out to plain floats, measured from the hinge (Flap_i's origin), so
 * each frame can curl it.
 */
function rigFlap(node: THREE.Object3D): FlapRig {
  const parts: FlapRig["parts"] = [];
  let stud: FlapRig["stud"] = null;
  node.updateMatrixWorld(true);
  const inverse = node.matrixWorld.clone().invert();
  for (const child of [...node.children]) {
    if (/Stud/.test(child.name)) { stud = { node: child, base: child.position.clone() }; continue; }
    child.traverse((mesh) => {
      if (!(mesh instanceof THREE.Mesh)) return;
      const toHinge = inverse.clone().multiply(mesh.matrixWorld);
      const geometry = new THREE.BufferGeometry();
      const position = mesh.geometry.getAttribute("position"), normal = mesh.geometry.getAttribute("normal");
      const base = new Float32Array(position.count * 3), normals = new Float32Array(position.count * 3);
      const v = new THREE.Vector3(), n = new THREE.Vector3(), normalMatrix = new THREE.Matrix3().getNormalMatrix(toHinge);
      for (let i = 0; i < position.count; i += 1) {
        v.fromBufferAttribute(position, i).applyMatrix4(toHinge);
        base.set([v.x, v.y, v.z], i * 3);
        if (normal) { n.fromBufferAttribute(normal, i).applyMatrix3(normalMatrix).normalize(); normals.set([n.x, n.y, n.z], i * 3); }
      }
      geometry.setAttribute("position", new THREE.BufferAttribute(base.slice(), 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(normals.slice(), 3));
      for (const name of ["uv", "uv1"]) { const uv = mesh.geometry.getAttribute(name); if (uv) geometry.setAttribute(name, uv); }
      if (mesh.geometry.index) geometry.setIndex(mesh.geometry.index);
      const leather = new THREE.Mesh(geometry, mesh.material);
      leather.castShadow = true;
      leather.receiveShadow = true;
      leather.frustumCulled = false;
      node.add(leather);
      parts.push({ geometry, base, normals });
    });
    node.remove(child);
  }
  return { node, parts, stud };
}

/**
 * Pose a flap: folded by `fold` in its crease (radians), its stiff remainder bent by `sag`
 * (curvature, 1/m: + further over, - back). Hide is not even: one side folds a touch more.
 */
function poseFlap(rig: FlapRig, fold: number, sag: number) {
  rig.node.rotation.x = 0;
  // Along the flap (d from the hinge): its centre line (y up, z along) and its angle.
  const centre = (d: number, alpha: number) => {
    if (d <= SEAM) return { y: 0, z: d, angle: 0 };
    const k1 = alpha / CREASE, s1 = Math.min(d - SEAM, CREASE);
    let y = k1 > 1e-5 ? (1 - Math.cos(k1 * s1)) / k1 : 0;
    let z = SEAM + (k1 > 1e-5 ? Math.sin(k1 * s1) / k1 : s1);
    let angle = k1 * s1;
    const s3 = d - SEAM - CREASE;
    if (s3 > 0) {
      if (Math.abs(sag) > 1e-4) {
        z += (Math.sin(angle + sag * s3) - Math.sin(angle)) / sag;
        y -= (Math.cos(angle + sag * s3) - Math.cos(angle)) / sag;
      } else {
        z += Math.cos(angle) * s3;
        y += Math.sin(angle) * s3;
      }
      angle += sag * s3;
    }
    return { y, z, angle };
  };
  for (const { geometry, base, normals } of rig.parts) {
    const position = geometry.getAttribute("position") as THREE.BufferAttribute, normal = geometry.getAttribute("normal") as THREE.BufferAttribute;
    for (let i = 0; i < position.count; i += 1) {
      const x = base[i * 3], y = base[i * 3 + 1];
      const { y: cy, z: cz, angle } = centre(Math.max(base[i * 3 + 2], 0), fold * (1 + .05 * x / (flap.w / 2)));
      const co = Math.cos(angle), s = Math.sin(angle);
      // The hide's thickness (y) along the centre line's normal.
      position.setXYZ(i, x, cy + y * co, cz - y * s);
      const ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
      normal.setXYZ(i, normals[i * 3], ny * co + nz * s, -ny * s + nz * co);
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }
  if (rig.stud) {
    const { y: cy, z: cz, angle } = centre(Math.max(rig.stud.base.z, 0), fold);
    rig.stud.node.position.set(rig.stud.base.x, cy + rig.stud.base.y * Math.cos(angle), cz - rig.stud.base.y * Math.sin(angle));
    rig.stud.node.rotation.x = -angle;
  }
}

/** The fold over an opening's progress (0..1): slow to peel, quick through, a small overshoot. */
const foldAt = (p: number) => {
  const e = p * p * (3 - 2 * p);
  return OPEN * (e + .07 * Math.sin(Math.PI * Math.min(Math.max((p - .58) / .42, 0), 1)));
};

/** Which tool (if any) a picked mesh belongs to: its Tool_i ancestor in toolroll.glb. */
function toolOf(object: THREE.Object3D | null) {
  for (let node = object; node; node = node.parent) {
    const match = /^Tool_(\d)$/.exec(node.name);
    if (match) return Number(match[1]);
  }
  return -1;
}

/**
 * The skills on the tavern table: a thief's tool roll, unrolled (modelled in
 * Blender: tools/blender/build_toolroll.py). Eight tools in its pockets, a
 * dagger, a stiletto, a fish knife, lockpicks, a jemmy, a skeleton key, a
 * screwdriver and a hammer. Under each, a sewn flap burned with its skill's
 * mark (icon, name, discipline); picking a tool, or its flap, curls the flap
 * back off a hidden pocket with a cloth tucked in, saying what the skill is. The tools
 * stay in their pockets here (in the story they slide out: ToolKit3D).
 */
export function ToolRoll({ portrait, focus, handlers }: { portrait: boolean; focus: string | null; hover?: string | null; handlers: (item: Thing) => Record<string, (event: never) => void> }) {
  const gltf = useGLTF(MODEL);
  const scene = useMemo(() => {
    const copy = gltf.scene.clone(true);
    copy.traverse((node) => { if (node instanceof THREE.Mesh) { node.castShadow = true; node.receiveShadow = true; } });
    // Laid out here: the rolled-up roll the story unrolls from is not needed.
    const closed = copy.getObjectByName("Roll_Closed");
    if (closed) closed.visible = false;
    return copy;
  }, [gltf.scene]);
  const things = THINGS.filter((item) => item.kind === "tool");
  // The flaps are rigged on the model actually on screen, found from the roll's group on the
  // first frame it is there (a memoised clone can be made twice in development, and the one
  // rigged must be the one drawn).
  const holder = useRef<THREE.Group>(null);
  const rigged = useRef<{ root: THREE.Object3D | null; rigs: (FlapRig | null)[] }>({ root: null, rigs: [] });
  // Each flap's opening (progress 0 shut .. 1 open) and the fold it had last frame (for its swing's speed).
  const opening = useRef(toolroll.tools.map(() => ({ p: 0, fold: 0, settled: true })));
  const fontsReady = useFontsReady();
  const cloths = useMemo(() => { void fontsReady; return toolroll.tools.map((_, index) => clothTexture(index)); }, [fontsReady]);
  useEffect(() => () => cloths.forEach((texture) => texture.dispose()), [cloths]);
  const cloth = useMemo(() => clothGeometry(), []);
  useEffect(() => () => cloth.dispose(), [cloth]);
  const weave = useMemo(() => weaveNormal(), []);
  useEffect(() => () => weave.dispose(), [weave]);
  // Picked, a tool's flap opens off its hidden pocket; the others close. A flap is posed only
  // while it moves.
  useFrame((_, delta) => {
    const root = holder.current;
    if (!root) return;
    if (rigged.current.root !== root) {
      rigged.current = { root, rigs: toolroll.tools.map((_, index) => {
        const node = root.getObjectByName(`Flap_${index}`);
        return node ? rigFlap(node) : null;
      }) };
    }
    const dt = Math.min(Math.max(delta, 1e-3), 1 / 30);
    rigged.current.rigs.forEach((rig, index) => {
      if (!rig) return;
      const opens = focus === things[index].id;
      const state = opening.current[index];
      const target = opens ? 1 : 0;
      if (state.settled && state.p === target) return;
      state.p = opens ? Math.min(1, state.p + dt / OPEN_S) : Math.max(0, state.p - dt / CLOSE_S);
      const fold = foldAt(state.p);
      const swing = (fold - state.fold) / dt;
      state.fold = fold;
      // The stiff part: dragged against the swing, hanging under its own weight once lifted
      // (down while rising, further over once past upright), and peeling up from its free
      // edge as the stud lets go.
      const lifted = Math.min(fold / .3, 1);
      const peel = opens ? 14 * Math.sin(Math.PI * Math.min(state.p / .22, 1)) : 0;
      const sag = Math.min(Math.max(-1.7 * swing - 4.5 * Math.cos(fold) * lifted + peel, -24), 24);
      state.settled = state.p === target && Math.abs(swing) < 1e-3;
      poseFlap(rig, fold, state.p === 0 ? 0 : sag);
    });
  });
  const [across, down] = portrait ? ROLL.portrait : ROLL.landscape;
  const centre = toTable(across, down, portrait);
  // A click or hover on a tool's mesh goes to that tool's Thing.
  const relay = (kind: "onClick" | "onPointerOver" | "onPointerOut") => (event: ThreeEvent<MouseEvent | PointerEvent>) => {
    const index = toolOf(event.object);
    if (index < 0) return;
    (handlers(things[index])[kind] as (event: ThreeEvent<MouseEvent | PointerEvent>) => void)(event);
  };

  return <group ref={holder} position={[centre.x, FELT, centre.z]} rotation-y={portrait ? Math.PI / 2 : 0} scale={ROLL.scale}>
    <primitive object={scene} onClick={relay("onClick")} onPointerOver={relay("onPointerOver")} onPointerOut={relay("onPointerOut")} />
    {things.map((thing, index) => <MarkHit key={thing.id} x={toolroll.tools[index].x} thing={thing} handlers={handlers} />)}
    {/* Each hidden pocket's cloth, tucked in under its pocket front. */}
    {cloths.map((map, index) => <mesh key={index} geometry={cloth} position={[toolroll.tools[index].x, flap.slipZ, -(CLOTH_Y0 + CLOTH_Y1) / 2]} rotation-x={-Math.PI / 2} receiveShadow>
      <meshStandardMaterial map={map} color="#8a8172" normalMap={weave} normalScale={[1.1, 1.1]} alphaTest={.5} roughness={1} />
    </mesh>)}
  </group>;
}

/** An unseen click area over a tool's flap: picking the flap picks its tool. */
function MarkHit({ x, thing, handlers }: { x: number; thing: Thing; handlers: (item: Thing) => object }) {
  // Roll-local three.js coords (the roll group scales them): Blender y -> -z, just over the flap.
  return <mesh {...handlers(thing)} position={[x, .012, -toolroll.markY]} rotation-x={-Math.PI / 2}>
    <planeGeometry args={[flap.w, flap.h]} />
    <meshBasicMaterial transparent opacity={0} depthWrite={false} />
  </mesh>;
}

useGLTF.preload(MODEL);
