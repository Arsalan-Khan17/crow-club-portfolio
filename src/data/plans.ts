import { projects } from "./dossier";

/**
 * The blueprint sheets the hero unrolls in Act V (Blueprint3D draws them,
 * story BLUEPRINTS times them), two plans to a sheet. Kept free of three.js
 * so the HTML overlay (phone folio cards) can read the same plans.
 *
 * The middle sheet is the first project's inside. the first project is proprietary and its public
 * address stops at sign-in, so the sheet is a schematic drawn from what
 * the hero described and the sample's entry: Keycloak SSO and RBAC, the
 * Angular front he leads, 22+ Docker services in Laravel and Django,
 * RabbitMQ between them, the AI pipeline and its report, shipped by Jenkins
 * and Portainer to AWS. No service names, counts or links beyond those.
 */

export type Plan = {
  name: string;
  /** The italic line under the name. */
  client: string;
  when?: string;
  brief: string;
  notes: string[];
  /** A real project: its stack and address (the inside plans have neither). */
  stack?: string[];
  href?: string;
  site?: string;
  locked?: boolean;
  /** Small capitals over the name, e.g. "PLAN No. I". */
  kicker: string;
};

export type Sheet = { kind: "projects" | "inside"; title: string; subtitle: string; plans: Plan[] };

/** The project whose inside is drawn on the middle sheet: the first in src/data/dossier.ts. */
export const INSIDE = projects[0].name;

const NUMERALS = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];
const scores = (from: number) => projects.slice(from, from + 2).map((project, index) => ({ ...project, kicker: `PLAN No. ${NUMERALS[from + index]}` }));

export const SHEETS: Sheet[] = [
  { kind: "projects", title: "The Scores", subtitle: "Plans of jobs already pulled. Every door on them still stands.", plans: scores(0) },
  {
    kind: "inside", title: `${INSIDE}, the inside`, subtitle: "A schematic, drawn from memory: no house papers leave the house. The detail, in person.",
    plans: [
      {
        kicker: `${INSIDE.toUpperCase()} · THE WAY IN`, name: "The gate", client: "Keycloak  ·  Angular",
        brief: "Who gets in, and what they may open.",
        notes: [
          "Keycloak at the gate: one sign-on for every service",
          "RBAC: every door behind it checks who you are",
          "The front hall: the Angular front end, which I lead",
        ],
      },
      {
        kicker: `${INSIDE.toUpperCase()} · BEHIND THE GATE`, name: "The rooms", client: "Laravel  ·  Django  ·  RabbitMQ  ·  Docker",
        brief: "Where the work is done, and how it travels.",
        notes: [
          "Docker services, in Laravel and Django",
          "RabbitMQ in the tunnels, down to the indexer",
          "Out the far door: the answers",
          "Every crate shipped by Jenkins to AWS",
        ],
      },
    ],
  },
  { kind: "projects", title: "The Scores, continued", subtitle: "Older work, from before the big houses.", plans: scores(2) },
];

/** Each plan's panel on its sheet (canvas px, on a 2048 x 1067 sheet), shared with the click handler. */
export function panels(sheet: number) {
  return SHEETS[sheet].plans.map((plan, index) => ({ ...plan, x: 80 + index * 960, y: 250, w: 900, h: 770 }));
}
