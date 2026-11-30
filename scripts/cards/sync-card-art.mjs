#!/usr/bin/env node
/** Ticket 557: reproducible exports from the owner's frame/icon selections. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { CARDS } from "../../src/content/data/cards.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const base = "public/assets/immortality-cultivation/ui/cards";
const url = "/assets/immortality-cultivation/ui/cards/";
const slotBase = "public/assets/immortality-cultivation/ui/slots";
const iconBase = "art-src/ui/card-icons-v1";
const selections = [5, 6].map(v => `${iconBase}/alpha-check.v${v}.json`).filter(p => existsSync(join(root, p)));
if (!selections.some(p => p.endsWith("v5.json"))) throw new Error("Missing alpha-check.v5.json");
const selected = Object.assign({}, ...selections.map(p => JSON.parse(readFileSync(join(root, p), "utf8")).contact_selection_34));
if (Object.keys(selected).length !== 34) throw new Error("Expected 34 selected card icons");
const jobs = [];
const add = (source, name, width) => {
  if (!existsSync(join(root, source))) throw new Error(`Missing card art: ${source}`);
  jobs.push({ source, name, width });
  return url + name + ".webp";
};
const frames = {
  common: add("art-src/ui/card-frames-v1/card-frame-common.v2-try3.png", "frame-common", 512),
  rare: add("art-src/ui/card-frames-v1/card-frame-rare.v2-try4.png", "frame-rare", 512),
  legendary: add("art-src/ui/card-frames-v1/card-frame-legendary.v2-try5.png", "frame-legendary", 512),
};
const back = add("art-src/ui/card-frames-v1/card-back.v1-try1.png", "back", 512);
const icons = Object.fromEntries(Object.values(CARDS).map(card => [card.id,
  add(card.icon ? `${slotBase}/icons/${card.icon}` : `${iconBase}/${selected[card.id] ?? "MISSING"}`, card.id, 192),
]));
const auras = Object.fromEntries(["rare", "legendary"].map(rarity => {
  const name = "slot-energy-v8medium-square" + (rarity === "rare" ? "-grey" : "");
  const path = `${slotBase}/${name}__v1.json`;
  const meta = JSON.parse(readFileSync(join(root, path), "utf8"));
  if (!existsSync(join(root, slotBase, meta.image))) throw new Error(`Missing aura atlas: ${meta.image}`);
  return [rarity, { image: `/assets/immortality-cultivation/ui/slots/${meta.image}`, cols: meta.cols,
    rows: meta.rows, frames: meta.frames, fps: meta.fps, cell: meta.cell[0], centre: meta.slotCentre, rim: meta.rimRadius }];
}));
// Validate every input before writing any output. No fallback art is generated.
mkdirSync(join(root, base), { recursive: true });
for (const job of jobs) {
  const output = join(root, base, job.name);
  execFileSync(process.env.ART_MAGICK ?? "/opt/homebrew/bin/magick", [join(root, job.source), "-strip", "-filter", "Lanczos", "-resize", `${job.width}x`, "-define", "webp:lossless=true", output + ".webp"]);
  const prompt = join(root, job.source.replace(/\.png$/, ".prompt.txt"));
  writeFileSync(output + ".prompt.txt", (existsSync(prompt) ? readFileSync(prompt, "utf8") : `Existing approved slot icon: ${job.source}\n`) +
    `\nExport only (557): ${job.source}; Lanczos width ${job.width}px; lossless WebP; alpha preserved.\n`);
}
writeFileSync(join(root, base, "manifest.json"), JSON.stringify({ version: 1, selections, temporaryCommon: true, frames, back, icons, auras,
  sources: Object.fromEntries(jobs.map(job => [job.name, job.source])) }, null, 2) + "\n");
console.log(`Synced ${jobs.length} images and 39 card icons; selections: ${selections.join(", ")}`);
