"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { useArrivalScene } from "@/store/useArrivalScene";

const HOLD_MS = 3200;
/** Set once the notice has been shown this browser session. */
export const NOTICED_KEY = "crow-club:noticed";

/** Skip the notice when a scene was picked (/?scene=n) or it was already seen this session. */
function skipNotice() {
  if (/[?&]scene=/.test(window.location.search)) return true;
  try { return window.sessionStorage.getItem(NOTICED_KEY) === "1"; } catch { return false; }
}

/**
 * Opening notice: the portfolio is a fan homage to Six of Crows. Shown on
 * load, then it fades and hands over to the title card (which starts the
 * name animation). Any scroll, click or key dismisses it early.
 */
export function InspirationNotice() {
  const setIntroDone = useArrivalScene((state) => state.setIntroDone);
  const [phase, setPhase] = useState<"shown" | "leaving" | "gone">("shown");

  const [skip, setSkip] = useState(false);
  // Before paint (also on client-side navigation): decide, and hide it via the
  // html attribute at once if it is not wanted.
  useLayoutEffect(() => {
    if (skipNotice()) {
      document.documentElement.setAttribute("data-skip-intro", "");
      const frame = requestAnimationFrame(() => { setSkip(true); setPhase("gone"); setIntroDone(true); });
      return () => cancelAnimationFrame(frame);
    }
    document.documentElement.removeAttribute("data-skip-intro");
  }, [setIntroDone]);

  useEffect(() => {
    if (skip || document.documentElement.hasAttribute("data-skip-intro")) return;
    let leaveTimer = 0, goneTimer = 0;
    const leave = () => {
      window.clearTimeout(leaveTimer);
      setPhase((current) => current === "shown" ? "leaving" : current);
      setIntroDone(true);
      // Seen: the rest of this session goes straight to the title card.
      try { window.sessionStorage.setItem(NOTICED_KEY, "1"); } catch { /* storage blocked: shown every time */ }
      goneTimer = window.setTimeout(() => setPhase("gone"), 900);
      window.removeEventListener("wheel", leave);
      window.removeEventListener("touchstart", leave);
      window.removeEventListener("keydown", leave);
      window.removeEventListener("pointerdown", leave);
    };
    leaveTimer = window.setTimeout(leave, HOLD_MS);
    window.addEventListener("wheel", leave, { passive: true });
    window.addEventListener("touchstart", leave, { passive: true });
    window.addEventListener("keydown", leave);
    window.addEventListener("pointerdown", leave);
    return () => {
      window.clearTimeout(leaveTimer);
      window.clearTimeout(goneTimer);
      window.removeEventListener("wheel", leave);
      window.removeEventListener("touchstart", leave);
      window.removeEventListener("keydown", leave);
      window.removeEventListener("pointerdown", leave);
    };
  }, [setIntroDone, skip]);

  if (phase === "gone") return null;
  return <div className={`inspiration-notice${phase === "leaving" ? " is-leaving" : ""}`} role="note" aria-label="Inspiration notice">
    <div>
      <p className="inspiration-lead">This portfolio is inspired by<br /><em>Six of Crows</em> by Leigh Bardugo.</p>
      <p className="inspiration-small">An unofficial fan homage. Not affiliated with or endorsed by the author or her publishers.</p>
    </div>
  </div>;
}
