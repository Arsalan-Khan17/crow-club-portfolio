"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { Environment } from "@react-three/drei";
import * as THREE from "three";
import { contact } from "@/data/dossier";
import { DOSSIER } from "@/data/story";
import { RoomModel } from "../three/gambling/RoomModel";
import { RoomLights } from "../three/gambling/GamblingRoomCanvas";
import { TableCandle } from "../three/gambling/TableCandle";
import { Ledger3D } from "../three/gambling/Ledger3D";
import { Blueprint3D } from "../three/gambling/Blueprint3D";
import { VisitingCard3D } from "../three/gambling/VisitingCard3D";
import { DossierEnvelope3D } from "../three/gambling/DossierEnvelope3D";
import { Cane3D } from "../three/gambling/Cane3D";
import { PostFX } from "../three/shared/PostFX";
import { tuneRenderer } from "../three/shared/renderer";
import { Precompile } from "../three/shared/Precompile";
import { registerRenderer } from "@/store/useDebugFlags";
import { SceneBoundary } from "../three/shared/SceneBoundary";
import { FEATHER, PROJECT_LINKS, SHEET_SCALE, SPREAD, THINGS, type Thing } from "./tableLayout";
import { HOMAGE, MUSIC_CREDIT, signoffTexture } from "./signoffTexture";
import { Gramophone } from "./Gramophone";
import { ToolRoll } from "./ToolRoll";
import { TableCrow } from "./TableCrow";
import { crowEmblem } from "../three/gambling/dossierTextures";

const FELT = .7802;
const PAGES = 4; // leaves the ledger can turn: four houses, then the schooling
const SHEET_COUNT = 3; // the plans (tableLayout sheet-0..2)
type Tier = "high" | "low";

/** Screen terms back to the table: on portrait screens the table's length runs down the screen (up is -x). */
const toTable = (across: number, down: number, portrait: boolean) => (portrait ? { x: down, z: -across } : { x: across, z: down });
/** A thing's place on the table for the current layout. */
function placed(thing: Thing, portrait: boolean) {
  const [across, down, turn] = portrait ? thing.portrait : thing.landscape;
  return { ...toTable(across, down, portrait), turn: turn + (portrait ? Math.PI / 2 : 0) };
}

/**
 * The tavern table (/table): the story's own objects left on the Crow Club's
 * card table after the deal (the tool roll of skills, the ledger, the three
 * blueprints, the visiting card and the sealed dossier), lit
 * by the hanging lamp and a candle. Click anything and the camera comes down
 * over it: the ledger's pages turn, the blueprints' plans and the card's
 * lines link out, the dossier hands over the CV. Esc or Back steps away.
 */
export function TavernTable() {
  const [focus, setFocus] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [tier] = useState<Tier>(() => (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? "low" : "high"));
  const [portrait, setPortrait] = useState(() => typeof window !== "undefined" && window.matchMedia("(orientation: portrait)").matches);
  const [ready, setReady] = useState(false);
  // The render loop waits for every shader to compile in parallel (Precompile).
  const [compiled, setCompiled] = useState(false);
  const markCompiled = useCallback(() => setCompiled(true), []);
  const [whisper, setWhisper] = useState(true);
  useEffect(() => {
    if (!ready) return;
    const timer = window.setTimeout(() => setWhisper(false), 6500);
    return () => window.clearTimeout(timer);
  }, [ready]);
  useEffect(() => {
    const query = window.matchMedia("(orientation: portrait)");
    const change = () => setPortrait(query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFocus(null);
      if (focus === "ledger" && event.key === "ArrowRight") setPage((value) => Math.min(PAGES, value + 1));
      if (focus === "ledger" && event.key === "ArrowLeft") setPage((value) => Math.max(0, value - 1));
      // Reading the plans: the arrow keys go to the sheet before or after.
      const sheet = focus?.startsWith("sheet-") ? Number(focus.slice(6)) : -1;
      if (sheet >= 0 && event.key === "ArrowRight" && sheet < SHEET_COUNT - 1) setFocus(`sheet-${sheet + 1}`);
      if (sheet >= 0 && event.key === "ArrowLeft" && sheet > 0) setFocus(`sheet-${sheet - 1}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  const music = useTableMusic();

  const thing = THINGS.find((item) => item.id === focus) ?? null;
  const at = (id: string) => placed(THINGS.find((item) => item.id === id)!, portrait);
  const arrange = useMemo(() => arrangeTable(portrait), [portrait]);

  /** A click on something: pick it up, or (the ledger, once picked up) turn a page. */
  const pick = (item: Thing, event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (item.kind === "envelope") return; // it hands over the CV itself
    // With something picked up, a click on another thing in view goes straight to it (the bare table and the room step back).
    if (focus === "ledger" && item.kind === "ledger") {
      const spot = placed(item, portrait);
      const dx = event.point.x - spot.x, dz = event.point.z - spot.z;
      // Into the book's own frame: x across from the spine, z down the page.
      const side = dx * Math.cos(spot.turn) - dz * Math.sin(spot.turn);
      const down = dx * Math.sin(spot.turn) + dz * Math.cos(spot.turn);
      if (side > 0) { setPage((value) => Math.min(PAGES, value + 1)); return; }
      // The left page is the index: a click on a house's row turns to it,
      // anywhere else on that page turns back one.
      const row = indexRow(down);
      setPage((value) => (row === null ? Math.max(0, value - 1) : row));
      return;
    }
    setFocus(item.id);
  };
  const handlers = (item: Thing) => ({
    onClick: (event: ThreeEvent<MouseEvent>) => pick(item, event),
    onPointerOver: (event: ThreeEvent<PointerEvent>) => { event.stopPropagation(); setHover(item.id); if (focus !== item.id) document.body.style.cursor = "pointer"; },
    onPointerOut: () => { setHover(null); document.body.style.cursor = ""; },
  });
  const ledger = at("ledger"), visiting = at("visiting"), envelope = at("envelope");
  const sheets = [0, 1, 2].map((index) => ({ ...at(`sheet-${index}`), scale: SHEET_SCALE, live: focus === `sheet-${index}` }));

  // Scrolling out (or down) steps back from whatever is picked up.
  return <div className={`tavern-stage${focus ? " is-reading" : ""}`} onWheel={(event) => { if (focus && event.deltaY > 0) setFocus(null); }}>
    <Canvas className="tavern-canvas" onCreated={({ gl }) => { tuneRenderer(gl); registerRenderer("table", gl); }} frameloop={compiled ? "always" : "never"} flat dpr={tier === "high" ? [1, 1.75] : [.8, 1.25]} shadows={tier === "high"}
      camera={{ position: [0, 2.6, 1.5], fov: 46, near: .02, far: 40 }} gl={{ antialias: false, powerPreference: "high-performance", stencil: false }}
      onPointerMissed={() => setFocus(null)}>
      <color attach="background" args={["#030303"]} />
      <SceneBoundary label="tavern"><Suspense fallback={null}>
        <Environment files="/hdri/warm_bar_256.hdr" environmentIntensity={.07} environmentRotation={[0, 2.2, 0]} />
        <RoomLights shadows={tier === "high"} minimal={tier === "low"} />
        {/* The room and the bare table: a click there steps back from whatever is picked up. */}
        <group onClick={(event: ThreeEvent<MouseEvent>) => { if (!focus) return; event.stopPropagation(); setFocus(null); }}>
          <RoomModel arrange={arrange} />
        </group>
        <group {...handlers(THINGS[0])}><Ledger3D table={{ ...ledger, page }} /></group>
        {[0, 1, 2].map((index) => <group key={index} {...handlers(THINGS.find((item) => item.id === `sheet-${index}`)!)}>
          <Blueprint3D only={index} table={sheets} onTurn={(to) => setFocus(`sheet-${to}`)} />
        </group>)}
        <group {...handlers(THINGS.find((item) => item.id === "visiting")!)}><VisitingCard3D table={{ ...visiting, live: focus === "visiting" }} /></group>
        <group {...handlers(THINGS.find((item) => item.id === "envelope")!)}><DossierEnvelope3D table={envelope} /></group>
        <group {...handlers(THINGS.find((item) => item.id === "signoff")!)}><SignOff portrait={portrait} /></group>
        <group {...handlers(THINGS.find((item) => item.id === "cane")!)}><Cane3D table={at("cane")} /></group>
        <TableCrow feather={{ ...toTable((portrait ? FEATHER.portrait : FEATHER.landscape)[0], (portrait ? FEATHER.portrait : FEATHER.landscape)[1], portrait), turn: (portrait ? FEATHER.portrait : FEATHER.landscape)[2] + (portrait ? Math.PI / 2 : 0) }}
          reading={Boolean(focus)} shadows={tier === "high"} />
        <ToolRoll portrait={portrait} hover={hover} focus={focus} handlers={handlers} />
        <Gramophone {...(portrait ? GRAMOPHONE_PORTRAIT : GRAMOPHONE)} playing={music.playing} onToggle={music.toggle} />
        <TableCandle light at={portrait ? CANDLE_PORTRAIT : CANDLE} />
        <Coins at={portrait ? [.25, .45] : [-1.02, .06]} />
        <Ready onReady={setReady} />
        <Precompile onDone={markCompiled} />
        <PostFX quality={tier === "high" ? "high" : "low"} aoRadius={.45} bloom={.7} />
      </Suspense></SceneBoundary>
      <TableCamera focus={thing} portrait={portrait} />
    </Canvas>

    {!ready && <p className="tavern-loading">Clearing the table…</p>}
    {/* No buttons: one quiet line on arrival, then the table alone. */}
    {/* On from the first paint (it reads while the table loads, too); it fades a few seconds after the table is ready. */}
    <p className={`tavern-whisper${whisper ? "" : " is-gone"}`} aria-hidden="true">Click anything to look closer · click the table or press Esc to step back · the gramophone plays the music · the crow leads back</p>
    {/* Keyboard and screen readers: everything on the table, and every link on it. */}
    <nav className="visually-hidden tavern-keys" aria-label="On the table">
      <ul>
        {THINGS.filter((item) => item.kind !== "envelope").map((item) => <li key={item.id}><button type="button" onClick={() => setFocus(item.id)}>{item.title}</button></li>)}
        {contact.map((line) => <li key={line.label}><a href={line.href}>{line.label}: {line.value}</a></li>)}
        <li><a href={DOSSIER.href} download={DOSSIER.filename}>Download the CV (PDF)</a></li>
        {PROJECT_LINKS.map((link) => <li key={link.href}><a href={link.href} target="_blank" rel="noopener">{link.label}</a></li>)}
        <li>{HOMAGE}</li>
        <li>Music: <a href={MUSIC_CREDIT.url}>{MUSIC_CREDIT.title}, {MUSIC_CREDIT.author} ({MUSIC_CREDIT.source})</a>, licensed under <a href={MUSIC_CREDIT.licenceUrl}>{MUSIC_CREDIT.licence}</a>. Click the gramophone (or press M) to stop or start it.</li>
      </ul>
    </nav>
  </div>;
}

/**
 * The ledger's index page (dossierTextures contentsPage, 900 x 1200 px on a
 * .3 x .4 m page): row k is drawn round y = 330 + 118k px, its band running
 * from 62 px above to 34 px below. Given how far down the page (m, from the
 * spine's middle) a click landed, which row it hit: 0-3 the houses, 4 the
 * schooling, which are also the ledger's page numbers.
 */
function indexRow(down: number) {
  const y = (down + .2) / .4 * 1200;
  for (let row = 0; row <= PAGES; row += 1) {
    const centre = 330 + row * 118;
    if (y >= centre - 62 && y <= centre + 34) return row;
  }
  return null;
}
const CANDLE = new THREE.Vector3(-.13, FELT, -.5), CANDLE_PORTRAIT = new THREE.Vector3(-.8, FELT, .42);
/** The gramophone in a back corner, its horn turned to the viewer (portrait: down the screen). */
const GRAMOPHONE = { x: .98, z: -.05, turn: -.8 }, GRAMOPHONE_PORTRAIT = { x: 1.06, z: -.27, turn: Math.PI / 2 - .2 };

/** Clear the story's loose props to the table's edges, for either layout (room.glb node names). */
const arrangeTable = (portrait: boolean) => (room: THREE.Object3D) => {
  const place = (name: string, x: number, z: number) => {
    const node = room.getObjectByName(name);
    if (!node) return;
    node.position.x = x;
    node.position.z = z;
  };
  // The story's loose blades are put away: the tool roll holds this table's knives.
  for (const name of ["Dagger_Stuck", "Dagger_Far", "Knife_Arsalan"]) {
    const node = room.getObjectByName(name);
    if (node) node.visible = false;
  }
  if (portrait) place("Pocket_Watch", .1, .44);
  else place("Pocket_Watch", -.66, .07);
  place("Jug", 1.15, .47);
  place("Cigarette_Case", -1.12, .42);
  // The lamp's cage hangs between the camera and the felt here; its light
  // stays. The web build instances it with the hall lamps (build-web-assets
  // instance()), so hide only the instance over this table.
  // Its two ceiling rods (x = ±.42, in the shell's merged ironwork) would
  // cross the view from above: fold just those up into the ceiling, on a copy
  // of the geometry so the story's room keeps them.
  room.updateMatrixWorld(true);
  room.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || (node.material as THREE.Material).name !== "Room_Iron") return;
    const geometry = node.geometry.clone() as THREE.BufferGeometry;
    const position = geometry.getAttribute("position") as THREE.BufferAttribute;
    const toLocal = node.matrixWorld.clone().invert(), point = new THREE.Vector3();
    for (let i = 0; i < position.count; i += 1) {
      point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld);
      if (Math.abs(Math.abs(point.x) - .42) < .03 && Math.abs(point.z) < .03 && point.y > 1.6) {
        point.set(Math.sign(point.x) * .42, 3.99, 0).applyMatrix4(toLocal);
        position.setXYZ(i, point.x, point.y, point.z);
      }
    }
    position.needsUpdate = true;
    node.geometry = geometry;
  });
  const matrix = new THREE.Matrix4(), spot = new THREE.Vector3(), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  room.traverse((node) => {
    if (!(node instanceof THREE.InstancedMesh)) return;
    node.updateWorldMatrix(true, false);
    for (let i = 0; i < node.count; i += 1) {
      node.getMatrixAt(i, matrix);
      spot.setFromMatrixPosition(matrix).applyMatrix4(node.matrixWorld);
      if (Math.abs(spot.x) < .4 && Math.abs(spot.z) < .4 && spot.y > 1.4) {
        node.setMatrixAt(i, hidden);
        node.instanceMatrix.needsUpdate = true;
      }
    }
  });
};

/** Mounts once everything in the Suspense boundary has loaded: the table is ready. */
function Ready({ onReady }: { onReady: (ready: boolean) => void }) {
  useEffect(() => onReady(true), [onReady]);
  return null;
}

function seeded(index: number, salt: number) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** A spill of gold coins, a few stacked, at the table's edge. */
function Coins({ at }: { at: [number, number] }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const count = 15;
  useEffect(() => {
    const coin = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const stacked = i < 5;
      const angle = seeded(i, 1) * Math.PI * 2, radius = stacked ? 0 : .02 + seeded(i, 2) * .07;
      coin.position.set(at[0] + Math.cos(angle) * radius + (stacked ? seeded(i, 5) * .002 : 0), FELT + .0021 + (stacked ? i * .0024 + .003 : .0016), at[1] + Math.sin(angle) * radius);
      coin.rotation.set((stacked ? 0 : (seeded(i, 3) - .5) * .12), seeded(i, 4) * 6, 0);
      coin.updateMatrix();
      mesh.current?.setMatrixAt(i, coin.matrix);
    }
    if (mesh.current) mesh.current.instanceMatrix.needsUpdate = true;
  }, [at]);
  return <instancedMesh ref={mesh} args={[undefined, undefined, count]} castShadow receiveShadow>
    <cylinderGeometry args={[.0125, .0125, .0022, 24]} />
    <meshStandardMaterial color="#b8913d" metalness={1} roughness={.32} />
  </instancedMesh>;
}

function TableCamera({ focus, portrait }: { focus: Thing | null; portrait: boolean }) {
  const goal = useMemo(() => ({ position: new THREE.Vector3(), target: new THREE.Vector3(), up: new THREE.Vector3() }), []);
  const aim = useMemo(() => ({ eye: new THREE.Vector3(), matrix: new THREE.Matrix4(), turn: new THREE.Quaternion(), from: new THREE.Vector3(), facing: new THREE.Quaternion(), lean: new THREE.Vector2() }), []);
  // One move per pick (in, out, or on to another thing): from where the camera is to the new view.
  const move = useRef({ to: undefined as Thing | null | undefined, t: 4 });
  useFrame(({ camera, size, pointer }, elapsed) => {
    frame(goal, focus, portrait, camera as THREE.PerspectiveCamera, size.width / size.height);
    const state = move.current;
    if (state.to !== focus) {
      // The first frame starts there; every later change sets off from the camera's place.
      state.t = state.to === undefined ? 4 : 0;
      state.to = focus;
      aim.from.copy(camera.position);
      aim.facing.copy(camera.quaternion);
    }
    // A slow frame (a texture uploading) moves it no further than a quick one would: no jump.
    state.t = Math.min(state.t + Math.min(elapsed, 1 / 30), 4);
    // The table's unhurried glide (quick away, settling slowly), the same both ways.
    const k = state.t >= 4 ? 1 : 1 - Math.exp(-3.4 * state.t);
    // Over the overview the pointer sways the view a little; it comes in as the step back ends.
    aim.lean.lerp(pointer, 1 - Math.exp(-Math.min(elapsed, 1 / 30) * 3));
    const sway = focus ? 0 : k;
    aim.eye.set(goal.position.x + aim.lean.x * .04 * sway, goal.position.y, goal.position.z - aim.lean.y * .03 * sway);
    // Its facing eases as a whole (a quaternion), not as a look-at point and an up: looking
    // straight down, an up easing toward the sky would line up with the view and spin the frame.
    aim.turn.setFromRotationMatrix(aim.matrix.lookAt(aim.eye, goal.target, goal.up));
    camera.position.lerpVectors(aim.from, aim.eye, k);
    camera.quaternion.slerpQuaternions(aim.facing, aim.turn, k);
  });
  return null;
}

/**
 * Where the camera should be, in screen terms so both layouts share it.
 * Overview: over the whole spread, tipped a little toward the viewer on
 * landscape screens. Picked up: straight down over the thing, print upright,
 * filling most of the screen (on phones, the ledger frames its right-hand
 * page, where the house being read is).
 */
function frame(goal: { position: THREE.Vector3; target: THREE.Vector3; up: THREE.Vector3 }, focus: Thing | null, portrait: boolean, camera: THREE.PerspectiveCamera, aspect: number) {
  const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  if (!focus) {
    const box = portrait ? SPREAD.portrait : SPREAD.landscape;
    const across = box.a1 - box.a0, down = box.d1 - box.d0;
    const centre = toTable((box.a0 + box.a1) / 2, (box.d0 + box.d1) / 2, portrait);
    let distance = Math.max(down * 1.04 / (2 * tan), across * 1.03 / (2 * tan * aspect));
    goal.target.set(centre.x, FELT, centre.z);
    if (portrait) {
      distance = Math.min(distance, 2.85); // under the beams
      goal.position.set(centre.x + .02, FELT + distance, centre.z);
      goal.up.set(-1, 0, 0);
    } else {
      const tilt = THREE.MathUtils.degToRad(14);
      goal.position.set(centre.x, FELT + distance * Math.cos(tilt), centre.z + distance * Math.sin(tilt));
      goal.up.set(0, 1, 0);
    }
    return;
  }
  const spot = placed(focus, portrait);
  const [across, down] = portrait ? focus.portrait : focus.landscape;
  const depth = focus.size[1];
  let width = focus.size[0], offset = 0;
  if (focus.kind === "ledger" && portrait) { width = .32; offset = .15; }
  const centre = toTable(across + offset, down, portrait);
  const printTop = new THREE.Vector3(-Math.sin(spot.turn), 0, -Math.cos(spot.turn));
  const fit = (across: number, down: number) => Math.max(down * 1.15 / (2 * tan), across * 1.15 / (2 * tan * aspect), .14);
  let distance = fit(width, depth);
  // A plan sheet is long and low; on a tall screen, upright, it would fill only a strip across it.
  // Turned a quarter (its top to the screen's right, its lines running down), its long side runs down the screen, about twice as large.
  const sideways = focus.kind === "sheet" && fit(depth, width) < distance * .8;
  if (sideways) distance = fit(depth, width);
  goal.target.set(centre.x, FELT, centre.z);
  goal.position.copy(goal.target).add(new THREE.Vector3(0, distance, 0));
  goal.up.copy(sideways ? new THREE.Vector3(-Math.cos(spot.turn), 0, Math.sin(spot.turn)) : printTop);
}

/**
 * The table's music (this page only): "Lost Time" by Kevin MacLeod, CC BY 4.0
 * (credited on the Crow Club's sheet), played on the gramophone. Browsers
 * allow sound only after the visitor does something, so the record starts on
 * arrival when it can, else on the first click, tap or key, fading in; it loops and rests while
 * the tab is hidden. The gramophone (or M) stops and restarts it.
 */
function useTableMusic() {
  const [playing, setPlaying] = useState(false);
  const control = useRef<{ toggle: () => void } | null>(null);
  useEffect(() => {
    const audio = new Audio("/audio/lost-time.mp3");
    audio.loop = true;
    audio.preload = "auto";
    audio.volume = 0;
    const LEVEL = .28;
    let frame = 0, started = false, startedAt = 0, wanted = false;
    const fade = (to: number, then?: () => void) => {
      cancelAnimationFrame(frame);
      const step = () => {
        audio.volume = to > audio.volume ? Math.min(to, audio.volume + .004) : Math.max(to, audio.volume - .01);
        if (audio.volume !== to) frame = requestAnimationFrame(step); else then?.();
      };
      step();
    };
    // The record turns when this audio element is actually sounding, not when
    // it is merely asked to: a refused or interrupted play() leaves it still.
    // (Listening to this element only means a discarded player, such as the
    // one React's dev mode mounts and drops, cannot stop the record.)
    const onPlaying = () => { if (wanted) setPlaying(true); };
    const onPause = () => setPlaying(false);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("pause", onPause);
    const play = () => {
      wanted = true;
      audio.play().then(() => fade(LEVEL)).catch(() => { wanted = false; started = false; });
    };
    // Stopping shows at once (the needle lifts as the music fades).
    const stop = () => { wanted = false; setPlaying(false); fade(0, () => audio.pause()); };
    const start = () => {
      if (started) return;
      started = true;
      startedAt = performance.now();
      play();
    };
    // The same click that first starts the record must not also stop it.
    const toggle = () => {
      if (!started) { start(); return; }
      if (performance.now() - startedAt < 500) return;
      if (wanted) stop(); else play();
    };
    control.current = { toggle };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "m" || event.key === "M") { if (!started) start(); else toggle(); return; }
      start();
    };
    const onVisible = () => { if (!wanted) return; if (document.hidden) audio.pause(); else void audio.play().catch(() => undefined); };
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", onKey);
    // Straight away if the browser allows it (it does when the visitor came
    // from the story or the menu); otherwise on their first click or key.
    start();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelAnimationFrame(frame);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("pause", onPause);
      audio.pause();
      control.current = null;
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);
  return { playing, toggle: () => control.current?.toggle() };
}
/** The Crow Club's sheet: the motto, the red stamp, and the credits. */
function SignOff({ portrait }: { portrait: boolean }) {
  const [art, setArt] = useState<{ texture: THREE.Texture; aspect: number } | null>(null);
  useEffect(() => {
    let alive = true;
    const scope = document.querySelector(".tavern") ?? document.documentElement;
    const read = (name: string) => getComputedStyle(scope).getPropertyValue(name).trim();
    Promise.all([
      document.fonts.load(`78px ${read("--font-slab")}`), document.fonts.load(`italic 26px ${read("--font-fell")}`), document.fonts.load(`50px ${read("--font-fell-sc")}`),
      crowEmblem().catch(() => null),
    ]).catch(() => [null, null, null, null]).then((loaded) => {
      if (alive) setArt(signoffTexture(scope, (loaded?.[3] as HTMLImageElement | null) ?? null));
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => () => art?.texture.dispose(), [art]);
  if (!art) return null;
  const thing = THINGS.find((item) => item.id === "signoff")!;
  const spot = placed(thing, portrait);
  const width = thing.size[0];
  return <group position={[spot.x, FELT + .0006, spot.z]} rotation-y={spot.turn}>
    <mesh rotation-x={-Math.PI / 2} receiveShadow castShadow>
      <planeGeometry args={[width, width * art.aspect]} />
      <meshStandardMaterial map={art.texture} alphaTest={.5} roughness={.92} />
    </mesh>
  </group>;
}
