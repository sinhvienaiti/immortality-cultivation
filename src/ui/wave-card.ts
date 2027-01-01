import { paperCorners } from "./paper-ink";
import { FEEL, enabled } from "../sim/feel";
/**
 * Wave card (canon §4.1, §13.3; M0A_PLAN §6.6): what the next wave brings,
 * gate by gate. The portraits stay inside the card, and the key and the
 * button share the app's Enter action. The placement pass avoids lanes,
 * occupied HUD zones and the typing bar. The summary is pure.
 * Owner: Lane 6.
 */
import type { FrameInfo, Presenter, Projector } from "../app/contracts";
import { BEASTS, GENERALS } from "../content/data/beasts";
import { BOSSES } from "../content/data/boss";
import { PRESETS, SIM, matchMode } from "../content/rules";
import { uToM } from "../sim/fixed";
import { survivalWaveGroups } from "../sim/survival-waves";
import type { BeastDef, GateId, Gait, Phase, SimEvent, SpeciesId, StageDef, World } from "../content/types";
import { speciesName } from "./hud";
import { CROWD_LOOKS } from "../view/crowd";
import { chooseSpot, keepoutRects, overlapArea, publishZones, quyetTop, screenZones, type Rect } from "./screen-zones";
import { keyFor } from "./menu";
import { el, uiButton, keyCap, setShown, setText, type CardMark } from "./skin";
import { CRESTS } from "./ornaments/table";

// ── Pure summary ────────────────────────────────────────────────────────────

export interface FoeTally {
  readonly species: SpeciesId;
  readonly name: string;
  readonly gait: Gait;
  readonly colour: string;
  count: number;
  elite: boolean;
  readonly marks: readonly CardMark[];
}

export interface GateTally {
  readonly gate: GateId;
  readonly label: string;
  readonly foes: FoeTally[];
  count: number;
}

export interface WaveSummary {
  /** Wave number (1-based); 0 is the Boss's card. */
  readonly n: number;
  readonly waves: number;
  readonly gates: readonly GateTally[];
  readonly total: number;
  /** Every mark of the wave once, in the order wing, hammer, crown, horn. */
  readonly marks: readonly CardMark[];
  readonly durationMs: number;
  readonly peaks: readonly { readonly atMs: number; readonly lenMs: number }[];
  /** Group start times, ms from the wave start. */
  readonly beats: readonly number[];
}

export const GATE_LABELS: Readonly<Record<GateId, string>> = { A: "Gate A", B: "Gate B", sky: "Sky route" };
const MARK_ORDER: readonly CardMark[] = ["wing", "hammer", "crown", "horn"];
export const MARK_TITLES: Readonly<Record<CardMark, string>> = { wing: "Flying", hammer: "Node capture", crown: "General", horn: "Boss" };

function defOf(species: SpeciesId): BeastDef | undefined {
  return ({ ...BEASTS, ...GENERALS, ...BOSSES } as Partial<Record<SpeciesId, BeastDef>>)[species];
}

/** A family's marks on the card (canon §13.3, M0A_PLAN §6.6). */
export function marksOf(def: Pick<BeastDef, "flying" | "capturesNodes" | "tier">): CardMark[] {
  const out: CardMark[] = [];
  if (def.flying) out.push("wing");
  if (def.capturesNodes) out.push("hammer");
  if (def.tier === "general") out.push("crown");
  if (def.tier === "boss") out.push("horn");
  return out;
}

function tallyOf(species: SpeciesId): FoeTally {
  const def = defOf(species);
  return {
    species,
    name: speciesName(species),
    gait: def?.placeholder.gait ?? "quadruped",
    // The colour the crowd draws the family in (one colour per family, canon D27).
    colour: CROWD_LOOKS[species]?.colour ?? def?.placeholder.colour ?? "#cccccc",
    count: 0,
    elite: false,
    marks: def ? marksOf(def) : [],
  };
}

function finish(n: number, waves: number, gates: GateTally[], durationMs: number, peaks: WaveSummary["peaks"], beats: number[]): WaveSummary {
  const used = gates.filter((gate) => gate.count > 0);
  for (const gate of used) gate.foes.sort((a, b) => b.marks.length - a.marks.length || b.count - a.count);
  const marks = MARK_ORDER.filter((mark) => used.some((gate) => gate.foes.some((foe) => foe.marks.includes(mark))));
  return { n, waves, gates: used, total: used.reduce((sum, gate) => sum + gate.count, 0), marks, durationMs, peaks, beats };
}

/** A match uses the groups selected by scheduleWave. Stage-only previews use the authored plan. */
export function summarizeWave(source: StageDef | World, n: number): WaveSummary | null {
  const stage = "stage" in source ? source.stage : source;
  const wave = stage.waves[n - 1];
  if (!wave) return null;
  const groups = "stage" in source && matchMode(source.header) === "survival" ? survivalWaveGroups(source, n) : wave.groups;
  const gates: GateTally[] = (["A", "B", "sky"] as const).map((gate) => ({ gate, label: GATE_LABELS[gate], foes: [], count: 0 }));
  for (const group of groups) {
    const gate = gates.find((item) => item.gate === group.gate)!;
    let tally = gate.foes.find((item) => item.species === group.species);
    if (!tally) {
      tally = tallyOf(group.species);
      gate.foes.push(tally);
    }
    tally.count += group.count;
    tally.elite ||= group.elite !== undefined;
    gate.count += group.count;
  }
  const beats = [...new Set(groups.map((group) => group.atMs))].sort((a, b) => a - b);
  return finish(n, stage.waves.length, gates, wave.durationMs, wave.peaks, beats);
}

/** The beast that leads a wave: its general, else its heaviest species. */
export function leadSpecies(summary: Pick<WaveSummary, "gates">): SpeciesId | "" {
  const rank = (species: SpeciesId): number => (defOf(species)?.tier === "general" ? 1e6 : 0) + (defOf(species)?.w100 ?? 0);
  return summary.gates.flatMap((gate) => gate.foes).reduce<SpeciesId | "">((lead, foe) => (lead && rank(lead) >= rank(foe.species) ? lead : foe.species), "");
}

/** The Boss's card (canon §10.5: it walks in from gate A after the lull); null on a stage without one. */
export function summarizeBoss(stage: StageDef): WaveSummary | null {
  if (stage.boss === null) return null;
  const gate: GateTally = { gate: "A", label: GATE_LABELS.A, foes: [tallyOf(stage.boss)], count: 1 };
  gate.foes[0]!.count = 1;
  return finish(0, stage.waves.length, [gate], 0, [], []);
}

/** The wave the card shows in `phase` (1-based), 0 for the Vương's card, −1 for none. */
export function cardWave(phase: Phase, waveIndex: number, total: number): number {
  switch (phase) {
    case "prep":
      return 1;
    case "break":
      return waveIndex + 1 <= total ? waveIndex + 1 : -1;
    case "lull":
      return 0;
    default:
      return -1;
  }
}

/** The peak strip in 0–1 of the wave's length: peak blocks and group ticks. */
export function peakStrip(summary: Pick<WaveSummary, "durationMs" | "peaks" | "beats">): { readonly peaks: readonly { readonly from: number; readonly to: number }[]; readonly beats: readonly number[] } {
  const length = Math.max(1, summary.durationMs);
  const clamp = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
  return {
    peaks: summary.peaks.map((peak) => ({ from: clamp(peak.atMs / length), to: clamp((peak.atMs + peak.lenMs) / length) })),
    beats: summary.beats.map((at) => clamp(at / length)),
  };
}

/** The footer line: when the wave starts and what Enter does (canon §4.1, §5.1). */
export function footerText(world: Pick<World, "phase" | "phaseEndsAt" | "tick" | "preset">, keymap: Readonly<Record<string, string>> = {}): { readonly when: string; readonly enter: string } {
  const left = world.phaseEndsAt >= 0 ? Math.max(0, Math.ceil((world.phaseEndsAt - world.tick) / SIM.tickHz)) : -1;
  const waits = PRESETS[world.preset]?.breakMs === "enter";
  switch (world.phase) {
    case "prep":
      return { when: left >= 0 ? "Starts in " + left + " s" : "", enter: keyCap(keyFor("enter", keymap)) + ": start now" };
    case "warning":
      return { when: left >= 0 ? "Beasts in " + left + " s" : "", enter: "" };
    case "break":
      return { when: left >= 0 ? (waits ? "Auto-continue in " + left + " s" : "Next wave in " + left + " s") : "", enter: keyCap(keyFor("enter", keymap)) + (waits ? ": continue" : ": start now") };
    case "lull":
      return { when: left >= 0 ? "Boss in " + left + " s" : "", enter: "" };
    default:
      return { when: "", enter: "" };
  }
}

// ── The card ────────────────────────────────────────────────────────────────

export interface WaveCardPresenter extends Presenter {
  preview(summary: WaveSummary | null, foot?: ReturnType<typeof footerText>): void;
  /** The summary shown (null: hidden). */
  readonly summary: WaveSummary | null;
}

export interface WaveCardOptions {
  readonly enter?: () => void;
  readonly blocked?: () => boolean;
  readonly camp?: (reward: "qi" | "gold") => void;
  readonly keymap?: () => Readonly<Record<string, string>>;
  /** The stage (field zones); default the world's. */
  readonly stage?: StageDef;
  /** The renderer's Projector: the card keeps off corridors and slots. Without it, it stays top right. */
  readonly project?: Projector;
}

/** Shop exclusion is a hard constraint, even when every field candidate has a cost. */
export function waveCardSpots(width: number, bottom: number, w: number, h: number, shops: readonly Rect[], top = 68): Rect[] {
  const right = Math.min(width - 8, ...shops.map(shop => shop.x - 8));
  const spots = [
    { x: 8, y: top, w, h },
    { x: 8, y: Math.max(top, bottom - 8 - h), w, h },
    { x: right - w, y: Math.max(top, bottom - 8 - h), w, h },
    { x: right - w, y: top, w, h },
  ];
  return spots.filter(rect => rect.x >= 0 && shops.every(shop => overlapArea(rect, shop) === 0));
}

const WAVE_ICON_DIR = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/wave-card/";

const ORNAMENT_DIR = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/ornaments/";
const SHORT_NAMES: Partial<Record<SpeciesId, string>> = {
  "thach-thu": "Swarm", "phong-lang": "Wolf", "hoa-nha": "Crow", "nham-vien": "Ape",
  "thiet-giap-tru": "Boar", "lang-dau-dan": "Alpha",
};

function outsideCentre(spots: Rect[], width: number, height: number): Rect[] {
  const centre = { x: width / 4, y: height / 4, w: width / 2, h: height / 2 };
  return spots.filter(rect => !overlapArea(rect, centre));
}

export function dropCentreSpots(spots: Rect[], width: number, height: number): Rect[] {
  const clear = outsideCentre(spots, width, height);
  return clear.length ? clear : spots;
}

export function waveFit(all: Rect[], width: number, height: number, level: number, textScale: number) {
  const clear = outsideCentre(all, width, height);
  const ceiling = textScale > 100 ? 5 : 4;
  return { clear, increase: !clear.length && level < ceiling };
}

/** Reserve the last cell for disclosure only when the entire tally cannot fit. */
export function overflowChips(gate: GateTally, rows: number, cols: number) {
  const capacity = Math.max(1, rows) * cols;
  const priority = (foe: FoeTally) => Number(foe.elite || foe.marks.length > 0);
  const ordered = [...gate.foes].sort((a, b) => priority(b) - priority(a) || b.count - a.count);
  const limit = ordered.length > capacity ? capacity - 1 : ordered.length;
  const hidden = ordered.slice(limit);
  return {
    visible: ordered.slice(0, limit),
    more: hidden.length,
    title: hidden.map(f => f.name + " × " + f.count).join(", "),
  };
}

export function createWaveCard(host: HTMLElement, options: WaveCardOptions = {}): WaveCardPresenter {
  const doc = host.ownerDocument;
  const card = el(doc, "section", "ic-panel ic-wave");
  card.dataset.ui = "wave-card";
  card.dataset.keepout = "";
  card.dataset.themeArt = "panel";
  card.hidden = true;
  paperCorners(card, true);
  const title = el(doc, "div", "ic-wave__title");
  const gates = el(doc, "div", "ic-wave__gates");
  const legend = el(doc, "div", "ic-wave__legend");
  const foot = el(doc, "div", "ic-wave__foot");
  // Keep the reward buttons stable while the countdown changes.
  const makeCamp = () => {
    const row = el(doc, "div", "ic-wave__legend ic-camp");
    const gold = uiButton(doc, "ic-camp-gold", () => options.camp?.("gold"));
    const qi = uiButton(doc, "ic-camp-qi", () => options.camp?.("qi"));
    gold.textContent = "+12 Gold";
    const prompt = el(doc, "span", "", "Pick one");
    row.append(prompt, gold, qi);
    return { row, prompt, qi };
  };
  let camp: ReturnType<typeof makeCamp> | undefined;
  const when = el(doc, "span", "ic-wave__when");
  when.setAttribute("aria-live", "off");
  const enter = uiButton(doc, "ic-wave__enter cg-control cg-primary", () => {
    if (!card.hidden && !enter.hidden) options.enter?.();
  });
  enter.dataset.tier = "primary";
  enter.hidden = true;
  const key = el(doc, "kbd", "ic-key-hint");
  const action = el(doc, "span");
  enter.append(action, key);
  foot.append(when, enter);
  host.append(card);

  let summary: WaveSummary | null = null;
  let pinned = false;
  let previewFoot: ReturnType<typeof footerText> | undefined;
  let shownMatch: World["waves"] | undefined;
  let shownWave = -1, spot = -1, frames = 0;
  let layout = "", compact = 0, columns = 5;
  let rows: number[] = [];
  function badge(id: string, size: number): HTMLImageElement {
    const img = el(doc, "img");
    const url = (px: number) => WAVE_ICON_DIR + px + "/" + id + ".webp";
    img.setAttribute("src", url(64));
    img.setAttribute("srcset", url(64) + " 1x, " + url(128) + " 2x");
    img.setAttribute("alt", "");
    img.setAttribute("width", String(size));
    img.setAttribute("height", String(size));
    return img;
  }

  function portrait(file: string) {
    const img = el(doc, "img");
    img.setAttribute("src", ORNAMENT_DIR + file + ".webp");
    img.setAttribute("alt", "");
    return img;
  }

  function chip(foe: FoeTally) {
    const item = el(doc, "div", "ic-wave__foe");
    item.setAttribute("aria-label", [foe.name, ...(foe.elite ? ["elite"] : []), ...foe.marks.map(m => MARK_TITLES[m]), foe.count].join(", "));
    item.classList.toggle("ic-wave__leader", foe.marks.includes("crown"));
    item.classList.toggle("ic-wave__elite", foe.elite);
    const frame = el(doc, "span", "ic-wave__frame");
    const crest = CRESTS[foe.species];
    frame.append(crest ? portrait(crest.file) : badge("gait-" + foe.gait, 48));
    if (foe.marks.length) {
      const marks = el(doc, "span", "ic-wave__signs");
      for (const mark of foe.marks) marks.append(badge("mark-" + mark, 20));
      frame.append(marks);
    }
    item.append(frame, el(doc, "span", "ic-wave__name", SHORT_NAMES[foe.species] ?? foe.name),
      el(doc, "span", "ic-wave__count", "×" + foe.count));
    return item;
  }

  function drawGates(next: WaveSummary) {
    gates.replaceChildren(...next.gates.map((gate, i) => {
      const block = el(doc, "div", "ic-wave__gate");
      const grid = el(doc, "div", "ic-wave__chips");
      const fold = compact === 5 ? overflowChips(gate, rows[i]!, columns) : null;
      for (const foe of fold?.visible ?? gate.foes) grid.append(chip(foe));
      if (fold?.more) {
        const more = el(doc, "span", "ic-wave__more", "+" + fold.more + " more");
        // Only sighted access to the names and counts hidden by this fold.
        more.title = fold.title;
        more.setAttribute("aria-label", fold.title);
        grid.append(more);
      }
      if (next.gates.length > 1) {
        const label = el(doc, "span", "ic-wave__gate-name");
        label.append(el(doc, "span", "", gate.label), el(doc, "span", "", String(gate.count)));
        block.append(label);
      }
      block.append(grid);
      return block;
    }));
  }

  function draw(next: WaveSummary) {
    layout = "";
    spot = -1;
    const boss = next.n === 0 ? next.gates[0]!.foes[0]! : null;
    card.dataset.kind = boss ? "boss" : "wave";
    card.dataset.boss = boss?.species ?? "";
    card.dataset.lead = leadSpecies(next);
    delete card.dataset.last;
    if (next.n === next.waves) card.dataset.last = "";
    const bossName = boss?.species === "taotie" ? "Taotie" : boss?.name;
    card.setAttribute("aria-label", boss ? "Boss wave: " + bossName : "Wave " + next.n + " of " + next.waves + ". Beasts: " + next.total);
    card.replaceChildren(title, gates);
    if (boss) {
      title.replaceChildren(el(doc, "span", "ic-wave__label", "Boss wave"));
      const body = el(doc, "div", "ic-wave__boss");
      if (boss.species === "thiet-boi-lang-vuong") body.append(portrait("boss-wolf"));
      body.append(el(doc, "strong", "ic-wave__boss-name", bossName));
      gates.replaceChildren(body);
    } else {
      title.replaceChildren(el(doc, "span", "ic-wave__label", "Wave"),
        el(doc, "span", "ic-wave__num", String(next.n)), el(doc, "span", "ic-wave__of", "/ " + next.waves));
      legend.replaceChildren(...next.marks.map(mark => {
        const item = el(doc, "span");
        item.append(badge("mark-" + mark, 20), el(doc, "span", "", MARK_TITLES[mark]));
        return item;
      }));
      if (next.gates.some(g => g.foes.some(f => f.elite))) {
        const item = el(doc, "span", "ic-wave__elite");
        item.append(el(doc, "span", "ic-wave__frame"), el(doc, "span", "", "Elite"));
        legend.append(item);
      }
      if (legend.children.length) card.append(legend);
    }
    card.append(foot);
  }

  // All gates share one grid. Probe intrinsic text sizes only on a layout change.
  function reflow(next: WaveSummary, level: number) {
    compact = level;
    spot = -1;
    card.dataset.compact = String(level);
    if (!next.n) return;
    if (level === 5) rows = next.gates.map(g => Math.ceil(g.foes.length / columns));
    drawGates(next);
    if (level === 5) return; // Disclosure uses the capacity measured at level four.
    columns = Math.min(5, Math.max(1, ...next.gates.map(g => g.foes.length)));
    card.style.setProperty("--wave-cols", String(columns));
    while (columns > 1 && gates.scrollWidth > gates.clientWidth) {
      card.style.setProperty("--wave-cols", String(--columns));
    }
  }

  const place = (world: World, info: FrameInfo): void => {
    const view = doc.defaultView;
    const width = view?.innerWidth ?? 1280;
    const height = view?.innerHeight ?? 720;
    const textScale = 100 * (parseFloat(doc.documentElement.style.getPropertyValue("--ic-text-scale")) || 1);
    const ownedCount = world.cardOffer ? 0 : new Set(world.cards?.owned ?? []).size;
    const fixed = screenZones(width, height, textScale, ownedCount);
    const zone = (id: string) => fixed.find((item) => item.id === id)!;
    const cardZone = zone("card");
    const quyet = zone("quyet");
    const drawer = zone("shop");
    const shops: Rect[] = [{ x: drawer.x, y: drawer.y, w: drawer.width, h: drawer.height }];
    for (const node of doc.querySelectorAll<HTMLElement>(".ic-shop")) {
      if (node.closest("[hidden]")) continue;
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) shops.push({ x: rect.left, y: rect.top, w: rect.width, h: rect.height });
    }
    const bottom = quyetTop(doc, quyet.y);
    const room = Math.max(0, bottom - cardZone.y - 8);
    const signature = [width, height, textScale, shops.length, room].join("/");
    if (signature !== layout) {
      layout = signature;
      card.style.top = cardZone.y + "px";
      card.style.setProperty("--wave-room", room + "px");
      reflow(summary!, 0);
    }
    const rect = card.getBoundingClientRect();
    const w = rect.width || cardZone.width;
    const h = rect.height || cardZone.height;
    const keepouts = keepoutRects(host, card);
    const all = waveCardSpots(width, bottom, w, h, shops, Math.min(cardZone.y, bottom - h - 8))
      .filter(candidate => candidate.y >= 0 && keepouts.every(other => overlapArea(candidate, other) === 0));
    const { clear, increase } = waveFit(all, width, height, compact, textScale);
    card.dataset.valid = String(all.length);
    card.dataset.clear = String(clear.length);
    const crowded = gates.scrollHeight > gates.clientHeight;
    if (increase || (crowded && compact < (textScale > 100 ? 5 : 4))) {
      reflow(summary!, compact + 1);
      return;
    }
    if ((!clear.length || crowded) && compact === 5 && Math.max(...rows) > 1) {
      const index = rows.indexOf(Math.max(...rows));
      rows[index] = rows[index]! - 1;
      drawGates(summary!);
      spot = -1;
      return;
    }
    const spots = clear.length ? clear : dropCentreSpots(all, width, height);
    if (!spots.length) return;
    let choice = 0;
    if (options.project) {
      const zones = publishZones(host, options.stage ?? world.stage, options.project, { survival: matchMode(world.header ?? {}) === "survival", hero: { x: uToM(info.local.x), z: uToM(info.local.z) } });
      choice = chooseSpot(spots, zones, keepouts, { w: width, h: bottom }, spot);
    }
    spot = choice;
    const chosen = spots[choice]!;
    card.style.left = Math.floor(chosen.x) + "px";
    card.style.top = chosen.y + "px";
  };

  return {
    preview(next, foot) {
      pinned = next !== null;
      previewFoot = pinned ? foot : undefined;
      shownWave = -1;
      summary = next;
      if (next) draw(next);
      setShown(card, pinned);
      spot = -1;
    },
    get summary() {
      return summary;
    },
    onEvents(_events: readonly SimEvent[], _world: World): void {
      // Drawn from the world's phase each frame.
    },
    frame(world: World, info: FrameInfo): void {
      if (!pinned) {
        const n = cardWave(world.phase, world.waves.index, world.stage.waves.length);
        if (n !== shownWave || world.waves !== shownMatch) {
          shownWave = n;
          shownMatch = world.waves;
          summary = n < 0 ? null : n === 0 ? summarizeBoss(world.stage) : summarizeWave(world, n);
          if (summary) draw(summary);
          setShown(card, summary !== null);
        }
      }
      if (!summary) return;
      const offer = !pinned && world.phase === "break" && !world.cardOffer && enabled(world, FEEL.camp)
        && world.feel!.picked !== world.waves.index;
      if (offer) {
        const { row, prompt, qi } = camp ??= makeCamp();
        const gain = Math.min(12, 100 - Math.floor(world.seats[0]!.chanNguyenPm / 1000));
        qi.disabled = gain <= 0;
        qi.hidden = !!world.header?.souls;
        prompt.hidden = qi.hidden;
        setText(qi, gain > 0 ? "+" + gain + " Energy" : "Energy full");
        if (!row.parentNode) { card.insertBefore(row, foot); layout = ""; spot = -1; }
      } else if (camp?.row.parentNode) { camp.row.remove(); layout = ""; spot = -1; }
      const map = options.keymap?.();
      const footer = previewFoot ?? footerText(world, map);
      setText(when, footer.when);
      const actionable = summary.n !== 0 && !!footer.enter;
      setShown(enter, actionable);
      const blocked = !!info.paused || !!world.cardOffer || !!options.blocked?.();
      if (enter.disabled !== blocked) enter.disabled = blocked;
      if (actionable) {
        setText(key, keyCap(keyFor("enter", map ?? {})));
        setText(action, world.phase === "break" && PRESETS[world.preset].breakMs === "enter" ? "Continue" : "Start now");
      }
      if (spot < 0 || frames % 12 === 0 || matchMode(world.header ?? {}) === "survival") place(world, info);
      frames += 1;
    },
    dispose(): void {
      card.remove();
    },
  };
}
