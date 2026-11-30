import * as THREE from "three";
import { useEffect, useState } from "react";
import type { SkillCard } from "@/data/skills";

const suitMark = { backend: "♠", frontend: "♦", infrastructure: "♣", architecture: "♥" };
const suitInk = { backend: "#1d1a17", frontend: "#7a1f26", infrastructure: "#1d1a17", architecture: "#7a1f26" };

/** Deterministic paper fibre/grain so each card face reads as printed stock, not a flat fill. */
function paperGrain(context: CanvasRenderingContext2D, width: number, height: number, seed: number) {
  const image = context.getImageData(0, 0, width, height);
  let state = seed * 9301 + 49297;
  for (let index = 0; index < image.data.length; index += 4) {
    state = (state * 9301 + 49297) % 233280;
    const noise = (state / 233280 - .5) * 10;
    image.data[index] += noise;
    image.data[index + 1] += noise;
    image.data[index + 2] += noise * .8;
  }
  context.putImageData(image, 0, 0);
}

/** The site's next/font families (hashed names) for canvas text. */
export function family(variable: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || "Georgia, serif";
}

/** True once the web fonts have loaded, so card faces aren't drawn in a fallback face. */
export function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    const display = family("--font-display"), text = family("--font-sans"), hand = family("--font-hand");
    Promise.all([document.fonts.load(`74px ${display}`), document.fonts.load(`600 46px ${text}`), document.fonts.load(`italic 26px ${text}`), document.fonts.load(`40px ${hand}`)])
      .catch(() => undefined)
      .then(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  return ready;
}

export function finish(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}


export function createCardTexture(card: SkillCard, index: number) {
  const width = 768, height = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  const display = family("--font-display"), text = family("--font-sans");
  const gradient = context.createRadialGradient(width * .5, height * .45, 80, width * .5, height * .5, height * .7);
  gradient.addColorStop(0, "#efe5cf");
  gradient.addColorStop(1, "#d3c4a3");
  context.fillStyle = gradient;
  context.fillRect(0, 0, width, height);
  paperGrain(context, width, height, index + 1);

  const ink = suitInk[card.suit];
  context.strokeStyle = "#8a6a3a";
  context.lineWidth = 5;
  context.strokeRect(40, 40, width - 80, height - 80);
  context.lineWidth = 1.5;
  context.strokeRect(54, 54, width - 108, height - 108);

  // Corner indices, as on a real deck (top-left upright, bottom-right inverted).
  const corner = () => {
    context.fillStyle = ink;
    context.textAlign = "center";
    context.font = `600 46px ${text}`;
    context.fillText(String(index + 1).padStart(2, "0"), 104, 124);
    context.font = `48px ${text}`;
    context.fillText(suitMark[card.suit], 104, 178);
  };
  corner();
  context.save();
  context.translate(width, height);
  context.rotate(Math.PI);
  corner();
  context.restore();

  context.textAlign = "center";
  context.fillStyle = ink;
  context.font = `150px ${text}`;
  context.fillText(suitMark[card.suit], width / 2, 400);
  context.fillStyle = "#1d1a17";
  // Gothic display capitals read poorly in all-caps: set names in title case.
  context.font = `84px ${display}`;
  card.name.split(" ").forEach((word, line) => context.fillText(word, width / 2, 560 + line * 90));
  context.fillStyle = "#8a6a3a";
  context.fillRect(width / 2 - 150, 640, 300, 2);
  context.fillStyle = "#3a3027";
  context.font = `600 30px ${text}`;
  context.fillText(card.discipline.toUpperCase(), width / 2, 700);
  return finish(canvas);
}

/** Shared card back: oxblood lacquer, gilt lattice and a crow roundel. */
export function createCardBackTexture() {
  const width = 768, height = 1080;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#4a1117";
  context.fillRect(0, 0, width, height);
  context.strokeStyle = "rgba(201, 162, 92, .55)";
  context.lineWidth = 2;
  for (let offset = -height; offset < width + height; offset += 34) {
    context.beginPath(); context.moveTo(offset, 0); context.lineTo(offset + height, height); context.stroke();
    context.beginPath(); context.moveTo(offset, height); context.lineTo(offset + height, 0); context.stroke();
  }
  context.fillStyle = "#4a1117";
  context.fillRect(70, 70, width - 140, height - 140);
  context.strokeStyle = "#c9a25c";
  context.lineWidth = 6;
  context.strokeRect(36, 36, width - 72, height - 72);
  context.lineWidth = 2;
  context.strokeRect(70, 70, width - 140, height - 140);
  context.beginPath();
  context.arc(width / 2, height / 2, 170, 0, Math.PI * 2);
  context.stroke();
  // Perched crow silhouette (same outline as the club sign).
  const crow = [[1, .3], [.87, .21], [.8, .12], [.72, .11], [.65, .17], [.6, .27], [.47, .31], [.33, .37], [.2, .46], [0, .64], [.05, .69], [.24, .6], [.36, .63], [.5, .66], [.62, .64], [.71, .52], [.78, .38], [.86, .31]];
  const ox = width / 2 - 130, oy = height / 2 - 105, scaleX = 260, scaleY = 200;
  context.fillStyle = "#c9a25c";
  context.beginPath();
  crow.forEach(([x, y], index) => (index ? context.lineTo : context.moveTo).call(context, ox + x * scaleX, oy + y * scaleY));
  context.closePath();
  context.fill();
  context.fillRect(ox + .55 * scaleX, oy + .64 * scaleY, 5, 44);
  context.fillRect(ox + .61 * scaleX, oy + .64 * scaleY, 5, 44);
  context.fillRect(ox + .36 * scaleX, oy + .86 * scaleY, .46 * scaleX, 6);
  paperGrain(context, width, height, 99);
  return finish(canvas);
}
