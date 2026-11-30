import type { CSSProperties } from "react";

/**
 * Years of the wall (/brief): older bills under and around the board's own,
 * half torn down, their print worn to illegible lines; corners still caught
 * under their nails; nails with nothing left. Pure decoration (aria-hidden, no
 * real words beyond a headline in wood type), laid out once from a fixed seed
 * so server and browser agree. They spread far to either side of the board, so
 * the wall is full when the visitor steps back from it (BoardStrings), and only
 * glimpsed at the edges and between the bills otherwise.
 */
const HEADLINES = ["NOTICE", "REWARD", "FOR HIRE", "AUCTION", "LOST", "SHIPS", "ROOMS", "SALE", "WANTED", "NOTICE", "CARGO"];

function seeded(seed: number) {
  let state = seed;
  return () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
}

/** A torn outline for clip-path, rougher than the board's own bills. */
function torn(rand: () => number, steps = 14) {
  const points: string[] = [];
  for (let i = 0; i <= steps; i += 1) points.push(`${(i / steps * 100).toFixed(1)}% ${(rand() * 9).toFixed(1)}%`);
  for (let i = 1; i <= steps; i += 1) points.push(`${(100 - rand() * 6).toFixed(1)}% ${(i / steps * 100).toFixed(1)}%`);
  for (let i = steps - 1; i >= 0; i -= 1) points.push(`${(i / steps * 100).toFixed(1)}% ${(100 - rand() * 14).toFixed(1)}%`);
  for (let i = steps - 1; i >= 1; i -= 1) points.push(`${(rand() * 6).toFixed(1)}% ${(i / steps * 100).toFixed(1)}%`);
  return `polygon(${points.join(", ")})`;
}

type Scrap = { kind: "bill" | "corner" | "nails"; style: CSSProperties; headline?: string; clip?: string };

function layout(): Scrap[] {
  const rand = seeded(90421);
  const scraps: Scrap[] = [];
  for (let i = 0; i < 46; i += 1) {
    // Most to either side of the board, a few behind it (seen between its bills).
    const side = rand();
    const x = side < .42 ? -175 + rand() * 165 : side < .84 ? 100 + rand() * 160 : 2 + rand() * 88;
    const y = -4 + rand() * 100;
    const roll = rand();
    const kind: Scrap["kind"] = roll < .62 ? "bill" : roll < .86 ? "corner" : "nails";
    const tilt = (rand() - .5) * 12;
    const tone = Math.round(rand() * 3);
    const width = kind === "bill" ? 9 + rand() * 11 : kind === "corner" ? 3.5 + rand() * 4 : 2;
    const height = kind === "bill" ? width * (1.1 + rand() * .55) : kind === "corner" ? width * (.6 + rand() * .6) : 2;
    scraps.push({
      kind,
      headline: kind === "bill" && rand() < .7 ? HEADLINES[Math.floor(rand() * HEADLINES.length)] : undefined,
      clip: kind === "nails" ? undefined : torn(rand),
      style: { left: `${x.toFixed(1)}%`, top: `${y.toFixed(1)}%`, width: `${width.toFixed(1)}rem`, height: `${height.toFixed(1)}rem`, rotate: `${tilt.toFixed(1)}deg`, "--tone": tone } as CSSProperties,
    });
  }
  return scraps;
}

const SCRAPS = layout();

export function WallClutter() {
  return <div className="wall-clutter" aria-hidden="true">
    {SCRAPS.map((scrap, index) => scrap.kind === "nails"
      ? <span key={index} className="scrap-nails" style={scrap.style}><i /><i /></span>
      : <span key={index} className={`scrap scrap-${scrap.kind}`} style={{ ...scrap.style, clipPath: scrap.clip }}>
        {scrap.headline && <b>{scrap.headline}</b>}
      </span>)}
  </div>;
}
