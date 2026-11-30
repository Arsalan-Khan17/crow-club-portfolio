import * as THREE from "three";

/**
 * Baked lightmaps from tools/blender/bake_export.py.
 *
 * Each PNG/WebP stores Cycles diffuse irradiance E (direct + indirect, no
 * albedo) as y = sqrt(E / (E + 1)) so an 8-bit image can hold the HDR range
 * of a lamp-lit night. The shader patch below inverts that:
 *   t = y^2,  E = t / (1 - t)
 * three.js shades indirect diffuse as irradiance * albedo / PI while Cycles'
 * bake equals irradiance * albedo, so intensity PI keeps the two in step.
 */
const DECODE = /* glsl */ `
  vec3 lmT = lightMapTexel.rgb * lightMapTexel.rgb;
  vec3 lightMapIrradiance = lmT / max(vec3(1.0) - lmT, vec3(0.004)) * lightMapIntensity;`;

const loader = new THREE.TextureLoader();
const cache = new Map<string, Promise<THREE.Texture>>();

function loadLightmap(url: string) {
  if (!cache.has(url)) {
    cache.set(url, loader.loadAsync(url).then((texture) => {
      texture.flipY = false; // glTF UV convention
      texture.colorSpace = THREE.NoColorSpace; // encoded data, not colour
      texture.channel = 1; // TEXCOORD_1 -> uv1
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      return texture;
    }));
  }
  return cache.get(url)!;
}

function patch(material: THREE.MeshStandardMaterial) {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <lights_fragment_maps>",
        THREE.ShaderChunk.lights_fragment_maps.replace(
          "vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;",
          DECODE,
        ),
      )
      // Direct diffuse from real-time lights is already in the bake; keep only
      // their specular so lamps still glint on varnish and wet stone.
      .replace(
        "#include <lights_fragment_end>",
        "#include <lights_fragment_end>\n  reflectedLight.directDiffuse *= 0.0;",
      );
  };
  material.customProgramCacheKey = () => "kd-lightmap-v2";
}

/**
 * Attach lightmaps to every mesh whose name (or ancestor's name) is a key of
 * `groups`. Materials are cloned per group because Blender shares materials
 * across bake groups while each group owns its own lightmap atlas.
 *
 * The 512 px copies (low/, scripts/build-web-assets.mjs) go on first and the
 * promise settles once they are on, so a scene can open on them; each full
 * lightmap replaces its copy as it arrives (same texture slot and UV channel,
 * so no shader recompiles). Without the copies, the full ones are awaited.
 */
export async function applyLightmaps(root: THREE.Object3D, baseUrl: string, groups: string[], intensity = Math.PI) {
  const full = (name: string) => loadLightmap(`${baseUrl}/${name}.webp`);
  let first: THREE.Texture[];
  let progressive = true;
  try {
    first = await Promise.all(groups.map((name) => loadLightmap(`${baseUrl}/low/${name}.webp`)));
  } catch {
    progressive = false;
    first = await Promise.all(groups.map(full));
  }
  const materials = new Map<string, THREE.MeshStandardMaterial[]>(groups.map((name) => [name, []]));
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.geometry.getAttribute("uv1")) return;
    let owner: THREE.Object3D | null = object;
    while (owner && !materials.has(owner.name)) owner = owner.parent;
    if (!owner) return;
    const source = object.material as THREE.MeshStandardMaterial;
    // Self-lit glass (lit windows) carries its own light; a lightmap would only add bake noise.
    if (source.emissiveMap && source.emissiveIntensity > 0 && source.emissive.getHex() !== 0) return;
    const material = source.clone();
    material.lightMap = first[groups.indexOf(owner.name)];
    material.lightMapIntensity = intensity;
    patch(material);
    object.material = material;
    materials.get(owner.name)!.push(material);
  });
  if (!progressive) return;
  for (const name of groups) {
    full(name).then((texture) => {
      for (const material of materials.get(name)!) material.lightMap = texture;
    }).catch((error) => console.error("lightmap", name, error));
  }
}

/** Image-based light still adds specular sheen; damp its diffuse share on baked surfaces. */
export function setEnvIntensity(root: THREE.Object3D, value: number) {
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) if ("envMapIntensity" in material) (material as THREE.MeshStandardMaterial).envMapIntensity = value;
    }
  });
}

/**
 * Mesh compression re-centres each node on its bounds, so a door's own origin
 * is no longer its hinge. Re-parent it under a pivot placed on the hinge.
 */
export function hingeOn(root: THREE.Object3D, name: string, hinge: THREE.Vector3) {
  const leaf = root.getObjectByName(name);
  if (!leaf?.parent) return null;
  root.updateMatrixWorld(true);
  const pivot = new THREE.Group();
  pivot.name = `${name}_Hinge`;
  pivot.position.copy(hinge);
  leaf.parent.add(pivot);
  pivot.updateMatrixWorld(true);
  pivot.attach(leaf);
  return pivot;
}
