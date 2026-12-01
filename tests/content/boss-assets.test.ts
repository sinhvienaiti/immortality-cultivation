import { existsSync, openSync, readSync, closeSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BOSS_ASSETS, BOSS_MODEL_FOR, CODE_BOSSES } from "../../src/content/boss-assets";
import { BOSSES, SUMMONED_BOSSES } from "../../src/content/data/boss";

const root = resolve(import.meta.dirname, "../..");
const publicFile = (url: string): string => resolve(root, "public", url.slice(1));

function clips(path: string): string[] {
  const fd = openSync(path, "r");
  try {
    const header = Buffer.alloc(20);
    readSync(fd, header, 0, 20, 0);
    expect(header.toString("ascii", 0, 4)).toBe("glTF");
    const json = Buffer.alloc(header.readUInt32LE(12));
    readSync(fd, json, 0, json.length, 20);
    return (JSON.parse(json.toString()).animations ?? []).map((a: { name: string }) => a.name);
  } finally { closeSync(fd); }
}

describe("boss asset ledger (presentation only)", () => {
  it("maps every simulation boss and keeps its GLBs ignored by the media store", () => {
    expect(Object.keys(BOSS_MODEL_FOR).sort()).toEqual([...Object.keys(BOSSES), ...Object.keys(SUMMONED_BOSSES), "taotie"].sort());
    // Code-assembled presentations (Xiangliu) have no single GLB entry.
    for (const model of Object.values(BOSS_MODEL_FOR)) if (!(CODE_BOSSES as readonly string[]).includes(model)) expect(BOSS_ASSETS[model as keyof typeof BOSS_ASSETS]).toBeDefined();
    expect(readFileSync(resolve(root, ".gitignore"), "utf8")).toContain("public/assets/**");
  });
  for (const def of Object.values(BOSS_ASSETS)) {
    it(def.id + " has positive dimensions and real clip names or null", () => {
      expect(def.scale).toBeGreaterThan(0);
      expect(def.heightMm).toBeGreaterThan(0);
      expect(Number.isFinite(def.yawOffsetRad)).toBe(true);
      for (const name of Object.values(def.clips)) expect(name === null || name.trim().length > 0).toBe(true);
      for (const url of [def.url, ...(def.extraUrls ?? [])]) {
        expect(url).toMatch(/^\/assets\/immortality-cultivation\/beasts\/kings\/[^/]+\.glb$/);
      }
    });
    const urls = [def.url, ...(def.extraUrls ?? [])];
    const missing = urls.filter((url) => !existsSync(publicFile(url)));
    it.skipIf(missing.length > 0)(def.id + " public GLBs and declared clips exist" + (missing.length ? " (CI media absent; run node scripts/copy-boss-assets.mjs)" : ""), () => {
      for (const url of urls) expect(existsSync(publicFile(url))).toBe(true);
      const names = clips(publicFile(def.url));
      for (const name of Object.values(def.clips)) if (name !== null) expect(names).toContain(name);
    });
  }
  it("Chiyou stands 3.5-4 m so he reads as a boss beside the 2.5 m beasts", () => {
    const h = BOSS_ASSETS.chiyou.heightMm * BOSS_ASSETS.chiyou.scale / 1000;
    expect(h).toBeGreaterThanOrEqual(3.5); expect(h).toBeLessThanOrEqual(4);
    for (const d of Object.values(BOSS_ASSETS)) if (d.id !== "chiyou") expect(h).toBeGreaterThan(d.heightMm * d.scale / 1000 * 1.3);
  });
});
