"use client";

import { Component, type ReactNode } from "react";

/**
 * Keeps a failed asset load (404, network drop, GPU context loss during
 * decode) inside the canvas. The page's text and navigation stay usable;
 * the scene simply renders nothing.
 */
export class SceneBoundary extends Component<{ children: ReactNode; label: string }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(`[${this.props.label}] 3D scene failed to load`, error);
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}
