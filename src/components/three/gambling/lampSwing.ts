import * as THREE from "three";
import { LAMP_KNOCK } from "@/data/story";

/**
 * The card-table lamp hangs on two rods from the ceiling (build_room.py: rods
 * at x ±.42 from the lamp up to the ceiling, y 4). When the strongbox's lid
 * springs (story LAMP_KNOCK) the table takes the knock and the lamp swings
 * across the table (about the rods' line along x), dying away over a few
 * seconds of real time: a light that moves, so the shadows rock on the felt.
 *
 * RoomModel turns the lamp and its rods, RoomLights the key and fill lights,
 * Atmosphere the light shaft and its dust; they all read `lampSwing.angle`,
 * which `updateLampSwing` sets once a frame.
 */
export const LAMP_PIVOT = new THREE.Vector3(0, 4.0, 0);
const AMPLITUDE = .04, PERIOD = 2.4, DECAY = 2.2, LASTS = 9;

export const lampSwing = { angle: 0, knocked: null as number | null, past: false };

/** Advance the swing: call once a frame with the story's progress and the clock's time. */
export function updateLampSwing(progress: number, time: number) {
  const past = progress >= LAMP_KNOCK;
  // A knock each time the lid springs going forward; scrolling back before it stills the lamp.
  if (past && !lampSwing.past) lampSwing.knocked = time;
  if (!past) lampSwing.knocked = null;
  lampSwing.past = past;
  const since = lampSwing.knocked === null ? -1 : time - lampSwing.knocked;
  lampSwing.angle = since < 0 || since > LASTS ? 0 : AMPLITUDE * Math.exp(-since / DECAY) * Math.sin((since / PERIOD) * Math.PI * 2);
}

/** The swing as a transform about the pivot (world space). */
export function lampMatrix(out: THREE.Matrix4, angle = lampSwing.angle) {
  return out.makeTranslation(LAMP_PIVOT.x, LAMP_PIVOT.y, LAMP_PIVOT.z)
    .multiply(new THREE.Matrix4().makeRotationX(angle))
    .multiply(new THREE.Matrix4().makeTranslation(-LAMP_PIVOT.x, -LAMP_PIVOT.y, -LAMP_PIVOT.z));
}
