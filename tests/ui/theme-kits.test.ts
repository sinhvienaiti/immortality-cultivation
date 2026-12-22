import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { KITS, resolveTheme } from "../../src/ui/theme/kits";
import slices from "../../src/ui/theme/slices.json";
import { applyTheme, setTheme } from "../../src/ui/theme/tokens";

const source = new URL("../../art-src/lab/ui/theme-a-xu01/slices/slices.json", import.meta.url);
it.skipIf(!existsSync(source))("matches the approved slices", () => {
  expect(slices).toEqual(JSON.parse(readFileSync(source, "utf8")));
});

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");
it("installs every piece twice and resolves missing kits", () => {
  const dom = new JSDOM();
  try {
    const doc: Document = dom.window.document;
    for (const id of ["moon", "scroll"] as const) {
      expect(resolveTheme(id)).toBe("lacquer");
      applyTheme(doc, id);
    }
    expect(doc.documentElement.dataset.theme).toBe("lacquer");
    for (const [name,piece] of Object.entries(KITS.lacquer.pieces)) {
      const read = (key: string) => doc.documentElement.style.getPropertyValue("--th-" + name + "-" + key);
      expect(read("img")).toContain(".webp");
      if (!name.startsWith("btn-")) expect(read("slice")).toBe(piece.slice.join(" "));
    }
  } finally { dom.window.close(); }
});

it.each([true,false])("waits for every decode, last success = %s", async success => {
  const dom = new JSDOM();
  const pending: ((ok: boolean) => void)[] = [];
  vi.stubGlobal("Image", class {
    decode() { return new Promise<void>((resolve,reject) => pending.push(ok => ok ? resolve() : reject(Error("decode")))); }
  });
  try {
    const doc: Document = dom.window.document;
    doc.documentElement.dataset.theme = "old";
    const done = setTheme(doc,"lacquer",{reducedMotion:true});
    expect(pending.length).toBeGreaterThanOrEqual(slices.length);
    const last = pending.pop()!;
    pending.forEach(f => f(true));
    await Promise.resolve();
    expect(doc.documentElement.dataset.theme).toBe("old");
    expect(doc.documentElement.style.length).toBe(0);
    last(success);
    expect(await done).toBe(success);
    expect(doc.documentElement.dataset.theme).toBe(success ? "lacquer" : "old");
  } finally { vi.unstubAllGlobals(); dom.window.close(); }
});
