"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useArrivalScene } from "@/store/useArrivalScene";
import { useProgress } from "@react-three/drei";
import { setScrollLocked } from "@/hooks/useSceneScroll";
import { profile } from "@/data/profile";

/** Scroll progress by which the camera has flown through the title crow. */
const CROW_END = .1;
const NAME = profile.name;

const PortCityCanvas = dynamic(() => import("@/components/three/city/PortCityCanvas").then((module) => module.PortCityCanvas), { ssr: false });

export function CityArrival() {
  const progress = useArrivalScene((state) => state.progress);
  const setProgress = useArrivalScene((state) => state.setProgress);
  const introDone = useArrivalScene((state) => state.introDone);
  const canalReady = useArrivalScene((state) => state.canalReady);
  const loading = useProgress((state) => state.progress);
  const setCanalReady = useArrivalScene((state) => state.setCanalReady);
  const ready = canalReady;

  // Hold the page on the title card until Ketterdam has loaded and drawn, so
  // nobody flies into an empty crow. On a very slow link a failsafe lets go
  // after 45 s regardless (the scene keeps loading behind the crow).
  useEffect(() => {
    if (ready) {
      setScrollLocked(false);
      return;
    }
    setScrollLocked(true);
    const failsafe = window.setTimeout(() => setCanalReady(true), 45000);
    // Leaving the page (e.g. to /brief) must not leave it held still.
    return () => { window.clearTimeout(failsafe); setScrollLocked(false); };
  }, [ready, setCanalReady]);
  const section = useRef<HTMLElement>(null);
  const [onScreen, setOnScreen] = useState(true);

  // Stop rendering the canal entirely once it has scrolled away.
  useEffect(() => {
    if (!section.current) return;
    // Edge-touching counts as "intersecting" with zero area; require real overlap,
    // otherwise the canal keeps rendering underneath the room at its first frame.
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting && entry.intersectionRatio > 0), { threshold: [0, .001] });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const trigger = ScrollTrigger.create({
      trigger: "#arrival-journey",
      start: "top top",
      end: "bottom bottom",
      onUpdate: ({ progress: value }) => setProgress(value),
    });
    return () => trigger.kill();
  }, [setProgress]);

  // Title card: Ketterdam seen through a crow-shaped window on paper, the
  // name set beneath it. The first stretch of scroll flies into the crow's
  // body (drifting it to the screen centre) until the city fills the screen;
  // after that the mask is dropped entirely.
  const intro = Math.min(1, progress / CROW_END);
  const onPaper = progress < CROW_END;
  const zoom = 1 + 44 * Math.pow(intro, 2.6);
  const crowY = 34 + 16 * Math.pow(intro, .6);
  const titleOpacity = 1 - Math.min(1, Math.max(0, (progress - .005) / .045));
  // Under the full wash of threshold light the canal is swapped out, so the
  // section can scroll away without the scene visibly sliding up the page.
  const through = progress > .985;

  return <section ref={section} id="arrival-journey" className={`arrival-journey${through ? " is-through" : ""}`} aria-labelledby="arrival-title">
    <div className="arrival-sticky">
      <div className={`arrival-window${onPaper ? " is-crow" : ""}`} style={{ "--crow-zoom": zoom, "--crow-y": `${crowY}svh` } as CSSProperties}>
        <div className="arrival-canvas"><PortCityCanvas active={onScreen && !through} /></div>
        <div className="arrival-vignette" style={{ opacity: intro }} />
        {onPaper && <div className="arrival-crow-shade" style={{ opacity: 1 - intro }} />}
      </div>
      {titleOpacity > 0 && <div className={`arrival-identity${introDone ? " is-revealed" : ""}`} style={{ opacity: titleOpacity }}>
        <h1 id="arrival-title" aria-label={NAME}>
          {NAME.split("").map((letter, index) => <span key={index} aria-hidden="true" style={{ "--i": index } as CSSProperties}>{letter === " " ? " " : letter}</span>)}
        </h1>
        <p className="arrival-role">{profile.role}</p>
        <p className="arrival-tagline">{profile.tagline.lead} <em>{profile.tagline.em}</em></p>
        {/* How to go on: shown once the city is ready, gone with the first bit of scroll. */}
        <p className={`arrival-scroll${ready ? " is-ready" : ""}`} style={{ "--gone": Math.min(1, progress / .012) } as CSSProperties}>
          <span className="arrival-scroll-inner">
            <span className="arrival-scroll-words"><span><span className="hint-wheel">Scroll</span><span className="hint-touch">Swipe up</span> to enter Ketterdam</span></span>
            <i className="arrival-scroll-crow" aria-hidden="true" />
          </span>
        </p>
      </div>}
      {onPaper && <div className={`crow-loader${ready ? " is-done" : ""}`} style={{ top: `${crowY - 6}svh` }} role="status" aria-live="polite" aria-hidden={ready}>
        <span>Lighting the lamps of Ketterdam</span>
        <i><b style={{ transform: `scaleX(${ready ? 1 : Math.max(.04, loading / 100)})` }} /></i>
        <small>{ready ? "Ready" : `${Math.round(loading)}%`}</small>
      </div>}
      {onPaper && <p className="arrival-footnote" style={{ opacity: titleOpacity }}>An unofficial homage inspired by <em>Six of Crows</em> by Leigh Bardugo. Not affiliated with or endorsed by the author or her publishers.</p>}
    </div>
  </section>;
}
