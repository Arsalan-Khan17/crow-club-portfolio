import { skillCards } from "@/data/skills";
import { projects } from "@/data/dossier";
import toolroll from "@/data/toolroll.json";
import { INSIDE, SHEETS } from "@/data/plans";

/**
 * Where the story's objects lie on the tavern table (/table), in screen terms:
 * across (m, + right), down (m, + toward the viewer) and turn (radians). On
 * landscape screens across/down are the table's x/z; on portrait screens the
 * table's length runs down the screen (TavernTable maps them). Sizes are the
 * object's footprint (across, down), for framing it when picked up.
 */
export type Spot = [across: number, down: number, turn: number];
export type Thing = {
  id: string;
  kind: "ledger" | "tool" | "sheet" | "visiting" | "envelope" | "signoff" | "cane";
  /** For sheets and tools, which one. */
  index?: number;
  title: string;
  /** Shown while it is picked up. */
  hint: string;
  size: [number, number];
  landscape: Spot;
  portrait: Spot;
};

/**
 * The tool roll (public/models/toolroll.glb, built by tools/blender/build_toolroll.py):
 * its centre (across, down) in each layout and its scale on the table. Each
 * tool's place comes from the build (src/data/toolroll.json); its maker's mark
 * (the skill's icon and name) is burned into the face of its pocket, at markY.
 */
export const ROLL = { landscape: [.37, -.34] as const, portrait: [-.02, -.52] as const, scale: .85 };
/** Where the camera looks for a picked tool, relative to the roll's centre (across, down), at table scale: the cloth its flap opens on. */
export const markOffset = (index: number) => [toolroll.tools[index].x * ROLL.scale, -toolroll.flap.focusY * ROLL.scale] as const;
const sheetTitles = SHEETS.map((sheet) => (sheet.kind === "inside" ? sheet.title : `${sheet.title}: ${sheet.plans.map((plan) => plan.name).join(" and ")}`));

export const THINGS: Thing[] = [
  {
    id: "ledger", kind: "ledger", title: "The Ledger", hint: "Click a house in the index to turn to it, or the right-hand page to turn on",
    size: [.62, .42], landscape: [-.55, -.27, 0], portrait: [0, -.95, 0],
  },
  // The skills: eight tools in a thief's tool roll (ToolRoll), a flap under
  // each burned with its skill's mark; picking a tool opens its flap on the
  // description, and the camera frames it.
  ...skillCards.map((card, index): Thing => ({
    id: `tool-${index}`, kind: "tool", index, title: `${card.name}: ${card.discipline}`, hint: card.description,
    size: [.085, .072],
    landscape: [ROLL.landscape[0] + markOffset(index)[0], ROLL.landscape[1] + markOffset(index)[1], 0],
    portrait: [ROLL.portrait[0] + markOffset(index)[0], ROLL.portrait[1] + markOffset(index)[1], 0],
  })),
  {
    id: "visiting", kind: "visiting", title: "The visiting card", hint: "Click a line to follow it, or the card to turn it over",
    size: [.16, .1], landscape: [-.42, .045, -.06], portrait: [-.03, -.19, -.05],
  },
  {
    id: "envelope", kind: "envelope", title: "The full dossier (CV, PDF): click to take it", hint: "",
    size: [.17, .117], landscape: [-.02, -.01, .09], portrait: [.29, -.18, .1],
  },
  {
    id: "signoff", kind: "signoff", title: "The Crow Club: no mourners, no funerals", hint: "",
    size: [.22, .186], landscape: [.29, -.02, -.07], portrait: [-.31, -.18, -.06],
  },
  // the hero's cane, along the near edge; its spot is the middle of the crow's head and its tag
  // (Cane3D: the cane runs back from the head). Portrait: down the right-hand edge, head toward the viewer.
  {
    id: "cane", kind: "cane", title: "The cane: ebony, a crow's head in silver (after Kaz Brekker's, Six of Crows)", hint: "",
    size: [.19, .15], landscape: [.382, .49, 0], portrait: [.475, .492, -Math.PI / 2],
  },
  ...[0, 1, 2].map((index): Thing => ({
    id: `sheet-${index}`, kind: "sheet", index, title: sheetTitles[index],
    hint: index === 1 ? `${INSIDE} is private: this is a schematic, drawn from memory` : "Click a plan to visit its site",
    size: [.595, .31],
    landscape: [[-.66, -.02, .62][index], [.3, .31, .29][index], [-.03, .02, -.02][index]],
    portrait: [[0, .02, -.01][index], [.1, .45, .8][index], [.02, -.02, .01][index]],
  })),
];

/** Where the crow's feather (TableCrow) settles: on bare wood (across, down, turn). */
export const FEATHER = { landscape: [.6, 0, .4] as [number, number, number], portrait: [.1, 1.12, .5] as [number, number, number] };

/** The blueprints at this size (the story's sheets are .96 m wide). */
export const SHEET_SCALE = .62;

/** What the overview frames, in screen terms. */
export const SPREAD = { landscape: { a0: -1.1, a1: 1.2, d0: -.48, d1: .54 }, portrait: { a0: -.42, a1: .42, d0: -1.18, d1: 1.3 } };

/** Every project address, for keyboard and screen-reader users. */
export const PROJECT_LINKS = projects.map((project) => ({ label: project.name, href: project.href }));
