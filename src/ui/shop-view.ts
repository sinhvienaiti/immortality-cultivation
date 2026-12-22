import { MECHANISM_DEFS } from "../content/data/mechanisms";
import { CONSUMABLE_DEFS } from "../content/data/consumables";
import { CONSUMABLES, MECHANISMS, type KeyAction } from "../content/rules";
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
import { el, keyCap, uiNumber } from "./skin";
import { keyLegend } from "./key-legend";
import { watchScrollEdges } from "./theme/art-css";

interface Category {
  key: string;
  label: string;
  ids: readonly ShopItemId[];
  icon: ShopItemId;
}
export const SHOP_CATEGORIES: readonly Category[] = [
  {
    key: "mechanisms",
    label: "Mechanisms",
    get ids() {
      return MECHANISM_IDS;
    },
    icon: "kiem-thung",
  },
  { key: "pills", label: "Pills", ids: ["hoi-xuan-dan"], icon: "hoi-xuan-dan" },
  { key: "talismans", label: "Talismans", ids: ["kim-than-phu", "loi-hoa-phu"], icon: "loi-hoa-phu" },
];
export const categoryOf = (id: ShopItemId) => SHOP_CATEGORIES.find((c) => c.ids.includes(id))?.key;
const base = (import.meta.env?.BASE_URL ?? "/") + "assets/immortality-cultivation/ui/";
export const itemIcon = (id: ShopItemId, size: 64 | 128) => base + "icons-xu04/" + size + "/shop-" + id + ".webp";
export const shortfall = (price: number, wallet: number) => Math.max(0, price - wallet);

export function itemDescription(id: ShopItemId, e = isMechanism(id) ? MECHANISM_DEFS[id].effect : CONSUMABLE_DEFS[id].effect) {
  switch (e.kind) {
    case "strip":
      return `Slows foes on a ${e.lengthMm / 1000} × ${e.widthMm / 1000} m strip by ${e.slowPct}% and wounds them each second.`;
    case "chain":
      return `Every ${e.everyMs / 1000} s, lightning arcs to up to ${e.targets} foes within ${e.rangeMm / 1000} m.`;
    case "snare":
      return `Every ${e.everyMs / 1000} s, binds a foe within ${e.rangeMm / 1000} m for ${e.holdMs / 1000} s and wears down its Posture.`;
    case "heal":
      return `Restores ${e.pct}% Health over ${e.durationMs / 1000} s.`;
    case "shield":
      return `Shields ${e.pct}% of your max Health for ${e.durationMs / 1000} s.`;
    case "bomb":
      return `Blasts foes within ${e.radiusMm / 1000} m of a point up to ${e.rangeMm / 1000} m away.`;
  }
}
export function itemUse(id: ShopItemId, map: Keymap = {}, survival = false, slots: number = CONSUMABLES.slots) {
  if (isMechanism(id)) return "Fits: " + (survival ? "any escort slot" : slotKindFor(id) === "strip" ? "ground strip" : "post");
  return "Use with " + Array.from({ length: slots }, (_, i) => keyCap(keyFor(("item-" + (i + 1)) as KeyAction, map))).join(" / ");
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
  if (empty) result.push({ group: "+" + empty + (armed ? " other empty" : " empty") + (survival ? " escort" : "") + " slots" });
  if (pouch) result.push({ group: "+" + pouch + " empty pouch slots" });
  return result;
}

interface State {
  item: number;
  held: number;
  selected: number;
  rows: ShopRow[];
  wallet: number;
  prices: number[];
  map: Keymap;
  message: string;
  confirming: boolean;
}
interface Events {
  tab(index: number): void;
  item(index: number): void;
  row(index: number): void;
  focusItem?(index: number): void;
  focusRow?(index: number): void;
  act?(action: "upgrade" | "sell"): void;
}
export function createShopView(root: HTMLElement, head: HTMLElement, events: Events) {
  const doc = root.ownerDocument;
  const keyboard = !events.act;
  const div = (name: string, text?: string) => el(doc, "div", "ic-shop__" + name, text);
  const tabs = div("tabs"),
    scroll = el(doc, "div", "ic-content ic-shop__scroll"),
    goods = div("row"),
    slots = div("row");
  const detail = div("detail"),
    message = div("msg"),
    keys = div("legend");
  tabs.setAttribute("role", "tablist");
  message.setAttribute("role", "status");
  message.setAttribute("aria-live", "polite");
  const section = div("section", "Your slots");
  const slotScroll = el(doc, "div", "ic-content ic-shop__slots");
  const probe = div("detail");
  probe.setAttribute("aria-hidden", "true");
  scroll.append(goods);
  slotScroll.append(slots);
  root.append(head, tabs, scroll, detail, section, slotScroll, message, keys, probe);
  const unwatchSlots = watchScrollEdges(slotScroll);
  const unwatch = watchScrollEdges(scroll);
  const legend = (map: Keymap) => keyLegend(keys, keyboard ? "shop" : "drawer", map);
  const image = (src: string, cls: string) => {
    const img = el(doc, "img", "ic-shop__" + cls);
    img.alt = "";
    img.onerror = () => img.remove();
    img.src = src;
    return img;
  };
  const plus = () => image(base + "icons-xu04/64/state-empty-plus.webp", "plus");
  const lock = () => image(base + "icons-xu04/64/state-lock.webp", "coin");
  function button(cls: string, click: () => void) {
    const b = el(doc, "button", "ic-btn ic-shop__" + cls);
    b.type = "button";
    b.dataset.tier = "quiet";
    b.onclick = click;
    return b;
  }
  function price(value: number, missing = 0) {
    const p = el(doc, "span", "ic-shop__price");
    p.append(image(base + "results/results-icon.v1-spirit-sand.webp", "coin"));
    if (missing) p.append(lock());
    p.append(uiNumber(value));
    return p;
  }
  const name = (id: ShopItemId) => el(doc, "b", "ic-shop__name", itemName(id));
  function cursor(b: HTMLElement) {
    b.classList.add("is-cursor");
    b.setAttribute("aria-current", "true");
  }
  let anchor: HTMLElement | undefined;
  let measureCards: () => number;
  const height = (e: Element) => e.getBoundingClientRect().height;
  const style = (e: Element) => getComputedStyle(e);
  const gap = (e: Element) => parseFloat(style(e).rowGap);
  const padding = (e: Element) => parseFloat(style(e).paddingTop) + parseFloat(style(e).paddingBottom);
  function layout() {
    if (!anchor || !root.clientHeight) return;
    const selected = anchor;
    const onSlot = slots.contains(selected);
    const slot = slots.querySelector<HTMLElement>(".is-cursor,:focus,[aria-pressed=true]") ?? slots.firstElementChild!;
    root.classList.remove("is-compact");
    detail.classList.remove("no-icon");
    const card = measureCards();
    const fixed = [head, tabs, section, message, keys].filter(e => e.getClientRects().length);
    const available = root.clientHeight - padding(root) - fixed.reduce((sum,e) => sum + height(e), 0)
      - (fixed.length + 1) * gap(root);
    // Reserve the actual wrapped hint even on a currently unfocused item.
    goods.classList.add("measure-hints");
    const row = Math.max(...Array.from(goods.querySelectorAll("[data-item]"), height));
    goods.classList.remove("measure-hints");
    const pad = padding(scroll), slotPad = padding(slotScroll);
    const two = 2 * row + gap(goods) + pad;
    let slotMin = height(slot) + slotPad;
    const compact = available - card - gap(root) - slotMin < two;
    root.classList.toggle("is-compact", compact);
    const previous = compact ? anchor : scroll;
    if (previous.nextElementSibling !== detail) previous.after(detail);
    detail.style.height = compact ? "" : card + "px";
    let goodsMin = two;
    if (compact) {
      const neighbour = anchor.nextElementSibling?.nextElementSibling ?? anchor.previousElementSibling;
      const other = onSlot ? goods.firstElementChild : neighbour;
      const extra = other ? height(other) + (onSlot ? 0 : gap(goods)) : 0;
      const expanded = () => height(selected) + gap(onSlot ? slots : goods) + height(detail);
      if (expanded() + extra + pad + (onSlot ? slotPad : slotMin) > available) detail.classList.add("no-icon");
      if (onSlot) {
        slotMin = expanded() + slotPad;
        goodsMin = Math.min(pad + extra, Math.max(pad, available - slotMin));
      } else {
        goodsMin = expanded() + pad;
        slotMin = Math.min(slotMin, Math.max(slotPad, available - goodsMin));
        goodsMin += Math.min(extra, Math.max(0, available - slotMin - goodsMin));
      }
    }
    scroll.style.minHeight = goodsMin + "px";
    slotScroll.style.minHeight = slotMin + "px";
    // Give the goods their natural extent first. Don't stretch a short slot list.
    const room = available - (compact ? 0 : card + gap(root));
    slotScroll.style.maxHeight = Math.max(slotMin, room - Math.max(goodsMin, height(goods) + pad)) + "px";
    reveal(anchor);
    if (!onSlot) reveal(slot as HTMLElement);
  }
  const observer = doc.defaultView?.ResizeObserver ? new doc.defaultView.ResizeObserver(layout) : undefined;
  for (const node of [root, head, tabs, goods, slots, message, keys, detail]) observer?.observe(node);
  function reveal(node: HTMLElement) {
    const box = goods.contains(node) ? scroll : slots.contains(node) ? slotScroll : null;
    if (!box?.clientHeight) return;
    const viewport = box.getBoundingClientRect(), r = node.getBoundingClientRect();
    const end = node === anchor && box.contains(detail) ? detail.getBoundingClientRect().bottom : r.bottom;
    const top = viewport.top + parseFloat(style(box).scrollPaddingTop);
    const bottom = viewport.bottom - parseFloat(style(box).scrollPaddingBottom);
    box.scrollTop += Math.min(r.top - top, Math.max(0, end - bottom));
  }
  function render(s: State) {
    const ids = shopItems(),
      current = ids[s.item]!,
      category = categoryOf(current);
    const survival = !!s.rows[0]?.escort;
    const built = s.rows[s.selected]?.mech ? s.rows[s.selected] : undefined;
    const armed = ids[s.held] ?? null;
    legend(s.map);
    message.textContent = s.message;
    message.classList.toggle("is-confirm", s.confirming);
    tabs.replaceChildren(
      ...SHOP_CATEGORIES.map((c) => {
        const tab = button("tab", () => events.tab(ids.indexOf(c.ids[0]!)));
        tab.dataset.category = c.key;
        tab.title = c.label;
        tab.setAttribute("aria-label", c.label);
        tab.setAttribute("role", "tab");
        tab.setAttribute("aria-selected", String(category === c.key));
        tab.append(image(itemIcon(c.icon, 64), "category"));
        if (category === c.key) tab.append(el(doc, "span", "ic-shop__label", c.label));
        return tab;
      }),
    );
    let showing: ShopItemId | undefined;
    function preview(id = current) {
      const chosen = built?.mech ?? armed ?? id;
      if (showing === chosen) return;
      showing = chosen;
      anchor =
        (built
          ? slots.querySelector<HTMLElement>('[data-row="' + s.selected + '"]')
          : goods.querySelector<HTMLElement>('[data-item="' + chosen + '"]')) ?? undefined;
      fillCard(detail, chosen, built);
      layout();
    }
    function fillCard(detail: HTMLElement, chosen: ShopItemId, built?: Pick<ShopRow,"level"|"upgradeCost"|"refund">) {
      const cost = s.prices[ids.indexOf(chosen)]!,
        need = shortfall(cost, s.wallet);
      const header = div("summary"),
        info = div("info");
      info.append(
        name(chosen),
        div(isMechanism(chosen) ? "use" : "use ic-key-hint", itemUse(chosen, s.map, survival, s.rows.filter((r) => r.kind === "item").length || CONSUMABLES.slots)),
      );
      header.append(image(itemIcon(chosen, 128), "portrait"), info);
      const quote = div("quote");
      if (built) {
        quote.append(
          "Level " +
            built.level +
            " · " +
            (built.upgradeCost === null ? "Max level" : "Upgrade " + built.upgradeCost) +
            " · Sell for " +
            built.refund,
        );
      } else if (need) quote.append(lock(), "Need " + need + " more Gold");
      else quote.append(price(cost));
      const copy = div("copy");
      copy.append(header, div("description", itemDescription(chosen)));
      detail.replaceChildren(copy, quote);
      if (built && events.act) {
        const actions = div("actions");
        for (const action of ["upgrade", "sell"] as const) {
          const b = button("act", () => events.act?.(action));
          b.dataset.action = action;
          b.dataset.tier = "secondary";
          b.textContent = action === "upgrade" ? "Upgrade" : "Sell";
          actions.append(b);
        }
        detail.append(actions);
      }
    }
    let measured: {width: number; font: string; height: number} | undefined;
    measureCards = () => {
      const width = scroll.getBoundingClientRect().width;
      const font = style(probe).font + style(probe).getPropertyValue("--ui");
      if (measured?.width === width && measured.font === font) return measured.height;
      probe.style.width = width + "px";
      let max = 0;
      for (const id of ids) {
        fillCard(probe, id);
        max = Math.max(max, height(probe));
        if (isMechanism(id)) {
          const price = s.prices[ids.indexOf(id)]!;
          fillCard(probe, id, s.rows.find(r => r.mech === id) ?? {
            level: 1, upgradeCost: Math.floor(price * MECHANISMS.upgrades[0]!.pricePct / 100), refund: price,
          });
          max = Math.max(max, height(probe));
        }
      }
      probe.replaceChildren();
      measured = {width, font, height: max};
      return max;
    };
    goods.replaceChildren(
      ...ids.flatMap((id, k) => {
        if (categoryOf(id) !== category) return [];
        const cost = s.prices[k]!,
          need = shortfall(cost, s.wallet);
        const b = button("item", () => events.item(k)),
          info = div("info");
        b.dataset.item = id;
        if (keyboard && s.selected < 0 && k === s.item) cursor(b);
        if (isMechanism(id)) b.setAttribute("aria-pressed", String(k === s.held));
        info.append(name(id), price(cost, need));
        if (need) {
          b.classList.add("is-poor");
          info.append(div("need", "Need " + need + " more"));
          b.setAttribute("aria-label", itemName(id) + ", " + cost + " Gold, Need " + need + " more Gold");
        }
        b.append(image(itemIcon(id, 64), "icon"), info);
        if (keyboard) b.onmousedown = (e) => e.preventDefault();
        b.onfocus = () => {
          events.focusItem?.(k);
          preview(id);
          reveal(b);
        };
        b.onmouseenter = () => {
          const top = b.getBoundingClientRect().top;
          preview(id);
          // A compact preview moving from an earlier item must not move the
          // newly hovered button out from under the pointer.
          if (root.classList.contains("is-compact")) scroll.scrollTop += b.getBoundingClientRect().top - top;
          if (!armed && !built) reveal(b);
        };
        b.onmouseleave = (event) => {
          const next = event.relatedTarget as HTMLElement | null;
          if (!next?.closest?.("[data-item]"))
            preview((doc.activeElement as HTMLElement)?.dataset?.item as ShopItemId | undefined);
        };
        return b;
      }),
    );
    slots.replaceChildren(
      ...visibleRows(s.rows, armed, survival).map((entry) => {
        if ("group" in entry) {
          const note = div("group");
          note.dataset.emptyGroup = "";
          note.setAttribute("role", "note");
          note.append(plus(), el(doc, "span", "ic-shop__label", entry.group));
          return note;
        }
        const { row, index } = entry,
          id = row.mech ?? row.item;
        const b = button("slot", () => events.row(index)),
          info = div("info");
        b.dataset.row = String(index);
        const label = (row.escort ? "Escort " : row.kind === "item" ? "Pouch " : "Slot ") + (row.index + 1) + " · ";
        if (id) {
          info.append(name(id), div("label", label + (row.mech ? "Level " + row.level : "×" + row.count)));
          b.disabled = !!armed || !row.mech;
          if (!keyboard && row.mech) b.setAttribute("aria-pressed", String(index === s.selected));
        } else {
          b.dataset.target = "true";
          info.append(
            el(doc, "b", "ic-shop__label", label + "Empty"),
            div("label", survival ? "Escort" : row.slotKind === "strip" ? "Ground strip" : "Post"),
          );
        }
        if (keyboard && index === s.selected) cursor(b);
        if (keyboard) b.onmousedown = (e) => e.preventDefault();
        b.onfocus = () => {
          events.focusRow?.(index);
          reveal(b);
        };
        b.append(id ? image(itemIcon(id, 64), "small") : plus(), info);
        return b;
      }),
    );
    preview();
  }
  return {
    render,
    legend,
    reveal,
    dispose() {
      observer?.disconnect();
      unwatch?.();
      unwatchSlots?.();
    },
  };
}
