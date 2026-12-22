import { readFileSync } from "node:fs";
import { afterAll, beforeAll, vi } from "vitest";

const path = "assets/immortality-cultivation/ui/cards/manifest.json";

beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url !== import.meta.env.BASE_URL + path) throw new Error(`Unexpected request: ${url}`);
    return Response.json(JSON.parse(readFileSync("public/" + path, "utf8")));
  }));
});
afterAll(() => vi.unstubAllGlobals());
