import { create } from "zustand";

export type Quality = "high" | "medium" | "low";

type CardSceneState = {
  progress: number;
  hoveredCard: number | null;
  selectedCard: number | null;
  quality: Quality;
  reducedMotion: boolean;
  setProgress: (progress: number) => void;
  setHoveredCard: (card: number | null) => void;
  setSelectedCard: (card: number | null) => void;
  setQuality: (quality: Quality) => void;
  setReducedMotion: (reduced: boolean) => void;
};

export const useCardScene = create<CardSceneState>((set) => ({
  progress: 0,
  hoveredCard: null,
  selectedCard: null,
  quality: "high",
  reducedMotion: false,
  setProgress: (progress) => set({ progress }),
  setHoveredCard: (hoveredCard) => set({ hoveredCard }),
  setSelectedCard: (selectedCard) => set({ selectedCard }),
  setQuality: (quality) => set({ quality }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
}));
