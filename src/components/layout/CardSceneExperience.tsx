"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useSceneScroll } from "@/hooks/useSceneScroll";
import { skillCards } from "@/data/skills";
import { useCardScene } from "@/store/useCardScene";
import { useDebugFlags } from "@/store/useDebugFlags";
import { useArrivalScene } from "@/store/useArrivalScene";
import { StoryOverlay } from "@/components/story/StoryOverlay";
import { profile } from "@/data/profile";

const loadRoom = () => import("@/components/three/gambling/GamblingRoomCanvas");
const GamblingRoomCanvas = dynamic(() => loadRoom().then((module) => module.GamblingRoomCanvas), { ssr: false });

export function CardSceneExperience() {
  useSceneScroll();
  const [sceneMounted, setSceneMounted] = useState(false);
  const [roomVisible, setRoomVisible] = useState(false);
  const selected = useCardScene((state) => state.selectedCard);
  const setQuality = useCardScene((state) => state.setQuality);
  const setSelected = useCardScene((state) => state.setSelectedCard);
  const card = selected === null ? null : skillCards[selected];
  // Start drawing the room while the canal camera is still at the Club's door,
  // so it is ready under the threshold light when the canal is swapped out.
  const atDoor = useArrivalScene((state) => state.progress > .97);
  const setHandoff = useArrivalScene((state) => state.setHandoff);

  // Phones start on the Low tier (desktop starts High); both step down automatically.
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches) setQuality("low");
  }, [setQuality]);

  // No close button on the detail panel: Esc (or clicking the card) puts it back.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") setSelected(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setSelected]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __kd: unknown }).__kd = { setQuality, flags: useDebugFlags.getState().set };
  }, [setQuality]);

  // Load and mount the room while the visitor is still on the hero screen
  // (camera nearly static), so GLB parsing and texture upload don't stutter
  // the canal flight; the canvas then idles until it scrolls into view.
  // Waits for the canal first, so the two scenes don't split the bandwidth.
  const [premounted, setPremounted] = useState(false);
  const canalReady = useArrivalScene((state) => state.canalReady);
  useEffect(() => {
    if (!canalReady) return;
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1500));
    idle(() => { void loadRoom().then(() => setPremounted(true)); }, { timeout: 4000 });
  }, [canalReady]);

  useEffect(() => {
    const update = () => {
      const element = document.getElementById("card-journey");
      if (!element) return;
      const bounds = element.getBoundingClientRect();
      setSceneMounted(bounds.top < window.innerHeight * 2.5 && bounds.bottom > -window.innerHeight);
      setRoomVisible(bounds.top < window.innerHeight);
      setHandoff(Math.min(1, Math.max(0, 1 - bounds.top / window.innerHeight)));
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [setHandoff]);

  return <main id="card-journey" className="card-journey">
    {(sceneMounted || premounted) && <GamblingRoomCanvas active={roomVisible || atDoor} />}

    {roomVisible && <StoryOverlay />}
    {/* Scroll stages pace the story (src/data/story.ts); they carry no copy. */}
    <section id="opening" className="scroll-stage" aria-label="The private room" />
    <section id="deal" className="scroll-stage" aria-label={`${profile.firstName} unrolls the tool roll`} />
    <section className="scroll-stage" aria-label="He names the tools, two at a time" />
    <section className="scroll-stage" aria-label="The tools laid out on the table" />
    <section className="scroll-stage" aria-labelledby="skills-title">
      <div className="visually-hidden"><h2 id="skills-title">Skills</h2><ul>{skillCards.map((skill) => <li key={skill.name}>{skill.name}: {skill.discipline}</li>)}</ul></div>
    </section>

    <AnimatePresence>
      {card && <motion.aside className="card-detail" initial={{ opacity: 0, x: 35 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 35 }} aria-live="polite">
        <h2>{card.name}</h2>
        <h3>{card.discipline}</h3>
        <p>{card.description}</p>
      </motion.aside>}
    </AnimatePresence>
  </main>;
}
