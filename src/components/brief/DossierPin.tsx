import type { CSSProperties } from "react";
import { profile } from "@/data/profile";

/**
 * The sealed dossier pinned to the board (/brief): a laid-paper envelope seen
 * from the back, its four flaps folded in, the top flap shut under the Crow
 * Club's oxblood wax, the paper fibred, foxed and grubby at the edges. A link:
 * it downloads the CV. Drawn as SVG (no images), so it is crisp at any size.
 */
export function DossierPin({ href, filename }: { href: string; filename: string }) {
  return <a className="pin-envelope" href={href} download={filename} style={{ "--i": 1 } as CSSProperties} aria-label="The full dossier: download the CV (PDF)">
    <span className="pin-tack" aria-hidden="true" />
    <svg viewBox="0 0 300 216" aria-hidden="true">
      <defs>
        <linearGradient id="env-paper" x1="0" y1="0" x2=".4" y2="1">
          <stop offset="0" stopColor="#eadcb8" /><stop offset=".6" stopColor="#dbc69a" /><stop offset="1" stopColor="#c8ad7a" />
        </linearGradient>
        <linearGradient id="env-flap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e3d2aa" /><stop offset="1" stopColor="#cfb788" />
        </linearGradient>
        <radialGradient id="env-wax" cx=".38" cy=".34" r=".7">
          <stop offset="0" stopColor="#b2402f" /><stop offset=".45" stopColor="#7a1712" /><stop offset="1" stopColor="#3b0806" />
        </radialGradient>
        <radialGradient id="env-edge" cx=".5" cy=".5" r=".72">
          <stop offset=".62" stopColor="#5a3a14" stopOpacity="0" /><stop offset="1" stopColor="#4a2e0f" stopOpacity=".55" />
        </radialGradient>
        {/* Rag paper: fibres and fine grain, laid over the colour. */}
        <filter id="env-fibre" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".9 .25" numOctaves="3" seed="4" />
          <feColorMatrix values="0 0 0 0 .32  0 0 0 0 .22  0 0 0 0 .1  0 0 0 .32 0" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter id="env-fox" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="11" />
          <feColorMatrix values="0 0 0 0 .42  0 0 0 0 .26  0 0 0 0 .08  0 0 -3 0 1.12" />
          <feComposite in2="SourceGraphic" operator="in" />
        </filter>
        <filter id="env-shadow" x="-10%" y="-10%" width="120%" height="140%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.4" floodColor="#2a1806" floodOpacity=".45" />
        </filter>
        <filter id="env-blob" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1.2" floodColor="#1a0503" floodOpacity=".6" />
        </filter>
        <clipPath id="env-shape"><path d="M3,4 L120,1 L298,3 L297,106 L299,213 L150,215 L2,212 L4,108 Z" /></clipPath>
      </defs>
      <g clipPath="url(#env-shape)">
        <rect width="300" height="216" fill="url(#env-paper)" />
        <rect width="300" height="216" fill="#000" filter="url(#env-fibre)" />
        {/* The side and bottom flaps, folded in under the top one: their edges a little darker. */}
        <path d="M0,0 L150,96 L0,216 Z" fill="#d6c090" opacity=".55" />
        <path d="M300,0 L150,96 L300,216 Z" fill="#cdb684" opacity=".55" />
        <path d="M0,216 L150,92 L300,216 Z" fill="#e0cda3" />
        <path d="M0,216 L150,92 L300,216" fill="none" stroke="#7a5a2c" strokeOpacity=".35" strokeWidth="1.2" />
        {/* The top flap, shut: it throws a soft shadow down the paper. */}
        <path d="M-2,-2 L302,-2 L151,102 Z" fill="url(#env-flap)" filter="url(#env-shadow)" />
        <path d="M-2,-2 L151,102 L302,-2" fill="none" stroke="#6f5026" strokeOpacity=".4" strokeWidth="1.1" />
        <rect width="300" height="216" fill="#000" filter="url(#env-fox)" opacity=".45" />
        {/* A tea-coloured ring where something was set down on it, and the handled edges. */}
        <ellipse cx="250" cy="70" rx="26" ry="19" fill="none" stroke="#8a5a22" strokeOpacity=".18" strokeWidth="3" />
        <rect width="300" height="216" fill="url(#env-edge)" />
        <text x="150" y="168" textAnchor="middle" className="pin-envelope-title">The full dossier</text>
        <path d="M96,178 Q150,182 204,176" fill="none" stroke="#4a3216" strokeOpacity=".55" strokeWidth=".9" />
        <text x="150" y="196" textAnchor="middle" className="pin-envelope-sub">{`${profile.name.toUpperCase()} · CV · PDF`}</text>
      </g>
      {/* The wax: an uneven blob, a drip or two, pressed with a ring. */}
      <g filter="url(#env-blob)">
        <path d="M151,78 C162,76 173,82 175,93 C178,102 173,112 166,116 C161,123 149,125 141,120 C131,116 125,108 127,97 C128,87 139,79 151,78 Z" fill="url(#env-wax)" />
        <path d="M129,108 C125,113 126,119 131,120 C134,119 133,114 132,110 Z" fill="#6a1410" />
        <path d="M168,114 C171,120 175,122 176,118 C176,114 173,112 171,111 Z" fill="#5e110d" />
      </g>
      <circle cx="151" cy="99" r="15" fill="none" stroke="#2e0604" strokeOpacity=".55" strokeWidth="1.5" />
      <circle cx="151" cy="99" r="17" fill="none" stroke="#c8604c" strokeOpacity=".25" strokeWidth="1" />
      <ellipse cx="143" cy="89" rx="8" ry="4" fill="#fff" opacity=".13" transform="rotate(-25 143 89)" />
    </svg>
    {/* The crow pressed into the wax (the site's crow, masked). */}
    <span className="pin-seal-crow" aria-hidden="true" />
  </a>;
}
