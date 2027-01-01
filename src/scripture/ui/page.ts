/**
 * The page of the mode: one engine, one event stream. Keys go in with their
 * own timestamps and the line is painted inside the key handler, so a key is
 * on screen in the next frame; HUD and rewards only listen to the events.
 */
import { isComposingKey, vietnameseInputSign } from "../../kit/input/keys";
import { RngStream } from "../../kit/platform/rng";
import type { ScriptureHost, ScriptureResult } from "../contract";
import { loadPassages, loadWords, type Passage } from "../data/load";
import { Engine, type EngineEvent, type EngineInput, type RunSummary } from "../sim/engine";
import { drawFromBag, randomWords } from "../sim/texts";
import { emptyBag, kindOf, loadSave, moreAt, recordRun, repeatAt, usualWpm, writeSave } from "../store";
import { button, el, setText } from "./dom";
import { LineView } from "./line";
import { resultsView } from "./results";
import { SettingsPanel } from "./settings";
import "./style.css";

/** Keys typed past the bell must not press anything on the results. */
const RESULT_GUARD_MS = 700;
/** Words made for a time run: more than 300 WPM can use. */
const WORDS_PER_SECOND = 5;

interface Source { readonly key: string; readonly passages: readonly Passage[]; readonly pool: readonly string[]; readonly offline: boolean }

export function mountScripture(root: HTMLElement, host: ScriptureHost): { dispose(): void } {
  const save = loadSave();
  const random = (): number => crypto.getRandomValues(new Uint32Array(1))[0]!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const abort = new AbortController();
  const { signal } = abort;

  const line = new LineView();
  const left = el("strong", "sa-left");
  const leftLabel = el("span", "sa-label");
  const hud = el("header", "sa-hud", el("div", "sa-cell", leftLabel, left));
  const veilText = el("p");
  const veil = el("div", "sa-veil", veilText);
  const stage = el("div", "sa-stage", line.root, veil);
  stage.tabIndex = 0;
  stage.setAttribute("role", "group");
  const spoken = el("p", "sa-spoken");
  const again = button("sa-again", "New page", () => start());
  const note = el("p", "sa-message");
  note.setAttribute("role", "status");
  const foot = el("footer", "sa-foot", again, button("", "Choose", () => openSettings()), el("span", "sa-keys", "Tab then Enter: new page · Esc: choose"));
  const write = el("main", "sa-write", hud, stage, spoken, note, foot);
  const results = el("main", "sa-end");
  results.tabIndex = -1;
  const app = el("div", "sa", write, results);
  const settings = new SettingsPanel({
    changed: () => { look(); store(); },
    worn: (kind, id) => { save.worn[kind] = id; look(); store(); },
    close: closeSettings,
    gameSettings: () => host.openSettings(),
    exit: () => { settings.hide(); host.exit(); },
  });
  app.append(settings.dialog);
  root.append(app);

  let engine: Engine | null = null;
  let source: Source | null = null;
  let view: "write" | "end" = "write";
  let seed = 0;
  let rate = 1;
  let endedAt = 0;
  let frame = 0;
  let disposed = false;

  const store = () => writeSave(save);

  function look(): void {
    const { options } = save;
    app.style.setProperty("--sa-scale", String(options.textSize / 100));
    app.dataset.motion = options.motion === "system" ? (reduced.matches ? "reduce" : "full") : options.motion;
    app.dataset.ink = save.worn.ink;
    app.dataset.caret = save.worn.caret;
    app.dataset.aura = save.worn.aura;
    line.layout();
  }

  // ── Runs ──────────────────────────────────────────────────────────────────

  const sourceKey = () => (save.options.mode === "passage" ? "p" + save.options.passageLevel : "w" + save.options.wordLevel);

  async function prepare(): Promise<void> {
    const key = sourceKey();
    if (source?.key !== key || source.offline) {
      const passage = save.options.mode === "passage";
      const got = passage ? await loadPassages(save.options.passageLevel) : await loadWords(save.options.wordLevel);
      if (disposed || key !== sourceKey()) return;
      source = { key, offline: got.offline, passages: passage ? got.items as readonly Passage[] : [], pool: passage ? [] : got.items as readonly string[] };
      if (got.offline) setText(note, "The library did not load. This is the page kept inside the game.");
    }
    start();
  }

  /** A new run on the spot: everything it needs is already in memory. `next`: draw another passage. */
  function start(next = false): void {
    if (source === null || source.key !== sourceKey()) return void prepare();
    const { options } = save;
    const now = Date.now();
    seed = random();
    const rng = new RngStream(seed);
    let words: readonly string[];
    let textId: string | null = null;
    let size = options.mode === "time" ? options.time : options.words;
    if (options.mode === "passage") {
      const ids = source.passages.map((item) => item.id);
      const current = engine?.config.textId;
      let id = current !== null && current !== undefined && ids.includes(current) && !next ? current : null;
      if (id === null) {
        const drawn = drawFromBag(ids, save.bags[source.key] ?? emptyBag, rng);
        save.bags[source.key] = drawn.bag;
        id = drawn.id;
        store();
      }
      const passage = source.passages.find((item) => item.id === id)!;
      words = passage.words;
      textId = id;
      size = words.length;
    } else words = randomWords(source.pool, options.mode === "time" ? options.time * WORDS_PER_SECOND : options.words, rng);
    rate = repeatAt(save, textId, now);
    engine = new Engine({ seed, mode: options.mode, size, textId, words, usual: usualWpm(save, kindOf(options.mode, size)), more: moreAt(save, now), repeat: rate });
    view = "write";
    app.dataset.view = view;
    results.replaceChildren();
    spoken.textContent = words.join(" ");
    if (!source.offline) setText(note, "");
    line.setRun(engine);
    paintHud();
    if (!settings.open) stage.focus({ preventScroll: true });
    veilNow();
    run();
  }

  function finish(summary: RunSummary): void {
    const current = engine!;
    endedAt = performance.now();
    const now = Date.now();
    const { ms: _ms, inkRaw: _inkRaw, seconds: _seconds, ...rest } = summary;
    const result: ScriptureResult = { v: 1, id: now.toString(36) + "-" + current.config.seed.toString(36) + "-" + random().toString(36), endedAt: now, ...rest };
    const news = recordRun(save, result, rate);
    store();
    view = "end";
    app.dataset.view = view;
    const more = button("sa-main", "One more page", () => nextRun());
    results.replaceChildren(resultsView(summary, news, { actions: el("div", "sa-actions", more, button("", "Choose", () => openSettings())) }));
    results.scrollTop = 0;
    results.focus({ preventScroll: true });
    try { host.onResult(result); } catch (error) { console.error("scripture: the host refused the result", error); }
  }

  function nextRun(): void { start(true); }

  // ── Input ─────────────────────────────────────────────────────────────────

  function feed(input: EngineInput): void {
    if (engine === null || view !== "write") return;
    const events = engine.input(input);
    if (events.length > 0 || input.k !== "tick") {
      const words = events.flatMap((event) => ("word" in event ? [event.word] : []));
      line.update(words);
    }
    for (const event of events) on(event);
  }

  function on(event: EngineEvent): void {
    if (event.type === "end") finish(event.summary);
  }

  function onKey(event: KeyboardEvent): void {
    if (!app.isConnected || settings.open || event.defaultPrevented) return;
    if (view === "end") return onResultKey(event);
    const onButton = document.activeElement instanceof HTMLButtonElement;
    if (event.key === "Escape") { event.preventDefault(); return openSettings(); }
    if (event.key === "Tab") {
      if (document.activeElement === stage || document.activeElement === document.body) { event.preventDefault(); again.focus(); }
      return;
    }
    if (onButton && (event.key === "Enter" || event.key === " ")) return;
    const back = event.key === "Backspace";
    if (vietnameseInputSign(event)) {
      if (!isComposingKey(event)) event.preventDefault();
      setText(note, "A Vietnamese input method is on. Switch it to English to type here.");
      return;
    }
    const altGraph = event.getModifierState("AltGraph");
    const command = (event.ctrlKey || event.altKey || event.metaKey) && !altGraph;
    if (!back && (event.key.length !== 1 || command || event.repeat)) {
      // A held key must not scroll the page either.
      if (event.repeat && event.key === " ") event.preventDefault();
      return;
    }
    event.preventDefault();
    if (document.activeElement !== stage) stage.focus({ preventScroll: true });
    feed(back ? { k: command ? "backWord" : "back", t: event.timeStamp } : { k: "char", c: event.key, t: event.timeStamp });
  }

  function onResultKey(event: KeyboardEvent): void {
    if (event.timeStamp - endedAt < RESULT_GUARD_MS) { if (event.key !== "Tab") event.preventDefault(); return; }
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === "Escape") { event.preventDefault(); openSettings(); }
    else if (event.key === "Enter" && !(document.activeElement instanceof HTMLButtonElement || document.activeElement?.tagName === "SUMMARY")) { event.preventDefault(); nextRun(); }
  }

  // ── Focus ─────────────────────────────────────────────────────────────────

  /** Away from the line the clock stands still and the line is dimmed. */
  function veilNow(): void {
    const here = document.hasFocus() && document.activeElement === stage;
    if (!here) feed({ k: "blur", t: performance.now() });
    veil.hidden = here;
    setText(veilText, document.activeElement === again && document.hasFocus() ? "Press Enter for a new page, or keep typing." : "Click here or keep typing to go on.");
  }

  function openSettings(): void {
    feed({ k: "blur", t: performance.now() });
    settings.show(save);
  }

  function closeSettings(begin: boolean): void {
    settings.hide();
    const { options } = save;
    const current = engine?.config;
    const same = current !== undefined && source?.key === sourceKey() && current.mode === options.mode && (options.mode === "passage" || current.size === (options.mode === "time" ? options.time : options.words));
    if (begin || (!same && view === "write")) start(view === "end");
    else if (view === "write") { stage.focus({ preventScroll: true }); veilNow(); }
    else results.focus({ preventScroll: true });
  }

  // ── HUD and frames ────────────────────────────────────────────────────────

  function paintHud(): void {
    if (engine === null) return;
    const time = engine.config.mode === "time";
    setText(leftLabel, time ? "Seconds" : "Words left");
    setText(left, String(time ? Math.ceil(engine.leftMs / 1000) : engine.wordsLeft));
  }

  function run(): void {
    cancelAnimationFrame(frame);
    const step = (now: number) => {
      if (view !== "write" || disposed) return;
      frame = requestAnimationFrame(step);
      if (engine?.running) feed({ k: "tick", t: now });
      if (view === "write") paintHud();
    };
    frame = requestAnimationFrame(step);
  }

  window.addEventListener("keydown", onKey, { signal });
  window.addEventListener("blur", veilNow, { signal });
  window.addEventListener("focus", () => { if (view === "write" && !settings.open && document.activeElement === document.body) stage.focus({ preventScroll: true }); veilNow(); }, { signal });
  write.addEventListener("focusin", veilNow, { signal });
  write.addEventListener("focusout", () => queueMicrotask(() => { if (!disposed) veilNow(); }), { signal });
  veil.addEventListener("pointerdown", (event) => { event.preventDefault(); stage.focus({ preventScroll: true }); }, { signal });
  reduced.addEventListener("change", look, { signal });
  const resize = new ResizeObserver(() => { line.layout(); });
  resize.observe(stage);
  void document.fonts.ready.then(() => { if (!disposed) line.layout(); });

  app.dataset.view = view;
  look();
  void prepare();

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      abort.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      if (settings.open) settings.hide();
      app.remove();
    },
  };
}
