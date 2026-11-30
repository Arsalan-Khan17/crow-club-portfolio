/**
 * What the canal (the first scene) needs before it can open, kept free of
 * three.js so the page can ask the browser for it while the HTML is still
 * arriving (src/app/page.tsx), not only once the scene's code has run.
 */
/** Versioned: models are cached a day in the browser (next.config.ts); bump on each rebuild. */
export const CANAL_MODEL = "/models/canal.glb?v=3";
export const CANAL_SKY = "/hdri/night_sky_256.hdr";
/** The canal's bake groups; each has a lightmap, and a 512 px copy in low/ that goes on first. */
export const CANAL_BAKED = ["Block_canal_w", "Block_canal_e", "Block_harbour", "Block_front", "Block_club", "Ground", "Skyline"];
export const CANAL_LIGHTMAPS = "/lightmaps/canal";
