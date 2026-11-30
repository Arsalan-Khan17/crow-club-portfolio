export type SkillCard = {
  name: string;
  discipline: string;
  description: string;
  /** The description cut to a line, as it is written on the cloth in the roll's hidden pocket. */
  note: string;
  suit: "backend" | "frontend" | "infrastructure" | "architecture";
};

/**
 * Eight skills, one to each tool in the roll (its model has eight pockets),
 * dealt in pairs as the story names them (story.ts, Act II). The marks burned
 * into the pockets come from these names: run `node scripts/make-tool-marks.mjs`
 * after changing them (icons for other names: tools/blender/tool_marks.json).
 */
export const skillCards: SkillCard[] = [
  { name: "Laravel", discipline: "Backend Architecture", description: "PHP REST APIs for fintech, healthcare and CRM platforms: permissions, gates and policies, scheduled jobs, and feature tests on role-based endpoints.", note: "REST APIs for fintech, health and CRM; roles, policies, tests.", suit: "backend" },
  { name: "Django", discipline: "Distributed Services", description: "The backbone of Northwind's microservices, with RabbitMQ moving work out of the request cycle.", note: "The backbone of Northwind's services; RabbitMQ moves the work.", suit: "backend" },
  { name: "Angular", discipline: "Interface Engineering", description: "Leads front-end development on Northwind's core product, working with the design team.", note: "Leads the front of Northwind's core product.", suit: "frontend" },
  { name: "Vue.js", discipline: "Admin Interfaces", description: "A clinic group's admin dashboard, built from scratch on Laravel with a Vue.js front end.", note: "A clinic admin, built from scratch.", suit: "frontend" },
  { name: "Docker", discipline: "Delivery Infrastructure", description: "Every service containerised alike for development, staging and production, deployed through Jenkins.", note: "Every service crated alike, shipped by Jenkins.", suit: "infrastructure" },
  { name: "AWS", discipline: "Cloud Operations", description: "Services on EC2 with S3 for files, behind Nginx on Linux.", note: "Services on EC2, files in S3, Nginx in front.", suit: "infrastructure" },
  { name: "Redis", discipline: "Performance Strategy", description: "Caching and tuned queries that keep the core API quick under load.", note: "Caching and tuned queries keep it quick.", suit: "architecture" },
  { name: "Microservices", discipline: "System Design", description: "Services with shared REST conventions, shared error handling, RBAC and Keycloak SSO across all of them.", note: "One set of rules, Keycloak at every door.", suit: "architecture" },
];
