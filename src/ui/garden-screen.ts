import type { openGarden } from "../app/garden";
import { WORD_GARDEN } from "../content/data/garden";
import { el } from "./skin";
import { sceneRoot } from "./theme/paintings";

export function studyForm(doc: Document) {
  const text = WORD_GARDEN.text;
  const form = el(doc, "form");
  const input = el(doc, "input");
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", "English word");
  const check = el(doc, "button", "", text.submit);
  const show = el(doc, "button", "", text.show);
  const skip = el(doc, "button", "", text.skip);
  show.type = skip.type = "button";
  form.append(input, check, show, skip);
  form.onkeydown = e => {
    if (e.key !== "Enter" || e.isComposing) return;
    if (e.repeat || e.target === input) e.preventDefault();
    if (e.target === input && !e.repeat && input.value.trim()) form.requestSubmit();
  };
  function onCheck(checkWord: (word: string) => void) {
    form.onsubmit = e => {
      e.preventDefault();
      if (input.value.trim()) checkWord(input.value);
    };
  }
  return { form, input, show, skip, onCheck };
}

/** The study route has no battle renderer or pause menu. Keep answers in the existing garden session. */
export function showGarden(host: HTMLElement, session: ReturnType<typeof openGarden>, home: () => void, retry: () => void = home) {
  const doc = host.ownerDocument;
  const win = doc.defaultView!;
  const text = WORD_GARDEN.text;
  const root = el(doc, "main", "ic-modes mode-study");
  root.style.setProperty("--map", 'url("' + sceneRoot + 'modes/word-garden.webp")');
  const title = el(doc, "h1", "", text.name);
  const prompt = el(doc, "div", "mode-prompt", "Loading…");
  prompt.setAttribute("role", "status");
  const note = el(doc, "p");
  const { form, input, show, skip, onCheck } = studyForm(doc);
  const back = el(doc, "button", "", "Esc · Back");
  back.onclick = home;
  form.hidden = true;
  root.append(title, prompt, form, note, back);
  host.append(root);
  const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.isComposing) home(); };
  win.addEventListener("keydown", key);
  void session.then(g => {
    function draw(wrong = false) {
      if (!root.isConnected) return;
      const p = g.prompt();
      form.hidden = !p;
      if (!p) {
        const result = g.result()!;
        prompt.textContent = (result.passed ? text.passed : text.retry) + " · " + result.written + " / " + result.total;
        back.focus();
        return;
      }
      prompt.replaceChildren(el(doc, "strong", "", (p.text ? p.text + " · " : "") + p.vi),
        el(doc, "div", "", wrong ? text.correct : p.text ? text.copy : text.prompt));
      note.textContent = g.sample ? text.sampleNote : !g.saved ? text.unsaved : "";
      show.hidden = !!p.text;
      input.value = "";
      input.focus();
    }
    onCheck(word => draw(!g.submit(word)?.correct));
    show.onclick = () => { g.show(); draw(); };
    skip.onclick = () => { g.skip(); draw(); };
    draw();
  }).catch(() => {
    if (!root.isConnected) return;
    prompt.textContent = "Words unavailable";
    form.hidden = true;
    const again = el(doc, "button", "", "Try again");
    again.onclick = retry;
    root.insertBefore(again, back);
    again.focus();
  });
  return { dispose() { win.removeEventListener("keydown", key); root.remove(); } };
}
