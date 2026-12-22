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
import { createShopView } from "./shop-view";
import { trackFocus } from "./theme/art-css";
import { CURRENCY_NAME } from "./currency";
import type { UiSound } from "../audio/hooks";
import type { CommandSink, FrameInfo, Presenter } from "../app/contracts";
import type { ShopModePanel } from "../app/input-router";
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { SHOP_ITEMS } from "../content/data/economy";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { CONSUMABLES, MECHANISMS, SHOP_MODE, SURVIVAL, matchMode, type KeyAction } from "../content/rules";
import type { ConsumableId, MechanismId, MechSlotKind, Phase, SimCommand, SimEvent, World } from "../content/types";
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

export function itemPrice(world: World, seat: number, id: ShopItemId): number {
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
  readonly until: number;
}

export interface ShopModeModelOptions {
  readonly keymap?: () => Readonly<Record<string, string>>;
  /** Wall clock (ms) for the second-press window; performance.now by default. */
  readonly now?: () => number;
  /** The cursor moved to mechanism slot `index` (−1: no mechanism slot, or closed): the stage highlights it. */
  readonly onCursor?: (index: number) => void;
  readonly onSound?: (id: UiSound) => void;
}

export class ShopModeModel implements ShopModePanel {
  isOpen = false;
  /** Item cursor (index into shopItems()) and row cursor (index into shopRows()). */
  item = 0;
  row = 0;
  message = "";
  confirm: Confirm | null = null;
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

  private slotKeys(): string {
    return slotKeys(this.options.keymap?.() ?? {});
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

  accepts(row: ShopRow, item = this.item): boolean {
    const id = shopItems()[item];
    return id !== undefined && isMechanism(id) && row.kind === "mech" && row.mech === null &&
      slotAccepts(id, row.slotKind, matchMode(this.world?.header ?? {}) === "survival");
  }

  handleLetter(_letter: string): boolean {
    return false;
  }

  /** Points the item cursor at `index` (mouse). */
  pick(index: number): void {
    const items = shopItems();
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

  private send(command: SimCommand, message: string): void {
    this.sink(command);
    this.message = message;
    this.confirm = null;
  }

  private enter(): void {
    const items = shopItems();
    const id = items[this.item];
    const row = this.rows()[this.row];
    if (id === undefined || row === undefined || !this.world) return;
    const cost = " (" + uiNumber(itemPrice(this.world, this.seat, id)) + " " + CURRENCY_NAME + ")";
    if (!isMechanism(id)) {
      this.send({ type: "buy", seat: this.seat, item: id }, "Buy " + itemName(id) + cost);
      return;
    }
    if (row.kind !== "mech") {
      this.message = "Choose a mechanism slot (" + this.slotKeys() + "): " + itemName(id);
      return;
    }
    if (row.mech !== null) {
      const map = this.options.keymap?.() ?? {};
      this.message = "Slot " + (row.index + 1) + " contains " + itemName(row.mech) + ": " + keyCap(keyFor("upgrade", map)) + " upgrade, " + keyCap(keyFor("sell", map)) + " sell";
      return;
    }
    if (!slotAccepts(id, row.slotKind, matchMode(this.world?.header ?? {}) === "survival")) {
      this.message = itemName(id) + " requires " + SLOT_KIND_NAMES[slotKindFor(id)] + ", slot " + (row.index + 1) + " is " + SLOT_KIND_NAMES[row.slotKind ?? "post"];
      return;
    }
    this.send({ type: "place", seat: this.seat, slot: row.index, mech: id }, "Place " + itemName(id) + " · slot " + (row.index + 1) + cost);
  }

  /** = and -: the first press asks, the second on the same slot within SHOP_MODE.confirmMs does it (canon §5.1, D45). */
  private twice(action: "upgrade" | "sell"): void {
    const row = this.rows()[this.row];
    if (row === undefined || row.kind !== "mech" || row.mech === null) {
      this.message = "Choose a built mechanism (" + this.slotKeys() + ")";
      this.confirm = null;
      return;
    }
    if (action === "upgrade" && row.upgradeCost === null) {
      this.message = itemName(row.mech) + " is at maximum level";
      this.confirm = null;
      return;
    }
    const now = this.now();
    const pending = this.confirm;
    if (pending !== null && pending.action === action && pending.row === this.row && now <= pending.until) {
      const name = itemName(row.mech);
      if (action === "upgrade") this.send({ type: "upgrade", seat: this.seat, slot: row.index }, "Upgrade " + name + " to level " + (row.level + 1));
      else this.send({ type: "sell", seat: this.seat, slot: row.index }, "Sell " + name);
      return;
    }
    this.options.onSound?.("ui-confirm");
    const cap = keyCap(keyFor(action, this.options.keymap?.() ?? {}));
    this.confirm = { action, row: this.row, until: now + SHOP_MODE.confirmMs };
    if (action === "upgrade") {
      const price = row.upgradeCost;
      this.message = "Press " + cap + " again to upgrade " + itemName(row.mech) + " to level " + (row.level + 1) + (price === null ? "" : " (" + uiNumber(price) + " " + CURRENCY_NAME + ")");
    } else {
      this.message = "Press " + cap + " again to sell " + itemName(row.mech) + " (refund " + uiNumber(row.refund) + " " + CURRENCY_NAME + ")";
    }
  }
}

// ── The panel ───────────────────────────────────────────────────────────────

export type ShopModeOptions = ShopModeModelOptions & { onOpen?: () => void };

export type ShopModePresenter = ShopModePanel & Presenter & { readonly model: ShopModeModel };

function slotKeys(map: Readonly<Record<string, string>>): string {
  return keyCap(keyFor("arrow-up", map)) + " " + keyCap(keyFor("arrow-down", map));
}

function shopKeysText(map: Readonly<Record<string, string>>): string {
  const cap = (action: KeyAction) => keyCap(keyFor(action, map));
  return `${cap("arrow-left")} ${cap("arrow-right")} item · ${slotKeys(map)} slot · ${cap("enter")} buy/place · ${cap("upgrade")} upgrade twice · ${cap("sell")} sell twice · Esc close`;
}

export const SHOP_KEYS_TEXT = shopKeysText({});

export function createShopMode(host: HTMLElement, sink: CommandSink, seat: number, options: ShopModeOptions = {}): ShopModePresenter {
  const model = new ShopModeModel(sink, seat, options);
  const doc = host.ownerDocument;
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
  const heading = () => doc.documentElement?.dataset.keyHints === "off" ? "Shop" : "Shop " + keyCap(keyFor("shop", map));
  const title = el(doc, "span", "ic-shop__title", heading());
  head.append(title);
  const view=createShopView(root,head,{
    tab(index){ held=-1; focusSlot=false; model.pick(index); model.message=""; moveFocus=true; options.onCursor?.(-1); },
    item:selectItem,row:activate,
    focusItem(index){ focusSlot=false; if(index!==model.item) model.pick(index); },
    focusRow(index){
      focusSlot=true;
      if(held>=0 && model.item!==held)model.pick(held);
      if(index!==model.row)model.point(index);
    },
  });
  host.append(root);
  let drawnKey = "";
  let held = -1;
  let focusSlot = false;
  let moveFocus = false;

  function selectItem(index: number): void {
    model.pick(index);
    const target = model.rows().findIndex(row => model.accepts(row));
    focusSlot = target >= 0;
    held = focusSlot ? index : -1;
    if (focusSlot) {
      model.point(target);
      model.message = "";
    } else model.handleAction("enter");
    moveFocus = true;
  }

  function activate(index: number): void {
    model.point(index);
    if (held >= 0) model.pick(held);
    // Built slots are for upgrade/sell. A consumable is only bought on its item.
    if (held >= 0 || isMechanism(shopItems()[model.item]!)) model.handleAction("enter");
    held = -1;
    focusSlot = false;
    moveFocus = true;
  }

  function navigate(action: KeyAction): boolean {
    const active=doc.activeElement as HTMLElement|null;
    if((action==="enter"||action==="ultimate") && active?.matches('[role="tab"]') && root.contains(active)){
      active.click(); return true;
    }
    if (action === "escape") return model.handleAction(action);
    if (action === "enter") {
      if (focusSlot || (model.rows()[model.row]?.mech && !doc.activeElement?.matches(".ic-shop__item"))) activate(model.row);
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
      if (drawnKey !== "") setShown(root, false);
      held = -1;
      focusSlot = moveFocus = false;
      drawnKey = "";
      return;
    }
    const current = options.keymap?.() ?? map;
    if (current !== map || title.textContent !== heading()) {
      map = current;
      setText(title, heading());
      drawnKey="";
    }
    const list = shopItems().map(id => ({ id, price: itemPrice(world, seat, id) }));
    const rowList = model.rows();
    const wallet = linhSaOf(world, seat);
    const key = [held, focusSlot, model.item, model.row, model.message, model.confirm?.action ?? "", wallet, list.map(item => item.price).join(","), rowList.map(rowLabel).join("|")].join("/");
    if (key === drawnKey && !moveFocus) return;
    const restore = moveFocus || (doc.activeElement && root.contains(doc.activeElement));
    moveFocus = false;
    drawnKey = key;
    setShown(root, true);
    const row=rowList[model.row];
    if(focusSlot && (!row || (!row.mech && !model.accepts(row,held)))){
      focusSlot=false;
      options.onCursor?.(-1);
    }
    view.render({item:model.item,held,selected:focusSlot?model.row:-1,rows:rowList,wallet,
      prices:list.map(i=>i.price),map,message:model.message,confirming:!!model.confirm});
    if(restore){
      const selector=focusSlot?'[data-row="'+model.row+'"]':'[data-item="'+shopItems()[model.item]+'"]';
      const current=root.querySelector<HTMLElement>(selector);
      current?.focus({preventScroll:true});
      if(current)view.reveal(current);
    }
  };

  return {
    model,
    get isOpen() {
      return model.isOpen;
    },
    open: () => { options.onOpen?.(); model.open(); moveFocus=true; },
    close: () => { held=-1; focusSlot=false; model.close(); setShown(root, false); drawnKey = ""; },
    handleLetter: (letter) => model.handleLetter(letter),
    handleAction: navigate,
    onEvents(_events: readonly SimEvent[], world: World): void {
      model.setWorld(world);
    },
    frame(world: World, _info: FrameInfo): void {
      model.setWorld(world);
      // Shop mode lives in prep and breaks only (the warning closes it).
      if (model.isOpen && !canShop(world.phase)) model.close();
      if (model.confirm !== null && model.confirm.until < (options.now?.() ?? globalThis.performance?.now() ?? 0)) {
        model.confirm = null;
        model.message = "";
      }
      draw(world);
    },
    dispose(): void {
      model.close();
      view.dispose();
      root.remove();
    },
  };
}
