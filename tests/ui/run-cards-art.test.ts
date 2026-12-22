import { statSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { cardDefsFor } from "../../src/content/data/talisman-cards";
import type { CardId } from "../../src/content/types";
import { cardIconId, loadCardArt } from "../../src/ui/run-cards-art";
import "./card-manifest-fetch";

const base = "/games/tu-tien/";
const folder = base + "assets/immortality-cultivation/ui/cards/";

function checkIcons(icons: Record<string, string>) {
  for (const url of Object.values(icons)) {
    expect(url.startsWith(folder)).toBe(true);
    expect(new URL(url, "https://example.test").pathname).toBe(url);
    expect(statSync("public/" + url.slice(base.length)).isFile()).toBe(true);
  }
}

it("loads the deployed manifest and resolves every standard and talisman icon under the game base", async () => {
  vi.stubEnv("BASE_URL", base);
  try {
    const art = await loadCardArt();
    expect(fetch).toHaveBeenCalledWith(folder + "manifest.json");
    const decks = [cardDefsFor(), cardDefsFor({ header: { mode: "survival", skillMode: "talisman" } })];
    for (const deck of decks) {
      for (const id of Object.keys(deck) as CardId[]) {
        expect(art.icons[cardIconId(id)], id).toBeTruthy();
      }
    }
    checkIcons(art.icons);
    expect(() => checkIcons({ ...art.icons, "jade-dew": folder + "missing-xn25.webp" })).toThrow(/ENOENT/);
  } finally {
    vi.unstubAllEnvs();
  }
});
