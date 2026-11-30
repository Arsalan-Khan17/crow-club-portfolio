"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import * as THREE from "three";

const FELT = .7802;
const BASE = { w: .24, h: .085, d: .24 };
const PLATTER_Y = BASE.h + .006;
const RECORD_R = .1;

/** The record's face: fine grooves in black shellac, a red label with the Club's name. */
function recordTexture() {
  const size = 512, centre = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d")!;
  c.fillStyle = "#0b0a0a";
  c.fillRect(0, 0, size, size);
  for (let r = centre - 6; r > 70; r -= 2.2) {
    c.strokeStyle = `rgba(255, 255, 255, ${.025 + (Math.sin(r * .9) + 1) * .02})`;
    c.lineWidth = 1;
    c.beginPath(); c.arc(centre, centre, r, 0, Math.PI * 2); c.stroke();
  }
  // A sheen band, so the turning is visible.
  const sheen = c.createLinearGradient(0, 0, size, size);
  sheen.addColorStop(.42, "rgba(255, 255, 255, 0)");
  sheen.addColorStop(.5, "rgba(255, 255, 255, .09)");
  sheen.addColorStop(.58, "rgba(255, 255, 255, 0)");
  c.fillStyle = sheen;
  c.beginPath(); c.arc(centre, centre, centre - 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#7a1f1c";
  c.beginPath(); c.arc(centre, centre, 66, 0, Math.PI * 2); c.fill();
  c.strokeStyle = "#c9a45c";
  c.lineWidth = 2;
  c.beginPath(); c.arc(centre, centre, 60, 0, Math.PI * 2); c.stroke();
  c.fillStyle = "#e6cf98";
  c.textAlign = "center";
  c.font = "600 17px Georgia, serif";
  c.fillText("CROW CLUB", centre, centre - 22);
  c.font = "italic 13px Georgia, serif";
  c.fillText("Ketterdam", centre, centre + 34);
  c.fillStyle = "#111";
  c.beginPath(); c.arc(centre, centre, 5, 0, Math.PI * 2); c.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The horn's flare: a lathe profile from the narrow throat to the wide bell. */
function hornGeometry() {
  const points: THREE.Vector2[] = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    points.push(new THREE.Vector2(.011 + .12 * Math.pow(t, 2.6), t * .24));
  }
  return new THREE.LatheGeometry(points, 40);
}

/**
 * A wind-up gramophone on the corner of the table, the tavern's music. Its
 * record turns while the music plays; a click lifts the needle and the record
 * runs down, another sets it playing again. The horn rises from behind the
 * cabinet, its bell open to the ceiling, so from above the record shows.
 */
export function Gramophone({ x, z, turn, playing, onToggle }: { x: number; z: number; turn: number; playing: boolean; onToggle: () => void }) {
  const record = useMemo(() => recordTexture(), []);
  const horn = useMemo(() => hornGeometry(), []);
  useEffect(() => () => { record.dispose(); horn.dispose(); }, [record, horn]);
  const brass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#c09a5e", metalness: .65, roughness: .38, side: THREE.DoubleSide }), []);
  const wood = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5a3420", roughness: .5 }), []);
  useEffect(() => () => { brass.dispose(); wood.dispose(); }, [brass, wood]);
  const disc = useRef<THREE.Mesh>(null);
  const arm = useRef<THREE.Group>(null);
  const speed = useRef(0);

  useFrame((_, delta) => {
    // 78 rpm when playing; it winds down rather than stopping dead.
    speed.current = THREE.MathUtils.damp(speed.current, playing ? 78 / 60 * Math.PI * 2 : 0, playing ? 3 : 1.2, delta);
    if (disc.current) disc.current.rotation.y -= speed.current * delta;
    if (arm.current) {
      // Swung in over the grooves and lowered while playing; lifted and parked otherwise.
      arm.current.rotation.y = THREE.MathUtils.damp(arm.current.rotation.y, playing ? .32 : -.25, 4, delta); // needle mid-grooves / parked off the record
      arm.current.rotation.z = THREE.MathUtils.damp(arm.current.rotation.z, playing ? 0 : .12, 4, delta);
    }
  });

  const click = (event: ThreeEvent<MouseEvent>) => { event.stopPropagation(); onToggle(); };
  return <group position={[x, FELT, z]} rotation-y={turn}
    onClick={click}
    onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = "pointer"; }}
    onPointerOut={() => { document.body.style.cursor = ""; }}>
    {/* The cabinet, with a brass rim and four small feet. */}
    <mesh material={wood} position-y={BASE.h / 2 + .008} castShadow receiveShadow><boxGeometry args={[BASE.w, BASE.h, BASE.d]} /></mesh>
    <mesh material={brass} position-y={BASE.h + .009}><boxGeometry args={[BASE.w + .006, .003, BASE.d + .006]} /></mesh>
    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => <mesh key={`${sx}${sz}`} material={wood} position={[sx * (BASE.w / 2 - .02), .004, sz * (BASE.d / 2 - .02)]}><cylinderGeometry args={[.012, .014, .008, 12]} /></mesh>)}
    {/* The crank on the side. */}
    <group position={[BASE.w / 2 + .004, BASE.h * .55, 0]}>
      <mesh material={brass} rotation-z={Math.PI / 2} position-x={.012}><cylinderGeometry args={[.004, .004, .024, 8]} /></mesh>
      <mesh material={brass} position={[.024, -.022, 0]}><boxGeometry args={[.004, .048, .006]} /></mesh>
      <mesh material={wood} position={[.032, -.044, 0]} rotation-z={Math.PI / 2}><cylinderGeometry args={[.006, .006, .02, 10]} /></mesh>
    </group>
    {/* The platter and the record on it. */}
    <mesh material={brass} position-y={PLATTER_Y + .008}><cylinderGeometry args={[RECORD_R + .004, RECORD_R + .004, .004, 48]} /></mesh>
    <mesh ref={disc} position-y={PLATTER_Y + .0115} castShadow receiveShadow>
      <cylinderGeometry args={[RECORD_R, RECORD_R, .002, 64]} />
      <meshStandardMaterial attach="material-0" color="#0b0a0a" roughness={.3} />
      <meshStandardMaterial attach="material-1" map={record} roughness={.28} metalness={.1} />
      <meshStandardMaterial attach="material-2" color="#0b0a0a" />
    </mesh>
    {/* The tonearm: a pivot at the back corner, a brass arm, the soundbox and needle. */}
    <group ref={arm} position={[BASE.w / 2 - .03, PLATTER_Y + .03, -BASE.d / 2 + .03]} rotation-y={-.25}>
      <mesh material={brass} position-y={-.012}><cylinderGeometry args={[.008, .01, .024, 12]} /></mesh>
      <mesh material={brass} position-x={-.075} rotation-z={Math.PI / 2}><cylinderGeometry args={[.0045, .0045, .15, 10]} /></mesh>
      <mesh material={brass} position={[-.152, -.008, 0]} rotation-x={Math.PI / 2}><cylinderGeometry args={[.018, .018, .01, 20]} /></mesh>
      <mesh position={[-.152, -.022, 0]}><coneGeometry args={[.002, .012, 6]} /><meshStandardMaterial color="#888" metalness={1} roughness={.3} /></mesh>
    </group>
    {/* The neck rising from the back, and the great horn turned to the room. */}
    <mesh material={brass} position={[0, BASE.h + .07, -BASE.d / 2 - .012]}><cylinderGeometry args={[.01, .012, .13, 12]} /></mesh>
    <mesh geometry={horn} material={brass} position={[0, BASE.h + .13, -BASE.d / 2 - .012]} rotation-x={-.18} castShadow />
    {/* A little warm light of its own, so the brass reads at the table's end. */}
    <pointLight position={[0, .45, .22]} color="#ffc27a" intensity={.2} distance={.9} decay={2} />
  </group>;
}
