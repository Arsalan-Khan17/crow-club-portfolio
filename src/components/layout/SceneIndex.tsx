"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useCardScene } from "@/store/useCardScene";
import { useArrivalScene } from "@/store/useArrivalScene";
import { ACTS, STORY_END } from "@/data/story";
import { jumpTo } from "@/hooks/useSceneScroll";

type Scene = { label: string; numeral?: string; section: "arrival" | "room"; at: number };

/** Every scene a visitor can jump to, as scroll progress within its section. */
const SCENES: Scene[] = [
  { label: "The Crow", section: "arrival", at: 0 },
  { label: "Ketterdam", section: "arrival", at: .16 },
  { label: "The Crow Club", section: "arrival", at: .78 },
  ...ACTS.map((act) => ({ label: act.title, numeral: act.numeral, section: "room" as const, at: act.from + .004 })),
];

/** A torn top and bottom edge for the playbill (clip-path), the same on server and client. */
const POSTER_EDGE = (() => {
  let state = 1871;
  const rand = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const steps = 22, points: string[] = [];
  for (let i = 0; i <= steps; i += 1) points.push(`${(i / steps * 100).toFixed(1)}% ${(rand() * 8).toFixed(1)}px`);
  for (let i = steps; i >= 0; i -= 1) points.push(`${(i / steps * 100).toFixed(1)}% calc(100% - ${(rand() * 10).toFixed(1)}px)`);
  return `polygon(${points.join(", ")})`;
})();

function scrollTarget(scene: Scene) {
  const element = document.getElementById(scene.section === "arrival" ? "arrival-journey" : "card-journey");
  if (!element) return 0;
  const top = element.getBoundingClientRect().top + window.scrollY;
  return top + (element.offsetHeight - window.innerHeight) * scene.at;
}

/**
 * The chapter index: the Club's playbill, dropped from the crow sigil: every
 * scene like a theatre programme (plus the table and the short version), the
 * current one marked in red ink; choosing one cuts there (a brief fade to black
 * rather than flying through everything). Once the story has played out the
 * sigil glows, to say where the rest of the night is.
 */
/**
 * here: the page this hand is dealt on when it is not the story (the table or
 * the short version). There the scene cards lead back into the story at that
 * scene (/?scene=n), and the page's own card is the one raised.
 */
export function SceneIndex({ here }: { here?: "table" | "brief" } = {}) {
  const roomProgress = useCardScene((state) => state.progress);
  const arrival = useArrivalScene((state) => state.progress);
  const handoff = useArrivalScene((state) => state.handoff);
  const [fading, setFading] = useState(false);
  const [open, setOpen] = useState(false);
  const introDone = useArrivalScene((state) => state.introDone);
  const canalReady = useArrivalScene((state) => state.canalReady);
  const ended = !here && roomProgress > STORY_END;

  // Esc or a click elsewhere closes the index opened from the sigil.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest(".scene-poster, .scene-sigil")) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onDown); };
  }, [open]);

  // Which scene the visitor is in now (last one whose start has passed).
  const inRoom = handoff >= 1 || roomProgress > 0;
  let current = here ? -1 : 0;
  if (!here) SCENES.forEach((scene, index) => {
    if (scene.section === "arrival" ? !inRoom && arrival >= scene.at : inRoom && roomProgress >= scene.at - .004) current = index;
  });

  const go = (scene: Scene) => {
    setOpen(false);
    setFading(true);
    window.setTimeout(() => {
      jumpTo(scrollTarget(scene));
      window.setTimeout(() => setFading(false), 450);
    }, 380);
  };

  // Arriving from the table or the short version with a scene picked
  // (/?scene=n): go there once the canal is up, then tidy the address.
  const arrived = useRef(false);
  useEffect(() => {
    if (here || arrived.current || !introDone || !canalReady) return;
    arrived.current = true;
    const picked = new URLSearchParams(window.location.search).get("scene");
    const scene = picked === null ? undefined : SCENES[Number(picked)];
    if (!scene) return;
    window.history.replaceState(null, "", window.location.pathname);
    jumpTo(scrollTarget(scene)); // straight there: the page has only just opened
  });

  // The playbill's entries: the prologue's three scenes, the six acts by
  // numeral, then what comes after the deal (the table, the short version).
  const entry = (label: string, current: boolean, pick: (() => void) | undefined, href: string | undefined) => {
    const className = `poster-entry${current ? " is-current" : ""}`;
    return href
      ? <Link className={className} href={href} tabIndex={open ? 0 : -1} aria-current={current ? "page" : undefined} onClick={() => setOpen(false)}>{label}</Link>
      : <button type="button" className={className} tabIndex={open ? 0 : -1} aria-current={current ? "step" : undefined} onClick={pick}>{label}</button>;
  };
  const scenes = SCENES.map((scene, index) => ({ scene, index }));

  return <>
    {(here || (introDone && canalReady)) && <button type="button" className={`scene-sigil${open ? " is-open" : ""}${ended && !open ? " is-beckoning" : ""}`} aria-label={open ? "Close the playbill" : "Open the playbill: every scene, the table and the short version"}
      aria-expanded={open} aria-controls="scene-index" onClick={() => setOpen((value) => !value)}>
      <span aria-hidden="true" />
    </button>}
    <div className={`scene-veil${open ? " is-shown" : ""}`} aria-hidden="true" />
    {/* The Club's playbill, nailed up: it drops from the top when the crow is pressed. */}
    <nav id="scene-index" className={`scene-poster bill-type${open ? " is-shown" : ""}`} aria-label="Scenes" aria-hidden={!open}>
      <div className="poster-paper" style={{ clipPath: POSTER_EDGE }}>
        <span className="poster-nail poster-nail-l" aria-hidden="true" /><span className="poster-nail poster-nail-r" aria-hidden="true" />
        {/* The Club's masthead: the crow, the name in Tuscan, where it stands. */}
        <span className="poster-crest" aria-hidden="true" />
        <p className="poster-club">The Crow Club</p>
        <p className="poster-kicker">The Barrel · East Stave · Ketterdam</p>
        <p className="poster-presents">presents</p>
        <p className="poster-shout">Tonight</p>
        <p className="poster-sub">a play in six acts, and the night before it</p>
        <p className="poster-group">Prologue</p>
        <ol className="poster-list poster-prologue">
          {scenes.filter(({ scene }) => !scene.numeral).map(({ scene, index }) => <li key={scene.label}>
            {entry(scene.label, index === current, here ? undefined : () => go(scene), here ? `/?scene=${index}` : undefined)}
          </li>)}
        </ol>
        <p className="poster-group">The play</p>
        <ol className="poster-list poster-acts">
          {scenes.filter(({ scene }) => scene.numeral).map(({ scene, index }) => <li key={scene.label}>
            <span className="poster-numeral" aria-hidden="true">Act {scene.numeral}</span>
            <span className="poster-leader" aria-hidden="true" />
            {entry(scene.label, index === current, here ? undefined : () => go(scene), here ? `/?scene=${index}` : undefined)}
          </li>)}
        </ol>
        <hr />
        <p className="poster-group">After the deal</p>
        <ol className="poster-list poster-after">
          <li>{entry("The Table", here === "table", undefined, "/table")}</li>
          <li>{entry("The Short Version", here === "brief", undefined, "/brief")}</li>
        </ol>
        <p className="poster-foot">No mourners. No funerals.</p>
        {/* The Club's rubber stamp, struck crooked in red ink. */}
        <span className="poster-stamp" aria-hidden="true"><i />Crow Club<small>Ketterdam</small></span>
      </div>
    </nav>    {!here && introDone && canalReady && <ActRail current={current} onPick={go} />}
    <div className={`scene-cut${fading ? " is-fading" : ""}`} aria-hidden="true" />
  </>;
}

/**
 * Act marks beside the brass scrollbar (desktop only, globals.css .act-rail):
 * a notch level with where the thumb sits at each scene's start, its name on
 * hover; clicking one cuts there like the scene index. Pointer-only: the
 * index from the crow sigil serves keyboards and screen readers.
 */
function ActRail({ current, onPick }: { current: number; onPick: (scene: Scene) => void }) {
  const [marks, setMarks] = useState<number[]>([]);
  useEffect(() => {
    const measure = () => {
      const page = document.documentElement;
      const range = Math.max(1, page.scrollHeight - window.innerHeight);
      // The thumb's length is the visible share of the page (CSS min 56 px);
      // its centre travels from half a thumb to a viewport less half a thumb.
      const thumb = Math.max(56, window.innerHeight * window.innerHeight / page.scrollHeight);
      setMarks(SCENES.map((scene) => thumb / 2 + Math.min(1, scrollTarget(scene) / range) * (window.innerHeight - thumb)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, []);
  if (!marks.length) return null;
  return <div className="act-rail" aria-hidden="true">
    {SCENES.map((scene, index) => <button key={scene.label} type="button" tabIndex={-1} style={{ top: marks[index] }}
      className={`${scene.numeral ? "is-act" : ""}${index === current ? " is-current" : ""}`} onClick={() => onPick(scene)}>
      <span>{scene.numeral ? `Act ${scene.numeral} · ` : ""}{scene.label}</span>
    </button>)}
  </div>;
}