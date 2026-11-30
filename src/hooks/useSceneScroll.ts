"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useCardScene } from "@/store/useCardScene";

let activeLenis: Lenis | null = null;

/** Jump the page to a scroll position (cuts instantly when smooth scrolling is on). */
export function jumpTo(y: number) {
  if (activeLenis) activeLenis.scrollTo(y, { immediate: true, force: true });
  else window.scrollTo(0, y);
}

/** Hold or release page scrolling (used while the opening scene loads). */
let scrollLocked = false;
export function setScrollLocked(locked: boolean) {
  scrollLocked = locked;
  document.documentElement.classList.toggle("scroll-locked", locked);
  if (activeLenis) {
    if (locked) activeLenis.stop();
    else activeLenis.start();
  }
}

export function useSceneScroll() {
  const setProgress = useCardScene((state) => state.setProgress);
  const setReducedMotion = useCardScene((state) => state.setReducedMotion);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const change = (event: MediaQueryListEvent) => setReducedMotion(event.matches);
    query.addEventListener("change", change);
    gsap.registerPlugin(ScrollTrigger);

    if (query.matches) {
      const update = () => setProgress(window.scrollY / Math.max(1, document.documentElement.scrollHeight - window.innerHeight));
      update();
      window.addEventListener("scroll", update, { passive: true });
      return () => { query.removeEventListener("change", change); window.removeEventListener("scroll", update); };
    }

    const lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    activeLenis = lenis;
    if (scrollLocked) lenis.stop();
    const ticker = (time: number) => lenis.raf(time * 1000);
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add(ticker);
    gsap.ticker.lagSmoothing(0);
    const trigger = ScrollTrigger.create({
      trigger: "#card-journey",
      start: "top top",
      end: "bottom bottom",
      onUpdate: ({ progress }) => setProgress(progress),
    });
    return () => {
      query.removeEventListener("change", change);
      trigger.kill();
      gsap.ticker.remove(ticker);
      lenis.destroy();
      if (activeLenis === lenis) activeLenis = null;
    };
  }, [setProgress, setReducedMotion]);
}
