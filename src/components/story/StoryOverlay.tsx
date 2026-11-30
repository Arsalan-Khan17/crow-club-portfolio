"use client";

import { useEffect } from "react";
import { useCardScene } from "@/store/useCardScene";
import { metBefore, rememberMeeting } from "@/hooks/visit";
import { panels } from "@/data/plans";
import { ACTS, BLUEPRINTS, DOSSIER, EPILOGUE, LEDGER_3D, LINES, RETURN_LINES, SPEAKERS, VISITING_CARD, plan } from "@/data/story";
import { contact, education, experience, languages, projects } from "@/data/dossier";
import { profile } from "@/data/profile";
import { INSIDE } from "@/data/plans";

const clamp = (value: number) => Math.min(1, Math.max(0, value));
/** 0 -> 1 -> 0 across [from, to] with short fades at either end. */
const windowed = (progress: number, from: number, to: number, fade = .008) =>
  Math.min(clamp((progress - from) / fade), clamp((to - progress) / fade));

function Dialogue({ progress }: { progress: number }) {
  const line = LINES.find((item) => progress >= item.from && progress < item.to);
  if (!line) return null;
  // A visitor who has been here before is greeted as one.
  const text = (metBefore() && RETURN_LINES[LINES.indexOf(line)]) || line.text;
  const opacity = windowed(progress, line.from, line.to);
  // The line types out over the first ~40% of its window, then holds.
  const shown = Math.ceil(text.length * clamp((progress - line.from) / ((line.to - line.from) * .4)));
  return <div className={`dialogue dialogue-${line.speaker}`} style={{ opacity }} aria-live="polite">
    <p className="dialogue-speaker">{SPEAKERS[line.speaker]}</p>
    <p className="dialogue-line"><span>{text.slice(0, shown)}</span><span className="dialogue-rest" aria-hidden="true">{text.slice(shown)}</span></p>
  </div>;
}

function ActTitle({ progress }: { progress: number }) {
  const act = ACTS.find((item) => progress >= item.from && progress < item.to);
  if (!act) return null;
  return <div className="act-title" style={{ opacity: windowed(progress, act.from, act.to, .01) }} aria-hidden="true">
    <span>Act {act.numeral}</span><strong>{act.title}</strong>
  </div>;
}

/**
 * The end card: the name, the motto, and crows crossing as the room goes
 * dark. Once it is fully in, the Club's rubber stamp comes down on it (the
 * deal is struck): CSS plays the slam each time the card arrives.
 */
function EndCard({ progress }: { progress: number }) {
  const opacity = clamp((progress - EPILOGUE.card) / .015);
  if (opacity <= 0) return null;
  const stamped = opacity >= .98;
  return <div className={`end-card${stamped ? " is-stamped" : ""}`} style={{ opacity }}>
    <div className="end-crows" aria-hidden="true">{[0, 1, 2, 3, 4].map((index) => <i key={index} />)}</div>
    <span className="end-crest" aria-hidden="true" />
    <span className="end-name">
      <strong>{profile.name}</strong>
      {stamped && <span className="end-stamp" aria-hidden="true"><i />Crow Club<small>Ketterdam</small></span>}
    </span>
    <em>{profile.role}</em>
    <p>No mourners. No funerals.</p>
  </div>;
}

/**
 * Phones: the ledger, blueprints and visiting card are too small to read (or
 * tap) at phone size, so while each is on the table its content also shows
 * as a card at the top of the screen (CSS shows .folio below 768 px only).
 */
function Folio({ progress }: { progress: number }) {
  const [p0, p1] = LEDGER_3D.pages;
  const share = (p1 - p0) / experience.length;
  let content: React.ReactNode = null, kind = "";
  if (progress >= LEDGER_3D.open[1] && progress < LEDGER_3D.school) {
    const turned = experience.slice(0, -1).filter((_, k) => progress >= p0 + share * (k + 1)).length;
    const job = experience[turned];
    kind = "paper";
    content = <><small>{job.years}</small><strong>{job.mark}</strong><em>{job.role}</em><p>{job.take}</p></>;
  } else if (progress >= LEDGER_3D.school && progress < plan(0)) {
    const school = education[0];
    kind = "paper";
    content = <><small>{school.years}</small><strong>{school.school}</strong><em>{school.award}</em><p>Languages: {languages.join(", ")}</p></>;
  } else {
    BLUEPRINTS.forEach((sheet, s) => sheet.marks.forEach(([m0, m1], i) => {
      const project = panels(s)[i];
      if (!project || progress < m0 || progress >= m1) return;
      kind = "plan";
      content = <><small>{[project.client, project.when].filter(Boolean).join(" · ")}</small><strong>{project.href ? project.name : `${INSIDE}: ${project.name.toLowerCase()}`}</strong>
        <ul>{project.notes.map((note) => <li key={note}>{note}</li>)}</ul>
        {project.href && <a href={project.href} target="_blank" rel="noopener">{project.site} →</a>}{project.locked && <em> sign-in only · walkthrough in person</em>}</>;
    }));
    if (!content && progress >= VISITING_CARD.flip[1] && progress < EPILOGUE.crane[0]) {
      kind = "card";
      content = <><strong>{profile.name}</strong><em>{profile.role}</em>
        <ul>{contact.filter((line) => !line.href.includes("google.com/maps")).map((line) => <li key={line.label}><span>{line.label}</span> <a href={line.href} target={line.href.startsWith("mailto:") ? undefined : "_blank"} rel="noopener">{line.value}</a></li>)}
          <li><span>Dossier</span> <a href={DOSSIER.href} download={DOSSIER.filename}>the full CV (PDF)</a></li></ul></>;
    }
  }
  if (!content) return null;
  return <aside className={`folio folio-${kind}`}>{content}</aside>;
}

/**
 * The ledger and the visiting card are physical objects on the table
 * (Ledger3D, VisitingCard3D). Their content, with working links, is also here
 * for screen readers and keyboard users.
 */
function Dossier() {
  // Hidden until one of its links takes keyboard focus; then it shows as a
  // panel (globals.css .keyboard-dossier) so focus is never lost off-screen.
  return <div className="visually-hidden keyboard-dossier">
    <h2>Past jobs</h2>
    <ol>{experience.map((entry) => <li key={entry.mark}>{entry.years}: {entry.mark}, {entry.role}. {entry.take}</li>)}</ol>
    <h2>Projects</h2>
    <ul>{projects.map((project) => <li key={project.name}><a href={project.href} target="_blank" rel="noopener">{project.name}</a> ({project.client}{project.when ? `, ${project.when}` : ""}): {project.brief} {project.notes.join(". ")}. Stack: {project.stack.join(", ")}.</li>)}</ul>
    <h2>Education</h2>
    <ul>{education.map((entry) => <li key={entry.school}>{entry.years}: {entry.school}, {entry.award}</li>)}<li>Languages: {languages.join(", ")}</li></ul>
    <h2>Contact</h2>
    <ul>{contact.map((line) => <li key={line.label}>{line.label}: <a href={line.href}>{line.value}</a></li>)}</ul>
    <p><a href={DOSSIER.href} download={DOSSIER.filename}>Download the full CV (PDF)</a></p>
  </div>;
}

/** HTML layer over the room: dialogue, act titles, the ledger and the calling card. */
export function StoryOverlay() {
  const progress = useCardScene((state) => state.progress);
  // Once the Merchant's greeting has played, the next visit is a return.
  const greeted = progress >= LINES[0].to;
  useEffect(() => { if (greeted) rememberMeeting(); }, [greeted]);
  return <div className="story-overlay">
    <ActTitle progress={progress} />
    <Dossier />
    <Folio progress={progress} />
    <Dialogue progress={progress} />
    <EndCard progress={progress} />
  </div>;
}
