import { cardPrefix } from "../app/card-prefix";
/** WAVE_CARDS §1/5: view-owned typing, art-only cards and tick-timed reveal. */
import CSS from "./run-cards.css?inline";
import { SIZES, TIMING } from "./theme/tokens";
import type { WordStyleSetting } from "../app/storage";
import type { CommandSink, Presenter } from "../app/contracts";
import type { KeyPanel } from "../app/input-router";
import type { GlossOf } from "../app/learning";
import { CARDS_RULES, SIM } from "../content/rules";
import { cardDefsFor } from "../content/data/talisman-cards";
import type { CardId, CardOffer, SimCommand, World } from "../content/types";
import { hasLegacyFrame, loadCardArt, cardDescription, cardIconId, cardIconScale, type CardArtManifest } from "./run-cards-art";
export * from "./run-cards-art";

export const CARD_REVEAL = { riseMs: 250, staggerMs: TIMING.stagger, flipMs: TIMING.flip, lockTicks: 36 } as const;
export const CARD_REVEAL_TICKS = Math.ceil((CARD_REVEAL.riseMs + CARD_REVEAL.staggerMs * 2 + CARD_REVEAL.flipMs) * SIM.tickHz / 1000);

export const CARD_EXIT = { dismissMs: 300, reducedMs: 150, pickTicks: 24 } as const;
/** Monotonic ease-out, clamped after completion so a dismissed card never flashes back. */
export function cardDismissAt(ageMs: number, reduced = false) {
  const progress = Math.max(0, Math.min(1, ageMs / (reduced ? CARD_EXIT.reducedMs : CARD_EXIT.dismissMs)));
  const eased = 1 - (1 - progress) ** 3;
  return { opacity: 1 - eased, y: reduced ? 0 : -12 * eased, scale: reduced ? 1 : 1 - .035 * eased };
}

export function runCardsLayout(width: number, height: number) {
  // Leave room for the title, a lifted card and two command lines at 150%.
  const scale = Math.max(0, Math.min(1, width / 1440, (height - 236) / SIZES.cardHeight));
  const gap = SIZES.gaps[4] * scale;
  const cardWidth = SIZES.cardWidth * scale, cardHeight = SIZES.cardHeight * scale;
  const left = (width - cardWidth * 3 - gap * 2) / 2;
  const top = Math.round((height - cardHeight) / 2) + 3;
  return { cardWidth, cardHeight, gap, top, positions: [0, 1, 2].map(i => ({ x: left + i * (cardWidth + gap), y: top })) };
}

export function cardRevealAt(ageMs: number, index: number, reduced = false) {
  const progress = Math.max(0, Math.min(1, ageMs / CARD_REVEAL.riseMs));
  const flip = Math.max(0, Math.min(1, (ageMs - CARD_REVEAL.riseMs - index * CARD_REVEAL.staggerMs) / CARD_REVEAL.flipMs));
  return { rise: reduced ? 0 : (1 - progress) ** 3 * SIZES.lift, turn: reduced ? 0 : 180 * (1 - flip) };
}

export function cardOfferKey(offer: CardOffer | undefined): string {
  return offer ? [offer.seat, offer.pick, offer.renewsThisBreak, ...offer.ids, ...offer.words.map(word => word.wordId + ":" + word.text)].join("|") : "";
}

export function cardRenewState(world: World) {
  const cost = CARDS_RULES.renewPrices[Math.min(world.cards?.renewsTotal ?? 0, CARDS_RULES.renewPrices.length - 1)]!;
  const available = !!world.cardOffer && world.cardOffer.renewsThisBreak < CARDS_RULES.maxRenewsPerBreak;
  return { cost, available, affordable: (world.economy.wallets[world.cardOffer?.seat ?? 0]?.linhSa ?? 0) >= cost };
}

/** Pure input model: no keystroke ever becomes a sim `key` command. */
export class RunCardsInput {
  key = "";
  buffer = "";
  bornTick = 0;
  readyTick = 0;
  pending = false;
  mistakes = 0;
  private offer: CardOffer | undefined;

  sync(offer: CardOffer | undefined, tick: number): void {
    const key = cardOfferKey(offer);
    this.offer = offer;
    if (key === this.key) return;
    this.key = key;
    this.buffer = "";
    this.pending = false;
    this.bornTick = tick;
    this.readyTick = tick + CARD_REVEAL_TICKS + CARD_REVEAL.lockTicks;
  }

  locked(tick: number): boolean { return !this.offer || tick < this.readyTick || this.pending; }

  letter(letter: string, tick: number, renew: boolean): Extract<SimCommand, { type: "card" }> | null {
    if (this.locked(tick) || !/^[a-z]$/i.test(letter)) return null;
    const offer = this.offer!;
    const next = this.buffer + letter.toLowerCase();
    const words = offer.words.map(word => word.text);
    const options = [...words, "pass", ...(renew ? ["renew"] : [])];
    const result = cardPrefix(next, options);
    if (result === "wrong") { this.mistakes += 1; return null; }
    this.buffer = next;
    if (result === "more") return null;
    const index = words.indexOf(next);
    const choice = index >= 0 ? offer.ids[index]! : next === "pass" ? "pass" : renew && next === "renew" ? "renew" : null;
    if (choice === null) return null;
    this.pending = true;
    this.buffer = "";
    return { type: "card", seat: offer.seat, pick: offer.pick, choice };
  }

  action(action: string, tick: number): void {
    if (this.locked(tick)) return;
    if (action === "backspace") this.buffer = this.buffer.slice(0, -1);
    if (action === "escape") this.buffer = "";
  }
}


const seeds = { common: "◆", rare: "◆◆", legendary: "◆◆◆" };

export interface RunCardsPanel extends Presenter, KeyPanel {
  handleKey(event: KeyboardEvent): boolean;
}
export interface RunCardsOptions {
  readonly seat: number;
  readonly world: () => World;
  readonly gloss: GlossOf;
  readonly wordStyle?: () => WordStyleSetting;
  readonly speak?: (word: string) => void;
  readonly reduced?: () => boolean;
  readonly onTyping?: (wrong: boolean) => void;
}

export function createRunCards(host: HTMLElement, send: CommandSink, options: RunCardsOptions): RunCardsPanel {
  const doc = host.ownerDocument;
  const node = (tag: string, cls: string, text = "") => { const n = doc.createElement(tag); n.className = "ic-run-cards__" + cls; n.textContent = text; return n; };
  const root = doc.createElement("section");
  root.className = "ic-run-cards"; root.dataset.ui = "run-cards"; root.hidden = true;
  root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-label", "Choose a wave card");
  const sheet = doc.createElement("style"); sheet.textContent = CSS; root.append(sheet);
  const header = node("header", "header");
  const heading = node("h2", "heading", "Choose your blessing");
  const hint = node("p", "hint", "Type a word to claim its card · Click to inspect");
  const footer = node("div", "footer");
  const commands = node("div", "commands");
  const renew = node("span", "renew"); const pass = node("span", "pass");
  const renewWord = doc.createElement("kbd"); renewWord.textContent = "renew";
  const passWord = doc.createElement("kbd"); passWord.textContent = "pass";
  renew.append(renewWord, doc.createTextNode(" · free")); pass.append(passWord, doc.createTextNode(` · +${CARDS_RULES.passLinhSa} gold`));
  commands.append(renew, pass);
  const buffer = node("div", "buffer"); buffer.setAttribute("role", "status"); buffer.setAttribute("aria-live", "polite");
  header.append(heading, hint); footer.append(commands, buffer); root.append(header, footer); host.append(root);
  const input = new RunCardsInput();
  let artReady = false, disposed = false, renderedKey = "", highlighted = -1, mistakeAt = -1000;
  let cardArt: CardArtManifest | null = null;
  let lastLayout = "", cells: ReturnType<typeof makeCell>[] = [];
  let exitAt = 0, exitUntil = 0, exitChoice: CardId | null = null;
  let exitGeometry: { x: number; y: number; dx: number; dy: number } | null = null;

  // An unavailable illustration must never prevent a player from choosing.
  if (options.world().cards) void loadCardArt().then(art => {
    if (!disposed) { cardArt = art; artReady = true; }
  }).catch(() => { if (!disposed) artReady = true; });

  function makeCell(index: number, offer: CardOffer) {
    const id = offer.ids[index]!, def = cardDefsFor(options.world())[id]!, word = offer.words[index]!;
    const description = cardDescription(options.world(), id);
    const card = node("div", "card"); card.tabIndex = 0; card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${def.name}. ${def.rarity}. ${description} Type ${word.text} to choose.`);
    card.dataset.card = id;
    const turn = node("div", "turn"), front = node("div", "front");
    const image = (src: string, cls: string) => { const img = doc.createElement("img"); img.className = "ic-run-cards__" + cls; img.src = src; img.alt = ""; img.draggable = false; return img; };
    const scene = node("div", "scene");
    const icon = cardIconId(id);
    const src = cardArt?.icons[icon];
    if (src) {
      const cardIcon = image(src, "icon");
      const crop = hasLegacyFrame(icon, src);
      cardIcon.dataset.crop = String(crop);
      cardIcon.style.transform = `scale(${crop ? 1.24 : cardIconScale(id)})`;
      cardIcon.onerror = () => cardIcon.remove();
      scene.append(cardIcon);
    }
    card.dataset.rarity = def.rarity;
    const rarity = node("div", "rarity");
    const dots = node("span", "seeds", seeds[def.rarity]);
    dots.setAttribute("aria-hidden", "true");
    rarity.append(dots, doc.createTextNode(def.rarity));
    const wordBox = node("div", "word");
    const typed = node("span", "typed"), rest = node("span", "rest", word.text);
    wordBox.append(typed, rest);
    front.append(scene, rarity, node("h3", "name", def.name), node("p", "description", description),
      wordBox, node("div", "gloss", options.gloss(word.wordId)?.vi ?? ""));
    turn.append(front, node("div", "back")); card.append(turn); root.append(card);
    const inspect = () => {
      card.focus({ preventScroll: true });
      options.speak?.(word.text);
    };
    card.addEventListener("click", inspect);
    card.addEventListener("focus", () => { highlighted = index; });
    return { card, id, wordBox, typed, rest, text: word.text, inspect };
  }

  const ended = (world: World): boolean => world.phase === "defeat" || world.phase === "victory";

  function sync(): World {
    const world = options.world();
    input.sync(!ended(world) && artReady && world.cardOffer?.seat === options.seat ? world.cardOffer : undefined, world.tick);
    return world;
  }

  return {
    get isOpen() { const world = options.world(); return !ended(world) && world.cardOffer?.seat === options.seat; },
    handleKey(event) {
      let back: boolean;
      switch (event.code) {
        case "Enter": case "NumpadEnter": case "Space":
          if (!event.repeat) cells.find(cell => cell.card === doc.activeElement)?.inspect();
          return true;
        case "Tab": back = event.shiftKey; break;
        case "ArrowLeft": case "ArrowUp": back = true; break;
        case "ArrowRight": case "ArrowDown": back = false; break;
        default: return false;
      }
      if (!cells.length) return true;
      const index = cells.findIndex(cell => cell.card === doc.activeElement);
      const next = back ? (index <= 0 ? cells.length - 1 : index - 1) : (index + 1) % cells.length;
      cells[next]!.card.focus({ preventScroll: true });
      return true;
    },
    handleLetter(letter) {
      const world = sync();
      const state = cardRenewState(world);
      const previousMistakes = input.mistakes;
      const acceptsTyping = !input.locked(world.tick);
      const command = input.letter(letter, world.tick, state.available && state.affordable);
      if (acceptsTyping) options.onTyping?.(input.mistakes !== previousMistakes);
      if (input.mistakes !== previousMistakes) mistakeAt = world.tick;
      if (command) {
        send(command);
        // A rejected command may be retried; accepted ones change the offer key.
        if (cardOfferKey(world.cardOffer) === input.key) input.pending = false;
      }
      return true;
    },
    handleAction(action) { const world = sync(); input.action(action, world.tick); return true; },
    onEvents(events, world) {
      if (events.some(event => event.type === "wave-end")) { input.sync(undefined, world.tick); }
      for (const event of events) if (event.type === "card-pick" && !event.merchant && event.seat === options.seat) {
        exitChoice = event.id; exitAt = world.tick;
        exitUntil = world.tick + (options.reduced?.() ? Math.ceil(CARD_EXIT.reducedMs * SIM.tickHz / 1000) : CARD_EXIT.pickTicks);
        exitGeometry = null;
      }
      sync();
    },
    frame(world, info) {
      sync();
      const offer = world.cardOffer?.seat === options.seat ? world.cardOffer : undefined;
      root.hidden = ended(world) || (!offer && world.tick >= exitUntil);
      if (root.hidden) {
        if (renderedKey) {
          for (const cell of cells) cell.card.remove();
          renderedKey = "";
          cells = [];
        }
        return;
      }
      if (!offer) {
        footer.style.visibility = "hidden";
        const reduced = options.reduced?.() ?? false;
        const ageMs = (world.tick - exitAt + info.alpha) * 1000 / SIM.tickHz;
        const dismiss = cardDismissAt(ageMs, reduced);
        for (const cell of cells) {
          const picked = cell.id === exitChoice;
          const progress = Math.max(0, Math.min(1, (world.tick - exitAt + info.alpha) / CARD_EXIT.pickTicks));
          cell.card.style.opacity = picked && !reduced ? String(1 - progress * .75) : String(dismiss.opacity);
          if (!picked || reduced) {
            cell.card.style.transform = reduced ? "none" : `translateY(${dismiss.y}px) scale(${dismiss.scale})`;
          } else {
            if (!exitGeometry) {
              const box = cell.card.getBoundingClientRect();
              const target = doc.querySelector(`[data-owned-card="${cell.id}"]`)?.getBoundingClientRect();
              exitGeometry = { x: box.width / 2, y: box.height / 2, dx: (target ? target.left + target.width / 2 : 40) - (box.left + box.width / 2), dy: (target ? target.top + target.height / 2 : 70) - (box.top + box.height / 2) };
            }
            const flight = Math.max(0, (progress - .18) / .82);
            const eased = flight * flight * (3 - 2 * flight);
            const scale = flight === 0 ? 1 + progress / .18 * .05 : 1.05 - eased * .96;
            cell.card.style.transform = `translate(${exitGeometry.dx * eased}px,${exitGeometry.dy * eased}px) scale(${scale})`;
          }
        }
        return;
      }
      footer.style.visibility = "visible";
      if (!artReady) {
        buffer.textContent = "Preparing cards…";
        return;
      }
      if (renderedKey !== input.key) {
        for (const cell of cells) cell.card.remove();
        cells = [0, 1, 2].map(i => makeCell(i, offer));
        renderedKey = input.key; highlighted = -1; lastLayout = "";
        root.tabIndex = -1;
        root.focus?.({preventScroll:true});
        hint.textContent = `${offer.pick} / 6 · Type a word to claim its card · Click to inspect`;
      }
      const win = doc.defaultView;
      const width = win?.innerWidth ?? 1280, height = win?.innerHeight ?? 720;
      const layoutKey = `${width}/${height}`;
      if (lastLayout !== layoutKey) {
        const layout = runCardsLayout(width, height);
        header.style.top = `${(layout.top - SIZES.lift) / 2}px`;
        footer.style.top = `${(height + layout.top + layout.cardHeight) / 2}px`;
        cells.forEach((cell, i) => { cell.card.style.cssText = `left:${layout.positions[i]!.x}px;top:${layout.top}px;width:${layout.cardWidth}px;height:${layout.cardHeight}px`; });
        lastLayout = layoutKey;
      }
      const reduced = options.reduced?.() ?? false;
      const ageMs = (world.tick - input.bornTick + info.alpha) * 1000 / SIM.tickHz;
      cells.forEach((cell, i) => {
        const reveal = cardRevealAt(ageMs, i, reduced);
        cell.card.style.setProperty("--rise", reveal.rise + "px"); cell.card.style.setProperty("--turn", reveal.turn + "deg");
        const match = input.buffer.length > 0 && cell.text.startsWith(input.buffer);
        const highlight = String(input.buffer ? match : highlighted === i);
        if (cell.card.dataset.highlight !== highlight) cell.card.dataset.highlight = highlight;
        const prefix = match ? input.buffer : "";
        if (cell.typed.textContent !== prefix) {
          cell.typed.textContent = prefix;
          cell.rest.textContent = cell.text.slice(prefix.length);
        }
        const style = options.wordStyle?.() ?? "classic";
        if (cell.wordBox.dataset.wordStyle !== style) cell.wordBox.dataset.wordStyle = style;
      });
      if (root.dataset.reduced !== String(reduced)) root.dataset.reduced = String(reduced);
      const renewState = cardRenewState(world);
      const price = ` · ${renewState.available ? renewState.cost === 0 ? "free" : renewState.cost + " gold" : "limit reached"}`;
      if (renew.lastChild!.textContent !== price) renew.lastChild!.textContent = price;
      renew.classList.toggle("ic-run-cards__disabled", !renewState.available || !renewState.affordable);
      const locked = input.locked(world.tick);
      const status = locked ? "Revealing…" : input.buffer || "Backspace to erase · Esc to clear";
      if (buffer.textContent !== status) buffer.textContent = status;
      buffer.classList.toggle("ic-run-cards__error", world.tick - mistakeAt < 24);
    },
    dispose() { disposed = true; root.remove(); },
  };
}
