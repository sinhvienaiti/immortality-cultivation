import { stockModel, stockPrice } from "../sim/shop-ranks";
/**
 * Shop mode by keyboard (canon §5.1, §14.3, D45, PB-23): ` opens it in prep
 * and breaks (the router toggles it and stops the walk); ← → pick the item,
 * ↑ ↓ the slot (the 6 mechanism slots, then the đan phù slots); Enter buys
 * (đan phù) or places (a mechanism on an empty slot); = upgrades and - sells
 * only on a second press on the same slot within rules.ts SHOP_MODE.confirmMs;
 * Esc leaves. Letters are dropped (no typing to buy). While it is open the
 * arrows belong to it, so the player never walks (the router gives the open
 * panel every action). It closes itself when the wave warning starts.
 * The model (`ShopModeModel`) is pure and drives the mouse strip too
 * (shop-strip.ts); the sim checks money, phase and slots and says `rejected`
 * (the HUD shows it). The sim quotes purchases, upgrades and refunds.
 * Owner: Lane 6.
 */
import { withStockKeys, type StockFeedback } from "./shop-rank-keys";
import { carriedRows, createShopView } from "./shop-view";
import { trackFocus } from "./theme/art-css";
import { CURRENCY_NAME } from "./currency";
import type { UiSound } from "../audio/hooks";
import type { CommandSink, FrameInfo, Presenter } from "../app/contracts";
import type { ShopModePanel } from "../app/input-router";
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { SHOP_ITEMS } from "../content/data/economy";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { CONSUMABLES, MECHANISMS, SHOP_MODE, SURVIVAL, matchMode, type KeyAction } from "../content/rules";
import type { ConsumableId, MechanismId, MechSlotKind, MechSlotState, Phase, SimCommand, SimEvent, World } from "../content/types";
import { cardShopPrice, sellRefund, upgradePrice as simUpgradePrice } from "../sim/shop";
import { keyFor } from "./menu";
import { el, keyCap, setShown, setText, uiNumber } from "./skin";

// ── Items and slots (pure) ──────────────────────────────────────────────────

export type ShopItemId = MechanismId | ConsumableId;

export const MECHANISM_IDS: readonly MechanismId[] = ["kiem-thung", "loi-phu-tru", "phong-an-vong"];
export const CONSUMABLE_IDS: readonly ConsumableId[] = ["hoi-xuan-dan", "kim-than-phu", "loi-hoa-phu"];

/** canon §8.3, §12.3 names, until Lane 4's data names them. */
const NAMES: Readonly<Record<ShopItemId, string>> = {
  "kiem-thung": "Sword stakes",
  "loi-phu-tru": "Thunder pillar",
  "phong-an-vong": "Binding net",
  "hoi-xuan-dan": "Healing pill",
  "kim-than-phu": "Iron ward",
  "loi-hoa-phu": "Thunder talisman",
};

/** Slot kinds a mechanism fits (canon §8.3: Sword stakes a 4 × 2 m strip, the others a post), until Lane 4's data says. */
const FITS: Readonly<Record<MechanismId, MechSlotKind>> = { "kiem-thung": "strip", "loi-phu-tru": "post", "phong-an-vong": "post" };

const SLOT_KIND_NAMES: Readonly<Record<MechSlotKind, string>> = { strip: "ground strip", post: "post" };

/** The fixed stock in order (Lane 4's SHOP_ITEMS; the canon's six until it lands). */
export function shopItems(): readonly ShopItemId[] {
  return SHOP_ITEMS.length > 0 ? SHOP_ITEMS : [...MECHANISM_IDS, ...CONSUMABLE_IDS];
}

export function isMechanism(id: ShopItemId): id is MechanismId {
  return (MECHANISM_IDS as readonly string[]).includes(id);
}

export function itemName(id: ShopItemId): string {
  return NAMES[id];
}

export function itemPrice(world: World, seat: number, id: ShopItemId, offer?: number): number {
  if (world.shop?.stalls) return stockPrice(world, seat, id, offer);
  const base = isMechanism(id) ? MECHANISM_DEFS[id].price : CONSUMABLE_DEFS[id].price;
  // Static UI previews omit the match header and have no cards.
  return world.header ? cardShopPrice(world, seat, base) : base;
}

export function slotKindFor(mech: MechanismId): MechSlotKind {
  return MECHANISM_DEFS[mech]?.slotKind ?? FITS[mech];
}

export function slotAccepts(mech: MechanismId, kind: MechSlotKind | null, survival = false): boolean {
  return survival || kind === null || slotKindFor(mech) === kind;
}

/** Highest mechanism level (canon §8.3: levels 1–3). */
export const MAX_LEVEL = MECHANISMS.upgrades.length + 1;

/** Shop mode and the strip are open in prep and breaks only (canon §14.3). */
export function canShop(phase: Phase): boolean {
  return phase === "prep" || phase === "break";
}

export interface ShopRow {
  readonly escort?: boolean;
  readonly kind: "mech" | "item";
  /** Mechanism slot 0–5 or đan phù slot 0–2. */
  readonly index: number;
  readonly slotKind: MechSlotKind | null;
  readonly mech: MechanismId | null;
  readonly level: number;
  readonly rank?: MechSlotState["rank"];
  readonly paid: number;
  readonly sameBreak: boolean;
  readonly upgradeCost: number | null;
  readonly refund: number;
  readonly item: ConsumableId | null;
  readonly count: number;
}

/** The rows ↑ ↓ walk: the stage's mechanism slots, then the seat's đan phù slots (canon §5.1). */
export function shopRows(world: World, seat: number): ShopRow[] {
  const rows: ShopRow[] = [];
  const states = world.mechanisms?.slots ?? [];
  const breakId = world.shop?.breakId ?? 0;
  const survival = matchMode(world.header ?? {}) === "survival";
  world.stage.field.mechSlots.forEach((slot, index) => {
    if (survival && index >= SURVIVAL.escort.slots) return;
    const state = states[index];
    const cost = state?.mech ? cardShopPrice(world, seat, simUpgradePrice(state)) : 0;
    rows.push({
      kind: "mech",
      index,
      slotKind: survival ? null : slot.kind,
      ...(survival ? { escort: true } : {}),
      mech: state?.mech ?? null,
      level: state?.level ?? 0,
      rank: state?.rank,
      paid: state?.paid ?? 0,
      sameBreak: state?.breakId === breakId,
      upgradeCost: cost > 0 ? cost : null,
      refund: state ? sellRefund(world, state) : 0,
      item: null,
      count: 0,
    });
  });
  if (survival) return rows;
  const store = world.consumables?.seats?.[seat];
  for (let index = 0; index < CONSUMABLES.slots; index += 1) {
    const held = store?.slots[index];
    rows.push({ kind: "item", index, slotKind: null, mech: null, level: 0, paid: 0, sameBreak: false, upgradeCost: null, refund: 0, item: held?.item ?? null, count: held?.count ?? 0 });
  }
  return rows;
}

export function linhSaOf(world: World, seat: number): number {
  return world.economy?.wallets?.[seat]?.linhSa ?? 0;
}

/** A row's short label: "Ô 3 · Thunder pillar cấp 2", "Ô 5 · post trống", "Đan 1 · Healing pill × 2". */
export function rowLabel(row: ShopRow): string {
  if (row.kind === "item") return "Item " + (row.index + 1) + " · " + (row.item === null || row.count <= 0 ? "empty" : itemName(row.item) + " × " + row.count);
  if (row.escort) return "Escort " + (row.index + 1) + " · " + (row.mech === null ? "empty" : itemName(row.mech) + " level " + row.level);
  if (row.mech === null) return "Slot " + (row.index + 1) + " · " + SLOT_KIND_NAMES[row.slotKind ?? "post"] + " empty";
  return "Slot " + (row.index + 1) + " · " + itemName(row.mech) + " level " + row.level;
}

// ── The model ───────────────────────────────────────────────────────────────

interface Confirm {
  readonly action: "upgrade" | "sell";
  readonly row: number;
  readonly mech: MechanismId;
  readonly level: number;
  readonly price: number;
  readonly until: number;
}

export interface ShopModeModelOptions {
  readonly route?: import("./paper-ink").PaperRoute;
  readonly keyHints?: () => boolean;
  readonly keymap?: () => Readonly<Record<string, string>>;
  /** Wall clock (ms) for the second-press window; performance.now by default. */
  readonly now?: () => number;
  /** The cursor moved to mechanism slot `index` (−1: no mechanism slot, or closed): the stage highlights it. */
  readonly onCursor?: (index: number) => void;
  readonly onSound?: (id: UiSound) => void;
  readonly stockFeedback?: StockFeedback;
  readonly onShortfall?: () => void;
}

export class ShopModeModel implements ShopModePanel {
  isOpen = false;
  /** Item cursor (index into shopItems()) and row cursor (index into shopRows()). */
  item = 0;
  row = 0;
  // Settings can change under an open shop. Keep the quoted price and re-read
  // only the key labels, without re-arming a sale or extending its deadline.
  private caption: string | ((map: Readonly<Record<string, string>> | null) => string) = "";
  get message(): string {
    if (typeof this.caption === "string") return this.caption;
    return this.caption(this.options.keyHints?.() === false ? null : this.options.keymap?.() ?? {});
  }
  set message(text: string) { this.caption = text; }
  confirm: Confirm | null = null;
  private refusal = "";
  private world: World | null = null;
  private readonly now: () => number;

  constructor(
    private readonly sink: CommandSink,
    private readonly seat: number,
    private readonly options: ShopModeModelOptions = {},
  ) {
    this.now = options.now ?? (() => globalThis.performance?.now() ?? 0);
  }

  /** The world the next action reads (the presenter calls it each frame). */
  setWorld(world: World): void {
    this.world = world;
    if (!canShop(world.phase) && this.isOpen) this.close();
  }

  /** The line shown is a refusal (the HUD's own notice lies behind the open Shop). */
  get refused(): boolean {
    return !!this.refusal && this.caption === this.refusal;
  }

  private short(price: number): string {
    const need = price - (this.world ? linhSaOf(this.world, this.seat) : 0);
    return need > 0 ? "Need " + uiNumber(need) + " more " + CURRENCY_NAME : "";
  }

  /** Why the sim will refuse this purchase, in its order: room first, then Gold. */
  private purchaseRefusal(id: ShopItemId, price: number): string {
    const slots = isMechanism(id) ? undefined : this.world?.consumables?.seats?.[this.seat]?.slots;
    if (slots && !slots.some(slot => slot.item === id && slot.count < CONSUMABLES.stack)) {
      if (slots.some(slot => slot.item === id)) return "Stack full";
      if (!slots.some(slot => slot.item === null || slot.count <= 0)) return "Pouch full";
    }
    return this.short(price);
  }

  rows(): ShopRow[] {
    return this.world === null ? [] : shopRows(this.world, this.seat);
  }

  open(): void {
    if (this.world === null || !canShop(this.world.phase)) return;
    if (!this.isOpen) this.options.onSound?.("ui-panel-open");
    this.isOpen = true;
    this.message = "";
    this.confirm = null;
    this.cursorMoved();
  }

  close(): void {
    if (this.isOpen) this.options.onSound?.("ui-panel-close");
    this.isOpen = false;
    this.confirm = null;
    this.options.onCursor?.(-1);
  }

  items() {
    return this.world?.shop?.stalls?.[this.seat]?.ids ?? shopItems();
  }

  accepts(row: ShopRow, item = this.item): boolean {
    const id = this.items()[item];
    return id !== undefined && isMechanism(id) && row.kind === "mech" && row.mech === null &&
      slotAccepts(id, row.slotKind, matchMode(this.world?.header ?? {}) === "survival");
  }

  handleLetter(_letter: string): boolean {
    return false;
  }

  /** Points the item cursor at `index` (mouse). */
  pick(index: number): void {
    const items = this.items();
    if (items.length === 0) return;
    const next = ((index % items.length) + items.length) % items.length;
    if (this.isOpen && next !== this.item) this.options.onSound?.("ui-cursor-move");
    this.item = next;
    this.confirm = null;
  }

  /** Points the row cursor at `index` (mouse); moving it to another row cancels a pending = or - press. */
  point(index: number): void {
    const count = this.rows().length;
    if (count === 0) return;
    const row = ((index % count) + count) % count;
    if (row !== this.row) {
      this.confirm = null;
      if (this.isOpen) this.options.onSound?.("ui-cursor-move");
    }
    this.row = row;
    this.cursorMoved();
  }

  handleAction(action: KeyAction): boolean {
    if (this.world === null || !canShop(this.world.phase)) return false;
    switch (action) {
      case "arrow-left":
        this.pick(this.item - 1);
        this.message = "";
        return true;
      case "arrow-right":
        this.pick(this.item + 1);
        this.message = "";
        return true;
      case "arrow-up":
        this.point(this.row - 1);
        this.message = "";
        return true;
      case "arrow-down":
        this.point(this.row + 1);
        this.message = "";
        return true;
      case "enter":
        this.enter();
        return true;
      case "upgrade":
        this.twice("upgrade");
        return true;
      case "sell":
        this.twice("sell");
        return true;
      case "escape":
        this.close();
        return true;
      default:
        // Digits, Backspace: nothing in shop mode (the panel keeps them).
        return true;
    }
  }

  private cursorMoved(): void {
    const row = this.rows()[this.row];
    this.options.onCursor?.(this.isOpen && row !== undefined && row.kind === "mech" ? row.index : -1);
  }

  /** The sim still decides; `refusal` only words what it will answer. */
  private send(command: SimCommand, message: string, refusal = ""): void {
    this.sink(command);
    this.refusal = refusal;
    this.message = refusal || message;
    this.confirm = null;
  }

  private enter(): void {
    const items = this.items();
    const id = items[this.item];
    const row = this.rows()[this.row];
    if (id === undefined || row === undefined || !this.world) return;
    const selection = this.world.shop?.stalls?.[this.seat]?.ids ? { offer: this.item } : {};
    const price = itemPrice(this.world, this.seat, id, selection.offer);
    const cost = " (" + uiNumber(price) + " " + CURRENCY_NAME + ")";
    const refusal = this.purchaseRefusal(id, price);
    if (!isMechanism(id)) {
      this.send({ type: "buy", seat: this.seat, ...selection, item: id }, "Buy " + itemName(id) + cost, refusal);
      return;
    }
    if (row.kind !== "mech") {
      this.caption = map => "Choose a mechanism slot" + slotHint(map) + ": " + itemName(id);
      return;
    }
    if (row.mech !== null) {
      const slot = "Slot " + (row.index + 1) + " contains " + itemName(row.mech);
      this.caption = map => map ? slot + ": " + keyCap(keyFor("upgrade", map)) + " upgrade, " + keyCap(keyFor("sell", map)) + " sell" : slot;
      return;
    }
    if (!slotAccepts(id, row.slotKind, matchMode(this.world?.header ?? {}) === "survival")) {
      this.message = itemName(id) + ": use a " + SLOT_KIND_NAMES[slotKindFor(id)] + ". Slot " + (row.index + 1) + " is a " + SLOT_KIND_NAMES[row.slotKind ?? "post"] + ".";
      return;
    }
    this.send({ type: "place", seat: this.seat, ...selection, slot: row.index, mech: id }, "Place " + itemName(id) + " · slot " + (row.index + 1) + cost, refusal);
  }

  /** Shared slots can change between presses. Confirm only the same trap and quote (canon §5.1, D45). */
  private twice(action: "upgrade" | "sell"): void {
    const row = this.rows()[this.row];
    if (row === undefined || row.kind !== "mech" || row.mech === null) {
      this.caption = map => "Select a mechanism" + slotHint(map);
      this.confirm = null;
      return;
    }
    const price = action === "upgrade" ? row.upgradeCost : row.refund;
    if (price === null) {
      this.message = itemName(row.mech) + " is at max level";
      this.confirm = null;
      return;
    }
    const refusal = action === "upgrade" ? this.short(price) : "";
    const now = this.now();
    const pending = this.confirm;
    if (pending !== null && pending.action === action && pending.row === this.row && now <= pending.until &&
        pending.mech === row.mech && pending.level === row.level && pending.price === price) {
      const name = itemName(row.mech);
      if (action === "upgrade") this.send({ type: "upgrade", seat: this.seat, slot: row.index }, "Upgrade " + name + " to level " + (row.level + 1), refusal);
      else this.send({ type: "sell", seat: this.seat, slot: row.index }, "Sell " + name);
      return;
    }
    if (refusal && this.options.onShortfall) this.options.onShortfall();
    else this.options.onSound?.("ui-confirm");
    this.confirm = { action, row: this.row, mech: row.mech, level: row.level, price, until: now + SHOP_MODE.confirmMs };
    if (refusal) {
      this.message = this.refusal = refusal;
    } else {
      const quote = action === "upgrade"
        ? " again to upgrade " + itemName(row.mech) + " to level " + (row.level + 1) + " (" + uiNumber(price) + " " + CURRENCY_NAME + ")"
        : " again to sell " + itemName(row.mech) + " (refund " + uiNumber(price) + " " + CURRENCY_NAME + ")";
      this.caption = map => (map ? "Press " + keyCap(keyFor(action, map)) : "Select " + (action === "upgrade" ? "Upgrade" : "Sell")) + quote;
    }
  }
}

// ── The panel ───────────────────────────────────────────────────────────────

export type ShopModeOptions = ShopModeModelOptions & { onOpen?: () => void; covered?: () => boolean };

export type ShopModePresenter = ShopModePanel & Presenter & { readonly model: ShopModeModel; flushFocus?(): void };

function slotKeys(map: Readonly<Record<string, string>>): string {
  return keyCap(keyFor("arrow-up", map)) + " " + keyCap(keyFor("arrow-down", map));
}

function slotHint(map: Readonly<Record<string, string>> | null): string {
  return map ? " (" + slotKeys(map) + ")" : "";
}

function shopKeysText(map: Readonly<Record<string, string>>): string {
  const cap = (action: KeyAction) => keyCap(keyFor(action, map));
  return `${cap("arrow-left")} ${cap("arrow-right")} item · ${slotKeys(map)} slot · ${cap("enter")} buy/place · ${cap("upgrade")} upgrade twice · ${cap("sell")} sell twice · Esc close`;
}

export const SHOP_KEYS_TEXT = shopKeysText({});

export function createShopMode(host: HTMLElement, sink: CommandSink, seat: number, options: ShopModeOptions = {}): ShopModePresenter {
  const doc = host.ownerDocument;
  const model = new ShopModeModel(command => { view.attempt(command); sink(command); }, seat, {
    ...options, keyHints: () => doc.documentElement.dataset.keyHints !== "off",
  });
  let lastWorld: World | undefined;
  const root = el(doc, "section", "ic-panel ic-shop ic-shopmode");
  root.setAttribute("data-theme-art", "panel");
  trackFocus(root);
  root.dataset.ui = "shop-mode";
  root.dataset.keepout = "";
  root.hidden = true;
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Shop (keyboard)");
  const head = el(doc, "div", "ic-shop__head");
  let map = options.keymap?.() ?? {};
  const title = el(doc, "span", "ic-shop__title", "Shop");
  const shortcut = el(doc, "span", "ic-shop__sr");
  title.append(shortcut);
  head.append(title);
  const view=createShopView(root,head,{
    route: options.route,
    tab(index){ held=-1; focusSlot=false; model.pick(index); model.message=""; moveFocus=true; options.onCursor?.(-1); },
    item:selectItem,row:activate,close:closeShop,
    act(action){ model.handleAction(action); moveFocus=!model.confirm; },
    focusItem(index){
      // The dialog returns focus to the old button before uncovering the shop.
      if (moveFocus && options.covered?.()) return;
      focusSlot=false;
      if(index!==model.item){ model.pick(index); model.message=""; }
      if(held!==index)held=-1;
    },
    focusRow(index){
      if (moveFocus && options.covered?.()) return;
      focusSlot=true;
      if(held>=0 && model.item!==held)model.pick(held);
      if(index!==model.row)model.point(index);
    },
  });
  host.append(root);
  let drawnKey = "";
  let held = -1;
  let returnFocus: HTMLElement | null = null;
  function closeShop(): void {
    held = -1;
    focusSlot = false;
    model.close();
    view.reset();
    setShown(root, false);
    drawnKey = "";
    const target = returnFocus;
    returnFocus = null;
    const active = doc.activeElement as HTMLElement | null;
    if (!active || !root.contains(active)) return;
    if (target?.isConnected && !target.closest("[hidden], [inert]") && !target.matches(":disabled") && !options.covered?.()) {
      target.focus({ preventScroll: true });
    }
    // Hiding the shop alone can leave the next key addressed to the old offer.
    if (doc.activeElement === active) active.blur();
  }
  let focusSlot = false;
  let moveFocus = false;

  function noFreeSlot(rows = model.rows()): boolean {
    return isMechanism(model.items()[model.item]!) && !rows.some(row => model.accepts(row));
  }

  // A shared slot may be taken between choosing the offer and pressing Place.
  function cancelPlacement(): void {
    held = -1;
    focusSlot = false;
    moveFocus = true;
    options.onCursor?.(-1);
  }

  function selectItem(index: number): void {
    model.pick(index);
    const target = model.rows().findIndex(row => model.accepts(row));
    if (target < 0 && isMechanism(model.items()[model.item]!)) {
      model.message = "";
      cancelPlacement();
      return;
    }
    focusSlot = target >= 0;
    held = focusSlot ? index : -1;
    if (focusSlot) {
      model.point(target);
      model.message = "";
    } else model.handleAction("enter");
    moveFocus = true;
  }

  function activate(index: number): void {
    if (held >= 0 && noFreeSlot()) {
      cancelPlacement();
      return;
    }
    // Keep repeated Enter on a built slot, away from the counter hold action.
    if (held < 0 && model.rows()[index]?.mech) {
      model.point(index);
      focusSlot = moveFocus = true;
      if (isMechanism(model.items()[model.item]!)) model.handleAction("enter");
      else model.message = "";
      return;
    }
    model.point(index);
    if (held >= 0) model.pick(held);
    // Built slots are for upgrade/sell. A consumable is only bought on its item.
    if (held >= 0 || isMechanism(model.items()[model.item]!)) model.handleAction("enter");
    held = -1;
    focusSlot = false;
    moveFocus = true;
  }

  function navigate(action: KeyAction): boolean {
    const active=doc.activeElement as HTMLElement|null;
    // A previous action can still own DOM focus until draw moves it to the new cursor.
    if(!moveFocus && (action==="enter"||action==="ultimate") && active?.matches('[role="tab"],button[data-action]') && root.contains(active)){
      active.click(); return true;
    }
    if (action === "escape") { closeShop(); return true; }
    if ((action === "upgrade" || action === "sell") && !focusSlot) {
      model.confirm = null;
      model.message = "Pick a slot";
      return true;
    }
    if (action === "enter") {
      if (focusSlot || (!moveFocus && model.rows()[model.row]?.mech && !doc.activeElement?.matches(".ic-shop__item"))) activate(model.row);
      else selectItem(model.item);
      return true;
    }
    if (action === "arrow-left" || action === "arrow-right") {
      held = -1;
      focusSlot = false;
      moveFocus = true;
    }
    if (action === "arrow-up" || action === "arrow-down") {
      if (held >= 0 && model.item !== held) model.pick(held);
      const rows = model.rows();
      const direction = action === "arrow-up" ? -1 : 1;
      const placing = rows.some(row => model.accepts(row));
      for (let step = 1; step <= rows.length; step++) {
        const next = (model.row + rows.length + direction * step) % rows.length;
        const row = rows[next]!;
        if (placing ? model.accepts(row) : row.mech !== null) {
          held = placing ? model.item : -1;
          focusSlot = moveFocus = true;
          model.point(next);
          model.message = "";
          return true;
        }
      }
      return true;
    }
    return model.handleAction(action);
  }

  const draw = (world: World): void => {
    if (!model.isOpen) {
      if (drawnKey !== "") { view.reset(); setShown(root, false); }
      held = -1;
      focusSlot = moveFocus = false;
      drawnKey = "";
      return;
    }
    const current = options.keymap?.() ?? map;
    const hint = doc.documentElement.dataset.keyHints === "off" ? "" : " " + keyCap(keyFor("shop", current));
    if (current !== map || shortcut.textContent !== hint) {
      setText(shortcut, hint);
      map = current;
      drawnKey="";
    }
    const stock = world.shop?.stalls ? stockModel(world,seat) : undefined;
    const list = stock?.items ?? shopItems().map(id => ({ id, price: itemPrice(world, seat, id) }));
    const rowList = carriedRows(model.rows(), world, seat);
    const blocked = noFreeSlot(rowList);
    if (blocked && held >= 0) cancelPlacement();
    const wallet = linhSaOf(world, seat);
    const message = model.message;
    const key = [held, focusSlot, model.item, model.row, message, model.confirm?.action ?? "", wallet, stock?.message, list.map(item => item.id + item.price + ("rank" in item ? item.rank : "")).join(","), rowList.map(row => [rowLabel(row),row.refund,row.upgradeCost].join(":")).join("|")].join("/");
    view.clock(world);
    if (!view.pending && key === drawnKey && !moveFocus) return;
    const active = doc.activeElement as HTMLElement | null;
    const restore = moveFocus || (active && root.contains(active));
    const pressed = moveFocus ? undefined : active?.dataset.action;
    const category = moveFocus ? undefined : active?.dataset.category;
    moveFocus = false;
    drawnKey = key;
    setShown(root, true);
    const row=rowList[model.row];
    if(focusSlot && (!row || (!row.mech && !model.accepts(row,held)))){
      focusSlot=false;
      options.onCursor?.(-1);
    }
    view.render({souls:!!world.souls,item:model.item,held,selected:focusSlot?model.row:-1,rows:rowList,wallet,
      offers:stock?.items,prices:list.map(i=>i.price),map,blocked,
      message:message || (blocked && !focusSlot ? "No free slot" : stock?.message ?? ""),
      confirming:!!model.confirm,refused:model.refused});
    if(restore){
      const selector=focusSlot?'[data-row="'+model.row+'"]':'[data-offer="'+model.item+'"]';
      // A redraw keeps a pressed action's button until the player confirms or leaves it.
      const target=(pressed ? root.querySelector<HTMLElement>('[data-action="'+pressed+'"]:enabled') : null)
        ?? (category ? root.querySelector<HTMLElement>('[data-category="'+category+'"]:enabled') : null)
        ?? root.querySelector<HTMLElement>(selector);
      if(target!==doc.activeElement)target?.focus({preventScroll:true});
    }
  };

  return withStockKeys({
    model,
    get isOpen() {
      return model.isOpen;
    },
    open: () => {
      options.onOpen?.();
      const active = doc.activeElement as HTMLElement | null;
      returnFocus = active && active !== doc.body && !active.closest("[hidden]") ? active : null;
      model.open();
      moveFocus = true;
      // Make navigation and its focus target available to the very next key.
      if (lastWorld) draw(lastWorld);
    },
    close: closeShop,
    flushFocus() {
      if (moveFocus && lastWorld && model.isOpen) draw(lastWorld);
    },
    handleLetter: (letter) => model.handleLetter(letter),
    handleAction: navigate,
    onEvents(_events: readonly SimEvent[], world: World): void {
      model.setWorld(world);
    },
    frame(world: World, _info: FrameInfo): void {
      lastWorld = world;
      model.setWorld(world);
      // Shop mode lives in prep and breaks only (the warning closes it).
      if (model.isOpen && !canShop(world.phase)) model.close();
      if (model.confirm !== null && model.confirm.until < (options.now?.() ?? globalThis.performance?.now() ?? 0)) {
        model.confirm = null;
        model.message = "";
      }
      if (!model.isOpen || !options.covered?.()) draw(world);
    },
    dispose(): void {
      model.close();
      view.dispose();
      root.remove();
    },
  }, seat, sink, () => {
    const active = doc.activeElement;
    // Arrow navigation can move the cursor before the next frame moves DOM focus.
    return !focusSlot && !noFreeSlot() && (!active || active === doc.body || (root.contains(active) && active.matches("[data-offer]")));
  }, options.stockFeedback);
}
