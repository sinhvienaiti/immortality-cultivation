import { expect, it } from "vitest";
import { portalOrigin, runtimeFile } from "../../tools/vite-release";

it("only accepts an explicit HTTPS portal origin, defaulting to the game's own origin", () => {
  expect(portalOrigin()).toBe("globalThis.location.origin");
  expect(portalOrigin("https://portal.example:8443")).toBe('"https://portal.example:8443"');
  for (const value of ["*", "https://typing-game.local", "http://example.com", "https://portal.example/path", "https://user@portal.example"])
    expect(() => portalOrigin(value)).toThrow();
});

it("filters production-only exclusions without discarding runtime lab paths or licences", () => {
  for (const path of ["assets/bench-vat", "assets/bench-vat/sample.bin", "assets/immortality-cultivation/lookdev",
    "assets/immortality-cultivation/vfx/buddha/art-src", "assets/example.prompt.txt", "assets/SOURCES.json"])
    expect(runtimeFile(path)).toBe(false);
  for (const path of ["assets/immortality-cultivation/fx/sword/mass/lab/vfx/a.glb",
    "assets/audio/LICENSE.txt", "assets/fonts/book.OFL.txt", "assets/cards/manifest.json"])
    expect(runtimeFile(path)).toBe(true);
});
