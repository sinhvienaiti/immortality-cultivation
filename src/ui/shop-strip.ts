/**
 * Shop strip (canon §14.3): the mouse way to the fixed shop in prep and
 * breaks, above the Bàn Quyết band: the six items with prices (Linh Sa,
 * money gold), then the mechanism slots and đan phù slots. A đan phù click
 * buys it; a mechanism click arms it and a click on an empty slot places it;
 * a click on a built slot selects it, then "Upgrade" and "Sell" act on a second
 * click within SHOP_MODE.confirmMs (the same rule as = and - of shop mode,
 * through the same ShopModeModel). Hidden while shop mode is open (the
 * keyboard panel shows the same shop). No typing to buy (canon §14.3).
 * The click logic (`ShopStripModel`) is pure and tested in node.
 * Owner: Lane 6.
 */
import { createShopView } from "./shop-view";
import { trackFocus } from "./theme/art-css";

import type { CommandSink, FrameInfo, Presenter } from "../app/contracts";
import type { ShopModePanel } from "../app/input-router";
import type { SimEvent, World } from "../content/types";
import { canShop, isMechanism, itemName, itemPrice, linhSaOf, rowLabel, shopItems, ShopModeModel, type ShopModeModelOptions } from "./shop-mode";
import { keyFor } from "./menu";
import { el, keyCap, setClass, setShown, setText } from "./skin";

/** The strip's clicks over a ShopModeModel (pure). */
export class ShopStripModel {
  /** The item a mechanism click armed (−1 none) and the built slot row selected (−1 none). */
  armed = -1;
  selected = -1;

  constructor(readonly shop: ShopModeModel) {}

  clickItem(index: number): void {
    const id = shopItems()[index];
    if (id === undefined) return;
    this.selected = -1;
    this.shop.pick(index);
    if (isMechanism(id)) {
      this.armed = this.armed === index ? -1 : index;
      this.shop.message = this.armed >= 0 ? "Choose an empty slot: " + itemName(id) : "";
      return;
    }
    // A đan phù: bought at once (the row does not matter).
    this.shop.handleAction("enter");
    this.armed = -1;
  }

  clickRow(index: number): void {
    this.shop.point(index);
    const row = this.shop.rows()[index];
    if (row === undefined) return;
    if (this.armed >= 0 && row.kind === "mech" && row.mech === null) {
      this.shop.pick(this.armed);
      this.shop.handleAction("enter");
      this.armed = -1;
      this.selected = -1;
      return;
    }
    this.selected = row.kind === "mech" && row.mech !== null ? index : -1;
    this.shop.message = this.selected >= 0 ? "Upgrade or sell (click twice)" : "";
  }

  /** Nâng or Bán on the selected slot (the second click within SHOP_MODE.confirmMs acts). */
  act(action: "upgrade" | "sell"): void {
    if (this.selected < 0) return;
    this.shop.point(this.selected);
    this.shop.handleAction(action);
  }

  reset(): void {
    this.armed = -1;
    this.selected = -1;
  }
}

export interface ShopStripOptions extends ShopModeModelOptions {
  /** Shop mode: the strip hides while it is open. */
  readonly onOpen?: () => void;
  readonly mode?: ShopModePanel;
}

export interface ShopStripPresenter extends Presenter {
  readonly model: ShopStripModel;
  close(restore?: boolean): void;
}

export function createShopStrip(host: HTMLElement, sink: CommandSink, seat: number, options: ShopStripOptions = {}): ShopStripPresenter {
  const shop = new ShopModeModel(sink, seat, options);
  const model = new ShopStripModel(shop);
  const doc = host.ownerDocument;
  const root = el(doc, "section", "ic-panel ic-shop");
  trackFocus(root);
  root.dataset.ui = "shop-strip";
  root.dataset.keepout = "";
  root.hidden = true;
  root.setAttribute("aria-label", "Shop");
  const head = el(doc, "div", "ic-shop__head");
  const title = el(doc, "span", "ic-shop__title", "Shop");
  let map = options.keymap?.() ?? {};
  head.append(title);
  root.dataset.themeArt="panel";
  const view=createShopView(root,head,{
    tab(index){model.reset();shop.pick(index);shop.message="";redraw();root.querySelector<HTMLElement>("[data-item]")?.focus()},
    item(index){model.clickItem(index);redraw()},
    row(index){model.clickRow(index);redraw()},
    act(action){model.act(action);redraw()},
  });
  view.legend(map);
  const handle = el(doc,"button","ic-shop-handle");
  handle.type = "button";
  handle.dataset.keepout = "";
  handle.dataset.tier = "quiet";
  trackFocus(handle);
  const cap = el(doc,"kbd","",keyCap(keyFor("shop",map)));
  handle.append(el(doc,"span","","Shop"), cap);
  handle.hidden = true;
  handle.setAttribute("aria-expanded","false");
  host.append(handle,root);
  let expanded = false;
  let phase: World["phase"] | undefined;
  function close(restore = false): void {
    expanded = false;
    model.reset();
    setShown(root, false);
    drawnKey = "";
    handle.setAttribute("aria-expanded","false");
    if (restore) handle.focus();
  }
  handle.addEventListener("click", () => {
    if (handle.hidden) return;
    if (options.mode?.isOpen) { options.mode.close(); return close(true); }
    if (expanded) return close(true);
    options.onOpen?.();
    expanded = true;
    handle.setAttribute("aria-expanded","true");
    redraw();
  });
  let drawnKey = "";
  let lastWorld: World | null = null;

  const redraw = (): void => {
    drawnKey = "";
    if (lastWorld !== null) draw(lastWorld, true);
  };
  function draw(world: World, shown: boolean): void {
    if (!shown) {
      if (drawnKey !== "") setShown(root, false);
      drawnKey = "";
      return;
    }
    const items = shopItems().map(id => ({ id, price: itemPrice(world, seat, id) }));
    const rows = shop.rows();
    const wallet = linhSaOf(world, seat);
    const key = [model.armed, model.selected, shop.message, shop.confirm?.action ?? "", wallet, items.map(item => item.price).join(","), rows.map(rowLabel).join("|")].join("/");
    if (key === drawnKey) return;
    drawnKey = key;
    setShown(root, true);
    setClass(root, "is-placing", model.armed >= 0);
    const active = doc.activeElement as HTMLElement | null;
    const restore = active && root.contains(active) ? active.dataset : null;
    if(model.selected>=0 && !rows[model.selected]?.mech){model.selected=-1;options.onCursor?.(-1)}
    view.render({item:shop.item,held:model.armed,selected:model.selected,rows,wallet,
      prices:items.map(i=>i.price),map,message:shop.message,confirming:!!shop.confirm});
    if(restore){
      const attr=restore.action?"action":restore.row?"row":"item";
      const target=root.querySelector<HTMLElement>('[data-'+attr+'="'+restore[attr]+'"]:enabled')
        ??root.querySelector<HTMLElement>('[data-item="'+shopItems()[shop.item]+'"]');
      target?.focus({preventScroll:true});
      if(target)view.reveal(target);
    }
  }

  return {
    model, close,
    onEvents(_events: readonly SimEvent[], world: World): void {
      shop.setWorld(world);
    },
    frame(world: World, _info: FrameInfo): void {
      shop.setWorld(world);
      lastWorld = world;
      if (world.phase !== phase || (expanded && options.mode?.isOpen)) close();
      phase = world.phase;
      setShown(handle, canShop(phase));
      const nextMap = options.keymap?.() ?? map;
      if (nextMap !== map) {
        map = nextMap;
        setText(cap, keyCap(keyFor("shop",map)));
        view.legend(map); drawnKey="";
      }
      const open = String(expanded || !!options.mode?.isOpen);
      if (handle.getAttribute("aria-expanded") !== open) handle.setAttribute("aria-expanded",open);
      const shown = expanded && !handle.hidden && !options.mode?.isOpen;
      if (!shown) model.reset();
      if (shop.confirm !== null && shop.confirm.until < (options.now?.() ?? globalThis.performance?.now() ?? 0)) {
        shop.confirm = null;
        shop.message = "";
      }
      draw(world, shown);
    },
    dispose(): void {
      handle.remove();
      view.dispose();
      root.remove();
    },
  };
}
