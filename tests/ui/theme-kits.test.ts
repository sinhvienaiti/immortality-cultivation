import { freshProgress, migrateProgress } from "../../src/app/progress";
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it, vi } from "vitest";
import { SKINS, resolveTheme, skinImages } from "../../src/ui/theme/kits";
import slices from "../../src/ui/theme/slices.json";
import { paintings, sceneRoot } from "../../src/ui/theme/paintings";
import { setTheme } from "../../src/ui/theme/tokens";

const source = new URL("../../art-src/lab/ui/theme-a-xu01/slices/slices.json", import.meta.url);
it.skipIf(!existsSync(source))("matches the approved slices", () => {
  expect(slices).toEqual(JSON.parse(readFileSync(source, "utf8")));
});

const { JSDOM } = createRequire(new URL("../../../monkeytype/frontend/package.json", import.meta.url))("jsdom");

it("follows a migrated path unless manually pinned", () => {
  for (const [path,skin] of [[null,"moonlight"],["other","moonlight"],["sword","heavenly-sword"],["sigil","spirit-cloud"]] as const) {
    const save = migrateProgress({...freshProgress(),path})!;
    expect(resolveTheme("path",save.path)).toBe(skin);
    for (const id of SKINS) expect(resolveTheme(id,save.path)).toBe(id);
  }
});

it("decodes only the selected kit, with five complete ornament sets", () => {
  expect(SKINS.filter(id => skinImages(id).length === 9)).toHaveLength(5);
  for (const id of SKINS) {
    const urls = skinImages(id);
    expect(urls.length).toBeGreaterThanOrEqual(5);
    expect(urls.every(url => url.includes("/skins/" + id + "/"))).toBe(true);
    const manifest = JSON.parse(readFileSync("public" + urls[0]!.replace("troi.webp", "skin.json"), "utf8"));
    expect(manifest.tranh.sort()).toEqual(urls.map(path => path.split("/").pop()).sort());
    expect(manifest.tam).toBeUndefined();
  }
  for (const id of SKINS) for (const path of skinImages(id)) expect(existsSync("public"+path),path).toBe(true);
});

it("ignores a superseded request and a late match decode", async () => {
  const dom = new JSDOM();
  const doc: Document = dom.window.document;
  try {
    const opt = {reducedMotion:false};
    const first = setTheme(doc,"moonlight",opt);
    const last = setTheme(doc,"black-lotus",opt);
    expect(await first).toBe(false);
    expect(await last).toBe(true);
    expect(await setTheme(doc,"blossom",{...opt,allowed:()=>false})).toBe(false);
    expect(doc.documentElement.dataset.theme).toBe("black-lotus");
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
    const done = setTheme(doc,"moonlight",{reducedMotion:true});
    expect(pending.length).toBe(skinImages("moonlight").length + 6);
    const last = pending.shift()!;
    pending.forEach(f => f(true));
    await Promise.resolve();
    expect(doc.documentElement.dataset.theme).toBe("old");
    expect(doc.documentElement.style.length).toBe(0);
    last(success);
    expect(await done).toBe(true);
    expect(doc.documentElement.dataset.theme).toBe("moonlight");
    expect(doc.documentElement.style.getPropertyValue("--bai-lung").includes("bai-lung.webp")).toBe(success);
  } finally { vi.unstubAllGlobals(); dom.window.close(); }
});

it("selects four painted scenes per kit, each within budget", () => {
  for (const id of SKINS) {
    expect(paintings(id).map(([name]) => name)).toEqual(["pause", "win", "lose", "shop"]);
    for (const [name, path] of paintings(id)) {
      expect(path.endsWith("/" + id + "/" + name + ".webp")).toBe(true);
      expect(readFileSync("public" + path).length).toBeLessThanOrEqual(260000);
    }
  }
  expect(existsSync("public" + sceneRoot + "brush.webp")).toBe(true);
});
