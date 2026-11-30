"use client";

import { useEffect, useState } from "react";

/** True once `active` has held for `ms` (and false again as soon as it drops). */
export function useSettled(active: boolean, ms = 3000) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!active) {
      const reset = window.setTimeout(() => setSettled(false), 0);
      return () => window.clearTimeout(reset);
    }
    const timer = window.setTimeout(() => setSettled(true), ms);
    return () => window.clearTimeout(timer);
  }, [active, ms]);
  return settled && active;
}
