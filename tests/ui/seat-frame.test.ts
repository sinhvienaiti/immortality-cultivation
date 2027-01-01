import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { seatFor, seatFrame } from "../../src/ui/portrait/seat-frame";

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

for (const sheet of ["realm", "settings"] as const) {
  it.each(["early", "ready", "fallback"])("%s close releases the " + sheet + " frame without clearing a detached poster", phase => {
    const dom = new JSDOM("<main></main>");
    const host: HTMLElement = dom.window.document.querySelector("main");
    const rig = seatFor(sheet)!;
    const open = () => seatFrame(host, rig, "/ui/", () => {});
    try {
      const frame = open();
      const image = host.querySelector<HTMLImageElement>(".pi-npc img")!;
      const src = "/ui/cast/" + rig.id + "-still.webp";
      expect(image.getAttribute("src")).toBe(src);
      if (phase !== "early") {
        frame.ready();
        expect(image.parentNode).toBeNull();
        expect(image.getAttribute("src")).toBe(src);
      }
      if (phase === "fallback") {
        frame.fallback();
        expect(host.querySelector(".pi-npc img")).toBe(image);
        expect(image.getAttribute("src")).toBe(src);
      }

      frame.close();
      frame.close();
      expect(host.childElementCount).toBe(0);
      expect(host.dataset.npc).toBeUndefined();
      expect(image.getAttribute("src")).toBe(phase === "ready" ? src : null);

      const next = open();
      const poster = host.querySelector(".pi-npc img");
      expect(poster).not.toBe(image);
      expect(poster?.getAttribute("src")).toBe(src);
      next.close();
    } finally {
      dom.window.close();
    }
  });
}
