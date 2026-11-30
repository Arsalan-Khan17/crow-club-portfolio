/**
 * Whether this browser has met the Merchant before (StoryOverlay greets a
 * returning visitor differently). Read once per page load, so the greeting
 * does not change mid-visit once this visit is remembered. Storage can be
 * blocked (private windows, cleared site data): then every visit is a first.
 */
const KEY = "crow-club:met";
let met: boolean | undefined;

export function metBefore() {
  if (met === undefined) {
    try { met = window.localStorage.getItem(KEY) === "1"; } catch { met = false; }
  }
  return met;
}

export function rememberMeeting() {
  metBefore(); // fix this visit's answer before it is overwritten
  try { window.localStorage.setItem(KEY, "1"); } catch { /* storage blocked: stay a stranger */ }
}
