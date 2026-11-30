"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useArrivalScene } from "@/store/useArrivalScene";

/**
 * Scroll-driven flight, in three.js coordinates (Blender x, z, -y):
 * over the harbour behind the crow -> down the canal at second-storey height
 * -> over the bridge -> down to street level at the Crow Club's door, which
 * swings open -> through the doorway into the lit vestibule. The page then
 * hands over to the room through a wash of warm light.
 */
export const CLUB_DOOR = new THREE.Vector3(0, 3.33, -80.25);
const POINTS = [
  new THREE.Vector3(0, 15.5, 96),
  new THREE.Vector3(-.5, 12.5, 70),
  new THREE.Vector3(0, 8.5, 30),
  new THREE.Vector3(.8, 6.6, -14),
  new THREE.Vector3(0, 6.2, -46),
  new THREE.Vector3(0, 5.2, -64),
  new THREE.Vector3(0, 3.75, -73.4), // over the canal's end, the Club's whole front in view
  new THREE.Vector3(0, 3.35, -79.6), // on the threshold
  new THREE.Vector3(0, 3.3, -82.2), // inside, the glow fills the frame
];

/** Scroll progress at which the camera arrives at / leaves the door. */
export const DOOR_ARRIVE = .8;
export const DOOR_ENTER = .87;

/** Arc-length fraction of the path closest to a point. */
function nearestU(path: THREE.CatmullRomCurve3, point: THREE.Vector3) {
  let best = 0, bestDistance = Infinity;
  const probe = new THREE.Vector3();
  for (let i = 0; i <= 4000; i += 1) {
    const u = i / 4000;
    const distance = path.getPointAt(u, probe).distanceToSquared(point);
    if (distance < bestDistance) { bestDistance = distance; best = u; }
  }
  return best;
}

export function useCityPath() {
  return useMemo(() => {
    const path = new THREE.CatmullRomCurve3(POINTS, false, "centripetal");
    path.arcLengthDivisions = 2000;
    const uQuay = nearestU(path, POINTS[6]);
    const uSill = nearestU(path, POINTS[7]);
    // Scroll progress -> path fraction. A slow start behind the crow, the long
    // canal run, a near-stop at the door while it opens, then the push inside.
    const keys: [number, number][] = [[0, 0], [.1, .025], [DOOR_ARRIVE, uQuay], [DOOR_ENTER, uQuay + (uSill - uQuay) * .25], [1, 1]];
    const at = (progress: number) => {
      let i = 0;
      while (i < keys.length - 2 && progress > keys[i + 1][0]) i += 1;
      const [p0, u0] = keys[i], [p1, u1] = keys[i + 1];
      const t = THREE.MathUtils.clamp((progress - p0) / (p1 - p0), 0, 1);
      // Ease into the door stop and out of it; elsewhere move at constant speed.
      const eased = i === 1 ? 1 - (1 - t) * (1 - t) : i === 3 ? t * t * (3 - 2 * t) : t;
      return u0 + (u1 - u0) * eased;
    };
    return { path, at };
  }, []);
}

export function CityCameraRig() {
  const { path, at } = useCityPath();
  const looks = useMemo(() => [
    { at: 0, target: new THREE.Vector3(0, 9.5, 20) },
    { at: .3, target: new THREE.Vector3(0, 6.5, -60) },
    { at: .72, target: new THREE.Vector3(0, 4.3, -80) },
    { at: DOOR_ENTER, target: new THREE.Vector3(0, 3.35, -81) },
    { at: 1, target: new THREE.Vector3(0, 3.25, -84) },
  ], []);
  const position = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3(0, 9.5, 20));
  const desired = useRef(new THREE.Vector3());

  useFrame(({ camera, pointer, clock }, delta) => {
    const progress = useArrivalScene.getState().progress;
    path.getPointAt(at(progress), position.current);
    // Pointer parallax and a slow glide on the hero shot, both fading out
    // before the door so the threshold is steady.
    const sway = 1 - THREE.MathUtils.smoothstep(progress, .6, .8);
    const idle = 1 - THREE.MathUtils.smoothstep(progress, 0, .08);
    const time = clock.elapsedTime;
    position.current.x += pointer.x * .5 * sway + Math.sin(time * .31) * .35 * idle;
    position.current.y += pointer.y * .25 * sway + Math.sin(time * .47) * .18 * idle;

    let index = 0;
    while (index < looks.length - 2 && progress > looks[index + 1].at) index += 1;
    const a = looks[index], b = looks[index + 1];
    const local = THREE.MathUtils.smoothstep(progress, a.at, b.at);
    desired.current.lerpVectors(a.target, b.target, local);

    const damping = 3.6;
    camera.position.x = THREE.MathUtils.damp(camera.position.x, position.current.x, damping, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, position.current.y, damping, delta);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, position.current.z, damping, delta);
    target.current.lerp(desired.current, 1 - Math.exp(-delta * damping));
    camera.lookAt(target.current);
  });

  return null;
}
