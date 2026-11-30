"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { canvas } from "./dossierTextures";

// The seal's radius once pressed (m), and its grid (vertices a side).
const R = .016, N = 128, SPAN = 1.25 * R;
const UNDER = -.0008; // outside the wax: tucked under the paper
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t); };
const smooth = (a: number, b: number, v: number) => ease((v - a) / (b - a));

/** The crow, as a soft mask over the die (0..1), sampled from the emblem (2300 x 1200). */
function crowMask(image: HTMLImageElement | null) {
  const size = 160;
  const [, c] = canvas(size, size);
  if (!image) return () => 0;
  const w = size * .9, h = w * 1200 / 2300;
  c.filter = "blur(.8px)";
  c.drawImage(image, (size - w) / 2, (size - h) / 2 - size * .02, w, h);
  const alpha = c.getImageData(0, 0, size, size).data;
  // u, v in -1..1 over the die's square.
  return (u: number, v: number) => {
    const x = Math.round((u * .5 + .5) * (size - 1)), y = Math.round((v * .5 + .5) * (size - 1));
    if (x < 0 || y < 0 || x >= size || y >= size) return 0;
    return alpha[(y * size + x) * 4 + 3] / 255;
  };
}

/**
 * The wax, as a height field morphing from the molten pool (base positions:
 * a glossy dome) to the pressed seal (morph target: a recessed field with the
 * crow standing in it, the die's bevelled ring, and the wax squeezed up round
 * the die's edge). Outside the wax the grid dips under the paper.
 */
function sealGeometry(image: HTMLImageElement | null) {
  const crow = crowMask(image);
  const geometry = new THREE.PlaneGeometry(SPAN * 2, SPAN * 2, N, N);
  geometry.rotateX(-Math.PI / 2); // x across, z toward the envelope's foot, y up
  const position = geometry.getAttribute("position") as THREE.BufferAttribute;
  const pressed = new Float32Array(position.array.length);
  // How light the pressed wax is (0..1): the recessed field holds shadow and dust,
  // the crow and the squeezed-up rim catch the light.
  const shade = new Float32Array(position.count);
  const DIE = .78; // the die's face, as a fraction of the seal's radius
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i), z = position.getZ(i);
    const r = Math.hypot(x, z), a = Math.atan2(z, x);
    // An uneven edge: wax never lands round.
    const edge = 1 + .06 * Math.sin(3 * a + 1) + .04 * Math.cos(5 * a) + .025 * Math.sin(9 * a + 2);
    const tm = r / (R * .8 * edge);
    position.setY(i, tm < 1 ? .0024 * Math.pow(1 - tm * tm, .45) : UNDER);
    const t = r / (R * edge);
    let h = UNDER;
    if (t < 1) {
      h = .001 + .0009 * smooth(DIE, DIE + .08, t);                    // the field, and the wax pushed up round the die
      h -= .0003 * Math.exp(-(((t - .74) / .018) ** 2));                // the die's ring
      const bird = t < DIE ? crow(x / (R * DIE), z / (R * DIE)) : 0;
      h += .0008 * bird;                                                // the crow, standing in the field
      shade[i] = t < DIE ? .68 + .32 * bird : .9 + .1 * smooth(DIE, DIE + .1, t);
      h *= Math.pow(1 - t ** 8, .5);                                    // rounded off at the edge
    }
    pressed[i * 3] = x; pressed[i * 3 + 1] = h; pressed[i * 3 + 2] = z;
  }
  geometry.computeVertexNormals();
  const target = new THREE.BufferGeometry();
  target.setAttribute("position", new THREE.BufferAttribute(pressed, 3));
  target.setIndex(geometry.getIndex());
  target.computeVertexNormals();
  geometry.morphAttributes.position = [target.getAttribute("position")];
  geometry.morphAttributes.normal = [target.getAttribute("normal")];
  target.dispose();
  // Vertex colours, set per frame between molten (even) and pressed (shade).
  geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(position.count * 3).fill(1), 3));
  return { geometry, shade };
}

/**
 * The dossier's wax seal, set and pressed with the crow, at the tip of the envelope's flap (in
 * the envelope's group, so it rides and lifts with it).
 */
export function WaxSeal3D({ crow, at }: { crow: HTMLImageElement | null; at: [number, number, number] }) {
  const { geometry, shade } = useMemo(() => sealGeometry(crow), [crow]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const wax = useRef<THREE.Mesh>(null);
  // Pressed: the morph to the impression, and its shading in the vertex colours.
  useEffect(() => {
    const color = geometry.getAttribute("color") as THREE.BufferAttribute;
    const array = color.array as Float32Array;
    for (let i = 0; i < shade.length; i += 1) array[i * 3] = array[i * 3 + 1] = array[i * 3 + 2] = shade[i];
    color.needsUpdate = true;
    if (wax.current?.morphTargetInfluences) wax.current.morphTargetInfluences[0] = 1;
  }, [geometry, shade]);

  return <group position={at}>
    <mesh ref={wax} geometry={geometry} castShadow receiveShadow morphTargetInfluences={[1]}>
      <meshPhysicalMaterial vertexColors color="#6a1410" roughness={.42} clearcoat={.35} clearcoatRoughness={.4} sheen={.3} sheenColor="#c2453a" />
    </mesh>
  </group>;
}
