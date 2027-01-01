import { isComposingKey } from "../kit/input";
import type { createPaths } from "../app/paths";
import { studySentence } from "../app/garden-book";
import type { TrialPassage } from "../app/trial-build";
import { currentWord, seals, type PathResult } from "../app/path-run";
import { HIDDEN_PATHS } from "../content/data/paths";
import { studyForm, type StudySound } from "./garden-screen";
import { el } from "./skin";
import { sceneRoot } from "./theme/paintings";

const { text, commands } = HIDDEN_PATHS;
export function journeySummary(result: PathResult) {
  // A defeat or retreat at the Exit has three awards. The battle title already gives the reason.
  if (result.awards.length < HIDDEN_PATHS.text.rooms.length) return text.seals + " " + result.seals;
  return [text.seals + " " + result.seals, result.passed ? text.passed : text.failed,
    ...(result.bonus ? [text.title] : [])].join(" · ");
}

export function showPath(host: HTMLElement, paths: ReturnType<typeof createPaths>, back: () => void,
  start: () => void, reload: () => void, passages: readonly TrialPassage[] = [], pronounce?: (text: string) => void, sound?: StudySound) {
  const doc = host.ownerDocument;
  const win = doc.defaultView!;
  const root = el(doc, "main", "ic-modes mode-study path-study");
  root.style.setProperty("--map", 'url("' + sceneRoot + 'modes/hidden-paths.webp")');
  const title = el(doc, "h1");
  const line = el(doc, "p", "path-status");
  const body = el(doc, "section");
  const buffer = el(doc, "output");
  const exit = el(doc, "button", "path-back cg-control cg-secondary");
  exit.append(el(doc, "kbd", "ic-key-hint", "Esc"), "Back");
  exit.setAttribute("aria-label", "Esc · Back");
  exit.onclick = back;
  root.append(title, line, body, exit);
  host.append(root);

  function action(label: string, fn: () => void) {
    const button = el(doc, "button", "cg-control " + (label ? "cg-primary" : "cg-choice"), label);
    button.onclick = fn;
    body.append(button);
    return button;
  }
  function showPrefix() {
    buffer.textContent = paths.buffer || (paths.missingPack ? "Safe is locked. Type risk or go back." : text.fork);
    for (const choice of body.querySelectorAll<HTMLButtonElement>("[data-way]")) {
      choice.classList.toggle("is-match", !!paths.buffer && choice.dataset.way!.startsWith(paths.buffer));
    }
  }
  function draw() {
    const run = paths.checkpoint!;
    root.dataset.phase = run.phase;
    title.textContent = text.name;
    line.textContent = text.seals + " " + seals(run);
    body.replaceChildren();
    if (run.phase === "fork") {
      const choices = paths.options;
      title.textContent = "Room " + (run.route.length + 2) + " · " + choices[0]!.name;
      for (const o of choices) {
        const b = action("", () => {
          paths.key("Escape");
          for (const key of o.way) paths.key(key);
        });
        b.dataset.way = o.way;
        b.disabled = o.way === "safe" && paths.missingPack;
        b.append(el(doc, "strong", "", (o.way === "safe" ? "Safe" : "Risk") + " · +" + o.seals),
          el(doc, "span", "", text.enemies + " · " + [...new Set(o.enemies.flat())].join(", ")),
          el(doc, "span", "", o.goal));
        if (b.disabled) b.append(el(doc, "b", "", text.missing));
      }
      showPrefix();
      body.append(buffer);
      body.querySelector<HTMLButtonElement>("button:enabled")?.focus();
    } else if (paths.result) {
      line.textContent = journeySummary(paths.result);
      action(text.restart, start).focus();
    } else if (paths.missingPack) {
      line.textContent = text.missing;
      action("Try again", reload).focus();
    } else {
      const p = paths.prompt()!;
      title.textContent = run.phase === "makeup" ? "Retry" : "Recall";
      line.textContent = (run.phase === "makeup" ? text.makeup + " " : "") +
        (p.index + 1) + " / " + p.total + " · Get " + p.needed + " correct";
      const { form, input, show, skip, onCheck } = studyForm(doc, sound);
      body.append(el(doc, "strong", "mode-prompt", p.vi));
      const word = currentWord(run)!;
      const sample = p.sentence ?? studySentence(word, passages);
      if (sample) body.append(el(doc, "span", "", p.correcting ? sample :
        sample.replace(new RegExp("\\b" + word + "\\b", "gi"), "____")));
      if ("text" in p) body.append(el(doc, "strong", "path-copy", "Copy · " + p.text));
      show.hidden = p.correcting;
      show.onclick = () => { paths.show(); draw(); };
      skip.onclick = () => { paths.skip(); draw(); };
      onCheck(input => {
        const correct = paths.submit(input)?.correct;
        if (correct) pronounce?.(word);
        sound?.(correct ? "right" : "wrong");
        draw();
      });
      for (const button of form.querySelectorAll("button")) {
        button.classList.add("cg-control", button.type === "submit" ? "cg-primary" : "cg-secondary");
      }
      body.append(form);
      input.focus();
    }
  }
  function key(e: KeyboardEvent) {
    if (e.defaultPrevented || isComposingKey(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      if (!e.repeat) back();
    } else if (e.key === "Enter" && e.repeat) e.preventDefault();
    else if (paths.checkpoint?.phase === "fork" && /^(?:[a-z]|Backspace)$/i.test(e.key)) {
      e.preventDefault();
      if (e.repeat) return;
      const prefix = paths.buffer + e.key.toLowerCase();
      if (e.key === "Backspace" || commands.some(c => c.startsWith(prefix))) {
        if (e.key !== "Backspace" || paths.buffer) sound?.(e.key === "Backspace" ? "back" : "type");
        paths.key(e.key);
      } else sound?.("wrong");
      showPrefix();
    }
  }
  win.addEventListener("keydown", key);
  draw();
  return { dispose() { win.removeEventListener("keydown", key); root.remove(); } };
}
