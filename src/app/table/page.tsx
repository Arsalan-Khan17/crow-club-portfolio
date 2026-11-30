import type { Metadata } from "next";
import { billFontVariables } from "@/lib/billFonts";
import { TavernClient } from "@/components/tavern/TavernClient";
import { SceneIndex } from "@/components/layout/SceneIndex";
import { profile } from "@/data/profile";

export const metadata: Metadata = {
  title: `${profile.name} — the tavern table`,
  description: "The Crow Club's card table after the deal: the tool roll, the ledger, the plans of past jobs, the visiting card and the dossier. Click anything to look closer.",
};

/** The tavern table: an experiment alongside the short version (/brief). */
export default function Table() {
  return <div className={`tavern bill-type ${billFontVariables}`}>
    <TavernClient />
    {/* The way back: the crow sigil deals the same hand of scenes as the story. */}
    <SceneIndex here="table" />
    <noscript><p className="tavern-loading">This table needs JavaScript. <a href="/brief">Read the short version</a>.</p></noscript>
  </div>;
}
