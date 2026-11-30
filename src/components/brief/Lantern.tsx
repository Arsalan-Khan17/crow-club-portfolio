"use client";

import { useEffect } from "react";

/**
 * The board read by lantern (/brief): a warm pool of light that follows the
 * pointer, the rest of the wall a shade darker (CSS: .brief-lantern reads
 * --lx/--ly). On touch screens and with reduced motion it stays where it
 * hangs, over the top of the board. One rAF per pointer move, nothing else.
 */
export function Lantern() {
  useEffect(() => {
    const root = document.documentElement;
    if (!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0, x = 0, y = 0;
    const move = (event: PointerEvent) => {
      x = event.clientX; y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        root.style.setProperty("--lx", `${x}px`);
        root.style.setProperty("--ly", `${y}px`);
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
      root.style.removeProperty("--lx");
      root.style.removeProperty("--ly");
    };
  }, []);
  return <div className="brief-lantern" aria-hidden="true" />;
}
