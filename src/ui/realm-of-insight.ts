/** T11a: view-owned trial input. No simulation or grading rules live here. */
import "@fontsource/cormorant-garamond/700.css";
import "@fontsource/cormorant-garamond/700-italic.css";
import type { KeyAction } from "../content/rules";
import type { TrialKey, TalismanId, SimEvent } from "../content/types";
import type { TrialSheet } from "../app/trial-build";
import type { TrialRecord } from "../app/trial-learning";
import { TALISMANS, TRIALS, GRADES } from "../content/data/talismans";
import type { SoundHooks } from "../audio/hooks";
import { dress, node, picture, type RealmAssets } from "./realm/assets";
import { liveAccuracy, readProgress, type RealmProgress } from "./realm/session";
import { createSkillCutin } from "./skill-cutin";
import { REALM_COLOURS } from "./styles/palette";
import { layoutRealm, placeBox } from "./realm/layout";
import { installRealmOverlayCss, REALM_Z } from "./styles/realm-overlay-css";
export { buildRealmAssets, loadRealmAssets, type RealmAssets } from "./realm/assets";
export const RULE_LINES = {
  scripture: "Copy the scripture. Two slips, no more.", mend: "Mend the verse. Fill every gap.",
  question: "Answer from the heart. Choose true.", truth: "Return each word to its true form.",
} as const;
export const METRIC_COLORS = REALM_COLOURS.metrics;
export function metricTone(value: number, target: number, higher = Infinity): keyof typeof METRIC_COLORS {
  if (value > higher) return "gold";
  if (value > target) return "jade";
  if (value === target) return "ivory";
  if (value >= target * .9) return "amber";
  return "cinnabar";
}
export function realmLayout(width: number, height: number) {
  const l = layoutRealm(width, height, "scripture");
  return { width: l.shell.w, height: l.shell.h, scale: l.scale };
}
export interface RealmOpen {
  readonly seat: number; readonly uid: number; readonly sheet: TrialSheet; readonly talisman: TalismanId; readonly quick: boolean;
  readonly sealMs?: number;
}
export interface RealmOptions {
  readonly assets: RealmAssets;
  now(): number;
  reduced(): boolean;
  submit(record: TrialRecord): boolean;
  /** The app's 582 event presenter already schedules the voice at +0.4 s. */
  readonly voiceFromEvents?: boolean;
  readonly sound: Pick<SoundHooks, "playTrialKey" | "playTrialError" | "playTrialTick" | "playScribeVoice">
    & Partial<Pick<SoundHooks, "playTrialBackspace" | "playTrialSubmit">>;
}
export function createRealmOfInsight(host: HTMLElement, options: RealmOptions) {
  const doc = host.ownerDocument, assets = options.assets;
  installRealmOverlayCss(doc);
  const root = node(doc, "section", "realm");
  root.className = "ic-realm"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Realm of Insight");
  Object.assign(root.style, { position: "fixed", inset: "0", zIndex: String(REALM_Z), display: "grid", placeItems: "center", pointerEvents: "auto", backdropFilter: "blur(12px)", backgroundColor: "var(--th-realm-veil)", color: "var(--th-realm-metric-ivory)" });
  root.hidden = true; host.append(root);
  const shell = node(doc, "div", "shell");
  const frame = node(doc, "div", "shell-frame"); dress(frame, assets, "shell");
  Object.assign(frame.style, { position: "absolute", inset: "0", zIndex: "2", pointerEvents: "none", boxSizing: "border-box" });
  frame.style.borderImageSlice = "47 47 47 47";
  Object.assign(shell.style, { position: "relative", boxSizing: "border-box", minHeight: "0", fontFamily: "'Cormorant Garamond', Georgia, serif", textShadow: "0 2px 4px var(--th-realm-shadow)" }); root.append(shell);
  const cutin = createSkillCutin(host, { assets, reduced: options.reduced, realmOpen: () => opened !== null });
  let opened: RealmOpen | null = null, keys: TrialKey[] = [], started = 0, submitted = false, lastSecond = 0, renderedSecond = -1;
  let progress: RealmProgress | null = null;
  let timeValue: HTMLElement | null = null, timeFill: HTMLElement | null = null;
  const font = (el: HTMLElement, size: number, floor = 28): HTMLElement => { el.dataset.font = String(size); el.dataset.floor = String(floor); return el; };
  const text = (tag: string, role: string, value: string, size: number, floor = 28) => font(node(doc, tag, role, value), size, floor);
  const titleRow = node(doc, "header", "title-row"); dress(titleRow, assets, "title-band");
  Object.assign(titleRow.style, { display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", lineHeight: "1", overflow: "hidden" });
  const bubbleRow = node(doc, "div", "scribe-row");
  const content = node(doc, "div", "content"); dress(content, assets, "field-jade");
  content.style.backgroundRepeat = "repeat"; content.style.backgroundSize = "200px 36px";
  Object.assign(content.style, { flex: "1", minHeight: "0", display: "flex", flexDirection: "column", justifyContent: "center", gap: "10px" });
  const stats = node(doc, "div", "stats"); dress(stats, assets, "stats-strip");
  stats.style.color = "var(--th-realm-ink)"; stats.style.textShadow = "none";
  stats.style.backgroundSize = "36px 240px"; stats.style.backgroundRepeat = "repeat";
  Object.assign(stats.style, { display: "grid", gridTemplateColumns: "1fr 1.2fr 1fr", alignItems: "start", gap: "10px", padding: "10px 12px", flexShrink: "0", boxSizing: "border-box" });
  shell.append(titleRow, content, stats, frame); root.append(bubbleRow);
  const fit = (): void => {
    const layout = layoutRealm(doc.defaultView?.innerWidth ?? 1920, doc.defaultView?.innerHeight ?? 1080, opened?.sheet.kind ?? "scripture");
    placeBox(shell, layout.shell);
    frame.style.borderWidth = `${layout.border}px`;
    placeBox(titleRow, layout.title, layout.shell);
    const titleScale = layout.title.h / 104;
    titleRow.style.borderWidth = `0 ${280 * titleScale}px 0 ${280 * titleScale}px`;
    placeBox(content, layout.field, layout.shell); content.style.padding = `${20 * layout.scale}px ${32 * layout.scale}px`;
    placeBox(stats, layout.strip, layout.shell); stats.style.padding = "0"; stats.style.gap = "0";
    Object.assign(bubbleRow.style, { position: "absolute", inset: "0", pointerEvents: "none", zIndex: "3" });
    const scribe = bubbleRow.querySelector<HTMLElement>('[data-role="scribe"]'); if (scribe) placeBox(scribe, layout.icon);
    const rule = bubbleRow.querySelector<HTMLElement>('[data-role="rule"]'); if (rule) { placeBox(rule, layout.bubble); rule.style.fontSize = `${Math.max(18, 28 * layout.scale)}px`; }
    Array.from(stats.children).forEach((col, i) => placeBox(col as HTMLElement, layout.columns[i]!, layout.strip));
    for (const label of stats.querySelectorAll<HTMLElement>('[data-role="metric-label"]')) {
      Object.assign(label.style, { width: `${Math.min(184 * layout.scale, layout.columns[0]!.w * (label.dataset.compact ? .42 : .86))}px`, height: `${36 * layout.scale}px`, margin: "0 auto", fontSize: `${Math.max(14, (label.dataset.compact ? 20 : 24) * layout.scale)}px`, borderWidth: `${8 * layout.scale}px`, lineHeight: "1" });
    }
    const timer = stats.querySelector<HTMLElement>('[data-role="metric-time"]');
    const clock = stats.querySelector<HTMLElement>('[data-role="timer-ring"]');
    if (timer && clock) {
      const parent = layout.columns[opened?.sheet.kind === "scripture" ? 1 : 0]!;
      placeBox(clock, layout.timerRing, parent); clock.style.transform = "none"; clock.style.margin = "0";
      const baseline = timer.querySelector<HTMLElement>('[data-role="metric-baseline"]');
      if (baseline) { placeBox(baseline, layout.timerNumber, parent); baseline.style.paddingTop = "0"; baseline.style.alignItems = "baseline"; }
      clock.querySelectorAll<HTMLElement>('[data-role="timer-mark"]').forEach((mark, i) => {
        placeBox(mark, layout.marks[i]!, layout.timerRing); mark.style.fontSize = `${layout.marks[i]!.font}px`; mark.style.transform = "none";
      });
    }
    const bar = stats.querySelector<HTMLElement>('[data-role="timer-bar"]');
    if (timer && bar) {
      const parent = layout.columns[0]!;
      placeBox(bar, layout.timerBar, parent); bar.style.margin = "0";
      bar.querySelectorAll<HTMLElement>('[data-role="timer-mark"]').forEach((mark, i) => {
        placeBox(mark, layout.marks[i]!, layout.timerBar); mark.style.lineHeight = "1";
      });
    }
    root.dataset.motion = options.reduced() ? "fade" : "open";
    const elapsed = Math.max(0, options.now() - started);
    root.style.opacity = String(Math.min(1, elapsed / 300));
    shell.style.transform = options.reduced() ? "none" : `translateY(${Math.max(0, 1 - elapsed / 400) * 12}px)`;
    for (const el of shell.querySelectorAll<HTMLElement>("[data-font]")) {
      if (el.dataset.role === "metric-label") continue;
      el.style.fontSize = `${Math.max(Number(el.dataset.floor), Number(el.dataset.font) * layout.scale)}px`;
    }
    // Authored passages vary in length. Fit content before allowing an internal scroll,
    // preserving the runtime floors even for unusually long vocabulary source sentences.
    if (content.clientHeight > 0 && content.scrollHeight > content.clientHeight) {
      const ratio = content.clientHeight / content.scrollHeight;
      for (const el of content.querySelectorAll<HTMLElement>("[data-font]")) el.style.fontSize = `${Math.max(Number(el.dataset.floor), parseFloat(el.style.fontSize) * ratio)}px`;
    }
    for (const caret of content.querySelectorAll<HTMLElement>('[data-role="caret"]')) {
      caret.style.opacity = String(options.reduced() ? 1 : .9 + .1 * Math.sin(elapsed * Math.PI * 2 / 1200));
    }
    content.style.overflowY = "auto";
    content.style.justifyContent = content.scrollHeight > content.clientHeight ? "flex-start" : "center";
    const heroSize = Math.max(28, 64 * layout.scale), sideSize = Math.max(28, 32 * layout.scale);
    for (const row of stats.querySelectorAll<HTMLElement>('[data-role="metric-baseline"]')) {
      if (row.dataset.metric === "time" && clock) continue;
      Object.assign(row.style, { position: "absolute", left: "0", width: "100%", top: `${layout.timerNumber.y - layout.columns[opened?.sheet.kind === "scripture" ? 1 : 0]!.y}px` });
      row.style.paddingTop = row.dataset.hero === "true" ? "0" : `${heroSize - sideSize}px`;
    }
  };
  const paint = (el: HTMLElement, tone: keyof typeof METRIC_COLORS, paper = false) => {
    el.dataset.tone = tone; el.style.color = paper ? `var(--th-realm-paper-ink-${tone})` : `var(--th-realm-metric-${tone})`; el.style.transition = "color 200ms linear";
  };
  function metric(label: string, role: string, value: string, target: string, unit: string, hero = false, tone: keyof typeof METRIC_COLORS = "ivory") {
    const group = node(doc, "div", `metric-${role}`); Object.assign(group.style, { position: "relative", textAlign: "center", minWidth: "0" });
    const plaque = text("div", "metric-label", label, 28); dress(plaque, assets, "label-plaque");
    Object.assign(plaque.style, { padding: "0", borderWidth: "8px", height: "36px", boxSizing: "border-box", display: "grid", placeItems: "center", whiteSpace: "nowrap", color: "var(--th-realm-metric-ivory)", textShadow: "0 1px 2px var(--th-realm-shadow)" });
    const baseline = node(doc, "div", "metric-baseline"); Object.assign(baseline.style, { display: "flex", alignItems: "baseline", justifyContent: "center", gap: "5px", whiteSpace: "nowrap", height: "68px", boxSizing: "border-box" });
    const number = text("span", "metric-value", value, hero ? 64 : 32); number.dataset.hero = String(hero); number.dataset.metric = role;
    baseline.dataset.hero = String(hero); baseline.dataset.metric = role;
    // Stable value spec shared by every kind. Targets and units align on this same baseline.
    Object.assign(number.style, { fontWeight: "700", lineHeight: "1", fontVariantNumeric: "lining-nums tabular-nums" }); paint(number, tone, true);
    if (role === "accuracy") number.dataset.role = "accuracy";
    baseline.append(number);
    if (target) {
      const targetNumber = text("span", "metric-target", ` / ${target}`, 32);
      Object.assign(targetNumber.style, { fontWeight: "700", lineHeight: "1", fontVariantNumeric: "lining-nums tabular-nums" }); baseline.append(targetNumber);
    }
    if (unit) baseline.append(text("span", "metric-unit", unit, 28));
    group.append(plaque, baseline);
    return { group, number };
  }
  function slips(p: RealmProgress, allowed: number) {
    const group = node(doc, "div", "metric-slips"); Object.assign(group.style, { textAlign: "center", position: "relative" });
    const label = text("div", "metric-label", "SLIPS", 28); dress(label, assets, "label-plaque"); Object.assign(label.style, { padding: "0", borderWidth: "8px", height: "36px", boxSizing: "border-box", display: "grid", placeItems: "center", color: "var(--th-realm-metric-ivory)", textShadow: "0 1px 2px var(--th-realm-shadow)" });
    const tokens = node(doc, "div", "slips"); Object.assign(tokens.style, { display: "flex", justifyContent: "center", height: "68px", marginTop: "18px" });
    // With zero allowed slips, one intact token represents the no-error seal.
    for (let i = 0; i < Math.max(1, allowed); i++) {
      const image = picture(doc, assets, i < p.slips ? "slip-token-broken" : "slip-token");
      Object.assign(image.style, { width: "38px", height: "56px", objectFit: "contain" }); tokens.append(image);
    }
    tokens.setAttribute("aria-label", `${p.slips} slips; ${allowed} allowed`); group.append(label, tokens);
    if (p.corrected > 0) {
      const fixed = text("div", "fixed", `fixed ${p.corrected}`, 14, 12);
      Object.assign(fixed.style, { color: "var(--th-realm-ink)", lineHeight: "1", position: "absolute", top: "38px", left: "0", right: "0" }); group.append(fixed);
    }
    return group;
  }
  function timer(sheet: TrialSheet, hero: boolean, bar = false) {
    const { group, number } = metric("TIME", "time", String(Math.ceil(sheet.limitMs / 1000)), bar ? String(Math.ceil(sheet.limitMs / 1000)) : "", "s", hero);
    timeValue = number;
    const valueRow = group.querySelector<HTMLElement>('[data-role="metric-baseline"]'); if (valueRow) valueRow.style.zIndex = "1";
    const clock = node(doc, "div", bar ? "timer-bar" : "timer-ring");
    dress(clock, assets, bar ? "timer-bar" : "timer-ring");
    Object.assign(clock.style, { position: "relative", height: bar ? "64px" : "80px", width: bar ? "100%" : "100px", margin: "0 auto" });
    if (bar) clock.dataset.heightMultiplier = "2";
    timeFill = node(doc, "div", "timer-fill"); dress(timeFill, assets, bar ? "timer-bar-fill" : "timer-ring-fill");
    Object.assign(timeFill.style, { position: "absolute", inset: "0", transition: "clip-path 200ms linear" }); clock.append(timeFill);
    const marks = bar ? [{ label: "50%", at: 50 }, { label: "20%", at: 80 }] : [
      { label: "Heaven-Sent", at: sheet.expectedMs / (GRADES["heaven-sent"].speedBps / 10000) / sheet.limitMs * 100 },
      { label: "Mastery", at: sheet.expectedMs / (GRADES.mastery.speedBps / 10000) / sheet.limitMs * 100 },
      { label: "Adept", at: sheet.expectedMs / (GRADES.adept.speedBps / 10000) / sheet.limitMs * 100 },
    ];
    for (const mark of marks) {
      const tick = node(doc, "span", "timer-mark", mark.label); tick.dataset.threshold = String(mark.at);
      Object.assign(tick.style, { position: "absolute", fontSize: "14px", whiteSpace: "nowrap", color: "var(--th-realm-ink)", textShadow: "none", fontWeight: "700" });
      if (bar) { tick.style.left = `${mark.at}%`; tick.style.top = "42px"; tick.style.borderLeft = `2px solid var(--th-realm-ink)`; }
      else {
        Object.assign(tick.style, { color: "var(--th-realm-ink)", textShadow: "none", fontFamily: "Georgia, serif", fontWeight: "700" });
      }
      clock.append(tick);
    }
    if (!bar) {
      // Place the authored ring around the seconds, keeping every numeric baseline aligned.
      group.style.position = "relative"; group.style.minHeight = "0";
      Object.assign(clock.style, { position: "absolute", width: hero ? "208px" : "150px", height: hero ? "168px" : "138px", top: "42px", left: "50%", transform: "translateX(-50%)", pointerEvents: "none" });
      const baseline = group.querySelector<HTMLElement>('[data-role="metric-baseline"]');
      if (baseline) { baseline.style.position = "relative"; baseline.style.zIndex = "1"; }
    }
    group.append(clock); return group;
  }
  function renderStats(p: RealmProgress, sheet: TrialSheet) {
    stats.replaceChildren(); timeValue = timeFill = null;
    stats.style.gridTemplateColumns = "repeat(3, minmax(0, 1fr))";
    const accuracy = () => metric("ACCURACY", "accuracy", String(Math.round(liveAccuracy(sheet, p))), "90", "%", false, metricTone(liveAccuracy(sheet, p), 90, 98)).group;
    if (sheet.kind === "scripture") stats.append(accuracy(), timer(sheet, true), slips(p, sheet.allowedSlips));
    else {
      stats.append(timer(sheet, false, sheet.kind === "question"));
      const name = sheet.kind === "mend" ? "BLANKS" : sheet.kind === "question" ? "QUESTION" : "WORD";
      const count = sheet.kind === "mend" ? p.correct : Math.min(sheet.items.length, p.item + 1);
      stats.append(metric(name, "progress", String(count), String(sheet.items.length), "", true, p.complete ? "jade" : "ivory").group);
      const right = node(doc, "div", "right-metrics");
      Object.assign(right.style, { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" });
      right.append(sheet.kind === "question" ? metric("CORRECT", "correct", String(p.correct), String(sheet.items.length), "").group : accuracy(), slips(p, sheet.allowedSlips));
      for (const label of right.querySelectorAll<HTMLElement>('[data-role="metric-label"]')) label.dataset.compact = "true";
      stats.append(right);
    }
  }
  function nextLetter(letter: string, concealed = false): HTMLElement {
    const next = node(doc, "span", "next-letter");
    Object.assign(next.style, { position: "relative", display: "inline-block", minWidth: letter.trim() ? "0" : "1ch" });
    const glyph = node(doc, "span", "next-glyph", letter || "\u00a0");
    if (concealed) glyph.style.visibility = "hidden";
    const caret = picture(doc, assets, "caret-jade", "caret");
    Object.assign(caret.style, { position: "absolute", width: "100%", height: "12px", minHeight: "10px", left: "0", bottom: "-12px", objectFit: "fill", pointerEvents: "none", filter: "drop-shadow(0 0 3px var(--th-realm-metric-jade))" });
    next.append(glyph, caret); return next;
  }
  function answerSlots(answer: string, current: string) {
    const row = node(doc, "div", "answer-slots"); Object.assign(row.style, { display: "flex", gap: "5px", justifyContent: "center", flexWrap: "wrap" });
    for (let i = 0; i < Math.max(answer.length, current.length); i++) {
      const slot = text("span", "answer-slot", current[i] ?? "", 40);
      dress(slot, assets, current[i] ? "answer-slot-filled" : "answer-slot");
      Object.assign(slot.style, { width: "52px", height: "54px", display: "grid", placeItems: "center" });
      if (i === current.length) slot.append(nextLetter(answer[i] ?? " ", true));
      if (current[i] && current[i] !== answer[i]) paint(slot, "cinnabar"); row.append(slot);
    }
    return row;
  }
  function renderContent(p: RealmProgress, sheet: TrialSheet) {
    content.replaceChildren(); content.dataset.kind = sheet.kind;
    if (sheet.kind === "scripture") {
      const words = sheet.items.map(i => i.prompt).join(" ").split(" ");
      const passage = node(doc, "div", "passage");
      Object.assign(passage.style, { lineHeight: "1.2", textAlign: "center", overflowWrap: "anywhere" });
      // Long authored sentences fit inside the content width; 28 px is the hard runtime floor.
      const size = 72;
      for (let i = 0; i < words.length; i++) {
        const word = text("span", "scripture-word", "", size); word.style.display = "inline-block"; word.style.marginRight = ".25em";
        if (i < p.item) { const typed = text("span", "typed", words[i]!, size); paint(typed, p.answers[i]?.correct ? "gold" : "cinnabar"); word.append(typed); }
        else if (i === p.item) {
          const typed = text("span", "typed", words[i]!.slice(0, p.current.length), size); paint(typed, "gold");
          const next = nextLetter(words[i]![p.current.length] ?? " ");
          const untyped = text("span", "untyped", "", size); paint(untyped, "ivory"); untyped.append(next, text("span", "remaining", words[i]!.slice(p.current.length + 1), size));
          word.append(typed, untyped);
        } else { const untyped = text("span", "untyped", words[i]!, size); paint(untyped, "ivory"); word.append(untyped); }
        passage.append(word);
      }
      const done = text("div", "words-done", `${p.item} / ${words.length} words`, 28); done.style.textAlign = "center";
      done.style.marginTop = "24px"; content.append(passage, done); return;
    }
    if (sheet.kind === "mend") {
      const list = node(doc, "div", "blanks"); Object.assign(list.style, { display: "grid", gap: "6px" });
      for (let i = 0; i < sheet.items.length; i++) {
        const item = sheet.items[i]!, row = node(doc, "div", "blank-row");
        Object.assign(row.style, { display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" });
        const prompt = item.prompt.replace(/^Complete the sentence:\s*/, "").replace(/\s*\([^)]*\.\.\.\)$/, "");
        const [before, ...after] = prompt.split("____"); row.append(text("span", "verse", before ?? "", 34));
        const answer = p.answers[i], blank = text("span", "blank", answer?.text ?? (i === p.item ? p.current || String(i + 1) : String(i + 1)), 34);
        blank.dataset.index = String(i + 1); blank.dataset.filled = String(!!answer?.correct);
        dress(blank, assets, answer ? "blank-chip" : "blank-slot");
        Object.assign(blank.style, { display: "inline-grid", minWidth: "100px", minHeight: "42px", padding: "4px 18px", placeItems: "center" });
        if (answer) paint(blank, answer.correct ? "gold" : "cinnabar");
        else if (i === p.item) {
          blank.textContent = p.current;
          blank.append(nextLetter(item.answer[p.current.length] ?? " ", true));
        }
        row.append(blank, text("span", "verse", after.join("____"), 34));
        const meaning = text("span", "meaning", item.hintVi ?? "", 30, 12); meaning.style.opacity = ".85"; row.append(meaning); list.append(row);
      }
      content.append(list); return;
    }
    const item = sheet.items[Math.min(p.item, sheet.items.length - 1)]; if (!item) return;
    const meaning = text("div", "meaning", item.hintVi ?? "", 30, 12); meaning.style.textAlign = "center";
    if (sheet.kind === "question" && item.choices) {
      content.append(meaning);
      const choices = node(doc, "div", "choices"); Object.assign(choices.style, { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", width: "100%" });
      for (const choice of item.choices) {
        const selected = p.current.length > 0 && choice.toLowerCase().startsWith(p.current.toLowerCase());
        const plate = text("div", "choice", choice, 40); plate.dataset.selected = String(selected);
        if (choice.toLowerCase().startsWith(p.current.toLowerCase())) {
          plate.textContent = "";
          plate.append(node(doc, "span", "typed", choice.slice(0, p.current.length)), nextLetter(choice[p.current.length] ?? " "), node(doc, "span", "remaining", choice.slice(p.current.length + 1)));
        }
        dress(plate, assets, selected ? "choice-plate-selected" : "choice-plate");
        Object.assign(plate.style, { textAlign: "center", padding: "18px 10px", opacity: selected || p.current.length === 0 ? "1" : ".6", color: selected ? "var(--th-realm-metric-gold)" : "var(--th-realm-metric-ivory)" }); choices.append(plate);
      }
      content.append(choices);
      if (!item.choices.some(choice => choice.toLowerCase().startsWith(p.current.toLowerCase()))) {
        const input = text("div", "question-input", p.current, 40);
        Object.assign(input.style, { textAlign: "center", color: "var(--th-realm-metric-cinnabar)" });
        input.append(nextLetter(" ", true)); content.append(input);
      }
    } else {
      if (sheet.kind === "truth") {
        const letters = node(doc, "div", "letters"); Object.assign(letters.style, { display: "flex", gap: "6px", justifyContent: "center", flexWrap: "wrap" });
        const scramble = item.prompt.startsWith("Restore the word: ") ? item.prompt.slice(18) : "";
        for (const c of scramble) {
          const tile = text("span", "letter", c, 44); dress(tile, assets, "letter-tile");
          Object.assign(tile.style, { display: "grid", placeItems: "center", width: "56px", height: "56px" }); letters.append(tile);
        }
        content.append(letters);
      }
      content.append(meaning, answerSlots(item.answer, p.current));
    }
  }
  function updateTimer(elapsed: number) {
    if (!opened || !timeValue) return;
    const sheet = opened.sheet, remaining = Math.max(0, sheet.limitMs - elapsed), ratio = remaining / sheet.limitMs;
    timeValue.textContent = String(Math.ceil(remaining / 1000));
    paint(timeValue, remaining === 0 ? "cinnabar" : ratio <= .2 ? "amber" : "ivory", true);
    if (timeFill) timeFill.style.clipPath = sheet.kind === "question" ? `inset(0 ${(1 - ratio) * 100}% 0 0)` : `polygon(50% 50%, 50% 0%, ${ringPoints(ratio)})`;
  }
  function render() {
    if (!opened) return;
    progress = readProgress(opened.sheet, keys);
    renderContent(progress, opened.sheet); renderStats(progress, opened.sheet); updateTimer(options.now() - started); fit();
  }
  function submit(quit = false) {
    if (!opened || submitted) return;
    submitted = options.submit({ seat: opened.seat, uid: opened.uid, sheet: opened.sheet, bot: false, keys: keys.slice(), elapsedMs: Math.min(opened.sheet.limitMs, Math.max(0, Math.floor(options.now() - started))), ...(quit ? { quit: true } : {}) });
    if (submitted) root.dataset.submitted = "true";
  }
  const api = {
    get isOpen() { return opened !== null; },
    get typedIndex() { return opened ? readProgress(opened.sheet, keys).item : 0; },
    open(request: RealmOpen): void {
      if (opened?.uid === request.uid) return;
      cutin.reset(); opened = request; keys = []; started = options.now(); submitted = false; renderedSecond = -1; lastSecond = 0;
      root.hidden = false; root.dataset.submitted = "false"; if (doc.body) doc.body.dataset.realm = "open";
      titleRow.replaceChildren(text("div", "skill-title", TALISMANS[request.talisman].name, 50), text("div", "trial-title", TRIALS[request.sheet.kind].name, 38)); titleRow.style.textAlign = "center";
      const skillTitle = titleRow.querySelector<HTMLElement>('[data-role="skill-title"]')!;
      Object.assign(skillTitle.style, { color: "var(--th-realm-ink)", fontWeight: "700", fontFamily: "'Cormorant Garamond', Georgia, serif", textShadow: "none" });
      const trialTitle = titleRow.querySelector<HTMLElement>('[data-role="trial-title"]')!;
      Object.assign(trialTitle.style, { color: "var(--th-realm-ink)", fontStyle: "italic", fontWeight: "700", textShadow: "none" });
      bubbleRow.replaceChildren(); Object.assign(bubbleRow.style, { display: "flex", alignItems: "center", justifyContent: "center", gap: "8px", flexShrink: "0" });
      const scribe = picture(doc, assets, "scribe-medallion", "scribe"); Object.assign(scribe.style, { width: "60px", height: "60px", borderRadius: "50%" });
      const rule = text("div", "rule", RULE_LINES[request.sheet.kind], 28, 18); dress(rule, assets, "speech-bubble");
      Object.assign(rule.style, { borderWidth: "10px", padding: "6px 8px", whiteSpace: "nowrap", textAlign: "center", color: "var(--th-realm-ink)", fontStyle: "italic", fontWeight: "700", textShadow: "none", display: "grid", placeItems: "center", lineHeight: "1" });
      bubbleRow.append(scribe, rule); if (!options.voiceFromEvents) options.sound.playScribeVoice(); render();
    },
    handleKey(event: KeyboardEvent): boolean {
      if (!opened) return false;
      if (submitted || event.isComposing || event.altKey || (event.repeat && event.key !== "Backspace")) return true;
      const key = event.key;
      if (key !== "Escape" && key !== "Backspace" && key !== "Enter" && !(key.length === 1 && /^[\x20-\x7e]$/.test(key))) return true;
      const elapsed = Math.max(0, Math.floor(options.now() - started));
      if (elapsed >= opened.sheet.limitMs) { submit(); return true; }
      if (key === "Escape") { keys.push({ key, atMs: elapsed }); submit(true); return true; }
      const before = progress ?? readProgress(opened.sheet, keys);
      keys.push({ key, atMs: elapsed });
      const after = readProgress(opened.sheet, keys);
      const sheet = opened.sheet, row = sheet.items[before.item];
      let wrong = after.slips > before.slips;
      if (key.length === 1 && key !== " ") {
        const expected = sheet.kind === "scripture" ? sheet.items.map(i => i.answer).join(" ").split(" ")[before.item] : row?.answer;
        wrong ||= row?.choices && sheet.kind !== "scripture" ? !row.choices.some(c => c.toLowerCase().startsWith((before.current + key).toLowerCase())) : key !== (sheet.kind === "scripture" ? expected : expected?.toLowerCase())?.[before.current.length];
      }
      if (key !== "Backspace") { if (wrong) options.sound.playTrialError(); else options.sound.playTrialKey(); }
      else if (after.current !== before.current) options.sound.playTrialBackspace?.();
      if (after.item > before.item) options.sound.playTrialSubmit?.();
      render();
      if (after.complete || (after.item > before.item && after.slips > sheet.allowedSlips)) submit();
      return true;
    },
    handleLetter(letter: string): boolean { return api.handleKey({ key: letter } as KeyboardEvent); },
    handleAction(action: KeyAction): boolean {
      const key = action === "escape" ? "Escape" : action === "enter" ? "Enter" : action === "backspace" ? "Backspace" : "";
      if (key) api.handleKey({ key } as KeyboardEvent); return opened !== null;
    },
    close(event: Extract<SimEvent, { type: "realm-close" }>, sealMs?: number): void {
      if (!opened || opened.uid !== event.uid) return;
      const request = opened; opened = null; root.hidden = true;
      cutin.show({ talisman: request.talisman, quick: request.quick, grade: event.grade, sealMs: sealMs ?? request.sealMs }, options.now());
    },
    frame(): void {
      const now = options.now(); cutin.frame(now);
      if (!opened) return;
      const elapsed = Math.max(0, now - started), second = Math.floor(elapsed / 1000);
      if (second > lastSecond && !submitted && elapsed < opened.sheet.limitMs) options.sound.playTrialTick();
      lastSecond = second;
      if (second !== renderedSecond) { updateTimer(elapsed); renderedSecond = second; }
      fit();
      if (elapsed >= opened.sheet.limitMs) submit();
    },
    reset(): void { opened = null; keys = []; root.hidden = true; cutin.reset(); if (doc.body) delete doc.body.dataset.realm; },
    dispose(): void { opened = null; root.remove(); cutin.dispose(); if (doc.body) delete doc.body.dataset.realm; },
  };
  return api;
}
/** Clockwise clipping of the authored fill, never a generated replacement ring. */
function ringPoints(ratio: number): string {
  const points: string[] = [];
  const steps = Math.max(1, Math.ceil(ratio * 64));
  for (let i = 0; i <= steps; i++) {
    const angle = (i / steps * ratio) * Math.PI * 2 - Math.PI / 2;
    points.push(`${50 + Math.cos(angle) * 72}% ${50 + Math.sin(angle) * 72}%`);
  }
  return points.join(", ");
}
export type RealmOfInsight = ReturnType<typeof createRealmOfInsight>;
