import { create } from "zustand";

type ArrivalSceneState = {
  /** Scroll progress through the canal arrival, 0..1. */
  progress: number;
  /**
   * How far the room section has risen into view after the arrival ends:
   * 0 when its top is at the bottom of the viewport, 1 when it reaches the top.
   * Drives the doorway handoff (warm light fading, room door swinging, camera stepping in).
   */
  handoff: number;
  /** The opening inspiration notice has been dismissed: the title card animates in. */
  introDone: boolean;
  /** The canal is loaded, lit (lightmaps applied) and has rendered: safe to fly into. */
  canalReady: boolean;
  setCanalReady: (ready: boolean) => void;
  setProgress: (progress: number) => void;
  setIntroDone: (done: boolean) => void;
  setHandoff: (handoff: number) => void;
};

export const useArrivalScene = create<ArrivalSceneState>((set) => ({
  progress: 0,
  handoff: 0,
  introDone: false,
  canalReady: false,
  setCanalReady: (canalReady) => set({ canalReady }),
  setProgress: (progress) => set({ progress }),
  setIntroDone: (introDone) => set({ introDone }),
  setHandoff: (handoff) => set({ handoff }),
}));
