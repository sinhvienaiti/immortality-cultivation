/** WAVE_CARDS §1, §4: independent stream, weighted rarities, no replacement within an offer. */
import { CARDS } from "../content/data/cards";
import { hasFamily, isEquipped } from "../content/data/skill-registry";
import { cardDefsFor, type CardDefinitions } from "../content/data/talisman-cards";
import { CARDS_RULES, NEW_WORDS } from "../content/rules";
import type { CardDef, CardDrawEvent, CardId, CardRarity, CardsState, CardWords, HitSource, SimCommand, World } from "../content/types";
import { RngStream } from "../kit/platform/rng";
import { earn, spend } from "./economy";
import { emit } from "./events";
import { deckUseOf, releaseLock } from "./words";
import { grantFormationGift } from "./shop";
import { cardValue } from "./card-effects";

/** Not a kit stream: adding one there would change every heart world hash. */
export const CARDS_SEED_SALT = 0xca4d_5eed;

export function createCardsState(seed: number): CardsState {
  return { rng: new RngStream((seed ^ CARDS_SEED_SALT) >>> 0), owned: [], pick: 0, renewsTotal: 0, seenLegendary: false, counters: {}, seenWords: [] };
}

/**
 * The catalogue an offer draws from. In a four-slot match a card for one skill
 * family (`params.slot` 2–5) comes only while a skill of that family is
 * equipped, and Lotus Ward only with Sword Ward itself; ô 1's card always
 * stays. Older matches keep the whole catalogue (their draws are in replays).
 */
export function offerDefs(world: World, seat = 0): CardDefinitions {
  const defs = cardDefsFor(world), loadout = world.seats[seat]?.loadout;
  if (loadout?.skills === undefined) return defs;
  return Object.fromEntries(Object.entries(defs).filter(([id, def]) => {
    if (id === "lotus-ward") return isEquipped(world, "hoi-kiem-ho-than", seat);
    const slot = def.params.slot;
    return slot === undefined || slot === 1 || hasFamily(loadout, ("slot" + slot) as HitSource);
  })) as CardDefinitions;
}

/** Three ids plus output notices for the caller to emit when it opens an offer. */
export type CardOfferDraw = readonly [CardId, CardId, CardId] & { readonly events: readonly CardDrawEvent[] };

const RARITIES: readonly CardRarity[] = ["common", "rare", "legendary"];

/** Mutates only the supplied RNG; never reads the world or modifies `owned`/content. `pickIndex` starts at 1. */
export function drawOffer(owned: readonly CardId[], pickIndex: number, seenLegendary: boolean, rng: Pick<RngStream, "int">, defs: CardDefinitions = CARDS): CardOfferDraw {
  if (!Number.isSafeInteger(pickIndex) || pickIndex < 1) throw new RangeError("cards: pickIndex must be a positive integer");
  const counts: Partial<Record<CardId, number>> = {};
  for (const id of owned) counts[id] = (counts[id] ?? 0) + 1;
  const pools: Record<CardRarity, CardDef[]> = { common: [], rare: [], legendary: [] };
  let available = 0;
  for (const card of Object.values(defs)) {
    if ((counts[card.id] ?? 0) >= card.max || card.minPick > pickIndex) continue;
    if (card.requires?.some((id) => (counts[id] ?? 0) === 0)) continue;
    if (card.rarity === "legendary" && pickIndex < CARDS_RULES.legendaryMinPick) continue;
    if (card.passiveDamage && pickIndex < CARDS_RULES.passiveDamageMinPick) continue;
    pools[card.rarity].push(card);
    available += 1;
  }
  // Never invent duplicates or over-max cards if a future caller exhausts the catalogue.
  if (available < CARDS_RULES.offerSize) throw new RangeError("cards: fewer than three eligible cards");

  const guarantee = pickIndex === CARDS_RULES.guaranteedLegendaryPick && !seenLegendary;
  const events: CardDrawEvent[] = guarantee && pools.legendary.length === 0
    ? [{ type: "card-guarantee-skipped", pick: pickIndex, reason: "no-eligible-legendary" }]
    : [];
  const ids: CardId[] = [];
  for (let slot = 0; slot < CARDS_RULES.offerSize; slot += 1) {
    let rarity: CardRarity = "legendary";
    if (!(slot === 0 && guarantee && pools.legendary.length > 0)) {
      let total = 0;
      for (const tier of RARITIES) if (pools[tier].length > 0) total += CARDS_RULES.rarityPm[tier];
      let roll = rng.int(0, total - 1);
      for (const tier of RARITIES) {
        if (pools[tier].length === 0) continue;
        rarity = tier;
        roll -= CARDS_RULES.rarityPm[tier];
        if (roll < 0) break;
      }
    }
    const pool = pools[rarity];
    ids.push(pool.splice(rng.int(0, pool.length - 1), 1)[0]!.id);
  }
  return Object.assign(ids as [CardId, CardId, CardId], { events });
}

/** Stable deck order; only words this seat has actually seen on the bar. */
function wordPool(world: World, seat: number): CardWords[number][] {
  const seen = world.cards!.seenWords;
  const texts = new Set<string>();
  return world.header.deck.flatMap((word, index) => {
    // An intervening card pick would advance the meeting counter before the 45 s return.
    if (world.header.spacedPractice && word.group === "new" && deckUseOf(world, seat, index).meetings < NEW_WORDS.meetings) return [];
    if (!seen.some((row) => row.seat === seat && row.wordId === word.wordId)
      || !/^[a-z]+$/.test(word.text) || word.text.length < CARDS_RULES.wordMinLetters
      || word.text.length > CARDS_RULES.wordMaxLetters || texts.has(word.text)
      || ["pass", "renew"].some(command => command.startsWith(word.text) || word.text.startsWith(command))) return [];
    texts.add(word.text);
    return [{ wordId: word.wordId, text: word.text }];
  });
}

function drawWords(world: World, pool: CardWords[number][]): CardWords {
  const words: CardWords[number][] = [];
  const prefix = world.header.spacedPractice && new Set(pool.map(row => row.text[0])).size >= CARDS_RULES.offerSize ? 1 : 2;
  for (let slot = 0; slot < CARDS_RULES.offerSize; slot += 1) {
    const word = pool[world.cards!.rng.int(0, pool.length - 1)]!;
    words.push(word);
    pool = pool.filter((row) => row.text.slice(0, prefix) !== word.text.slice(0, prefix));
  }
  return words as unknown as CardWords;
}

function publishOffer(world: World): void {
  const offer = world.cardOffer!;
  if (offer.ids.some((id) => cardDefsFor(world)[id]?.rarity === "legendary")) world.cards!.seenLegendary = true;
  emit(world, { type: "card-offer", ...offer });
}

/** Called only at the wave-end break or wave 6's boss lull. */
export function openCardOffer(world: World): void {
  const cards = world.cards;
  if (!cards || world.cardOffer || (world.phase !== "break" && world.phase !== "lull")) return;
  const seat = 0;
  const pool = wordPool(world, seat);
  // Tiny/custom decks cannot supply three distinct prefixes. Never invent an unseen word.
  if (new Set(pool.map((word) => word.text.slice(0, 2))).size < CARDS_RULES.offerSize) {
    return;
  }
  const pick = cards.pick + 1;
  const draw = drawOffer(cards.owned, pick, cards.seenLegendary, cards.rng, offerDefs(world, seat));
  const words = drawWords(world, pool);
  cards.pick = pick;
  world.cardOffer = { seat, pick, ids: [draw[0], draw[1], draw[2]], words, renewsThisBreak: 0 };
  for (const event of draw.events) emit(world, event);
  if (!world.souls) for (let index = 0; index < world.seats.length; index += 1) releaseLock(world, index);
  publishOffer(world);
}

const reject = (world: World, reason: string): void => emit(world, { type: "rejected", command: "card", reason });

/** The total renew count determines price; each offer gets a fresh cap of two. */
export function applyCard(world: World, command: Extract<SimCommand, { type: "card" }>): void {
  const cards = world.cards;
  const offer = world.cardOffer;
  if (!cards || !offer || (world.phase !== "break" && world.phase !== "lull")) return reject(world, "phase");
  if (command.seat !== offer.seat) return reject(world, "seat");
  if (command.pick !== offer.pick) return reject(world, "pick");
  if (command.choice === "renew") {
    if (offer.renewsThisBreak >= CARDS_RULES.maxRenewsPerBreak) return reject(world, "renew-limit");
    const cost = CARDS_RULES.renewPrices[Math.min(cards.renewsTotal, CARDS_RULES.renewPrices.length - 1)]!;
    if (!spend(world, command.seat, cost, "card")) return reject(world, "linh-sa");
    const draw = drawOffer(cards.owned, offer.pick, cards.seenLegendary, cards.rng, offerDefs(world, offer.seat));
    cards.renewsTotal += 1;
    world.cardOffer = { seat: offer.seat, pick: offer.pick, ids: [draw[0], draw[1], draw[2]], words: drawWords(world, wordPool(world, offer.seat)), renewsThisBreak: offer.renewsThisBreak + 1 };
    for (const event of draw.events) emit(world, event);
    emit(world, { type: "card-renew", seat: command.seat, pick: offer.pick, cost, renewsTotal: cards.renewsTotal, renewsThisBreak: world.cardOffer.renewsThisBreak });
    publishOffer(world);
    return;
  }
  if (command.choice === "pass") {
    earn(world, command.seat, CARDS_RULES.passLinhSa, "card");
    delete world.cardOffer;
    emit(world, { type: "card-pass", seat: command.seat, pick: offer.pick, linhSa: CARDS_RULES.passLinhSa });
    return;
  }
  const slot = offer.ids.indexOf(command.choice);
  if (slot < 0) return reject(world, "choice");
  const word = offer.words[slot]!;
  const deck = world.header.deck.findIndex((row) => row.wordId === word.wordId);
  const use = deckUseOf(world, command.seat, deck);
  use.meetings += 1;
  use.lastMeetTick = world.tick;
  grantCard(world, command.seat, command.choice, offer.pick, word.wordId);
}

/** A merchant purchase has no study word and does not advance the draft counter. */
export function grantCard(world: World, seat: number, id: CardId, pick: number, wordId?: string): void {
  world.cards!.owned.push(id);
  if (world.talismans && id === "talisman-pouch") world.talismans.pouchSize[seat] = Math.min(4, cardValue(world, "talisman-pouch", "pouchSize", seat));
  if (id === "formation-gift") grantFormationGift(world, seat);
  if (wordId !== undefined) {
    delete world.cardOffer;
    emit(world, { type: "word-first-seen", seat, wordId, channel: "card" });
  }
  emit(world, { type: "card-pick", seat, pick, id, wordId: wordId ?? "", ...(wordId === undefined ? { merchant: true as const } : {}) });
}
