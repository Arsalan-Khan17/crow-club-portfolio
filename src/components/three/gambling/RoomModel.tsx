"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { applyLightmaps, hingeOn, setEnvIntensity } from "../shared/lightmaps";
import { useArrivalScene } from "@/store/useArrivalScene";
import { useCardScene } from "@/store/useCardScene";
import { EPILOGUE, WATCHERS_TURN } from "@/data/story";
import { lampMatrix, lampSwing, updateLampSwing } from "./lampSwing";

/** What swings with the lamp: its instances (the web build instances it with the hall lamps) and its rods' vertices. */
type LampRig = {
  instances: { mesh: THREE.InstancedMesh; index: number; rest: THREE.Matrix4 }[];
  rods: { mesh: THREE.Mesh; indices: number[]; rest: Float32Array }[];
  applied: number;
};

/** Find the card-table lamp and its two ceiling rods (on a copy of the rods' geometry), as they hang at rest. */
function rigLamp(room: THREE.Object3D): LampRig {
  room.updateMatrixWorld(true);
  const rig: LampRig = { instances: [], rods: [], applied: 0 };
  const matrix = new THREE.Matrix4(), spot = new THREE.Vector3();
  room.traverse((node) => {
    if (node instanceof THREE.InstancedMesh) {
      for (let i = 0; i < node.count; i += 1) {
        node.getMatrixAt(i, matrix);
        spot.setFromMatrixPosition(matrix).applyMatrix4(node.matrixWorld);
        if (Math.abs(spot.x) < .4 && Math.abs(spot.z) < .4 && spot.y > 1.4 && spot.y < 3.5) rig.instances.push({ mesh: node, index: i, rest: matrix.clone() });
      }
      return;
    }
    if (!(node instanceof THREE.Mesh) || (node.material as THREE.Material).name !== "Room_Iron") return;
    const geometry = node.geometry.clone() as THREE.BufferGeometry;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    const indices: number[] = [], rest: number[] = [];
    for (let i = 0; i < position.count; i += 1) {
      spot.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      if (Math.abs(Math.abs(spot.x) - .42) < .03 && Math.abs(spot.z) < .03 && spot.y > 2.3) { indices.push(i); rest.push(spot.x, spot.y, spot.z); }
    }
    if (!indices.length) return;
    node.geometry = geometry;
    rig.rods.push({ mesh: node, indices, rest: new Float32Array(rest) });
  });
  return rig;
}

const swingMatrix = new THREE.Matrix4(), toWorld = new THREE.Matrix4(), point = new THREE.Vector3();
/** Pose the lamp and its rods at the swing's current angle. */
function poseLamp(rig: LampRig) {
  if (rig.applied === lampSwing.angle) return;
  rig.applied = lampSwing.angle;
  lampMatrix(swingMatrix);
  for (const { mesh, index, rest } of rig.instances) {
    // Into world space, swung about the pivot, and back into the instanced mesh's space.
    toWorld.copy(mesh.matrixWorld).invert().multiply(swingMatrix).multiply(mesh.matrixWorld).multiply(rest);
    mesh.setMatrixAt(index, toWorld);
    mesh.instanceMatrix.needsUpdate = true;
  }
  for (const { mesh, indices, rest } of rig.rods) {
    const position = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    toWorld.copy(mesh.matrixWorld).invert();
    indices.forEach((i, k) => {
      point.set(rest[k * 3], rest[k * 3 + 1], rest[k * 3 + 2]).applyMatrix4(swingMatrix).applyMatrix4(toWorld);
      position.setXYZ(i, point.x, point.y, point.z);
    });
    position.needsUpdate = true;
  }
}

/** Versioned: models are cached a day in the browser (next.config.ts); bump on each rebuild. */
export const ROOM_MODEL = "/models/room.glb?v=3";
const BAKED = ["Room_Shell", "Room_Decor"];
/** Hinge line of the hall's street door (build_room.py: Blender (7.5, -10.09, 0)). */
const DOOR_HINGE = new THREE.Vector3(7.5, 0, 10.09);
/**
 * The pocket watch's hands turn on one arbor, at this point in the watch's own
 * frame (Poly Haven vintage_pocket_watch: found where the minute and second
 * hands' centre lines cross, within its hub); the dial faces +z, 12 at +y.
 */
const ARBOR = new THREE.Vector3(.00022, -.00044, 0);
/** the hero's seat (three.js), which the standing watchers turn to face as he is paid. */
const ARSALAN = new THREE.Vector3(-1.62, 0, 0);
/** The turn (about y) that faces a figure at the hero, from where it faces now (figures face their local +z). */
function towardArsalan(node: THREE.Object3D) {
  const at = node.getWorldPosition(new THREE.Vector3()), facing = node.getWorldDirection(new THREE.Vector3());
  const delta = Math.atan2(ARSALAN.x - at.x, ARSALAN.z - at.z) - Math.atan2(facing.x, facing.z);
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}
/**
 * How far a standing figure can turn without walking into the furniture: the full turn, half of
 * it, or none, whichever first adds no more than a sliver of overlap between its (slightly
 * shrunk) bounds and the chairs, stools and tables around it, compared with standing as it is;
 * none at all for a figure standing right by one.
 */
function clearTurn(node: THREE.Object3D, turn: number, furniture: THREE.Box3[]) {
  const base = node.rotation.y;
  const overlap = (angle: number) => {
    node.rotation.y = base + angle;
    node.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(node);
    box.expandByVector(box.getSize(new THREE.Vector3()).multiplyScalar(-.12));
    let volume = 0;
    const part = new THREE.Box3(), size = new THREE.Vector3();
    for (const item of furniture) {
      if (!item.intersectsBox(box)) continue;
      part.copy(item).intersect(box).getSize(size);
      volume += size.x * size.y * size.z;
    }
    return volume;
  };
  // Standing close by a chair, stool or table: a turn would swing the coat or an arm through it.
  const at = node.getWorldPosition(new THREE.Vector3()), centre = new THREE.Vector3();
  if (furniture.some((item) => item.max.y < 1.4 && Math.hypot(item.getCenter(centre).x - at.x, centre.z - at.z) < .45)) return 0;
  const resting = overlap(0);
  let allowed = 0;
  for (const share of [1, .5]) {
    if (overlap(turn * share) <= resting + .0002) { allowed = turn * share; break; }
  }
  node.rotation.y = base;
  node.updateMatrixWorld(true);
  return allowed;
}
/**
 * Seated or standing, by which figure a crowd member is a copy of (build_room.py: the hall's
 * players are copies of the seated Figure_4, 5, 11, 12 and 13; its mesh keeps the source's name).
 */
const SEATED = /^Figure_(4|5|11|12|13)\./;
/**
 * Poses that would not read turned toward the camera, so they keep facing whom they face: a hand on
 * the hip (Figure_6, Figure_8: the bent arm comes across the face), the drinker with a tankard at
 * his mouth (Figure_7), the woman talking with a hand raised (Figure_9). The rest stand plainly or
 * with their hands behind them, and turn.
 */
const MID_GESTURE = /^Figure_(6|7|8|9)\./;
/** Each crowd node's source mesh, as the glTF names it (three.js sanitises the names it gives objects). */
type GltfJson = { nodes?: { name?: string; mesh?: number }[]; meshes?: { name?: string }[] };
function crowdLike(json: GltfJson, source: RegExp) {
  const found = new Set<string>();
  for (const node of json.nodes ?? []) if (node.name?.startsWith("Crowd_") && node.mesh !== undefined && source.test(json.meshes?.[node.mesh]?.name ?? "")) found.add(node.name);
  return found;
}

/**
 * The chairs and stools on the floor (instanced by the web build, one instance per part):
 * each piece's footprint, its parts merged.
 */
function chairFootprints(room: THREE.Object3D) {
  const boxes: THREE.Box3[] = [];
  const matrix = new THREE.Matrix4();
  room.traverse((node) => {
    if (!(node instanceof THREE.InstancedMesh)) return;
    node.geometry.computeBoundingBox();
    for (let i = 0; i < node.count; i += 1) {
      node.getMatrixAt(i, matrix);
      const box = node.geometry.boundingBox!.clone().applyMatrix4(matrix.premultiply(node.matrixWorld));
      if (box.min.y > .12 || box.max.y < .4 || box.max.y > 1.3) continue;
      const centre = box.getCenter(new THREE.Vector3());
      const same = boxes.find((other) => other.distanceToPoint(centre) < .05);
      if (same) same.union(box); else boxes.push(box);
    }
  });
  return boxes;
}

/**
 * The hall's onlookers were stood ~.4 m from the side chairs, and some stand in them (build_room.py
 * places both): step each standing figure back from any chair until its feet are a body's width
 * (.26 m) from the chair's footprint.
 */
function standClear(node: THREE.Object3D, chairs: THREE.Box3[]) {
  const CLEAR = .26;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const chair of chairs) {
      const at = node.getWorldPosition(new THREE.Vector3());
      const nearest = new THREE.Vector3(THREE.MathUtils.clamp(at.x, chair.min.x, chair.max.x), at.y, THREE.MathUtils.clamp(at.z, chair.min.z, chair.max.z));
      const away = new THREE.Vector3(at.x - nearest.x, 0, at.z - nearest.z);
      let gap = away.length();
      if (gap >= CLEAR) continue;
      if (gap < 1e-3) { away.set(at.x - (chair.min.x + chair.max.x) / 2, 0, at.z - (chair.min.z + chair.max.z) / 2); gap = 0; }
      away.normalize().multiplyScalar(CLEAR - gap);
      node.position.add(node.parent ? away.applyQuaternion(node.parent.getWorldQuaternion(new THREE.Quaternion()).invert()) : away);
      node.updateMatrixWorld(true);
    }
  }
}
type Hand = { pivot: THREE.Object3D; set: number; unit: "hour" | "minute" | "second" };

/** Pivot each hand on the arbor and note the angle it was modelled at (clockwise from 12). */
function rigWatch(watch: THREE.Object3D): Hand[] {
  const hands: Hand[] = [];
  for (const unit of ["hour", "minute", "second"] as const) {
    const hand = watch.getObjectByName(`vintage_pocket_watch_${unit}_hand`);
    if (!(hand instanceof THREE.Mesh)) continue;
    // Its tip: the vertex furthest from the arbor, in the watch's frame.
    hand.updateMatrix();
    const position = hand.geometry.getAttribute("position") as THREE.BufferAttribute;
    const point = new THREE.Vector3(), tip = new THREE.Vector3();
    let far = -1;
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(hand.matrix).sub(ARBOR);
      const d = Math.hypot(point.x, point.y);
      if (d > far) { far = d; tip.copy(point); }
    }
    const pivot = new THREE.Object3D();
    pivot.position.copy(ARBOR);
    watch.add(pivot);
    pivot.attach(hand);
    hands.push({ pivot, set: Math.atan2(tip.x, tip.y), unit });
  }
  return hands;
}

/**
 * The Crow Club private room (tools/blender/build_room.py). The shell and the
 * wall dressing (posters, rifle, sabre, estoc) are light-baked; the card
 * table and Poly Haven furniture are lit live by the table lamp so cards and
 * chips cast real contact shadows on the planks. The Merchant and the hero
 * sit at the two ends of the tavern table; three more figures in long coats
 * keep to the shadows at the room's edges.
 */
export function RoomModel({ arrange }: { arrange?: (room: THREE.Object3D) => void } = {}) {
  const gltf = useGLTF(ROOM_MODEL);
  const room = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
  const json = gltf.parser.json as GltfJson;
  const door = useRef<THREE.Object3D | null>(null);
  const hands = useRef<Hand[]>([]);
  const lamp = useRef<LampRig | null>(null);
  // The canal seen through the window: it darkens as the evening goes on (story only).
  const view = useRef<{ material: THREE.MeshStandardMaterial; base: number } | null>(null);
  const crowd = useRef<{ node: THREE.Object3D; base: number; turn: number }[]>([]);
  // The swing is shared state (lampSwing): still it when the story's room goes, so another page's lamp hangs straight.
  useEffect(() => () => { lampSwing.angle = 0; lampSwing.knocked = null; lampSwing.past = false; }, []);
  const figures = useRef<{ node: THREE.Object3D; phase: number; base: THREE.Euler; seated: boolean; turn: number }[]>([]);

  useEffect(() => {
    door.current = room.getObjectByName("Room_Door_Hinge") ?? hingeOn(room, "Room_Door", DOOR_HINGE);
    const found: { node: THREE.Object3D; phase: number; base: THREE.Euler; seated: boolean; turn: number }[] = [];
    room.traverse((node) => {
      if (/^Figure_\d$/.test(node.name)) found.push({ node, phase: found.length * 1.7, base: node.rotation.clone(), seated: node.name === "Figure_4" || node.name === "Figure_5", turn: 0 });
    });
    // The story: everyone standing in the room and the hall turns to the hero as he is paid.
    crowd.current = [];
    const seated = crowdLike(json, SEATED), drinking = crowdLike(json, MID_GESTURE);
    const standing = (node: THREE.Object3D) => !seated.has(node.name);
    // Nobody stands in a chair.
    room.updateMatrixWorld(true);
    const chairs = chairFootprints(room);
    room.traverse((node) => { if ((/^Crowd_\d+$/.test(node.name) && standing(node)) || /^Figure_[013]$/.test(node.name)) standClear(node, chairs); });
    if (!arrange) {
      room.updateMatrixWorld(true);
      // Chairs, stools and tables, shrunk a little: a figure may brush one, not stand in it.
      const furniture: THREE.Box3[] = [];
      // (The web build instances the chairs, stools and lamps: each instance is a piece.)
      const shrink = (box: THREE.Box3) => furniture.push(box.expandByVector(box.getSize(new THREE.Vector3()).multiplyScalar(-.08)));
      const instance = new THREE.Matrix4();
      room.traverse((node) => {
        if (node instanceof THREE.InstancedMesh) {
          node.geometry.computeBoundingBox();
          for (let i = 0; i < node.count; i += 1) {
            node.getMatrixAt(i, instance);
            shrink(node.geometry.boundingBox!.clone().applyMatrix4(instance.premultiply(node.matrixWorld)));
          }
          return;
        }
        if (/^(Chair_|HallChair_|Stool_|Room_Table|wooden_stool)/.test(node.name)) shrink(new THREE.Box3().setFromObject(node));
      });
      for (const figure of found) if (!figure.seated) figure.turn = clearTurn(figure.node, towardArsalan(figure.node), furniture);
      room.traverse((node) => {
        if (/^Crowd_\d+$/.test(node.name) && standing(node) && !drinking.has(node.name)) crowd.current.push({ node, base: node.rotation.y, turn: clearTurn(node, towardArsalan(node), furniture) });
      });
    }
    figures.current = found;
    // Clear the ledger's spot on the table (Ledger3D) of the watch and a dagger.
    const watch = room.getObjectByName("Pocket_Watch");
    watch?.position.set(-1.1, .786, .49); // by the hero's right hand: clear of the tool roll (it lies open at his end), the plans' path and his cane
    // It keeps the visitor's own time.
    if (watch && !hands.current.length) hands.current = rigWatch(watch);
    const dagger = room.getObjectByName("Dagger_Far");
    // To the Merchant's far corner: at (.44, -.5) it lay across a chip stack.
    if (dagger) { dagger.position.x = 1.08; dagger.position.z = -.47; }
    // The jug sat on the sightline of the over-the-shoulder shot onto the hero
    // (CameraRig "arsalan"); move it to the Merchant's near corner, clear of
    // both shoulder shots, the chips and the strongbox.
    const jug = room.getObjectByName("Jug");
    if (jug) { jug.position.x = .95; jug.position.z = .35; }
    // The onlooker with a hand on his hip at the hall table behind the Merchant (Crowd_03, a copy
    // of Figure_6): from the shots over the hero's shoulder his bent arm crosses his face. He goes.
    const onlooker = room.getObjectByName("Crowd_03");
    if (onlooker) onlooker.visible = false;
    // The static seated pair in room.glb are stand-ins; the rigged, animated
    // versions come from actors.glb (Actors.tsx).
    for (const name of ["Figure_4", "Figure_5"]) {
      const stand = room.getObjectByName(name);
      if (stand) stand.visible = false;
    }
    room.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.MeshStandardMaterial;
      const baked = BAKED.some((name) => object.name.startsWith(name) || object.parent?.name === name);
      let lamp = false;
      for (let node: THREE.Object3D | null = object; node; node = node.parent) if (node.name === "Table_Lamp") lamp = true;
      // The key light hangs inside the lamp; the lamp itself must not shadow it.
      // Only things within the lamp's reach cast (the cone lands ~1.7 m out);
      // wall furniture and the figures sit outside it and would only cost shadow passes.
      const centre = new THREE.Vector3();
      new THREE.Box3().setFromObject(object).getCenter(centre);
      const nearTable = Math.hypot(centre.x, centre.z) < 2.6;
      object.castShadow = !baked && !lamp && nearTable;
      object.receiveShadow = true;
      if (material.name === "Room_Glass") {
        material.transparent = true;
        material.opacity = .14;
        material.roughness = .02;
        material.depthWrite = false;
        object.castShadow = false;
      }
      if (material.name === "Window_View" && !arrange) {
        // Its own copy: the material is shared with the tavern table's room, which stays as it is.
        const own = material.clone();
        object.material = own;
        view.current = { material: own, base: own.emissiveIntensity };
      }
      if (material.name === "Window_View") {
        (object.material as THREE.Material).toneMapped = true;
        object.castShadow = false;
        object.receiveShadow = false;
      }
    });
    setEnvIntensity(room, .38);
    // The figures keep their secrets: near-black, barely touched by reflections,
    // so they read as silhouettes against the lamp-lit room.
    room.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.material) return;
      let figure = false;
      for (let node: THREE.Object3D | null = object; node; node = node.parent) if (/^Figure_\d/.test(node.name)) figure = true;
      // Tavern furniture: the scanned chairs, stool and jug are pale paint and
      // bare metal; stain them down to the room's smoke-darkened wood.
      if (!figure) {
        const tavern = /painted_wooden_chair|wooden_stool|metal_jug/i;
        let dressing = false;
        for (let node: THREE.Object3D | null = object; node; node = node.parent) if (tavern.test(node.name) || /^(Chair_|HallChair_|Stool_|Jug|Barrel_|Bar_)/.test(node.name)) dressing = true;
        if (dressing) {
          const stained = (object.material as THREE.MeshStandardMaterial).clone();
          stained.color.multiply(new THREE.Color(.42, .34, .28));
          object.material = stained;
        }
        return;
      }
      const material = (object.material as THREE.MeshStandardMaterial).clone();
      material.color.multiplyScalar(material.name === "Figure_Skin" ? .18 : .45);
      material.envMapIntensity = .08;
      object.material = material;
    });
    // Another page (the tavern table, /table) may set the table its own way; the story's lamp swings.
    arrange?.(room);
    if (!arrange) lamp.current = rigLamp(room);
    // The baked walls sit a stop darker than the bake for a low, smoky room.
    applyLightmaps(room, "/lightmaps/room", BAKED, Math.PI * .82).catch((error) => console.error("lightmaps", error));
  }, [room, arrange, json]);

  useFrame(({ clock }, delta) => {
    // The room's door swings open as the threshold light ebbs, all the way
    // back against the wall, and is done before the camera steps through,
    // so the leaf never crosses between the camera and the table.
    const handoff = useArrivalScene.getState().handoff;
    const open = THREE.MathUtils.lerp(.35, 2.97, THREE.MathUtils.smootherstep(handoff, 0, .35));
    if (door.current) door.current.rotation.y = THREE.MathUtils.damp(door.current.rotation.y, open, 5, delta);
    // The watch: hour and minute hands sweep; the seconds hand ticks, with a small recoil.
    if (hands.current.length) {
      const now = new Date();
      const ms = now.getMilliseconds(), s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
      const kick = ms < 140 ? Math.sin((ms / 140) * Math.PI) * .25 : 0;
      for (const hand of hands.current) {
        const turns = hand.unit === "hour" ? h / 12 : hand.unit === "minute" ? m / 60 : (s + kick) / 60;
        // Rotation about +z is anticlockwise seen from the dial.
        hand.pivot.rotation.set(0, 0, -(turns * Math.PI * 2 - hand.set));
      }
    }
    // Watchers breathe and shift their weight, barely.
    const time = clock.elapsedTime;
    const progress = useCardScene.getState().progress;
    if (view.current) view.current.material.emissiveIntensity = view.current.base * (1 - .5 * THREE.MathUtils.smoothstep(progress, 0, EPILOGUE.crane[0]));
    if (lamp.current) {
      updateLampSwing(progress, time);
      poseLamp(lamp.current);
    }
    const look = THREE.MathUtils.smootherstep(progress, WATCHERS_TURN[0], WATCHERS_TURN[1]);
    for (let i = 0; i < crowd.current.length; i += 1) crowd.current[i].node.rotation.y = crowd.current[i].base + crowd.current[i].turn * look;
    for (let i = 0; i < figures.current.length; i += 1) {
      const { phase, base, seated, turn } = figures.current[i];
      // The seated pair only breathe; the standing watchers also shift their weight.
      const sway = seated ? .25 : 1;
      figures.current[i].node.rotation.set(
        base.x + Math.sin(time * .9 + phase) * .006 * sway,
        base.y + Math.sin(time * .11 + phase * 2) * .025 * sway + turn * look,
        base.z + Math.sin(time * .23 + phase) * .01 * sway,
      );
    }
  });

  return <primitive object={room} />;
}

useGLTF.preload(ROOM_MODEL);
