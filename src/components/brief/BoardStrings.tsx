"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

type Thread = { d: string; key: string };
/** On a phone: where a tapped skill was used, listed under it (the board is one long column there). */
type UsedIn = { host: Element; names: { name: string; target: Element }[] };

/**
 * Red string on the notice board (/brief). Point at a skill on the Kit bill
 * and twine runs from it to every bill and ledger entry that used it (those
 * lift, ringed in red). The board is taller than a window, so a click (or a
 * tap) on a skill steps back from the wall: the whole board shrinks to fit the
 * window, its strings drawn across it, what they reach lit and the rest dimmed;
 * a click anywhere, Esc, a scroll or the button steps back in.
 *
 * Which bills a skill reaches comes from the page's data attributes (data-skill
 * on a skill, data-uses on a target, both derived from src/data), so the
 * strings only join what the data says. Drawn as an SVG over the board in its
 * own (unscaled) coordinates, so it shrinks with it.
 *
 * On a phone the board is one long column, too long to step back from: a tap
 * on a skill lists where it was used under it instead, each name scrolling to
 * its bill, which flashes red.
 */
export function BoardStrings() {
  const svg = useRef<SVGSVGElement>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [overview, setOverview] = useState(false);
  const [usedIn, setUsedIn] = useState<UsedIn | null>(null);
  const state = useRef({ active: null as string | null, overview: false, lit: new Set<Element>() });

  const boardOf = () => svg.current?.parentElement ?? null;

  const clear = useCallback(() => {
    for (const element of state.current.lit) element.classList.remove("is-strung", "is-source");
    state.current.lit.clear();
    state.current.active = null;
    setThreads([]);
  }, []);

  /** Strings from a skill, measured on the board at its own scale. */
  const draw = useCallback((skill: string) => {
    const board = boardOf();
    if (!board) return;
    clear();
    state.current.active = skill;
    const from = board.querySelector(`[data-skill="${CSS.escape(skill)}"]`);
    if (!from) return;
    const scale = board.getBoundingClientRect().height / board.offsetHeight || 1;
    const base = board.getBoundingClientRect();
    const local = (r: DOMRect) => ({ left: (r.left - base.left) / scale, top: (r.top - base.top) / scale, width: r.width / scale });
    const a = local(from.getBoundingClientRect());
    const source = from.closest(".bill-hang");
    if (source) { source.classList.add("is-source"); state.current.lit.add(source); }
    const x0 = a.left + 6, y0 = a.top + 14;
    const next: Thread[] = [];
    board.querySelectorAll("[data-uses]").forEach((target, index) => {
      if (!(target.getAttribute("data-uses") ?? "").split("|").includes(skill)) return;
      state.current.lit.add(target);
      target.classList.add("is-strung");
      const b = local(target.getBoundingClientRect());
      // To the target's own pin: top centre of a bill, the left rule of a ledger entry.
      const entry = target.tagName === "LI";
      const x1 = entry ? b.left + 2 : b.left + b.width / 2, y1 = b.top + (entry ? 10 : 18);
      // Hung between its two pins, it sags below the straight line by a share of its length.
      const sag = Math.min(90, Math.hypot(x1 - x0, y1 - y0) * .12);
      next.push({ d: `M${x0},${y0} Q${(x0 + x1) / 2},${(y0 + y1) / 2 + sag} ${x1},${y1}`, key: `${skill}-${index}` });
    });
    setThreads(next);
  }, [clear]);

  /** Step back: shrink the board to fit the window, centred in it. */
  const stepBack = useCallback(() => {
    const board = boardOf();
    if (!board) return;
    const rect = board.getBoundingClientRect();
    const scale = Math.min(1, (window.innerHeight - 90) / board.offsetHeight, (window.innerWidth - 24) / board.offsetWidth);
    const shift = (window.innerHeight - board.offsetHeight * scale) / 2 - rect.top;
    board.style.transform = `translateY(${shift}px) scale(${scale})`;
    board.classList.add("is-overview");
    state.current.overview = true;
    setOverview(true);
  }, []);

  const stepIn = useCallback(() => {
    const board = boardOf();
    if (!board) return;
    board.style.transform = "";
    board.classList.remove("is-overview");
    state.current.overview = false;
    setOverview(false);
    clear();
  }, [clear]);

  useEffect(() => {
    const board = boardOf();
    if (!board) return;
    const fine = window.matchMedia("(pointer: fine)").matches;
    const skillOf = (event: Event) => (event.target as Element | null)?.closest?.("[data-skill]")?.getAttribute("data-skill") ?? null;
    // Hover (a mouse): strings to whatever is in view.
    const over = (event: Event) => {
      if (state.current.overview || !fine) return;
      const skill = skillOf(event);
      if (skill && skill !== state.current.active) draw(skill);
    };
    const out = (event: PointerEvent) => {
      if (state.current.overview) return;
      if (!(event.relatedTarget as Element | null)?.closest?.("[data-skill]")) clear();
    };
    const narrow = () => window.matchMedia("(max-width: 699px)").matches;
    /** A skill's targets, by name (a bill's title, a ledger entry's house). */
    const targets = (skill: string) => [...board.querySelectorAll("[data-uses]")]
      .filter((target) => (target.getAttribute("data-uses") ?? "").split("|").includes(skill))
      .map((target) => ({ name: target.querySelector(".bill-name, .bill-head, .bill-house")?.textContent?.trim() ?? "", target }));
    // A click or tap on a skill: step back with its strings (on a phone, list where it was used);
    // anywhere else while back: step in.
    const click = (event: Event) => {
      if ((event.target as Element | null)?.closest?.(".used-in")) return;
      const skill = skillOf(event);
      if (state.current.overview) { event.preventDefault(); stepIn(); return; }
      if (!skill) return;
      if (narrow()) {
        const host = board.querySelector(`[data-skill="${CSS.escape(skill)}"]`);
        setUsedIn((value) => (!host || value?.host === host ? null : { host, names: targets(skill) }));
        return;
      }
      draw(skill);
      stepBack();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && state.current.overview) stepIn();
      // Enter or space on a focused skill: as a click.
      const skill = (event.target as Element | null)?.closest?.("[data-skill]")?.getAttribute("data-skill");
      if (skill && (event.key === "Enter" || event.key === " ") && !state.current.overview) { event.preventDefault(); draw(skill); stepBack(); }
    };
    const scrolled = () => { if (state.current.overview) stepIn(); };
    const resized = () => { if (state.current.overview) stepIn(); else if (state.current.active) draw(state.current.active); };
    board.addEventListener("pointerover", over);
    board.addEventListener("pointerout", out);
    board.addEventListener("click", click, true);
    window.addEventListener("keydown", key);
    window.addEventListener("wheel", scrolled, { passive: true });
    window.addEventListener("touchmove", scrolled, { passive: true });
    window.addEventListener("resize", resized);
    return () => {
      board.removeEventListener("pointerover", over);
      board.removeEventListener("pointerout", out);
      board.removeEventListener("click", click, true);
      window.removeEventListener("keydown", key);
      window.removeEventListener("wheel", scrolled);
      window.removeEventListener("touchmove", scrolled);
      window.removeEventListener("resize", resized);
    };
  }, [draw, clear, stepBack, stepIn]);

  return <>
    <svg ref={svg} className="board-strings" aria-hidden="true">
      {threads.map((thread) => <g key={thread.key}>
        <path d={thread.d} className="board-string-shadow" />
        <path d={thread.d} className="board-string" pathLength={1} />
      </g>)}
    </svg>
    {overview && createPortal(<button type="button" className="board-back" onClick={stepIn}>Step back in (Esc)</button>, document.body)}
    {usedIn && createPortal(<p className="used-in">Used in: {usedIn.names.map(({ name, target }, index) => <span key={index}>
      {index > 0 && " · "}
      <button type="button" onClick={() => {
        target.scrollIntoView({ behavior: "smooth", block: "center" });
        target.classList.remove("is-flashed");
        void (target as HTMLElement).offsetWidth;
        target.classList.add("is-flashed");
      }}>{name}</button>
    </span>)}</p>, usedIn.host)}
  </>;
}
