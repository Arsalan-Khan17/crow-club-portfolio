import { DOSSIER } from "@/data/story";

/** Save the CV (or another file) without leaving the page. */
export function download(href = DOSSIER.href, filename = DOSSIER.filename) {
  const link = document.createElement("a");
  link.href = href;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
