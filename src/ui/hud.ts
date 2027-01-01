import type { SkillNews } from "./skill-loadout";
import { loadWordFace } from "./word-style";
import { attachHpFire } from "./hp-fire";
import { FEEL, enabled, waveGoal } from "../sim/feel";
/**
 * HUD (canon §6.6): in a match only Sinh lực (the khiên drawn over it),
 * Chân Nguyên, Trận Lực, and the Thế bar while an elite, a general or the
 * Thú Vương is on the field; plus the Linh Sa chip the motes fly to (the
 * currency, read from the seat's wallet in the world, D34) and short notices
 * (wave start, boss, phá thế, node taken, Linh Dịch, a cracked Trận Trụ,
 * down, Trận Lực under 30 %, a rejected shop or đan phù command). Sinh lực,
 * khiên and down come from the `local` layer (FrameInfo.local), never the
 * world. Player status at left, wave centred, gold and notices at right.
 * Never over the Bàn Quyết; it never shakes. The view
 * model `hudView` is pure and tested in node.
 * Thế bar target (canon names "the nearest"; this round's reading, đề xuất
 * của vòng này, chờ chủ dự án xác nhận): the Thú Vương while it lives, else
 * the seat's soft target when it has Thế, else the elite or general nearest
 * the Trận Tâm (the one whose Ấn comes first, canon §10.3).
 * Owner: Lane 6.
 */
import { CURRENCY_NAME } from "./currency";
import type { FrameInfo, Presenter } from "../app/contracts";
import { CHAN_NGUYEN, PLAYER, SIM, matchMode } from "../content/rules";
import type { BeastState, LocalState, SimCommandType, SimEvent, SpeciesId, World } from "../content/types";
import { el, setClass, setShown, setText, setVar, uiNumber } from "./skin";
import { HEART_LOW_PCT } from "./styles/palette";
import { cardDefsFor } from "../content/data/talisman-cards";
import type { CardId } from "../content/types";
import { hasLegacyFrame, loadCardArt, cardDescription, cardIconId, cardIconScale, type CardArtManifest } from "./run-cards-art";
import { ownedCardsLayout } from "./screen-zones";

// ── View model (pure) ───────────────────────────────────────────────────────

export interface PostureView {
  readonly name: string;
  readonly value: number;
  readonly max: number;
  readonly broken: boolean;
  /** No Thế loss for 15 s after a break (canon §10.7). */
  readonly immune: boolean;
  readonly boss: boolean;
}

export interface HudView {
  readonly coreHidden: boolean;
  readonly healthPrimary: boolean;
  readonly healthLow: boolean;
  readonly hp: number;
  readonly hpMax: number;
  readonly shield: number;
  readonly down: boolean;
  /** Whole seconds until revival (0 when standing or revival is unavailable). */
  readonly downLeftS: number;
  /** Chân Nguyên 0–100 (canon §6.6). */
  readonly chanNguyen: number;
  readonly heart: number;
  readonly heartMax: number;
  /** Trận Lực under 30 % (canon §22 warning). */
  readonly heartLow: boolean;
  readonly posture: PostureView | null;
  readonly linhSa: number;
}


/** A species' display name (data tables of Lane 5). */
export function speciesName(species: SpeciesId): string {
  const names: Partial<Record<SpeciesId, string>> = { "thach-thu": "Stone swarm", "phong-lang": "Wind wolf", "hoa-nha": "Fire crow", "nham-vien": "Rock ape", "thiet-giap-tru": "Armored boar", "lang-dau-dan": "Pack leader", "thiet-boi-lang-vuong": "Thiết Bối Lang Vương", "tuong-lieu": "Xiangliu" };
  return names[species] ?? "Beast";
}

/** The beast whose Thế the HUD shows (see the file comment), or null. */
export function postureTarget(world: World, seat: number): BeastState | null {
  const list = world.beasts.list;
  let best: BeastState | null = null;
  let bestD = Infinity;
  for (const beast of list) {
    if (!beast.alive || beast.freed || beast.posture === null) continue;
    if (beast.boss) return beast;
  }
  const soft = world.seats[seat]?.softTarget ?? null;
  if (soft !== null) {
    const beast = list[soft.slot];
    if (beast !== undefined && beast.alive && beast.serial === soft.serial && beast.posture !== null) return beast;
  }
  for (const beast of list) {
    if (!beast.alive || beast.freed || beast.posture === null || (beast.elite === null && !beast.general)) continue;
    // View-only distance (the rules' "nearest the heart" is field.ts heartDistance; the HUD only picks a bar).
    const d = beast.x * beast.x + beast.z * beast.z;
    if (d < bestD || (d === bestD && best !== null && beast.serial < best.serial)) {
      best = beast;
      bestD = d;
    }
  }
  return best;
}

/** The name on the Thế bar: "Phong Lang · Cuồng" for an elite. */
export function postureName(beast: BeastState): string {
  const base = speciesName(beast.species);
  return beast.elite !== null ? base + " · " + ({ cuong: "Frenzied", "thiet-bi": "Ironhide", "hoi-nguyen": "Regenerating" }[beast.elite]) : base;
}

function revivalAllowed(world: World): boolean {
  return matchMode(world.header ?? {}) !== "survival" && world.phase !== "defeat" && world.phase !== "victory";
}

/** What the HUD shows for `seat` now (pure: reads the world and the local layer). */
export function hudView(world: World, local: LocalState, seat: number): HudView {
  const formation = world.formation;
  const heart = formation?.heart ?? 0;
  const heartMax = formation?.heartMax ?? 0;
  const target = postureTarget(world, seat);
  const posture = target?.posture ?? null;
  const survival = matchMode(world.header ?? {}) === "survival";
  return {
    coreHidden: survival,
    healthPrimary: survival,
    healthLow: survival && local.hpMax > 0 && local.hp * 100 < local.hpMax * 25,
    hp: local.hp,
    hpMax: local.hpMax,
    shield: local.shield,
    down: local.down,
    downLeftS: local.down && revivalAllowed(world) ? Math.max(0, Math.ceil((local.downUntil - local.tick) / SIM.tickHz)) : 0,
    chanNguyen: Math.floor((world.seats[seat]?.chanNguyenPm ?? 0) / 1000),
    heart,
    heartMax,
    heartLow: !survival && heartMax > 0 && heart * 100 < heartMax * HEART_LOW_PCT,
    posture:
      target !== null && posture !== null
        ? { name: postureName(target), value: posture.value, max: posture.max, broken: posture.brokenUntil > world.tick, immune: posture.immuneUntil > world.tick, boss: target.boss }
        : null,
    linhSa: world.economy?.wallets?.[seat]?.linhSa ?? 0,
  };
}

export type NoticeKind = "info" | "warn" | "good" | "soft";

export interface NoticeText {
  readonly text: string;
  readonly kind: NoticeKind;
}

/** One warning on the falling edge, rearmed after health recovers. */
export function lowHealthNotice(view: Pick<HudView, "healthPrimary" | "healthLow">, wasLow: boolean): NoticeText | null {
  return view.healthPrimary && view.healthLow && !wasLow ? { text: "Health below 25%", kind: "warn" } : null;
}

/** Commands whose rejection warrants an English HUD notice. Routine actions stay silent. */
export const TOLD: ReadonlySet<SimCommandType> = new Set(["buy", "place", "upgrade", "sell", "consumable", "start", "continue", "loadout", "ultimate"]);

const NOT_ENOUGH_GOLD = "Not enough " + CURRENCY_NAME;

const SHOP_CLOSED = { phase: "Shop before each wave" };
const COMMAND_NOTICES: Partial<Record<SimCommandType, Readonly<Record<string, string>>>> = {
  buy: SHOP_CLOSED, place: SHOP_CLOSED, upgrade: SHOP_CLOSED, sell: SHOP_CLOSED,
  start: { phase: "The run has started" },
  continue: { phase: "Wait for the next break to continue" },
  loadout: { phase: "Choose skills before the run starts" },
  consumable: { phase: "The run has ended", slot: "Use pouch slot 1 or 2" },
};

const REASON_NOTICES: Readonly<Record<string, string | null>> = {
  "internal-only": null, "trial-result": null, realm: null, "dev-state": null,
  "card-offer": "Choose a card first", "no-waves": "This run has no waves",
  pick: "Pick a new card", choice: "Pick a new card",
  "renew-limit": "Renew limit reached", skill: "Try a new skill", range: "Move closer",
  slot4: "Choose a different skill for slot 4", skills: "Pick four different skills", busy: "That skill is active",
  phase: "Try again later", money: NOT_ENOUGH_GOLD, "linh-sa": NOT_ENOUGH_GOLD, funds: NOT_ENOUGH_GOLD,
  cooldown: "Wait to use it", down: "You are down", empty: "Empty slot", full: "Item slots full", occupied: "Try a free slot", taken: "Try a free slot",
  slot: "Pick a slot", kind: "Choose another slot", item: "Try a new item", target: "No target", "max-level": "Max level", max: "Max level", level: "Max level", stack: "Limit of 3", seat: "No such player",
};
const PILLAR_NAMES: Readonly<Record<string, string>> = { west: "West", east: "East" };

/** The notice an event earns for `seat` (null: none). */
export function noticeFor(event: SimEvent, seat: number, canRevive = true): NoticeText | null {
  switch (event.type) {
    case "wave-start":
      // The persistent wave chip already shows this; avoid a duplicate below it.
      return null;
    case "phase":
      if (event.phase === "lull") return { text: "Boss approaching", kind: "info" };
      if (event.phase === "boss") return { text: "Boss arrived", kind: "warn" };
      return null;
    case "posture":
      return event.stage === "break" ? { text: "Posture broken! Damage ×1.5", kind: "good" } : null;
    case "formation":
      if (event.what === "node-off") return { text: "Type the Cleanse word", kind: "warn" };
      if (event.what === "node-on") return { text: "Node restored", kind: "good" };
      if (event.what === "linh-dich") return { text: "Spirit surge: Core heals", kind: "good" };
      return null;
    case "pillar":
      return event.stage === "crack" ? { text: "Pillar " + (PILLAR_NAMES[event.pillar] ?? event.pillar) + " cracked", kind: "warn" } : null;
    case "player-down":
      return event.seat === seat ? { text: canRevive ? "Back at the Core in " + PLAYER.downMs / 1000 + " s" : "You fell", kind: "warn" } : null;
    case "player-up":
      return event.seat === seat ? { text: "Revived", kind: "soft" } : null;
    case "rejected": {
      const { command, reason } = event;
      if (!TOLD.has(command)) return null;
      const overrides = COMMAND_NOTICES[command];
      const text = overrides && Object.hasOwn(overrides, reason) ? overrides[reason]
        : Object.hasOwn(REASON_NOTICES, reason) ? REASON_NOTICES[reason] : undefined;
      if (text === null) return null;
      if (text === undefined && import.meta.env.DEV) console.debug("Unknown rejection", command, reason);
      return { text: text ?? "Try again", kind: "soft" };
    }
    default:
      return null;
  }
}

/** Seconds a notice stays (wall time). */
export const NOTICE_S = { info: 3, warn: 3, good: 3, soft: 3 } as const;
const NOTICE_MAX = 1;

// ── The HUD ────────────────────────────────────────────────────────────────

export interface HudPresenter extends Presenter {
  /** The last view drawn (scenarios, tests). */
  readonly view: HudView | null;
  /** The Linh Sa chip's centre in CSS px (Linh Sa motes fly there), or null before the first frame. */
  linhSaAnchor(): { readonly x: number; readonly y: number } | null;
  /** A notice from the app (pause, focus, …). */
  notify(text: string, kind?: NoticeKind, silent?: boolean, skills?: readonly SkillNews[]): void;
}

interface Bar {
  readonly name: HTMLElement;
  readonly root: HTMLElement;
  readonly track: HTMLElement;
  readonly fill: HTMLElement;
  readonly over: HTMLElement | null;
  readonly num: HTMLElement;
}

function bar(doc: Document, label: string, over = false): Bar {
  const root = el(doc, "div", "ic-hud__row");
  const name = el(doc, "span", "ic-hud__label", label);
  const track = el(doc, "div", "ic-bar");
  const fill = el(doc, "div", "ic-bar__fill");
  track.append(fill);
  let overNode: HTMLElement | null = null;
  if (over) {
    overNode = el(doc, "div", "ic-bar__over");
    track.append(overNode);
  }
  const num = el(doc, "span", "ic-hud__num");
  root.append(name, track, num);
  return { root, name, track, fill, over: overNode, num };
}

const ratio = (value: number, max: number): string => (max > 0 ? Math.max(0, Math.min(1, value / max)) : 0).toFixed(3);

/** The forecast owns the sole wave label in prep/break; the HUD owns combat. */
export function hudWaveLabel(world: Pick<World, "phase" | "waves" | "stage">): string | null {
  const next = world.phase === "prep" ? 1 : world.waves.index + 1;
  if ((world.phase === "prep" || world.phase === "break") && next <= world.stage.waves.length) return null;
  if (world.phase === "lull" && world.stage.boss !== null) return null; // The Boss card names it.
  if (world.phase === "boss") return "Boss";
  const n = world.waves.index + (world.phase === "warning" ? 1 : 0);
  return "Wave " + Math.min(world.waves.total, Math.max(1, n)) + " / " + world.waves.total;
}

/** The HUD for this machine's `seat` in `host` (#ic-overlay). */
export function createHud(host: HTMLElement, seat: number, onNotice?: () => void, options?: {
  hudMode: () => "full" | "minimal";
  finished?: () => boolean;
}): HudPresenter {
  const doc = host.ownerDocument;
  void loadWordFace(doc, "imperial-gold");
  const root = el(doc, "div", "ic-hud");
  root.dataset.ui = "hud";
  const left = el(doc, "div", "ic-hud__left");
  const self = el(doc, "section", "ic-panel ic-hud__self");
  self.dataset.keepout = "";
  self.setAttribute("aria-label", "Player");
  const life = bar(doc, "Health", true);
  setClass(life.root, "ic-life", true);
  // The bar burns and the screen edge pulses when health is low (owner 16/12/2026).
  const hpFire = attachHpFire(life.track);
  let healthUrgency = 0;
  const chan = bar(doc, "Energy");
  const down = el(doc, "div", "ic-hud__down");
  self.append(life.root, chan.root, down);
  const money = el(doc, "div", "ic-panel ic-hud__money");
  money.dataset.keepout = "";
  const moneyText = el(doc, "span", "", "0");
  money.append(el(doc, "span", "", CURRENCY_NAME), moneyText);
  const top = el(doc, "div", "ic-hud__top");
  const heartPanel = el(doc, "section", "ic-panel ic-hud__heart");
  heartPanel.dataset.keepout = "";
  const heartHead = el(doc, "div", "ic-hud__head");
  const heartNum = el(doc, "span", "ic-hud__num");
  const heartLabel = el(doc, "span", "ic-hud__label", "Core");
  heartHead.append(heartLabel, heartNum);
  const heartTrack = el(doc, "div", "ic-bar");
  const heartFill = el(doc, "div", "ic-bar__fill");
  heartTrack.append(heartFill);
  heartPanel.append(heartHead, heartTrack);
  const healthPanel = el(doc, "section", "ic-panel ic-hud__heart");
  healthPanel.dataset.keepout = "";
  healthPanel.setAttribute("aria-label", "Health");
  healthPanel.hidden = true;
  const posturePanel = el(doc, "section", "ic-panel ic-hud__posture");
  posturePanel.hidden = true;
  const postureHead = el(doc, "div", "ic-hud__head");
  const postureName = el(doc, "span", "ic-hud__label");
  const postureNum = el(doc, "span", "ic-hud__num");
  postureHead.append(postureName, postureNum);
  const postureTrack = el(doc, "div", "ic-bar");
  const postureFill = el(doc, "div", "ic-bar__fill");
  postureTrack.append(postureFill);
  posturePanel.append(postureHead, postureTrack);
  const notices = el(doc, "div", "ic-notices");
  notices.setAttribute("role", "status");
  notices.setAttribute("aria-live", "polite");
  posturePanel.dataset.keepout = notices.dataset.keepout = "";
  left.append(heartPanel, healthPanel, self, posturePanel);
  top.append(money, notices);
  const wave = el(doc, "div", "ic-panel ic-hud__wave");
  wave.dataset.ui = "wave-label";
  wave.dataset.keepout = "";
  const waveTitle = el(doc, "span", "ic-wave-title");
  const waveGoalLine = el(doc, "span", "ic-wave-goal");
  const progress = el(doc, "div", "ic-wave-progress");
  progress.setAttribute("aria-hidden", "true");
  wave.append(waveTitle, progress, waveGoalLine);
  let waveKey: string | null = null;
  root.append(left, top, wave);
  const cards = el(doc, "section", "ic-hud__cards");
  cards.dataset.ui = "owned-cards";
  cards.dataset.keepout = "";
  cards.setAttribute("aria-label", "Owned wave cards");
  cards.hidden = true;
  const cardDetail = el(doc, "div", "ic-panel ic-hud__card-detail");
  cardDetail.setAttribute("role", "status");
  cardDetail.dataset.themeArt = "panel";
  cardDetail.hidden = true;
  root.append(cards, cardDetail);
  host.append(root);
  let ownedKey = "";
  let ownedCount = 0;
  let cardLayoutKey = "";
  let cardArt: CardArtManifest | null = null;
  let loadingCardArt = false;
  const positionCardDetail = (): void => {
    const win = doc.defaultView;
    if (!win || cardDetail.hidden || !cardDetail.getBoundingClientRect) return;
    const row = cards.getBoundingClientRect();
    const { width, height } = cardDetail.getBoundingClientRect();
    const maxX = win.innerWidth - width - 8, maxY = win.innerHeight - height - 8;
    const forecast = doc.querySelector('[data-ui="wave-card"]')?.getBoundingClientRect();
    let x = row.right + 8, y = row.top;
    // The painted head extends past the forecast. Keep the tooltip off both.
    const crest = doc.querySelector('.ic-orn[data-screen="wave"] [data-layer="crest"]')?.getBoundingClientRect();
    for (const box of [forecast, crest]) {
      if (box && box.width && y + height > box.top && y < box.bottom) x = Math.max(x, box.right + 8);
    }
    if (x > maxX) {
      x = row.left;
      y = row.bottom + 8;
      if (forecast && y < forecast.bottom && y + height > forecast.top) y = forecast.bottom + 8;
    }
    cardDetail.style.left = Math.max(8, Math.min(x, maxX)) + "px";
    cardDetail.style.top = Math.max(8, Math.min(y, maxY)) + "px";
  };
  const showCardDetail = (id: CardId, count: number, world: World): void => {
    const title = cardDefsFor(world)[id]!.name + (count > 1 ? ` ×${count}` : "");
    cardDetail.replaceChildren(el(doc, "strong", "", title), el(doc, "span", "", cardDescription(world, id)));
    cardDetail.hidden = false;
    positionCardDetail();
  };

  let last: HudView | null = null;
  let nowS = 0;
  let wasLow = false;
  let wasHealthLow = false;
  let healthPrimary = false;
  let lastMoney = -1;
  let pulse = 0;
  const live: { node: HTMLElement; until: number; text: string }[] = [];

  const push = (text: string, kind: NoticeKind, skills?: readonly SkillNews[]): void => {
    if (options?.hudMode() === "minimal" && kind !== "warn") return;
    // Before the first frame the page clock stands in for the frame's.
    const now = nowS > 0 ? nowS : (globalThis.performance?.now() ?? 0) / 1000;
    // The same line twice in a row only refreshes its time.
    const same = live.find((item) => item.text === text);
    if (same) {
      same.until = now + NOTICE_S[kind];
      return;
    }
    const node = el(doc, "div", "ic-panel ic-notice is-" + kind, text);
    if (skills?.length) {
      node.classList.toggle("ic-skill-news", true);
      node.setAttribute("aria-label", text);
      node.replaceChildren(...skills.map(({ name, slot }) => {
        const line = el(doc, "div", "ic-skill-news__line");
        line.append(el(doc, "span", "", "New skill"), el(doc, "strong", "", name), el(doc, "b", "", "Slot " + slot));
        return line;
      }));
    }
    notices.append(node);
    live.push({ node, text, until: now + NOTICE_S[kind] });
    // Keep the latest line of each kind so rewards cannot displace warnings.
    const sameKind = live.filter(item => item.node.classList.contains("is-" + kind));
    if (sameKind.length > NOTICE_MAX) {
      const oldest = sameKind[0]!;
      oldest.node.remove();
      live.splice(live.indexOf(oldest), 1);
    }
    if (live.length > 3) {
      const index = live.findIndex(item => !item.node.classList.contains("is-warn"));
      live.splice(index, 1)[0]!.node.remove();
    }
  };

  return {
    get view() {
      return last;
    },
    linhSaAnchor() {
      const r = moneyText.getBoundingClientRect();
      return r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    },
    notify(text: string, kind: NoticeKind = "info", silent = false, skills?: readonly SkillNews[]): void {
      if (!silent && (kind === "warn" || options?.hudMode() !== "minimal") && text && !live.some(item => item.text === text)) onNotice?.();
      push(text, kind, skills);
    },
    onEvents(events: readonly SimEvent[], world: World): void {
      for (const event of events) {
        if (world.feel) {
          if (event.type === "sword-ready") push("3 clean words · Next sword ×2", "good");
          if (event.type === "camp-pick") push(event.reward === "gold" ? "Supplies · +12 Gold" : "Energy restored", "good");
          if (event.type === "linh-sa" && event.reason === "goal") push("Wave goal · +8 Gold", "good");
          if (event.type === "counter") push("Block · Slot " + event.slot + " recovers " + (event.saved / 60).toFixed(1) + "s", "good");
          if (event.type === "posture" && event.stage === "break" && enabled(world, FEEL.breach)) {
            push("Posture broken · Typed damage ×1.75", "good");
            continue;
          }
          if (event.type === "wave-start" && enabled(world, FEEL.goal)) {
            const goal = waveGoal(event.wave);
            if (goal) push(goal.name + " · " + goal.count + " for 8 Gold", "info");
          }
        }
        const notice = noticeFor(event, seat, revivalAllowed(world));
        if (notice !== null) push(notice.text, notice.kind);
        if (event.type === "linh-sa" && event.seat === seat && event.delta > 0) pulse = 0.35;
      }
    },
    frame(world: World, info: FrameInfo): void {
      nowS = info.now / 1000;
      const view = hudView(world, info.local, seat);
      const owned = world.cards?.owned ?? [];
      if (world.cards && !loadingCardArt) {
        loadingCardArt = true;
        void loadCardArt().then(art => { cardArt = art; }).catch(error => { console.warn("Failed to load card art", error); });
      }
      const key = (cardArt ? "ready|" : "") + owned.join("|");
      if (key !== ownedKey) {
        ownedKey = key;
        cards.replaceChildren();
        cardDetail.hidden = true;
        const counts = new Map<CardId, number>();
        for (const id of owned) counts.set(id, (counts.get(id) ?? 0) + 1);
        ownedCount = counts.size;
        for (const [id, count] of counts) {
          if (!cardArt) break;
          const button = doc.createElement("button");
          button.type = "button";
          button.dataset.ownedCard = id;
          button.setAttribute("aria-label", cardDefsFor(world)[id]!.name + (count > 1 ? ` ×${count}` : ""));
          button.setAttribute("aria-description", cardDescription(world, id));
          button.className = "ic-hud__card";
          const icon = doc.createElement("img"); icon.src = cardArt.icons[cardIconId(id)]; icon.alt = "";
          const crop = hasLegacyFrame(cardIconId(id), icon.src);
          if (crop) icon.style.clipPath = "circle(35%)";
          icon.style.transform = `scale(${crop ? 1.24 : cardIconScale(id)})`;
          button.append(icon);
          if (count > 1) button.append(el(doc, "span", "ic-hud__card-stack", String(count)));
          button.addEventListener("click", () => showCardDetail(id, count, world));
          button.addEventListener("focus", () => showCardDetail(id, count, world));
          button.addEventListener("mouseenter", () => showCardDetail(id, count, world));
          button.addEventListener("mouseleave", () => { cardDetail.hidden = true; });
          button.addEventListener("blur", () => { cardDetail.hidden = true; });
          cards.append(button);
        }
      }
      setShown(cards, view.healthPrimary && owned.length > 0 && !world.cardOffer);
      const display = cards.hidden ? "none" : "grid";
      if (cards.style.display !== display) cards.style.display = display;
      if (cards.hidden) cardDetail.hidden = true;
      if (!cards.hidden) {
        const win = doc.defaultView;
        const count = ownedCount;
        const width = win?.innerWidth ?? 1280, height = win?.innerHeight ?? 720;
        const layoutKey = width + "|" + height + "|" + count;
        if (layoutKey !== cardLayoutKey) {
          cardLayoutKey = layoutKey;
          const layout = ownedCardsLayout(width, height, count);
          cards.style.left = layout.x + "px"; cards.style.top = layout.y + "px";
          cards.style.width = layout.width + "px"; cards.style.height = layout.height + "px";
          cards.style.setProperty("--card-cell", layout.cell + "px");
          cards.style.setProperty("--card-gap", layout.gap + "px");
          cards.style.gridTemplateColumns = `repeat(${Math.min(count, layout.columns)}, var(--card-cell))`;
          positionCardDetail();
        }
      }
      last = view;
      if (healthPrimary !== view.healthPrimary) {
        healthPrimary = view.healthPrimary;
        if (healthPrimary) healthPanel.append(life.root);
        else self.replaceChildren(life.root, chan.root, down);
      }
      setShown(heartPanel, !view.coreHidden);
      setShown(healthPanel, view.healthPrimary);
      const healthNotice = lowHealthNotice(view, wasHealthLow);
      if (healthNotice) push(healthNotice.text, healthNotice.kind);
      wasHealthLow = view.healthLow;
      const low = view.hpMax > 0 && view.hp * 4 < view.hpMax;
      // The HUD frames before Results, including on retreat. Clear the edge without a fade.
      if (options?.finished?.()) healthUrgency = 0;
      else healthUrgency += ((low ? 1 : 0) - healthUrgency) * (1 - Math.exp(-Math.max(0, info.dt) / 0.12));
      setClass(life.root, "is-low", low);
      setText(life.name, low ? "Health!" : "Health");
      setText(heartLabel, view.heartLow ? "Core low" : "Core");
      const waveLabel = hudWaveLabel(world);
      const minimal = options?.hudMode() === "minimal";
      const shopping = world.phase === "prep" || world.phase === "break";
      setClass(root, "is-minimal", minimal);
      setVar(money, "visibility", minimal && !shopping ? "hidden" : "visible");
      setShown(wave, !minimal && !shopping && waveLabel !== null);
      const goal = world.phase === "wave" && enabled(world, FEEL.goal) ? waveGoal(world.waves.index) : null;
      const objective = goal && world.feel!.progress < goal.count
        ? goal.name + " " + world.feel!.progress + "/" + goal.count : "";
      setText(waveTitle, waveLabel?.replace(" / ", " of ") ?? "");
      setText(waveGoalLine, objective);
      setShown(waveGoalLine, !!objective);
      if (waveKey !== waveLabel) {
        waveKey = waveLabel;
        const total = world.waves.total;
        const current = world.waves.index + (world.phase === "warning" ? 1 : 0);
        progress.hidden = !waveLabel || world.phase === "boss" || total < 2;
        progress.replaceChildren(...Array.from({ length: progress.hidden ? 0 : total }, (_, i) =>
          el(doc, "i", i < Math.max(1, current) ? "is-reached" : "")));
      }
      const hpRatio = ratio(view.hp, view.hpMax);
      setVar(life.fill, "--v", hpRatio);
      hpFire.set(healthUrgency, hpRatio);
      if (life.over) setVar(life.over, "--s", ratio(view.shield, view.hpMax));
      setText(life.num, view.shield > 0 ? view.hp + " +" + view.shield : view.healthPrimary && view.healthLow ? view.hp + " / " + view.hpMax : String(view.hp));
      setVar(chan.fill, "--v", ratio(view.chanNguyen, CHAN_NGUYEN.full));
      if (world.header?.souls) chan.root.hidden = true;
      setText(chan.num, world.header?.souls ? "" : view.chanNguyen + "/" + CHAN_NGUYEN.full);
      setClass(self, "is-down", view.down);
      setText(down, view.down && view.downLeftS > 0 ? "Revive in " + view.downLeftS + " s" : "");
      setVar(heartFill, "--v", ratio(view.heart, view.heartMax));
      setText(heartNum, uiNumber(view.heart) + " / " + uiNumber(view.heartMax));
      setClass(heartPanel, "is-low", view.heartLow);
      if (view.heartLow && !wasLow) push("Core below " + HEART_LOW_PCT + "%", "warn");
      wasLow = view.heartLow;
      setShown(posturePanel, view.posture !== null);
      if (view.posture !== null) {
        setText(postureName, "Posture · " + view.posture.name);
        setText(postureNum, view.posture.broken ? "Broken" : view.posture.value + "/" + view.posture.max);
        setVar(postureFill, "--v", view.posture.broken ? "1" : ratio(view.posture.value, view.posture.max));
        setClass(posturePanel, "is-broken", view.posture.broken);
        setClass(posturePanel, "is-immune", view.posture.immune && !view.posture.broken);
      }
      if (view.linhSa !== lastMoney) {
        lastMoney = view.linhSa;
        setText(moneyText, uiNumber(view.linhSa));
      }
      pulse = Math.max(0, pulse - info.dt);
      setClass(money, "is-pulse", pulse > 0);
      for (let k = live.length - 1; k >= 0; k -= 1) {
        if (live[k]!.until > nowS) continue;
        live[k]!.node.remove();
        live.splice(k, 1);
      }
    },
    dispose(): void {
      hpFire.dispose();
      root.remove();
    },
  };
}
