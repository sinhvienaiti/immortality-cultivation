import { cp, copyFile, mkdir } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import type { Plugin } from "vite";
import { releaseCopies } from "../src/view/shared-files";

/** No wildcard or referrer inference. Standalone builds trust their own origin. */
export function portalOrigin(value?: string): string {
  if (!value) return "globalThis.location.origin";
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== value || url.hostname.endsWith(".local") || url.hostname === "localhost") {
    throw new Error("IC_PARENT_ORIGIN must be an HTTPS origin without a path");
  }
  return JSON.stringify(url.origin);
}

const assets = "assets/immortality-cultivation/";
export function runtimeFile(path: string): boolean {
  return !path.split("/").includes("art-src")
    && !/^(assets\/bench-vat|assets\/immortality-cultivation\/lookdev)(\/|$)/.test(path)
    && !/\.prompt\.txt$|\/SOURCES\.(json|md)$|\/hero\/sword-fx-(medium|high)\.glb\.json$/i.test(path);
}

export function releaseFiles(root: string): Plugin {
  let release = true;
  return {
    name: "ic-release",
    apply: "build",
    enforce: "pre",
    config(_, env) {
      release = env.mode !== "xa212";
      return {
        define: { __IC_RELEASE__: release },
        build: {
          copyPublicDir: !release,
          rollupOptions: { input: {
            main: join(root, "index.html"),
            "tinh-tu": join(root, "tinh-tu.html"),
            ...(!release ? { bench: join(root, "bench.html") } : {}),
          } },
        },
      };
    },
    transform(code, id) {
      if (!release) return;
      // The shared kit is hash-checked. Substitute its development default only in the bundle.
      if (id === join(root, "src/kit/learning/contract.ts")) {
        const origin = portalOrigin(process.env.IC_PARENT_ORIGIN?.trim());
        const next = code.replace(/export const PARENT_ORIGIN = "[^"]+";/, () => "export const PARENT_ORIGIN = " + origin + ";");
        if (next === code) this.error("Unknown learning contract origin declaration");
        return next;
      }
      // Keep the loader and the early model hint on the same compression policy.
      if (id === join(root, "src/view/ktx2-assets.ts") || id === join(root, "src/view/first-frame.ts")) {
        return code.replace(/new URLSearchParams\((?:globalThis|doc\.defaultView\?)\.location\??\.search\)\.get\("ktx2"\)/g, "null");
      }
    },
    generateBundle(_, bundle) {
      if (!release) return;
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== "chunk") continue;
        if (/\b(?:__ic|__icBench|__tt)\b|typing-game\.local|["'](?:test-cast|dev-summon-boss|dev-damage-boss|dev-grant-talisman|dev-next-trial)["']|\.get\(["'](?:debug|liveCap|shop|stock|macHigh|msaa|pauseArt|btnArt|slot4Art|resultsArt|ktx2|swordComp)["']\)/.test(chunk.code)) {
          this.error("Development code in " + chunk.fileName);
        }
      }
    },
    async writeBundle(options) {
      if (!release || !options.dir) return;
      const source = join(root, "public");
      await cp(source, resolve(options.dir), {
        recursive: true,
        filter: file => runtimeFile(relative(source, file).replaceAll("\\", "/")),
      });
      for (const [from, to] of Object.entries(releaseCopies)) {
        const destination = join(options.dir, assets, to);
        await mkdir(dirname(destination), { recursive: true });
        await copyFile(join(source, assets, from), destination);
      }
    },
  };
}
