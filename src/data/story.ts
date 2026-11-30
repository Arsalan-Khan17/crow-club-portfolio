import { profile } from "./profile";
/**
 * The room's story, keyed to scroll progress through the room (0..1).
 *
 * Two of the figures meet across the card table: the Merchant, who has a
 * job, and the hero, who might take it. Skills are laid out in his tool roll,
 * past jobs and schooling are read from a ledger, and the deal is closed
 * with a calling card; between the two, the hero unrolls a blueprint of jobs
 * he has pulled (the projects). Everything visual (camera, cards, panels) reads its
 * timing from here so the script can be re-paced in one place.
 */

/**
 * The script was first paced on a 0..1 scale without the blueprint act. Those
 * beats keep their original numbers through at(): the blueprint (PLAN_GAP of
 * that scale) is spliced in after the schooling, and the whole is rescaled
 * to 0..1; the epilogue (END_GAP) follows the last line. The room's scroll
 * section grows by the same factor (globals.css, .card-journey), so every
 * earlier beat keeps its scroll length.
 */
const CUT = .82, PLAN_GAP = .505, END_GAP = .12;
/** Act II can be re-paced to end at TRIM_AT - TRIM: later beats move up by TRIM (now 0: it ends where it always did). */
const TRIM_AT = .505, TRIM = 0;
const SCALE = 1 / (1 - TRIM + PLAN_GAP + END_GAP);
const trim = (x: number) => (x >= TRIM_AT ? x - TRIM : x);
/** An original-scale beat on the final scale. */
export const at = (x: number) => (x < CUT ? trim(x) : trim(x) + PLAN_GAP) * SCALE;
/** A beat within the blueprint act (0..PLAN_GAP) on the final scale. */
export const plan = (x: number) => (trim(CUT) + x) * SCALE;
/** A duration on the original scale, on the final scale. */
export const span = (x: number) => x * SCALE;
/** A beat within the epilogue (0..END_GAP) on the final scale. */
export const epilogue = (x: number) => (1 - TRIM + PLAN_GAP + x) * SCALE;
/**
 * The epilogue: the camera cranes up and away from the table as the lamp
 * dims (crane), then the end card fades in (card) and the scene index opens.
 */
export const EPILOGUE = { crane: [epilogue(0), epilogue(.1)] as [number, number], card: epilogue(.035) };
/** The story has played out: the scene index opens. */
export const STORY_END = epilogue(.05);

export type Speaker = "merchant" | "arsalan";
export type Line = { from: number; to: number; speaker: Speaker; text: string };

export const SPEAKERS: Record<Speaker, string> = { merchant: "The Merchant", arsalan: profile.firstName };

/** Act titles shown briefly at the start of each act. */
export const ACTS = [
  { from: at(.005), to: at(.045), numeral: "I", title: "The Job" },
  { from: at(.16), to: at(.19), numeral: "II", title: "The Trade" },
  { from: at(.505), to: at(.545), numeral: "III", title: "The Ledger" },
  { from: at(.715), to: at(.75), numeral: "IV", title: "The Schooling" },
  { from: plan(0), to: plan(.035), numeral: "V", title: "The Scores" },
  { from: at(.82), to: at(.855), numeral: "VI", title: "The Deal" },
];

export const LINES: Line[] = [
  // I. The Job
  { from: at(.045), to: at(.085), speaker: "merchant", text: "You came. Good. I was told you don't take meetings." },
  { from: at(.085), to: at(.12), speaker: "arsalan", text: "I take the ones worth taking. You said there was a job." },
  { from: at(.12), to: at(.16), speaker: "merchant", text: "A system nobody else will touch. Old, tangled, and holding up half my fortune. I need it rebuilt without the whole house coming down." },
  // II. The Trade: skills, the tools in the hero's roll (story KIT), two per line; then the strongbox
  { from: at(.19), to: at(.207), speaker: "merchant", text: "Show me what you're carrying." },
  { from: at(.228), to: at(.262), speaker: "arsalan", text: "Laravel and Django. The work behind the walls: APIs, queues, services that don't break under load." },
  { from: at(.262), to: at(.3), speaker: "arsalan", text: "Angular and Vue.js. The face of the house: fast, and honest about what it does." },
  { from: at(.3), to: at(.345), speaker: "arsalan", text: "Docker and AWS. One crate, bench to EC2, every time: GitHub and Jenkins." },
  { from: at(.345), to: at(.39), speaker: "arsalan", text: "Redis and microservices. Every service behind the same door. One sign-on, one key, and nobody walks in twice." },
  { from: at(.39), to: at(.415), speaker: "merchant", text: "Well kept. I like to know what I'm paying for." },
  { from: at(.415), to: at(.44), speaker: "merchant", text: "Anyone can carry tools. Open this." },
  { from: at(.445), to: at(.49), speaker: "arsalan", text: "Redis, and the queries tuned. The same answers, a good deal sooner." },
  // III. The Ledger: experience
  { from: at(.545), to: at(.58), speaker: "merchant", text: "Neat trick. But I deal in records. Who have you worked for?" },
  { from: at(.58), to: at(.715), speaker: "arsalan", text: "Four houses. It's all in the ledger: every job, every take." },
  // IV. The Schooling: education
  { from: at(.75), to: at(.78), speaker: "merchant", text: "And who taught you the trade?" },
  { from: at(.78), to: plan(0), speaker: "arsalan", text: "Example University, Lisbon. Computer science. The rest I learned on the job." },
  // V. The Scores: projects, drawn on the blueprints (story BLUEPRINTS)
  { from: plan(.035), to: plan(.075), speaker: "merchant", text: "Schooling is paper. Show me a job you actually pulled." },
  { from: plan(.075), to: plan(.115), speaker: "arsalan", text: "Four I can show you. The plans are drawn, and the doors are still standing." },
  { from: plan(.115), to: plan(.15), speaker: "arsalan", text: "Lantern, for Northwind Labs. It reads everything a team writes down, and answers what they ask of it." },
  { from: plan(.15), to: plan(.185), speaker: "arsalan", text: "I built on both sides of it, the services and the front. Caching and tuned queries keep the answers quick." },
  { from: plan(.185), to: plan(.23), speaker: "arsalan", text: "And its Console: every service on one screen, and the alerts sent to whoever is on call. FastAPI behind, Angular in front. That door is open." },
  { from: plan(.23), to: plan(.265), speaker: "arsalan", text: "Lantern's door stays locked: the address shows you a sign-in page and no further. So I drew you the inside." },
  { from: plan(.265), to: plan(.305), speaker: "arsalan", text: "Keycloak at the gate: one sign-on, and every door behind it asks who you are. The front hall is Angular, and I lead it." },
  { from: plan(.305), to: plan(.345), speaker: "arsalan", text: "Behind it, the rooms in Laravel and Django, RabbitMQ in the tunnels, down to the indexer and out as the answers. Jenkins brings every crate in." },
  { from: plan(.345), to: plan(.375), speaker: "arsalan", text: "Older work, on the last sheet." },
  { from: plan(.375), to: plan(.425), speaker: "arsalan", text: "Tidewater Clinic, for Harbourlight. Laravel APIs for booking, records and profiles. Two ways in: staff run patients and doctors; patients see only their own." },
  { from: plan(.425), to: plan(.475), speaker: "arsalan", text: "Atlas Travel, a boutique travel house, on my own account. Front to back: an admin in Laravel and MySQL that runs the site like a CMS, custom forms and all." },
  { from: plan(.475), to: at(.82), speaker: "merchant", text: "Clean work. No alarms." },
  // VI. The Deal: contact
  { from: at(.855), to: at(.885), speaker: "merchant", text: "Very well. How do I reach you when the job is on?" },
  { from: at(.885), to: at(.935), speaker: "arsalan", text: `Leave word. ${profile.base.replace(" · ", ", ")}. I'll know.` },
  { from: at(.935), to: at(.968), speaker: "merchant", text: "No mourners." },
  { from: at(.968), to: at(1.01), speaker: "arsalan", text: "No funerals." },
];

/**
 * A visitor who has met the Merchant before (src/hooks/visit.ts) gets this
 * opening exchange in place of the first two lines (by index in LINES). It
 * hands on to the Merchant's third line, the job, as the first visit does.
 */
export const RETURN_LINES: Record<number, string> = {
  0: "You came back. Most don't, once they've seen this table.",
  1: "Then most of them missed the job. Tell it to me again.",
};

/**
 * The strongbox (Strongbox3D): the Merchant slides it over; the hero turns its
 * dial, graduated in milliseconds, from the API's old response time to the
 * new (the sample's figure: about 320 ms to 210 ms with Redis and query
 * tuning); the lid springs; it goes back to the Merchant's end.
 */
export const SAFE = {
  slide: [at(.419), at(.438)] as [number, number], dial: [at(.455), at(.482)] as [number, number],
  lid: [at(.482), at(.49)] as [number, number], away: [at(.493), at(.505)] as [number, number], from: 320, to: 210,
};
/**
 * the hero's tool roll (ToolKit3D, public/models/toolroll.glb): set down rolled
 * and tied at the front of his end of the table, it unrolls away from the
 * viewer (unroll); each skills line shows a pair of its tools (pairs: two per
 * line, in roll order); after the strongbox he draws it, still open, back to
 * his end of the table (aside), where it lies for the rest of the story.
 */
export const KIT = {
  // Only once the Merchant has asked to see it.
  unroll: [at(.207), at(.228)] as [number, number],
  pairs: [[at(.228), at(.262)], [at(.262), at(.3)], [at(.3), at(.345)], [at(.345), at(.39)]] as [number, number][],
  aside: [at(.492), at(.515)] as [number, number],
};

/** When the ledger panels and calling card are on screen. */
export const LEDGER_JOBS: [number, number] = [at(.585), at(.715)];
export const LEDGER_SCHOOL: [number, number] = [at(.785), plan(0)];
export const CALLING_CARD: [number, number] = [at(.89), at(1.01)];

/**
 * The physical ledger (Ledger3D): the hero takes it out and pushes it across as
 * he answers ("It's all in the ledger"), the cover opens on its index, one
 * page turns per house, and the last job page turns to the schooling folio.
 */
export const LEDGER_3D = { arrive: [at(.58), at(.6)] as [number, number], open: [at(.6), at(.612)] as [number, number], pages: [at(.614), at(.715)] as [number, number], school: at(.784), turn: span(.013) };
/** The visiting card (VisitingCard3D): the hero slides it over face down, then turns it. */
export const VISITING_CARD = { slide: [at(.89), at(.91)] as [number, number], flip: [at(.913), at(.928)] as [number, number] };
/** The sealed dossier (DossierEnvelope3D): slid over last; clicking it downloads the CV. */
export const DOSSIER = { slide: [at(.93), at(.95)] as [number, number], href: profile.cv.href, filename: profile.cv.filename };
/**
 * The blueprints (Blueprint3D; sheets in src/data/plans.ts): two plans to a
 * sheet. the hero unrolls each sheet over the front of the table (each over
 * the one before), then rings each plan in turn as he talks it through. The
 * middle sheet is the first project's inside, drawn from memory: its public address
 * stops at sign-in.
 */
export const BLUEPRINTS: { unroll: [number, number]; marks: [number, number][] }[] = [
  { unroll: [plan(.078), plan(.11)], marks: [[plan(.115), plan(.185)], [plan(.185), plan(.23)]] },
  { unroll: [plan(.236), plan(.264)], marks: [[plan(.265), plan(.305)], [plan(.305), plan(.345)]] },
  { unroll: [plan(.348), plan(.374)], marks: [[plan(.375), plan(.425)], [plan(.425), plan(.475)]] },
];
/**
 * The job (Job3D): as he names it, the Merchant pushes a note under his own
 * black seal down the table to the hero's end (down); it lies by the hero's
 * right hand, unopened, all evening, and as the camera cranes away the hero
 * reaches for it, draws it in and pockets it (pocket). Nothing in it is shown:
 * the job stays the Merchant's to tell.
 */
export const JOB = { down: [at(.13), at(.146)] as [number, number], pocket: [epilogue(.008), epilogue(.032)] as [number, number] };
/**
 * The Merchant pays (Money3D): he shoves a stack of banknotes down the table as he agrees
 * (PAYMENT), and the hero reaches out, draws it in and pockets it (TAKE), before his card.
 */
export const PAYMENT: [number, number] = [at(.855), at(.869)];
export const TAKE: [number, number] = [at(.871), at(.885)];
/** The three watchers at the room's edges turn to the hero as the Merchant pays him, and keep watching him. */
export const WATCHERS_TURN: [number, number] = [at(.852), at(.876)];
/** The table candle gutters out as the camera cranes away (TableCandle), and smokes. */
export const CANDLE_OUT = epilogue(.016);
/** The Merchant sits back and nods over it as the strongbox opens (his actor's "approve" pose). */
export const APPROVE: [number, number] = [at(.495), at(.548)];
/** The crow on the window's ledge, there all evening, takes off as the camera cranes away (WindowCrow). */
export const CROW_OFF = epilogue(.01);
/** The strongbox's lid springs (SAFE.lid) and sets the lamp swinging on its rods (lampSwing). */
export const LAMP_KNOCK = SAFE.lid[1];
/** Scroll windows in which the hero's hand pushes something across the table. */
export const PUSHES: [number, number][] = [KIT.unroll, SAFE.dial, KIT.aside, LEDGER_3D.arrive, ...BLUEPRINTS.map((sheet) => sheet.unroll), VISITING_CARD.slide, DOSSIER.slide];
