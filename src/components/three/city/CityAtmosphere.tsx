"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { Quality } from "@/store/useCardScene";

type Marker = { name: string; p: [number, number, number]; watts: number; color: [number, number, number] };

function seeded(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Soft glow cards around every lamp: reads as light scattering in wet air. */
function LampHalos({ markers }: { markers: Marker[] }) {
  const texture = useMemo(() => {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const context = canvas.getContext("2d")!;
    const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, "rgba(255,190,120,0.55)");
    gradient.addColorStop(.25, "rgba(255,150,80,0.18)");
    gradient.addColorStop(1, "rgba(255,120,60,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
    const result = new THREE.CanvasTexture(canvas);
    result.colorSpace = THREE.SRGBColorSpace;
    return result;
  }, []);
  const lamps = markers.filter((marker) => marker.watts >= 40);
  return <group>
    {lamps.map((marker) => {
      const scale = 1.4 + Math.sqrt(marker.watts) * .16;
      return <sprite key={marker.name} position={marker.p} scale={[scale, scale, 1]}>
        <spriteMaterial map={texture} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={.75} fog />
      </sprite>;
    })}
  </group>;
}

/** Fine drizzle: streaks in a box that follows the camera. */
function Rain({ count }: { count: number }) {
  const lines = useRef<THREE.LineSegments>(null);
  const camera = useThree((state) => state.camera);
  const { geometry, seeds } = useMemo(() => {
    const positions = new Float32Array(count * 6);
    const seedValues = new Float32Array(count * 3);
    for (let index = 0; index < count; index += 1) {
      seedValues[index * 3] = seeded(index, 1);
      seedValues[index * 3 + 1] = seeded(index, 2);
      seedValues[index * 3 + 2] = seeded(index, 3);
    }
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return { geometry: buffer, seeds: seedValues };
  }, [count]);

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    const attribute = geometry.getAttribute("position") as THREE.BufferAttribute;
    const array = attribute.array as Float32Array;
    const size = 22;
    for (let index = 0; index < count; index += 1) {
      const sx = seeds[index * 3], sy = seeds[index * 3 + 1], sz = seeds[index * 3 + 2];
      const x = camera.position.x + (sx - .5) * size;
      const z = camera.position.z + (sz - .5) * size - 4;
      const fall = ((sy * 13 - time * 9) % 13 + 13) % 13;
      const y = camera.position.y - 6 + fall;
      array.set([x, y, z, x - .02, y - .2, z + .01], index * 6);
    }
    attribute.needsUpdate = true;
  });

  return <lineSegments ref={lines} geometry={geometry} frustumCulled={false}>
    <lineBasicMaterial color="#8da2b2" transparent opacity={.085} depthWrite={false} />
  </lineSegments>;
}

const CROW_VERTEX = /* glsl */ `
  uniform float uTime;
  attribute float aPhase;
  varying float vFog;
  void main() {
    vec3 p = position;
    // Wing tips (|x| > 0.05) flap; the body stays put.
    float flap = sin(uTime * 7.0 + aPhase * 6.2831) * smoothstep(0.05, 0.5, abs(p.x));
    p.y += flap * 0.32 * abs(p.x);
    vec4 world = instanceMatrix * vec4(p, 1.0);
    vec4 mv = modelViewMatrix * world;
    vFog = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const CROW_FRAGMENT = /* glsl */ `
  varying float vFog;
  void main() {
    float fade = clamp(1.0 - (vFog - 40.0) / 140.0, 0.25, 1.0);
    gl_FragColor = vec4(vec3(0.012, 0.012, 0.016), fade);
  }`;

/** A loose murder of crows wheeling around the Church of Barter tower. */
function Crows({ count }: { count: number }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => {
    // Body + two swept wings + tail, ~0.9 m span (crows are ~1 m).
    const shape = new Float32Array([
      0, 0, -.22, -.46, .02, .02, 0, 0, .08,
      0, 0, -.22, .46, .02, .02, 0, 0, .08,
      0, 0, .08, -.07, 0, .3, .07, 0, .3,
      0, .02, -.3, -.04, 0, -.1, .04, 0, -.1,
    ]);
    const buffer = new THREE.BufferGeometry();
    buffer.setAttribute("position", new THREE.BufferAttribute(shape, 3));
    const phases = new Float32Array(count);
    for (let index = 0; index < count; index += 1) phases[index] = seeded(index, 9);
    buffer.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phases, 1));
    return buffer;
  }, [count]);
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, vertexShader: CROW_VERTEX, fragmentShader: CROW_FRAGMENT,
    side: THREE.DoubleSide, transparent: true,
  }), []);
  const dummy = useRef(new THREE.Object3D());

  useFrame(({ clock }) => {
    const time = clock.elapsedTime;
    if (!mesh.current) return;
    (mesh.current.material as THREE.ShaderMaterial).uniforms.uTime.value = time;
    const crow = dummy.current;
    for (let index = 0; index < count; index += 1) {
      const radius = 14 + seeded(index, 4) * 16;
      const speed = .09 + seeded(index, 5) * .07;
      const angle = time * speed + seeded(index, 6) * Math.PI * 2;
      const height = 34 + seeded(index, 7) * 16 + Math.sin(time * .6 + index) * 1.5;
      // Tower at Blender (16, 118) -> three (16, -118).
      crow.position.set(16 + Math.cos(angle) * radius, height, -118 + Math.sin(angle) * radius);
      crow.rotation.set(0, -angle, Math.sin(time + index) * .25);
      crow.scale.setScalar(1.6);
      crow.updateMatrix();
      mesh.current.setMatrixAt(index, crow.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geometry, material, count]} frustumCulled={false} />;
}

export function CityAtmosphere({ quality, halos = true, rain = true }: { quality: Quality; halos?: boolean; rain?: boolean }) {
  const [markers, setMarkers] = useState<Marker[]>([]);
  useEffect(() => {
    fetch("/models/canal-markers.json").then((response) => response.json()).then((data) => setMarkers(data.lights)).catch(() => setMarkers([]));
  }, []);
  return <>
    {halos && <LampHalos markers={markers} />}
    {rain && <Rain count={quality === "low" ? 500 : 1600} />}
    <Crows count={quality === "low" ? 14 : 26} />
  </>;
}
