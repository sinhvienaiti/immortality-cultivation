/** WAVE_CARDS §1/5: view-owned typing, art-only cards and tick-timed reveal. */
import { rankMark, PETALS } from "./theme/rank";
import type { CommandSink, Presenter } from "../app/contracts";
import type { KeyPanel } from "../app/input-router";
import type { GlossOf } from "../app/learning";
import { CARDS_RULES, SIM } from "../content/rules";
import { cardDefsFor } from "../content/data/talisman-cards";
import type { CardId, CardOffer, SimCommand, World } from "../content/types";
import { loadCardArt, cardDescription, cardIconId, cardIconScale, type CardArtManifest } from "./run-cards-art";
export * from "./run-cards-art";

export const CARD_REVEAL = { riseMs: 350, staggerMs: 120, flipMs: 240, auraMs: 400, lockTicks: 36 } as const;
export const CARD_REVEAL_TICKS = Math.ceil((CARD_REVEAL.riseMs + CARD_REVEAL.staggerMs * 2 + CARD_REVEAL.flipMs) * SIM.tickHz / 1000);

export const CARD_EXIT = { dismissMs: 300, reducedMs: 150, pickTicks: 24 } as const;
/** Monotonic ease-out, clamped after completion so a dismissed card never flashes back. */
export function cardDismissAt(ageMs: number, reduced = false) {
  const progress = Math.max(0, Math.min(1, ageMs / (reduced ? CARD_EXIT.reducedMs : CARD_EXIT.dismissMs)));
  const eased = 1 - (1 - progress) ** 3;
  return { opacity: 1 - eased, y: reduced ? 0 : -12 * eased, scale: reduced ? 1 : 1 - .035 * eased };
}

export function runCardsLayout(width: number, height: number) {
  const gap = Math.min(36, width * 0.025);
  const cardWidth = Math.max(1, Math.min(340, (width - 48 - 2 * gap) / 3, (height - 235) * 2 / 3));
  const cardHeight = cardWidth * 1.5;
  const left = (width - cardWidth * 3 - gap * 2) / 2;
  const top = Math.max(88, (height - cardHeight - 150) / 2 + 88);
  return { cardWidth, cardHeight, gap, top, positions: [0, 1, 2].map(i => ({ x: left + i * (cardWidth + gap), y: top })) };
}

export function cardRevealAt(ageMs: number, index: number, reduced = false) {
  const progress = Math.max(0, Math.min(1, ageMs / CARD_REVEAL.riseMs));
  const flip = Math.max(0, Math.min(1, (ageMs - CARD_REVEAL.riseMs - index * CARD_REVEAL.staggerMs) / CARD_REVEAL.flipMs));
  return { rise: reduced ? 0 : (1 - progress) ** 3 * 110, turn: reduced ? 0 : 180 * (1 - flip),
    aura: Math.max(0, Math.min(1, (ageMs - CARD_REVEAL.riseMs - index * CARD_REVEAL.staggerMs - CARD_REVEAL.flipMs) / CARD_REVEAL.auraMs)) };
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
    if (!options.some(word => word.startsWith(next))) { this.mistakes += 1; return null; }
    this.buffer = next;
    if (options.some(word => word.length > next.length && word.startsWith(next))) return null;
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

const CSS = `
.ic-run-cards[hidden]{display:none}.ic-run-cards{position:fixed;inset:0;z-index:50;pointer-events:auto;background:var(--th-cards-veil);color:var(--th-cards-text);font-family:inherit;overflow:hidden}
.ic-run-cards__heading{position:absolute;width:100%;text-align:center;letter-spacing:.04em;margin:0;font:600 38px 'Cormorant Garamond',serif}
.ic-run-cards__hint{position:absolute;width:100%;text-align:center;color:var(--th-cards-hint);font-size:14px;margin:0}
.ic-run-cards__card{position:absolute;perspective:1100px;cursor:pointer;outline:none;transform:translateY(var(--rise));transition:filter var(--th-t-fast) var(--th-ease-in)}
.ic-run-cards__turn{position:absolute;inset:0;transform:rotateY(var(--turn));transform-style:preserve-3d}
.ic-run-cards__front,.ic-run-cards__back{position:absolute;inset:0;backface-visibility:hidden}.ic-run-cards__back{transform:rotateY(180deg);width:100%;height:100%;object-fit:fill}
.ic-run-cards__paper{position:absolute;inset:7% 9%;background:var(--th-cards-paper);border-radius:9px}.ic-run-cards__frame{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none}
.ic-run-cards__card[data-highlight=true],.ic-run-cards__card:focus-visible{filter:brightness(1.16)}
.ic-run-cards__rarity{position:absolute;top:12%;left:16%;right:16%;text-transform:uppercase;letter-spacing:.2em;text-align:center;font-size:11px;color:var(--th-cards-rarity)}
.ic-run-cards__icon{position:absolute;top:16%;left:25%;width:50%;height:30%;object-fit:contain}
.ic-run-cards__name{position:absolute;top:46%;left:16%;right:16%;height:14%;margin:0;display:flex;align-items:center;justify-content:center;text-align:center;font:600 clamp(20px,2.05vw,28px)/1.05 'Cormorant Garamond',serif}
.ic-run-cards__description{position:absolute;top:61%;left:17%;right:17%;margin:0;text-align:center;font-size:clamp(11px,1vw,13px);line-height:1.4;color:var(--th-cards-description)}
.ic-run-cards__word{position:absolute;top:77%;left:16%;right:16%;text-align:center;font-size:clamp(22px,2.2vw,30px);font-weight:600;letter-spacing:.055em;color:var(--th-cards-word)}
.ic-run-cards__gloss{position:absolute;top:86%;left:16%;right:16%;font-size:clamp(11px,1vw,14px);color:var(--th-cards-gloss);text-align:center}
.ic-run-cards__aura{position:absolute;pointer-events:none;overflow:hidden;opacity:var(--aura);mix-blend-mode:screen}.ic-run-cards__aura[data-rarity=rare]{filter:sepia(1) saturate(1.4) hue-rotate(103deg)}
.ic-run-cards__atlas{position:absolute;max-width:none;pointer-events:none}
.ic-run-cards__footer{position:absolute;width:100%;display:flex;flex-direction:column;align-items:center;gap:10px;font-size:14px;color:var(--th-cards-description)}.ic-run-cards__commands{display:flex;gap:42px}.ic-run-cards kbd{color:var(--th-cards-word);font-family:inherit;font-weight:600;font-size:19px;letter-spacing:.08em}.ic-run-cards__buffer{min-height:24px;color:var(--th-cards-buffer);letter-spacing:.12em;font-size:20px}.ic-run-cards__error{color:var(--th-cards-error)}.ic-run-cards__disabled{opacity:.45}
`;

export interface RunCardsPanel extends Presenter, KeyPanel {}
export interface RunCardsOptions {
  readonly seat: number;
  readonly world: () => World;
  readonly gloss: GlossOf;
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
  footer.append(commands, buffer); root.append(heading, hint, footer); host.append(root);
  const input = new RunCardsInput();
  let artReady = false, artError = false, disposed = false, renderedKey = "", highlighted = -1, mistakeAt = -1000;
  let cardArt: CardArtManifest | null = null;
  let lastLayout = "", cells: ReturnType<typeof makeCell>[] = [];
  let exitAt = 0, exitUntil = 0, exitChoice: CardId | null = null;
  let exitGeometry: { x: number; y: number; dx: number; dy: number } | null = null;

  // Stop at missing media; the view never substitutes a code-drawn frame or icon.
  if (options.world().cards) void loadCardArt().then(async art => {
    cardArt = art;
    const paths = [...Object.values(art.frames), art.back, ...Object.values(art.icons), ...Object.values(art.auras).map(a => a.image)];
    await Promise.all(paths.map(src => new Promise<void>((resolve, reject) => {
      const image = doc.createElement("img"); image.onload = () => resolve(); image.onerror = () => reject(new Error(src)); image.src = src;
    })));
    if (!disposed) artReady = true;
  }).catch(() => { if (!disposed) artError = true; });

  function makeCell(index: number, offer: CardOffer) {
    const art = cardArt!;
    const id = offer.ids[index]!, def = cardDefsFor(options.world())[id]!, word = offer.words[index]!;
    const description = cardDescription(options.world(), id);
    const card = node("div", "card"); card.tabIndex = 0; card.setAttribute("role", "button");
    card.setAttribute("aria-label", `${def.name}. ${def.rarity}. ${description} Type ${word.text} to choose.`);
    card.dataset.card = id;
    const turn = node("div", "turn"), front = node("div", "front");
    const image = (src: string, cls: string) => { const img = doc.createElement("img"); img.className = "ic-run-cards__" + cls; img.src = src; img.alt = ""; img.draggable = false; return img; };
    let atlas: HTMLElement | null = null;
    const aura = node("div", "aura"); aura.dataset.rarity = def.rarity;
    if (def.rarity !== "common") {
      const meta = art.auras[def.rarity];
      atlas = image(meta.image, "atlas"); aura.append(atlas);
      // Original square rim centre/radius; independent X/Y fit to the 2:3 frame.
      const scale = .402 / meta.rim;
      aura.style.cssText = `left:${(.5 - meta.centre[0]! * scale) * 100}%;top:${(.5 - meta.centre[1]! * scale) * 100}%;width:${scale * 100}%;height:${scale * 100}%`;
      atlas.style.width = `${meta.cols * 100}%`; atlas.style.height = `${meta.rows * 100}%`;
    }
    const cardIcon = image(art.icons[cardIconId(id)], "icon");
    cardIcon.style.transform = `scale(${cardIconScale(id)})`;
    const rarity = node("div", "rarity");
    rarity.append(rankMark(doc, PETALS[def.rarity]), doc.createTextNode(def.rarity));
    front.append(node("div", "paper"), image(art.frames[def.rarity], "frame"), rarity, cardIcon,
      node("h3", "name", def.name), node("p", "description", description), node("div", "word", word.text), node("div", "gloss", options.gloss(word.wordId)?.vi ?? ""));
    turn.append(front, image(art.back, "back")); card.append(aura, turn); root.append(card);
    const inspect = () => { highlighted = index; options.speak?.(word.text); };
    card.addEventListener("click", inspect);
    card.addEventListener("focus", () => { highlighted = index; });
    return { card, atlas, rarity: def.rarity, id, word: front.querySelector(".ic-run-cards__word")! };
  }

  const ended = (world: World): boolean => world.phase === "defeat" || world.phase === "victory";

  function sync(): World {
    const world = options.world();
    input.sync(!ended(world) && artReady && world.cardOffer?.seat === options.seat ? world.cardOffer : undefined, world.tick);
    return world;
  }

  return {
    get isOpen() { const world = options.world(); return !ended(world) && world.cardOffer?.seat === options.seat; },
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
      for (const event of events) if (event.type === "card-pick" && event.seat === options.seat) {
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
      if (root.hidden) return;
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
        buffer.textContent = artError ? "Card art is missing. Please restore the card assets." : "Preparing card art…";
        return;
      }
      if (renderedKey !== input.key) {
        for (const cell of cells) cell.card.remove();
        cells = [0, 1, 2].map(i => makeCell(i, offer));
        renderedKey = input.key; highlighted = -1; lastLayout = "";
        heading.textContent = `Choose your blessing · ${offer.pick} / 6`;
      }
      const win = doc.defaultView;
      const width = win?.innerWidth ?? 1280, height = win?.innerHeight ?? 720;
      const layoutKey = `${width}/${height}`;
      if (lastLayout !== layoutKey) {
        const layout = runCardsLayout(width, height);
        heading.style.top = `${layout.top - 82}px`; hint.style.top = `${layout.top - 37}px`;
        footer.style.top = `${layout.top + layout.cardHeight + 18}px`;
        cells.forEach((cell, i) => { cell.card.style.cssText = `left:${layout.positions[i]!.x}px;top:${layout.top}px;width:${layout.cardWidth}px;height:${layout.cardHeight}px`; });
        lastLayout = layoutKey;
      }
      const reduced = options.reduced?.() ?? false;
      const ageMs = (world.tick - input.bornTick + info.alpha) * 1000 / SIM.tickHz;
      cells.forEach((cell, i) => {
        const reveal = cardRevealAt(ageMs, i, reduced);
        cell.card.style.setProperty("--rise", reveal.rise + "px"); cell.card.style.setProperty("--turn", reveal.turn + "deg");
        cell.card.style.setProperty("--aura", String(reveal.aura * (cell.rarity === "rare" ? .65 : .85)));
        cell.card.dataset.highlight = String(highlighted === i || (input.buffer.length > 0 && offer.words[i]!.text.startsWith(input.buffer)));
        if (cell.atlas && cell.rarity !== "common") {
          const meta = cardArt!.auras[cell.rarity];
          const frame = reduced ? 0 : Math.floor(ageMs * meta.fps / 1000) % meta.frames;
          cell.atlas.style.left = `${-(frame % meta.cols) * 100}%`; cell.atlas.style.top = `${-Math.floor(frame / meta.cols) * 100}%`;
        }
      });
      const renewState = cardRenewState(world);
      renew.lastChild!.textContent = ` · ${renewState.available ? renewState.cost === 0 ? "free" : renewState.cost + " gold" : "limit reached"}`;
      renew.classList.toggle("ic-run-cards__disabled", !renewState.available || !renewState.affordable);
      const locked = input.locked(world.tick);
      buffer.textContent = locked ? "Revealing…" : input.buffer || "Type a card word, renew or pass";
      buffer.classList.toggle("ic-run-cards__error", world.tick - mistakeAt < 10);
      if (world.tick - mistakeAt < 10 && !reduced) buffer.style.transform = `translateX(${world.tick % 2 === 0 ? -2 : 2}px)`;
      else buffer.style.transform = "";
    },
    dispose() { disposed = true; root.remove(); },
  };
}
