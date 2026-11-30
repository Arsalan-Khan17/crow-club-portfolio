/**
 * Who this portfolio is for. Start here: every page, card, texture and line of
 * the story that names you reads it from this file. The rest of your record
 * (jobs, schooling, projects, skills, the story's script) is in the other
 * files in src/data: see README.md, "Make it yours".
 *
 * Everything here is a sample person (Alex Morgan): replace it all.
 */
export const profile = {
  name: "Alex Morgan",
  /** What the story's script calls you. */
  firstName: "Alex",
  role: "Senior Full-Stack Software Engineer",
  /** Under the name on the opening title card. The part in <em> is set off in italics. */
  tagline: { lead: "Every system has a story.", em: "I build the ones that last." },
  /** Where you work from, as the visiting card, the bill and the story put it. */
  base: "Lisbon or London · hybrid or fully remote",
  /** For search results and link previews. */
  description: "Senior Full-Stack Software Engineer: Laravel, Django, Angular and microservices on AWS. A cinematic portfolio set in the Crow Club, with a one-page short version.",
  /** Your CV, in public/files, and the name it downloads as. */
  cv: { href: "/files/cv.pdf", filename: "Alex_Morgan_CV.pdf" },
};
