// Turn Blender exports into web assets.
//   node scripts/build-web-assets.mjs canal|room|actors|toolroll|cane
// - GLB: textures re-encoded as WebP and sized by how close the camera gets
//   (1024 px for what is seen up close, 512 px for everything else), meshopt
//   geometry. Lightmap UVs (TEXCOORD_1) are kept even though no glTF material
//   uses them, and meshes are neither joined nor palettised so per-object
//   lightmaps still map.
// - The canal drops its normal maps: its light is baked, and at night, from
//   the quay, they cost download and GPU memory without showing.
// - Heavy unbaked props are simplified (SIMPLIFY below).
// - Lightmaps: encoded PNGs -> WebP (they are smooth data); the canal's capped at 2048 px.
//   Each also gets a 512 px copy in low/, which the page shows first (applyLightmaps) so the
//   scene can open before the full lightmaps have arrived.
import { mkdir, readdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { dedup, instance, meshopt, prune, resample, simplifyPrimitive, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

const scene = process.argv[2];
if (!["canal", "room", "actors", "toolroll", "cane"].includes(scene)) throw new Error("usage: build-web-assets.mjs canal|room|actors|toolroll|cane");
const root = path.resolve(import.meta.dirname, "..");
const raw = path.join(root, "assets", "build", `${scene}-raw.glb`);
const out = path.join(root, "public", "models", `${scene}.glb`);

/** Textures kept at 1024 px: what the camera sees from arm's length. */
const NEAR = {
  canal: /window_lit_atlas|crow_club_sign/,
  room: /wood_table_worn|painted_wooden_chair|rough_wood/,
  actors: /$^/,
  // The tool roll is read up close: its worn leather keeps 4096 px (below).
  toolroll: /ToolRoll_|toolroll_/,
  cane: /$^/, // untextured: its tarnish is in its vertex colours
}[scene];
/**
 * Simplification of heavy unbaked props: the canal's (ships, pier, rigging)
 * are only ever seen from the quays, so they go harder than the room's.
 */
const SIMPLIFY = { canal: { over: 3000, ratio: .3, error: .03 }, room: { over: 15000, ratio: .5, error: .002 }, actors: null, toolroll: { over: 12000, ratio: .45, error: .001 }, cane: null }[scene];
/** Meshes never simplified: baked groups (their lightmap UVs), figures, water. */
const KEEP_SHAPE = /^(Block_|Ground|Skyline|Room_|Water|Figure|Person|Actor|Roll_)/;
/** Except the canal's people on the quays (seen from the water, never close): simplified gently. */
const PEOPLE = scene === "canal" ? { name: /^(Figure|Person)/, over: 2000, ratio: .45, error: .004 } : null;

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
const doc = await io.read(raw);

if (scene === "canal") for (const material of doc.getRoot().listMaterials()) material.setNormalTexture(null);

// Instancing only from 5 copies (as before): named props the app moves or
// restyles (Dagger_Far, chairs, stools) must keep their own nodes.
await doc.transform(dedup(), instance({ min: 5 }), weld());
let simplified = 0;
for (const mesh of doc.getRoot().listMeshes()) {
  const verts = mesh.listPrimitives().reduce((sum, prim) => sum + (prim.getAttribute("POSITION")?.getCount() ?? 0), 0);
  if (PEOPLE && PEOPLE.name.test(mesh.getName()) && verts >= PEOPLE.over) {
    for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: PEOPLE.ratio, error: PEOPLE.error });
    simplified += 1;
    continue;
  }
  if (!SIMPLIFY || verts < SIMPLIFY.over || KEEP_SHAPE.test(mesh.getName())) continue;
  for (const prim of mesh.listPrimitives()) simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: SIMPLIFY.ratio, error: SIMPLIFY.error });
  simplified += 1;
}
console.log(`simplified ${simplified} heavy meshes`);
// Matched to each texture's name or URI: ".+" so the empty URI of a texture embedded in a
// GLB does not match, which sent the near textures down to 512 px as well.
const far = new RegExp(`^(?!.*(${NEAR.source})).+$`);
await doc.transform(
  resample(),
  prune({ keepAttributes: true, keepLeaves: false }),
  // The tool roll is a story close-up: its leather at 4096 px, for the marks burned into its
  // pockets (each ~6 cm, their lettering small); its tools, a third of the frame at most, stay 512.
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 82, resize: scene === "toolroll" ? [4096, 4096] : [1024, 1024], pattern: NEAR }),
  textureCompress({ encoder: sharp, targetFormat: "webp", quality: 80, resize: [512, 512], pattern: far }),
  // "high": meshopt's filtered (lossy, octahedral-normal) encoding; about 12% less over the wire
  // than "medium" after brotli (canal 5.57 -> 4.82 MB, room 8.04 -> 7.06 MB, measured 2026-11-26).
  meshopt({ encoder: MeshoptEncoder, level: "high" }),
);
await io.write(out, doc);
console.log(`${path.relative(root, out)}: ${((await stat(out)).size / 1e6).toFixed(1)} MB`);

// The actors (morph-target characters), the tool roll and the cane carry no lightmaps.
if (scene === "actors" || scene === "toolroll" || scene === "cane") process.exit(0);
const lightmaps = path.join(root, "public", "lightmaps", scene);
for (const file of (await readdir(lightmaps)).filter((name) => name.endsWith(".png"))) {
  const source = path.join(lightmaps, file);
  const target = source.replace(/\.png$/, ".webp");
  // The canal's lightmaps are seen from the quays: 2048 px is enough (measured
  // against 4096 in screenshots), at under half the download.
  const image = sharp(source);
  if (scene === "canal" && ((await image.metadata()).width ?? 0) > 2048) image.resize(2048, 2048, { kernel: "lanczos3" });
  await image.webp({ quality: 88, effort: 6 }).toFile(target);
  await rm(source);
  console.log(`${file} -> ${((await stat(target)).size / 1e6).toFixed(2)} MB`);
}
// The low copies, rebuilt from whatever full lightmaps are there.
await mkdir(path.join(lightmaps, "low"), { recursive: true });
for (const file of (await readdir(lightmaps)).filter((name) => name.endsWith(".webp"))) {
  const target = path.join(lightmaps, "low", file);
  await sharp(path.join(lightmaps, file)).resize(512, 512, { fit: "inside", kernel: "lanczos3" }).webp({ quality: 85, effort: 6 }).toFile(target);
  console.log(`low/${file}: ${((await stat(target)).size / 1e3).toFixed(0)} KB`);
}
