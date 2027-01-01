import type { CommandSink } from "../app/contracts";
import type { World } from "../content/types";
import { SHOP_V2 } from "../content/data/shop-ranks";
import { stockModel } from "../sim/shop-ranks";
import type { ShopModePresenter } from "./shop-mode";

/** The router already consumes letters while this panel is open. Never feed the combat hand. */
export type StockFeedback = (key: "right" | "wrong" | "back" | "reject" | "poor") => void;
export function withStockKeys(panel: ShopModePresenter, seat: number, send: CommandSink, atCounter: () => boolean, feedback?: StockFeedback): ShopModePresenter {
  let current: World | undefined;
  let prefix = "";
  const { model } = panel;
  const active = () => current?.shop?.stalls?.[seat] && panel.isOpen && !current.cardOffer &&
    (current.phase === "prep" || current.phase === "break") ? current : undefined;
  return {
    model, flushFocus: panel.flushFocus,
    get isOpen() { return panel.isOpen; },
    open() { prefix = ""; panel.open(); },
    close() { prefix = ""; panel.close(); },
    dispose() { panel.dispose(); },
    frame(world, info) { current = world; panel.frame(world, info); },
    onEvents(events, world) { current = world; panel.onEvents(events, world); },
    handleLetter(letter) {
      const world = active();
      if (!world) return panel.handleLetter(letter);
      const { word, fees } = SHOP_V2;
      const fee = fees[world.shop.stalls![seat]!.rolls];
      model.confirm = null;
      const next = prefix + letter.toLowerCase();
      prefix = word.startsWith(next) ? next : word.startsWith(letter) ? letter : "";
      feedback?.(prefix ? "right" : "wrong");
      if (prefix === word) {
        prefix = "";
        if (fee === undefined) { model.message = "Refresh limit reached"; feedback?.("reject"); }
        else if (world.economy.wallets[seat]!.linhSa < fee) { model.message = "Not enough Gold"; feedback?.("poor"); }
        else {
          send({ type: "shop-roll", seat, word });
          model.message = "Refresh · " + fee + " Gold";
        }
      } else model.message = prefix;
      return true;
    },
    handleAction(action) {
      const world = active();
      if (world && action === "backspace" && prefix) {
        feedback?.("back");
        model.message = prefix = prefix.slice(0, -1);
        return true;
      }
      prefix = "";
      if (world && action === "enter" && atCounter()) {
        const item = stockModel(world, seat).items[model.item];
        if (item?.state.short) {
          send({ type: "shop-hold", seat, item: item.id, ...(item.offer === undefined ? {} : {offer:item.offer}) });
          model.confirm = null;
          model.message = "Held · " + item.rank + " " + item.name;
          return true;
        }
      }
      return panel.handleAction(action);
    },
  };
}
