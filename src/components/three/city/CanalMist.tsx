"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

function seeded(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Soft, tileable patches of mist (white; alpha in the patches). */
function patchTexture() {
  const size = 256, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  for (let i = 0; i < 46; i += 1) {
    const x = seeded(i, 1) * size, y = seeded(i, 2) * size, r = 26 + seeded(i, 3) * 70, a = .12 + seeded(i, 4) * .22;
    // Drawn at each wrap-around offset so the texture tiles without seams.
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) {
      const gradient = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gradient.addColorStop(0, `rgba(255, 255, 255, ${a})`);
      gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
      g.fillStyle = gradient;
      g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Alpha that fades to nothing at a sheet's edges (alphaMap reads green), so no edge shows. */
function edgeTexture() {
  const size = 64, canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(size, size);
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const edge = Math.min(x, y, size - 1 - x, size - 1 - y) / (size * .18);
    const v = Math.round(255 * Math.min(1, edge) ** 1.5);
    image.data.set([v, v, v, 255], (y * size + x) * 4);
  }
  g.putImageData(image, 0, 0);
  return new THREE.CanvasTexture(canvas);
}

/**
 * The stretches of water that carry mist (three.js coords, water at y = 0,
 * quay tops at 1.5): the canal (|x| < 7, z -78..20) and the harbour basin
 * (|x| < 28, z 20..80), from tools/blender/build_canal.py. Mist stays below
 * the quay tops, so it pools between the walls instead of crossing them.
 */
const SHEETS = [
  { width: 14, length: 98, z: -29, repeat: [1.4, 9] as const },
  { width: 56, length: 60, z: 50, repeat: [5, 5.5] as const },
];
/** Three layers, thinning with height, each drifting its own way. Kept faint: the water must stay blue-black. */
const LAYERS = [
  { y: .25, opacity: .15, drift: [.0035, .009] },
  { y: .7, opacity: .09, drift: [-.004, .006] },
  { y: 1.2, opacity: .05, drift: [.002, .012] },
];

/** Low mist on the canal at night. High tier only: transparent overdraw costs phones. */
export function CanalMist() {
  const edge = useMemo(() => edgeTexture(), []);
  const layers = useMemo(() => {
    const base = patchTexture();
    return LAYERS.map((layer, index) => ({
      ...layer,
      sheets: SHEETS.map((sheet) => {
        const map = base.clone(); // shares the image; own offset and repeat
        map.repeat.set(sheet.repeat[0], sheet.repeat[1]);
        map.offset.set(seeded(index, 5), seeded(index, 6));
        return { ...sheet, map };
      }),
    }));
  }, []);
  useEffect(() => () => {
    edge.dispose();
    layers.forEach((layer) => layer.sheets.forEach((sheet) => sheet.map.dispose()));
  }, [edge, layers]);

  // Drifted each frame through a ref (the hook rules forbid mutating memo values).
  const drifting = useRef(layers);
  useFrame((_, delta) => {
    for (const layer of drifting.current) for (const sheet of layer.sheets) {
      sheet.map.offset.x += layer.drift[0] * delta;
      sheet.map.offset.y += layer.drift[1] * delta;
    }
  });

  return <group>
    {layers.map((layer, l) => layer.sheets.map((sheet, s) => <mesh key={`${l}-${s}`} rotation-x={-Math.PI / 2} position={[0, layer.y, sheet.z]} renderOrder={1}>
      <planeGeometry args={[sheet.width, sheet.length]} />
      <meshBasicMaterial color="#5b6b7b" map={sheet.map} alphaMap={edge} transparent opacity={layer.opacity} depthWrite={false} fog />
    </mesh>))}
  </group>;
}
