import { shopRelic } from "./shop-relic";
import { npcReaction } from "./npc";
import type { Rank } from "../content/data/shop-ranks";
import { paperSheet, type PaperRoute } from "./paper-ink";
import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { CONSUMABLES, SIM, SURVIVAL, type KeyAction } from "../content/rules";
import {
  MECHANISM_IDS,
  isMechanism,
  itemName,
  shopItems,
  slotAccepts,
  slotKindFor,
  type ShopItemId,
  type ShopRow,
} from "./shop-mode";
import { keyFor, type Keymap } from "./settings/model";
import { el, keyCap, motionReduced, setText, uiNumber } from "./skin";
import { keyLegend } from "./key-legend";
import type { World, SimCommand } from "../content/types";

interface Category {
  key: string;
  label: string;
  ids: readonly ShopItemId[];
}
export const SHOP_CATEGORIES: readonly Category[] = [
  {
    key: "mechanisms",
    label: "Escort",
    get ids() {
      return MECHANISM_IDS;
    },
  },
  { key: "pills", label: "Pouch", ids: ["hoi-xuan-dan", "kim-than-phu", "loi-hoa-phu"] },
];
export const categoryOf = (id: ShopItemId) => SHOP_CATEGORIES.find((c) => c.ids.includes(id))?.key;
const base = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/";
export const itemIcon = (id: ShopItemId, size: 64 | 128) => base + "icons-xu04/" + size + "/shop-" + id + ".webp";
export const shortfall = (price: number, wallet: number) => Math.max(0, price - wallet);

export function itemDescription(id: ShopItemId, e = isMechanism(id) ? MECHANISM_DEFS[id].effect : CONSUMABLE_DEFS[id].effect, survival = false) {
  switch (e.kind) {
    case "strip":
      if (survival) {
        const stakes = SURVIVAL.escort.kiemThung;
        return `Radius: ${stakes.radiusMm / 1000} m around you. Slows ground beasts by ${stakes.slowPct}% and hits each second.`;
      }
      return `Strip: ${e.lengthMm / 1000} × ${e.widthMm / 1000} m. Slows ground beasts by ${e.slowPct}% and hits each second.`;
    case "chain": {
      const rule = survival ? SURVIVAL.escort.loiPhu : e;
      const targets = "chains" in rule ? rule.chains : rule.targets;
      return `Every ${rule.everyMs / 1000} s, hits up to ${targets} ground beasts within ${rule.rangeMm / 1000} m.`;
    }
    case "snare": {
      const rule = survival ? SURVIVAL.escort.phongAn : e;
      return `Every ${rule.everyMs / 1000} s, traps a beast within ${rule.rangeMm / 1000} m. Lowers Posture. Holds it for up to ${rule.holdMs / 1000} s.`;
    }
    case "heal":
      return `Restores ${e.pct}% health over ${e.durationMs / 1000} s.`;
    case "shield":
      return `Shield: ${e.pct}% of max health for ${e.durationMs / 1000} s.`;
    case "bomb":
      return `Blast radius: ${e.radiusMm / 1000} m. Aim anywhere on the field. Auto-target: ${e.rangeMm / 1000} m.`;
  }
}
export function itemUse(id: ShopItemId, map: Keymap = {}, survival = false, slots: number = CONSUMABLES.slots, souls = false) {
  if (isMechanism(id)) return "Fits: " + (survival ? "any escort slot" : slotKindFor(id) === "strip" ? "ground strip" : "post");
  const actions = souls ? ["soul-item-1", "soul-item-2", "soul-item-3"] as const : ["item-1", "item-2", "item-3"] as const;
  return "Use with " + actions.slice(0, slots).map(action => keyCap(keyFor(action, map))).join(" / ");
}

export function visibleRows(rows: readonly ShopRow[], armed: ShopItemId | null, survival = false) {
  const result: ({ row: ShopRow; index: number } | { group: string })[] = [];
  let empty = 0,
    pouch = 0;
  rows.forEach((row, index) => {
    if (row.kind === "item" && !row.item) pouch++;
    else if (row.kind === "mech" && !row.mech && !(armed && isMechanism(armed) && slotAccepts(armed, row.slotKind, survival)))
      empty++;
    else result.push({ row, index });
  });
  if (empty) result.push({ group: "+" + empty + (armed ? " other empty" : " empty") + (survival ? " escort" : "") + (empty === 1 ? " slot" : " slots") });
  if (pouch) result.push({ group: "+" + pouch + (pouch === 1 ? " empty pouch slot" : " empty pouch slots") });
  return result;
}

// Display metadata only. Prices, effects and slot compatibility belong to the simulation.
// SHOP_V2 includes the original text in the replay hash. Keep display copy here.
const GOODS = {
  "kiem-thung": ["afterglow-blades", "Control", "Common", {
    Common: "Slows and hits beasts", Rare: "Pushes beasts back", Epic: "Pushes and pins beasts",
  }],
  "loi-phu-tru": ["storm-verse", "Attack", "Rare", {
    Common: "Hits nearby beasts", Rare: "Lightning slows each target", Epic: "Slows and hits land and flying beasts",
  }],
  "phong-an-vong": ["binding-lattice", "Control", "Rare", {
    Common: "Traps one beast", Rare: "Hurts the trapped beast", Epic: "Hurts one beast and slows others nearby",
  }],
  "hoi-xuan-dan": ["jade-dew", "Heal", "Common", {
    Common: "Heals over time", Rare: "Heals and adds a shield", Epic: "Heals now and over time. Stronger shield.",
  }],
  "kim-than-phu": ["unbroken-barrier", "Guard", "Common", {
    Common: "Shields you", Rare: "Shields you. Heals if no healing is active.", Epic: "Shields and pushes. Heals if no healing is active.",
  }],
  "loi-hoa-phu": ["talisman-pouch", "Talisman", "Rare", {
    Common: "Hits at a distance", Rare: "Pushes and traps beasts", Epic: "Stronger blast pushes and traps beasts",
  }],
} as const satisfies Record<ShopItemId, readonly [string, string, Rank, Record<Rank, string>]>;

interface State {
  souls: boolean;
  item: number;
  held: number;
  selected: number;
  rows: ShopRow[];
  wallet: number;
  prices: number[];
  offers?: { id: ShopItemId; rank: Rank }[];
  map: Keymap;
  message: string;
  confirming: boolean;
  refused: boolean;
  /** Nothing can take the chosen item: Buy is off. */
  blocked?: boolean;
}
interface Events {
  route?: PaperRoute;
  tab(index: number): void;
  item(index: number): void;
  row(index: number): void;
  focusItem?(index: number): void;
  focusRow?(index: number): void;
  act(action: "upgrade" | "sell"): void;
  close(): void;
}

// Survival's cursor visits only the three escorts. Snapshot the pouch separately
// so an in-place count change can also be detected by the two presenters.
export function carriedRows(rows: ShopRow[], world: World, seat: number) {
  if (!rows[0]?.escort) return rows;
  const pouch = world.consumables?.seats[seat]?.slots ?? [];
  return rows.concat(pouch.map(({ item, count }, index): ShopRow => ({
    kind: "item", index, item, count, slotKind: null, mech: null, level: 0,
    paid: 0, sameBreak: false, upgradeCost: null, refund: 0,
  })));
}

export function createShopView(root: HTMLElement, head: HTMLElement, events: Events) {
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  const keyboard = root.classList.contains("ic-shopmode");
  const div = (name: string, text?: string) => el(doc, "div", "ic-shop__" + name, text);
  const span = (name: string, text?: string) => el(doc, "span", "ic-shop__" + name, text);
  const picture = (id: ShopItemId, cls: string) => {
    const img = el(doc, "img", "ic-shop__" + cls);
    img.alt = "";
    img.decoding = "sync";
    img.src = base + "shop/" + GOODS[id][0] + "-192.webp";
    return img;
  };
  function button(cls: string, click: () => void) {
    const b = el(doc, "button", "ic-shop__" + cls);
    b.type = "button";
    b.dataset.tier = "quiet";
    b.onclick = click;
    return b;
  }
  const coin = () => {
    const icon = span("coin");
    icon.style.maskImage = 'url("' + base + 'scenes/spirit-sand.webp")';
    return icon;
  };
  const painting = el(doc, "div", "ic-painting");
  painting.setAttribute("aria-hidden", "true");
  const time = span("time"), balance = span("money"), amount = span("amount");
  balance.append(coin(), amount);
  time.setAttribute("role", "timer");
  head.append(time, balance);
  const tabs = div("tabs"), goods = div("goods"), slots = div("slots");
  const detail = div("detail"), message = div("msg"), keys = div("legend");
  const relic = shopRelic(doc, base + "shop/");
  const details = div("copy");
  detail.append(relic.slot, details);
  goods.classList.add("pi-grid");
  detail.classList.add("pi-detail");
  const buy = button("buy", () => {
    if (!state) return;
    if (state.held < 0) events.item(state.item);
    else {
      const slot = slots.querySelector<HTMLButtonElement>("[data-target].is-cursor, [data-target]:focus")
        ?? slots.querySelector<HTMLButtonElement>("[data-target]");
      slot?.click();
    }
  });
  buy.classList.add("pi-primary");
  const close = button("close", events.close);
  for (const b of [buy, close]) b.dataset.action = b === buy ? "buy" : "close";
  tabs.setAttribute("role", "tablist");
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  root.dataset.scene = "shop";
  const paper = paperSheet(root, "shop", events.route);
  const page = div("page");
  const priceTag = span("tag");
  const purchase = div("purchase");
  purchase.append(buy, priceTag);
  const carried = div("carry");
  carried.append(div("section", "Carried"), slots);
  root.append(painting, page);
  page.append(head, tabs, goods, detail, carried, message, purchase, close, keys);
  const legend = (map: Keymap) => keyLegend(keys, keyboard ? "shop" : "drawer", map);
  function clock(world: World) {
    const left = world.phaseEndsAt >= 0 ? Math.max(0, Math.ceil((world.phaseEndsAt - world.tick) / SIM.tickHz)) : -1;
    setText(time, (world.phase === "break" ? "Between waves" : "Preparation") + (left >= 0 ? " · " + left + " s" : ""));
  }
  function cursor(b: HTMLElement) {
    b.classList.add("is-cursor");
    b.setAttribute("aria-current", "true");
  }
  let state: State | undefined;
  let previous: State | undefined;
  let frame = 0;
  let displayed = 0;
  let denied: number | "upgrade" | undefined;
  const reduced = () => motionReduced(doc.documentElement);
  function attempt(command: SimCommand) {
    if (!previous) return;
    if (command.type === "upgrade") {
      if ((previous.rows[command.slot]?.upgradeCost ?? 0) > previous.wallet) denied = "upgrade";
    } else if (command.type === "buy" || command.type === "place") {
      const id = command.type === "buy" ? command.item : command.mech;
      const index = command.offer ?? shopItems().indexOf(id);
      if (previous.prices[index]! > previous.wallet) denied = index;
    }
  }
  function reset() {
    state = undefined;
    relic.reset();
    paper.close();
    if (frame) win?.cancelAnimationFrame(frame);
    frame = 0;
    denied = previous = undefined;
    root.querySelectorAll(".ic-shop__flight").forEach(node => node.remove());
  }
  function feedback(s: State) {
    const old = previous;
    previous = s;
    const animate = win?.requestAnimationFrame && !reduced();
    const change = (value: number) => setText(amount, uiNumber(displayed = Math.round(value)));
    balance.setAttribute("aria-label", uiNumber(s.wallet) + " Gold");
    if (!animate || !old || old.wallet < s.wallet) {
      if (frame) win?.cancelAnimationFrame(frame);
      frame = 0;
      change(s.wallet);
      if (animate && old && old.wallet < s.wallet)
        balance.animate?.([{scale:1}, {scale:1.09}, {scale:1}], 220);
    } else if (old.wallet > s.wallet) {
      if (frame) win.cancelAnimationFrame(frame);
      if (s.rows.some((row,i) => {
        const before = old.rows[i];
        return before && ((row.mech && row.mech!==before.mech) || row.level>before.level || row.count>before.count);
      })) npcReaction(doc,"shop");
      const from = displayed, start = win.performance.now();
      const count = (now: number) => {
        const progress = Math.min(1, Math.max(0, (now - start) / 240));
        change(from + (s.wallet - from) * progress);
        frame = progress < 1 ? win.requestAnimationFrame(count) : 0;
      };
      frame = win.requestAnimationFrame(count);
      s.rows.forEach((row, i) => {
        const before = old.rows[i], id = row.item ?? row.mech;
        if (!id || !before || (row.mech === before.mech && row.count <= before.count && row.level <= before.level)) return;
        const src = goods.querySelector<HTMLElement>('[data-item="' + id + '"] img');
        const dst = slots.querySelector<HTMLElement>('[data-row="' + i + '"]');
        if (!src?.animate || !dst) return;
        const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect(), box = root.getBoundingClientRect();
        const fly = picture(id, "flight");
        fly.style.cssText = 'left:' + (a.left-box.left) + 'px;top:' + (a.top-box.top) + 'px;width:' + a.width + 'px';
        root.append(fly);
        const dx = b.x - a.x + (b.width - a.width)/2, dy = b.y - a.y + (b.height - a.height)/2;
        const motion = fly.animate([{ transform: "none" }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.42)' }],
          { duration: 240, easing: "ease-in-out" });
        motion.onfinish = motion.oncancel = () => fly.remove();
      });
    }
    if (denied !== undefined && animate) {
      const price = denied === "upgrade" ? root.querySelector<HTMLElement>('[data-action="upgrade"]') : priceTag;
      price?.animate?.([{translate:"0"}, {translate:"-4px"}, {translate:"4px"}, {translate:"0"}], 180);
    }
    denied = undefined;
  }

  function render(s: State) {
    paper.open();
    state = s;
    const ids = s.offers?.map(o => o.id) ?? shopItems(), current = ids[s.item]!, armed = ids[s.held];
    const survival = !!s.rows[0]?.escort;
    const built = s.rows[s.selected]?.mech ? s.rows[s.selected] : undefined;
    const pouch = s.rows.filter(r => r.kind === "item");
    legend(s.map);
    const cap = (action: KeyAction) => el(doc, "kbd", "ic-key-hint", keyCap(keyFor(action, s.map)));
    buy.replaceChildren(...(keyboard ? [cap("enter")] : []), armed ? "Place" : "Buy");
    close.replaceChildren(cap("escape"), "Close");
    message.textContent = s.message;
    message.classList.toggle("is-confirm", s.confirming && !s.refused);
    message.classList.toggle("is-refused", s.refused);
    buy.disabled = !!built || !!s.blocked;
    purchase.hidden = !!built;
    priceTag.replaceChildren(coin(), uiNumber(s.prices[armed ? s.held : s.item]!));
    priceTag.classList.toggle("is-poor", s.prices[armed ? s.held : s.item]! > s.wallet);
    tabs.replaceChildren(...SHOP_CATEGORIES.map(c => {
      const first = ids.findIndex(id => c.ids.includes(id));
      const tab = button("tab", () => events.tab(first));
      tab.disabled = first < 0;
      tab.dataset.category = c.key;
      tab.append(span("category", c.label));
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(categoryOf(current) === c.key));
      return tab;
    }));

    // The brush marks what Buy acts on. Hover and focus only describe an item.
    const chosen = built?.mech ?? armed ?? current;
    function heading(id: ShopItemId, rank: string, saleRank: Rank) {
      relic.show(id, GOODS[id][0], saleRank);
      const grade = span("grade", rank);
      grade.dataset.rarity = rank.split(" ",1)[0]!;
      return [grade, el(doc, "h2", "ic-shop__about", itemName(id))];
    }
    function line(label: string, value: string) {
      const row = div("line", label);
      row.append(el(doc, "strong", "", value));
      return row;
    }
    function preview(index = s.item) {
      // Hiding the shop can dispatch mouseleave after reset or a new visit.
      if (state !== s || built) return;
      const k = armed ? s.held : index;
      const shown = ids[k]!;
      const need = shortfall(s.prices[k]!, s.wallet);
      const use = itemUse(shown, s.map, survival, pouch.length, s.souls);
      const owned = s.rows.some(r => r.mech === shown || (r.item === shown && r.count));
      const [, category, rarity, effects] = GOODS[shown];
      const offer = s.offers?.[k];
      const effect = offer ? effects[offer.rank] : itemDescription(shown, undefined, survival);
      const lead = effect.split(" ",1)[0]!;
      const copy = div("description");
      copy.append(el(doc, "strong", "", lead), effect.slice(lead.length));
      const fit = isMechanism(shown) ? line("Fits", use.slice(6)) : line("Use with", use.slice(9));
      if (!isMechanism(shown)) fit.classList.add("ic-key-hint");
      const saleRank = offer?.rank ?? rarity;
      const grade = saleRank + (owned ? "  ·  Owned" : "");
      details.replaceChildren(...heading(shown, grade, saleRank), line("Category",category), fit, copy);
      if (need) details.append(span("short", "Need " + need + " more Gold"));
      // Hover never arms or buys. Return to the real target as the pointer leaves.
      if (k !== s.item && !armed) {
        const peek = span("peek", "Preview · " + uiNumber(s.prices[k]!) + " Gold");
        details.append(peek);
      }
    }
    buy.onfocus = () => preview();
    if (built?.mech) {
      details.replaceChildren(...heading(built.mech, "Owned  ·  Level " + built.level, built.rank ?? GOODS[built.mech][2]));
      for (const action of ["upgrade", "sell"] as const) {
        const b = button("act", () => events.act(action));
        b.dataset.action = action;
        b.disabled = action === "upgrade" && built.upgradeCost === null;
        const cost = action === "upgrade" ? built.upgradeCost : built.refund;
        if (keyboard && !b.disabled) b.append(cap(action));
        b.append(b.disabled ? "Max level" : action === "upgrade" ? "Upgrade" : "Sell");
        if (cost !== null) {
          const price = span("quote");
          price.append(coin(), uiNumber(cost));
          if (action === "upgrade" && cost > s.wallet) price.classList.add("is-poor");
          b.append(price);
        }
        details.append(b);
      }
    }
    goods.replaceChildren(...ids.map((id, k) => {
      const cost = s.prices[k]!, need = shortfall(cost, s.wallet);
      const [, category, baseRank, effects] = GOODS[id];
      const offer = s.offers?.[k];
      const rarity = offer?.rank ?? baseRank;
      const b = button("item", () => events.item(k));
      b.dataset.item = id;
      b.classList.add("pi-tile");
      b.dataset.rank = rarity;
      b.dataset.offer = String(k);
      b.classList.toggle("is-chosen", id === chosen && (!s.offers || k === (armed ? s.held : s.item)));
      if (keyboard && s.selected < 0 && k === s.item) cursor(b);
      if (isMechanism(id)) b.setAttribute("aria-pressed", String(k === s.held));
      const meta = span("meta"), type = span("type", category), rank = span("rank");
      type.dataset.type = category;
      rank.dataset.rarity = rarity;
      rank.append(span("pips", rarity === "Epic" ? "◆◆◆" : rarity === "Rare" ? "◆◆◇" : "◆◇◇"), rarity);
      meta.append(type, rank);
      const owned = s.rows.filter(r => r.mech === id || (r.item === id && r.count > 0));
      const full = !isMechanism(id) && (owned.length ? owned.every(r => r.count >= CONSUMABLES.stack)
        : !pouch.some(r => !r.item || !r.count));
      const status = full ? (owned.length ? "Stack full" : "Pouch full") : owned.length ? "✓ Owned" : "";
      // The word sits on the wide part of the brush. Beside "Need N more" only its tick fits.
      if (status) b.append(span("mark",full ? "Full" : "•"));
      const copy = span("effect");
      const effect = effects[offer?.rank ?? "Common"];
      if (offer) copy.textContent = effect;
      else {
        const verb = effect.split(" ", 1)[0]!;
        copy.append(el(doc, "strong", "", verb), effect.slice(verb.length));
      }
      const price = span("price"), line = span("cost");
      price.append(coin(), uiNumber(cost));
      line.append(price);
      if (need) {
        b.classList.add("is-poor");
        if (!full) line.append(span("need", "Need " + need + " more"));
      }
      if (status && (full || !need)) line.append(span(full ? "full" : "owned", status));
      const info = span("info");
      info.append(el(doc, "b", "ic-shop__name", itemName(id)), meta, copy, line);
      info.classList.add("ic-shop__sr");
      b.append(picture(id, "icon"), info);
      const use = isMechanism(id) || doc.documentElement.dataset.keyHints !== "off"
        ? itemUse(id, s.map, survival, pouch.length, s.souls) : "";
      b.setAttribute("aria-label", [itemName(id), category, rarity, offer ? effect : itemDescription(id, undefined, survival), use,
        cost + " Gold", need ? "Need " + need + " more Gold" : "", status].filter(Boolean).join(", "));
      if (keyboard) b.onmousedown = e => e.preventDefault();
      b.onfocus = () => { events.focusItem?.(k); preview(k); };
      b.onmouseenter = () => preview(k);
      b.onmouseleave = () => preview(Number((doc.activeElement as HTMLElement)?.dataset?.offer ?? s.item));
      return b;
    }));
    slots.replaceChildren(...s.rows.map((row, i) => {
      const id = row.mech ?? row.item;
      const b = button("slot", () => events.row(i));
      b.dataset.row = String(i);
      b.dataset.kind = row.escort ? "escort" : row.kind === "item" ? "pouch" : row.slotKind!;
      const label = (row.escort ? "Escort" : row.kind === "item" ? "Pouch" : row.slotKind === "strip" ? "Ground strip" : "Post")
        + " " + (row.index + 1);
      b.setAttribute("aria-label", label + " · " + (id ? itemName(id) + (row.mech ? " · Level " + row.level : " ×" + row.count) : "Empty"));
      if (id) {
        b.append(picture(id, "small"), span("badge", row.mech ? "L" + row.level : "×" + row.count));
        b.disabled = !!armed || !row.mech;
        if (!keyboard && row.mech) b.setAttribute("aria-pressed", String(i === s.selected));
      } else {
        b.append(span("empty", "Empty"));
        b.disabled = !armed || !isMechanism(armed) || row.kind !== "mech" || !slotAccepts(armed, row.slotKind, survival);
        if (!b.disabled) b.dataset.target = "true";
        b.append(span("badge", row.escort ? "Escort" : row.kind === "item" ? "Pouch" : row.slotKind === "strip" ? "Strip" : "Post"));
      }
      if (keyboard && i === s.selected) cursor(b);
      if (keyboard) b.onmousedown = e => e.preventDefault();
      b.onfocus = () => events.focusRow?.(i);
      return b;
    }));
    preview();
    feedback(s);
  }
  return { render, legend, clock, attempt, reset, dispose: reset, get pending() { return denied !== undefined; } };
}
