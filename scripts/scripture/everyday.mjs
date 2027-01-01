/**
 * Puts the Everyday lessons where the page can read them:
 *   node scripts/scripture/everyday.mjs <folder with NN_name_typing.md> <out folder>
 * The page looks for them at /typing-texts/everyday/ (shared/typing-texts/everyday in the parent repo).
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [from, to] = process.argv.slice(2);
if (from === undefined || to === undefined) throw new Error("usage: everyday.mjs <lessons folder> <out folder>");
mkdirSync(join(to, "lessons"), { recursive: true });

const lessons = [];
for (const name of readdirSync(from).sort()) {
  const match = /^(\d+)_(.+)_typing\.md$/.exec(name);
  // Files without a number are copies of numbered ones.
  if (match === null) continue;
  const id = Number(match[1]);
  if (lessons.some((lesson) => lesson.id === id)) throw new Error("two files for lesson " + id);
  const title = match[2].charAt(0).toUpperCase() + match[2].slice(1).replaceAll("_", " ");
  // One line is one passage, with or without blank lines between them.
  const passages = readFileSync(join(from, name), "utf8").replace(/^\uFEFF/, "").normalize("NFC").split(/\r\n?|\n/).map((line) => line.trim()).filter((line) => line !== "");
  if (passages.length === 0) throw new Error(name + " is empty");
  writeFileSync(join(to, "lessons", String(id).padStart(3, "0") + ".json"), JSON.stringify({ version: 1, id, title, language: "vi", passages }) + "\n");
  lessons.push({ id, title, passages: passages.length });
}
if (lessons.length === 0) throw new Error("no lessons in " + from);
lessons.sort((a, b) => a.id - b.id);
writeFileSync(join(to, "index.json"), JSON.stringify({ version: 1, language: "vi", lessons }, null, 1) + "\n");
console.log(lessons.length + " lessons, " + lessons.reduce((sum, lesson) => sum + lesson.passages, 0) + " passages");
