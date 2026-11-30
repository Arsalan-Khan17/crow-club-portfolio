import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { billFontVariables } from "@/lib/billFonts";
import { SceneIndex } from "@/components/layout/SceneIndex";
import { contact, education, experience, languages, projects } from "@/data/dossier";
import { skillCards } from "@/data/skills";
import { DOSSIER } from "@/data/story";
import { BoardStrings } from "@/components/brief/BoardStrings";
import { DossierPin } from "@/components/brief/DossierPin";
import { ContactCard } from "@/components/brief/ContactCard";
import { WallClutter } from "@/components/brief/WallClutter";
import { Lantern } from "@/components/brief/Lantern";
import { profile } from "@/data/profile";

export const metadata: Metadata = {
  title: `${profile.name} — the short version`,
  description: `${profile.role}, ${profile.base}. Projects, experience, skills and contact on one page.`,
};


const NUMERALS = ["I", "II", "III", "IV", "V", "VI"];

/** A torn paper edge for clip-path: seeded jitter, so server and client agree and each bill tears differently. */
function tornEdge(seed: number, steps = 24) {
  let state = seed;
  const rand = () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
  const points: string[] = [];
  for (let i = 0; i <= steps; i += 1) points.push(`${(i / steps * 100).toFixed(2)}% ${(rand() * 7).toFixed(1)}px`);
  for (let i = 1; i <= steps; i += 1) points.push(`calc(100% - ${(rand() * 6).toFixed(1)}px) ${(i / steps * 100).toFixed(2)}%`);
  for (let i = steps - 1; i >= 0; i -= 1) points.push(`${(i / steps * 100).toFixed(2)}% calc(100% - ${(rand() * 9).toFixed(1)}px)`);
  for (let i = steps - 1; i >= 1; i -= 1) points.push(`${(rand() * 6).toFixed(1)}px ${(i / steps * 100).toFixed(2)}%`);
  return `polygon(${points.join(", ")})`;
}

type Nails = "pair" | "four" | "one";
const NAILS: Record<Nails, string[]> = { pair: ["tl", "tr"], four: ["tl", "tr", "bl", "br"], one: ["tc"] };

/**
 * Which skills (the Kit) each project and ledger entry used, from the data itself: a skill
 * counts where its name appears in a project's brief, notes or stack, or in an entry's role or
 * take ("Vue.js" as "vue", "Microservices" as "services"). The board's red strings follow these.
 */
const skillKey = (name: string) => ({ "Vue.js": "vue", Microservices: "services" } as Record<string, string>)[name] ?? name.toLowerCase();
const usedIn = (text: string) => skillCards.filter((card) => text.toLowerCase().includes(skillKey(card.name))).map((card) => card.name).join("|");

/** One bill on the board: torn paper, nailed up, hung a little crooked; `order` is when it goes up. */
function Bill({ seed, className, nails = "pair", label, order, uses, children }: { seed: number; className: string; nails?: Nails; label?: string; order: number; uses?: string; children: ReactNode }) {
  return <div className={`bill-hang nails-${nails} ${className}`} style={{ "--i": order } as CSSProperties} data-uses={uses || undefined}>
    <section className="bill" style={{ clipPath: tornEdge(seed) }} aria-labelledby={label}>
      {NAILS[nails].map((corner) => <span key={corner} className={`bill-nail bill-nail-${corner}`} aria-hidden="true" />)}
      {children}
    </section>
  </div>;
}

/**
 * The quick read: everything the cinematic story tells, as bills nailed to a
 * tavern notice board: the wanted bill (who, and how to reach him), one
 * handbill per job pulled, the ledger, the hand, the schooling. Built from the
 * same data files (src/data), so the story and this page never disagree. It
 * is linked from the scene index, and the story sends visitors here itself
 * when their browser cannot run WebGL.
 */
export default function Brief() {
  const links = contact.filter((line) => !line.href.includes("google.com/maps"));
  const tabs = [...links.map((line) => ({ label: line.label, value: line.value, href: line.href })), { label: "Dossier", value: "the full CV (PDF)", href: DOSSIER.href, download: DOSSIER.filename }];
  return <div className={`brief-wall ${billFontVariables}`}>
    {/* Letterpress roughness: inked type with ragged, bitten edges. */}
    <svg className="brief-filters" aria-hidden="true" focusable="false">
      <filter id="brief-ink"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="7" result="grain" /><feDisplacementMap in="SourceGraphic" in2="grain" scale="2.4" /></filter>
      {/* Phones: the same at a size the small type survives. */}
      <filter id="brief-ink-fine"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="1" seed="7" result="grain" /><feDisplacementMap in="SourceGraphic" in2="grain" scale="1.1" /></filter>
    </svg>
    <Lantern />
    <main className="board">
      <WallClutter />
      <BoardStrings />
      <Bill seed={1839} className="bill-wanted creased" nails="four" order={0}>
        <header>
          <p className="bill-kicker">The Crow Club · Ketterdam · the short version</p>
          <p className="bill-shout" aria-hidden="true">Wanted</p>
          <p className="bill-for">for the jobs nobody else will touch</p>
          <span className="bill-crest" aria-hidden="true" />
          <h1>{profile.name}</h1>
          <p className="bill-role">{profile.role}</p>
          <p className="bill-meta">{profile.base}</p>
          <hr />
          {/* Printed: the contact lines as a plain list (on screen they are on the card and the dossier pinned beside). */}
          <ul className="bill-links print-only">
            {tabs.map((tab) => <li key={tab.label}><span>{tab.label}</span>{tab.value}</li>)}
          </ul>
          <p className="bill-ways"><Link className="bill-button" href="/">Play the full story →</Link> <Link className="bill-button" href="/table">Take a seat at the table →</Link></p>
        </header>
      </Bill>

      {/* Pinned up beside the bill: the sealed dossier (the CV) and his visiting card. */}
      <DossierPin href={DOSSIER.href} filename={DOSSIER.filename} />
      <ContactCard lines={links} />

      <h2 className="visually-hidden">Projects</h2>
      {projects.map((project, index) => <Bill key={project.name} seed={2711 + index * 97} className={`bill-job bill-job-${index + 1}${index === 1 ? " creased" : ""}`} nails={index % 2 ? "one" : "pair"} label={`job-${index}`}
        order={2 + index} uses={usedIn([project.brief, ...project.notes, ...project.stack].join(" "))}>
        <p className="bill-kicker">Job pulled · No. {NUMERALS[index]}</p>
        <h3 id={`job-${index}`} className="bill-name">{project.name}</h3>
        <p className="bill-meta">{[project.client, project.when].filter(Boolean).join(" · ")}</p>
        <p className="bill-brief">{project.brief}</p>
        <ul className="bill-notes">{project.notes.map((note) => <li key={note}>{note}</li>)}</ul>
        <p className="bill-stack">{project.stack.join(" · ")}</p>
        <a className="bill-site" href={project.href} target="_blank" rel="noopener">{project.site} →</a>
        {project.locked && <p className="bill-note">Proprietary: the address stops at sign-in. Walkthrough in interview.</p>}
      </Bill>)}

      <Bill seed={4409} className="bill-ledger" nails="pair" label="ledger" order={6}>
        <h2 id="ledger" className="bill-head">The Ledger</h2>
        <p className="bill-sub">houses worked for</p>
        <ol className="bill-jobs">
          {experience.map((job) => <li key={job.mark} data-uses={usedIn([job.role, job.take].join(" ")) || undefined}>
            <p className="bill-meta">{job.years}</p>
            <h3 className="bill-house">{job.mark}</h3>
            <p className="bill-meta">{job.role}</p>
            <p>{job.take}</p>
          </li>)}
        </ol>
      </Bill>

      <Bill seed={5521} className="bill-hand creased" nails="four" label="hand" order={7}>
        <h2 id="hand" className="bill-head">The Kit</h2>
        <p className="bill-sub">what he carries <span className="bill-hint hint-wide">· point at one for its red string; click it to step back and see the whole wall</span><span className="bill-hint hint-narrow">· tap one to see where he used it</span></p>
        <dl className="bill-skills">
          {skillCards.map((card) => <div key={card.name} data-skill={card.name} tabIndex={0}><dt>{card.name} <small>{card.discipline}</small></dt><dd>{card.description}</dd></div>)}
        </dl>
      </Bill>

      <Bill seed={6133} className="bill-school" nails="one" label="school" order={8}>
        <h2 id="school" className="bill-head">Schooled</h2>
        {education.map((entry) => <p key={entry.school}><strong>{entry.award}</strong><br />{entry.school}<br /><span className="bill-meta">{entry.years}</span></p>)}
        <p className="bill-meta">Speaks {languages.join(", ")}</p>
      </Bill>

      <Bill seed={7019} className="bill-foot" nails="pair" order={9}>
        <footer>
          <p className="bill-motto">No mourners. No funerals.</p>
          <span className="bill-stamp" aria-hidden="true"><i />Crow Club<small>Ketterdam</small></span>
          <p className="bill-meta">An unofficial homage inspired by <em>Six of Crows</em> by Leigh Bardugo. Not affiliated with or endorsed by the author or her publishers.</p>
          <Link className="bill-button" href="/">Play the full story →</Link>
        </footer>
      </Bill>
    </main>
    <SceneIndex here="brief" />
  </div>;
}
