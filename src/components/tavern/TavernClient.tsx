"use client";

import dynamic from "next/dynamic";

/** The table is WebGL only: loaded in the browser, never rendered on the server. */
export const TavernClient = dynamic(() => import("./TavernTable").then((module) => module.TavernTable), {
  ssr: false,
  loading: () => <p className="tavern-loading">Clearing the table…</p>,
});
