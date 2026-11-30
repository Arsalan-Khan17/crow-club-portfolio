import { profile } from "./profile";
/**
 * Your record, as the story's ledger and calling card show it. A sample
 * person's (see profile.ts): replace every entry with your own, from your CV.
 * An entry flagged `placeholder: true` renders faded and tagged, so nothing
 * unverified can pass for fact.
 */

export type LedgerEntry = {
  /** e.g. "Oct 2024 – present" */
  years: string;
  /** The employer (the "mark" in the ledger's heist slang). */
  mark: string;
  /** Role held there, and where. */
  role: string;
  /** What was delivered, with the CV's measured results. */
  take: string;
  placeholder?: boolean;
};

export type SchoolEntry = { years: string; school: string; award: string; placeholder?: boolean };

export type ContactLine = { label: string; value: string; href: string; placeholder?: boolean };

export const experience: LedgerEntry[] = [
  // The ledger has a page for each of four jobs (most recent first): keep it to four.
  {
    years: "Oct 2023 – present", mark: "Northwind Labs", role: "Senior Engineer · Lisbon",
    take: "Microservices in Django and Laravel, shipped through Jenkins to AWS; Keycloak SSO and RBAC across every service; leads the Angular front end and mentors the team's juniors.",
  },
  {
    years: "Mar 2022 – Sep 2023", mark: "Copperline", role: "Laravel Developer · London",
    take: "Market-data pipelines pulling from public finance APIs, and a slow manual report turned into a scheduled job.",
  },
  {
    years: "Aug 2020 – Feb 2022", mark: "Harbourlight", role: "PHP Developer · London",
    take: "Laravel APIs and role-based dashboards for a group of clinics; an admin panel built from scratch in Laravel and Vue.js.",
  },
  {
    years: "Aug 2019 – Jul 2020", mark: "Bluefern Digital", role: "Junior Web Developer · Lisbon",
    take: "Slow customer queries rewritten and indexed, and a Node.js WebSocket feed putting live data in front of support agents.",
  },
];

export const education: SchoolEntry[] = [
  { years: "Sep 2015 – Jul 2019", school: "Example University, Lisbon", award: "BSc Computer Science" },
];

/** Spoken languages. */
export const languages = ["English (native)", "Portuguese (professional)"];

/** How to reach you. Leave a phone number off: the site is public. The Base line also links to a map. */
export const contact: ContactLine[] = [
  { label: "Letters", value: "you@example.com", href: "mailto:you@example.com" },
  { label: "LinkedIn", value: "in/your-name", href: "https://www.linkedin.com/" },
  { label: "GitHub", value: "your-github", href: "https://github.com/" },
  { label: "Base", value: profile.base, href: "https://www.google.com/maps/place/Lisbon" },
];

export type Project = {
  name: string;
  /** Who it was for, and on what footing. */
  client: string;
  when?: string;
  /** What the product is, in the site's own terms. */
  brief: string;
  /** What you built there. */
  notes: string[];
  stack: string[];
  href: string;
  site: string;
  /** Proprietary: the address only shows a sign-in page. */
  locked?: boolean;
};

/**
 * The scores shown on the blueprints, two plans to a sheet: four projects. The
 * first is the one whose inside is drawn on the middle sheet (plans.ts); mark
 * it `locked` if its address only shows a sign-in page.
 */
export const projects: Project[] = [
  {
    name: "Lantern", client: "for Northwind Labs",
    brief: "Search and answers over a company's own documents.",
    notes: [
      "Indexes what a team writes, and answers questions on it",
      "Laravel and Django services behind one sign-on",
      "Caching and tuned queries keep the answers quick",
    ],
    stack: ["Laravel", "Django", "Angular", "Keycloak", "RabbitMQ", "Redis", "CI/CD"],
    href: "https://example.com/", site: "example.com", locked: true,
  },
  {
    name: "Lantern Console", client: "for Northwind Labs · live demo",
    brief: "The screen the operations team runs on.",
    notes: [
      "Every service's status, on one screen",
      "Alerts sent to whoever is on call",
      "Built on Lantern's search",
    ],
    stack: ["FastAPI", "Angular"],
    href: "https://example.com/console", site: "example.com/console",
  },
  {
    name: "Tidewater Clinic", client: "for Harbourlight", when: "2020 – 2022",
    brief: "Appointments and records for a group of clinics.",
    notes: [
      "Laravel REST APIs for booking, records and profiles",
      "Separate staff and patient dashboards, role-based",
      "Staff run patient and doctor data; patients see their own",
    ],
    stack: ["Laravel", "REST APIs", "Role-based access"],
    href: "https://example.org/", site: "example.org",
  },
  {
    name: "Atlas Travel", client: "freelance commission",
    brief: "A boutique travel agency's site.",
    notes: [
      "Front end and back end, end to end",
      "An admin dashboard that runs the site like a CMS",
      "Custom enquiry forms, and everything behind them",
    ],
    stack: ["Laravel", "MySQL"],
    href: "https://example.net/", site: "example.net",
  },
];
