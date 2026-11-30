"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import * as THREE from "three";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";
import { CROW_MODEL } from "../three/gambling/WindowCrow";

/**
 * The crow from the window, passing over the table (/table). It is never seen:
 * only its shadow, thrown by the card-table lamp, sweeps across the table with
 * its wings beating (the model is drawn into the shadow map alone). The first
 * time it passes, a feather comes down after it, rocking side to side, and
 * stays on the wood. It crosses once, half a minute or so after the table is
 * reached, and not while something is being read; then it is gone for good.
 *
 * The shadow needs the lamp's shadows (the high tier); without them only the feather comes.
 * feather: where the feather settles (table x, z) and its turn on the wood.
 */
const FELT = .7802;
const SCALE = .55;                 // the story's raven (~1.15 m wingspan) to a crow's
// Under the lamp (Atmosphere LAMP_Y 1.69), so its shadow on the table is about 1.3 times its size.
const FLIGHT_Y = 1.02;
const PASS_S = 4.5, FALL_S = 5.2; // a slow glide across, about 4.5 s end to end
const PASS_FROM = new THREE.Vector3(-1.5, FLIGHT_Y, .55), PASS_TO = new THREE.Vector3(1.5, FLIGHT_Y - .08, -.45);

/** A crow's flight feather, drawn: black vane with a blue-violet sheen, barbs, a ragged edge and a quill. Centred on the origin, lying flat along x. */
function featherParts() {
  const L = .15;
  // The vane's outline along +x (the quill), wider on the trailing side, the tip rounded.
  const shape = new THREE.Shape();
  shape.moveTo(.012, 0);
  shape.bezierCurveTo(.05, .016, .11, .02, .145, .006);
  shape.quadraticCurveTo(L, 0, .145, -.004);
  shape.bezierCurveTo(.11, -.011, .05, -.009, .012, 0);
  const vane = new THREE.ShapeGeometry(shape, 24);
  // A gentle curve along its length, so it does not lie dead flat.
  const position = vane.attributes.position;
  const uv = vane.attributes.uv;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), y = position.getY(i);
    position.setZ(i, .006 * Math.sin(x / L * Math.PI) + .004 * Math.abs(y) / .02);
    uv.setXY(i, x / L, .5 + y / .044);
  }
  vane.translate(-L / 2, 0, 0);
  vane.rotateX(-Math.PI / 2);
  vane.computeVertexNormals();

  const [w, h] = [512, 160];
  const element = document.createElement("canvas");
  element.width = w; element.height = h;
  const c = element.getContext("2d")!;
  const g = c.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "#1a1a20"); g.addColorStop(.5, "#121219"); g.addColorStop(1, "#0b0b0f");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  // Barbs: fine lines slanting back from the quill toward the tip, catching a little light.
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 260; i += 1) {
    const x = rand() * w, up = rand() < .55;
    c.strokeStyle = rand() < .3 ? "rgba(120, 120, 170, .22)" : "rgba(60, 60, 80, .3)";
    c.lineWidth = .8 + rand();
    c.beginPath(); c.moveTo(x, h / 2); c.lineTo(x + 38 + rand() * 20, up ? 0 : h); c.stroke();
  }
  // Gaps where the barbs have parted, and the soft fluff at the base.
  for (let i = 0; i < 5; i += 1) {
    const x = 90 + rand() * 380, up = rand() < .5;
    c.clearRect(x, up ? 0 : h / 2 + 10, 3 + rand() * 4, h / 2 - 10);
  }
  c.fillStyle = "rgba(70, 70, 90, .5)";
  for (let i = 0; i < 120; i += 1) c.fillRect(rand() * 50, rand() * h, 1.5, 6 + rand() * 10);
  const map = new THREE.CanvasTexture(element);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const vaneMaterial = new THREE.MeshStandardMaterial({ map, roughness: .42, metalness: .15, side: THREE.DoubleSide, alphaTest: .4 });

  const quill = new THREE.CylinderGeometry(.0006, .0016, L * .98, 8);
  quill.rotateZ(Math.PI / 2);
  quill.translate(0, .0012, 0);
  const quillMaterial = new THREE.MeshStandardMaterial({ color: "#3a3532", roughness: .5 });
  return { vane, vaneMaterial, quill, quillMaterial, map };
}

export function TableCrow({ feather: rest, reading, shadows }: { feather: { x: number; z: number; turn: number }; reading: boolean; shadows: boolean }) {
  const gltf = useGLTF(CROW_MODEL);
  const crow = useMemo(() => SkeletonUtils.clone(gltf.scene), [gltf.scene]);
  const mixer = useMemo(() => new THREE.AnimationMixer(crow), [crow]);
  const fly = useMemo(() => {
    const clip = gltf.animations.find((item) => item.name === "fly");
    return clip ? mixer.clipAction(clip) : null;
  }, [gltf.animations, mixer]);
  // Which way the model faces (body to beak), so it flies beak first.
  const facing = useMemo(() => {
    crow.updateMatrixWorld(true);
    const beak = crow.getObjectByName("beak");
    const centre = new THREE.Box3().setFromObject(crow).getCenter(new THREE.Vector3());
    const tip = beak ? beak.getWorldPosition(new THREE.Vector3()) : centre.clone().add(new THREE.Vector3(0, 0, 1));
    return Math.atan2(tip.x - centre.x, tip.z - centre.z);
  }, [crow]);
  useEffect(() => {
    // Drawn into the lamp's shadow map only: no colour, no depth, so the camera never sees it.
    crow.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.castShadow = true;
      node.frustumCulled = false;
      const hide = (material: THREE.Material) => { const own = material.clone(); own.colorWrite = false; own.depthWrite = false; return own; };
      node.material = Array.isArray(node.material) ? node.material.map(hide) : hide(node.material);
    });
    fly?.play();
    return () => { mixer.stopAllAction(); };
  }, [crow, fly, mixer]);

  const parts = useMemo(() => featherParts(), []);
  useEffect(() => () => { parts.vane.dispose(); parts.quill.dispose(); parts.map.dispose(); parts.vaneMaterial.dispose(); parts.quillMaterial.dispose(); }, [parts]);

  const bird = useRef<THREE.Group>(null);
  const feather = useRef<THREE.Group>(null);
  const pass = useRef({ next: -1, start: -1, dropped: false, fall: -1 });

  useFrame(({ clock }, delta) => {
    const now = clock.elapsedTime, state = pass.current;
    if (state.next < 0) state.next = now + 24 + Math.random() * 10; // the first pass
    const body = bird.current, quill = feather.current;
    if (!body || !quill) return;
    // Over the table, beating its wings, from one end to the other.
    if (state.start < 0 && !reading && now >= state.next) state.start = now;
    const from = PASS_FROM, to = PASS_TO;
    const s = state.start < 0 ? -1 : (now - state.start) / PASS_S;
    body.visible = shadows && s >= 0 && s <= 1;
    if (body.visible) {
      mixer.update(Math.min(delta, 1 / 20));
      body.position.lerpVectors(from, to, s);
      body.position.y += Math.sin(s * Math.PI * 2) * .03;
      body.rotation.y = Math.atan2(to.x - from.x, to.z - from.z) - facing;
    }
    if (s > 1) {
      state.start = -1;
      state.next = Infinity; // once only
      if (!state.dropped) { state.dropped = true; state.fall = now; }
    }
    // The feather: down from above the frame, rocking like a leaf, turning slowly, onto the wood.
    if (state.fall < 0) { quill.visible = false; return; }
    quill.visible = true;
    const f = Math.min((now - state.fall) / FALL_S, 1);
    const sway = Math.sin(f * Math.PI * 3.2) * (1 - f);
    quill.position.set(rest.x + sway * .12, FELT + .0015 + (1 - f) ** 1.15 * .85, rest.z + Math.cos(f * Math.PI * 2.3) * (1 - f) * .05);
    quill.rotation.set(Math.cos(f * Math.PI * 3.2) * .55 * (1 - f), rest.turn + (1 - f) * 2.4, sway * .25);
  });

  return <>
    <group ref={bird} scale={SCALE} visible={false}><primitive object={crow} /></group>
    <group ref={feather} visible={false}>
      <mesh geometry={parts.vane} material={parts.vaneMaterial} castShadow receiveShadow />
      <mesh geometry={parts.quill} material={parts.quillMaterial} castShadow />
    </group>
  </>;
}
