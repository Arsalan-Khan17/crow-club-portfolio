import type { CSSProperties } from "react";
import type { ContactLine } from "@/data/dossier";
import { profile } from "@/data/profile";

/**
 * His visiting card pinned to the board (/brief), as in the story (the 3D card's
 * face, dossierTextures cardFront): black stock, a gold-foil double frame with
 * corner ornaments, the crow, the Club's address, his name, and the ways to
 * reach him. Drawn as SVG; each contact line is a real link.
 */
export function ContactCard({ lines }: { lines: ContactLine[] }) {
  const rows = lines.slice(0, 3);
  return <div className="pin-card" style={{ "--i": 1 } as CSSProperties}>
    <span className="pin-tack" aria-hidden="true" />
    <svg viewBox="0 0 300 206" role="group" aria-label={`${profile.name}'s visiting card`}>
      <defs>
        <radialGradient id="card-stock" cx=".5" cy=".42" r=".75">
          <stop offset="0" stopColor="#211b15" /><stop offset="1" stopColor="#080706" />
        </radialGradient>
        <linearGradient id="card-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8c6a2c" /><stop offset=".3" stopColor="#e9cd86" /><stop offset=".5" stopColor="#fff0c4" />
          <stop offset=".7" stopColor="#d2ad62" /><stop offset="1" stopColor="#7d5c22" />
        </linearGradient>
        <filter id="card-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="3" />
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 .92  0 0 0 0 .8  0 0 0 .05 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter id="card-foil-crow"><feFlood floodColor="#d3b06a" /><feComposite in2="SourceAlpha" operator="in" /></filter>
        <g id="card-corner" fill="none" stroke="url(#card-gold)" strokeWidth=".9">
          <path d="M0,14 L0,0 L14,0" />
          <path d="M4,10 Q4,4 10,4" />
          <circle cx="7.5" cy="7.5" r="1.3" fill="#d3b06a" stroke="none" />
        </g>
      </defs>
      <rect width="300" height="206" rx="3" fill="url(#card-stock)" />
      <rect width="300" height="206" rx="3" fill="#fff" filter="url(#card-grain)" />
      <rect x="9" y="9" width="282" height="188" fill="none" stroke="url(#card-gold)" strokeWidth="1.3" />
      <rect x="13.5" y="13.5" width="273" height="179" fill="none" stroke="url(#card-gold)" strokeWidth=".55" strokeOpacity=".8" />
      <use href="#card-corner" x="18" y="18" />
      <use href="#card-corner" transform="translate(282 18) scale(-1 1)" />
      <use href="#card-corner" transform="translate(18 188) scale(1 -1)" />
      <use href="#card-corner" transform="translate(282 188) scale(-1 -1)" />
      <image href="/crow-mask.svg" x="122" y="20" width="56" height="29" filter="url(#card-foil-crow)" />
      <text x="150" y="62" textAnchor="middle" className="card-kicker">THE CROW CLUB · EAST STAVE · KETTERDAM</text>
      <text x="150" y="91" textAnchor="middle" className="card-name">{profile.name}</text>
      <text x="150" y="106" textAnchor="middle" className="card-role">{profile.role}</text>
      <text x="150" y="119" textAnchor="middle" className="card-base">{profile.base}</text>
      <path d="M95,128 H143 M157,128 H205" stroke="url(#card-gold)" strokeWidth=".7" />
      <path d="M150,124.5 L153.5,128 L150,131.5 L146.5,128 Z" fill="#d3b06a" />
      {rows.map((line, index) => <a key={line.label} href={line.href} target={line.href.startsWith("mailto:") ? undefined : "_blank"} rel="noopener" className="card-row">
        <text x="104" y={150 + index * 16} textAnchor="end" className="card-label">{line.label}</text>
        <text x="111" y={150 + index * 16} className="card-value">{line.value}</text>
      </a>)}
    </svg>
  </div>;
}
