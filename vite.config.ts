// Source: games/dragon-hold/vite.config.ts @06cd4e6 (adapted: port 3008, host tutien., three pages, polling watch, WSL cacheDir)
import { firstFrame, firstImages, firstModules } from "./src/view/first-frame";
import { homedir, release } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { DEFAULT_SHARED_ROUTES } from "./src/kit/tools/vite-shared-plugin";
import { serveSharedFolders } from "./src/kit/tools";
import { copySharedFolders } from "./tools/vite-copy-shared";

const root = fileURLToPath(new URL(".", import.meta.url));
/** The parent repo's shared/ (/vocabulary/, /typing-texts/), served read-only in dev by the kit plugin. */
const sharedRoot = join(root, "..", "..", "shared");

const env = (name: string): string | undefined => process.env[name]?.trim() || undefined;

// The parent repo's dev script (package.json dev:tutien:app) sets these for the
// nginx host. A plain `pnpm dev` on 127.0.0.1:3008 keeps Vite's own HMR socket.
const hmrHost = env("DEV_HMR_HOST");

// In WSL on a Windows drive (/mnt/*) the dependency optimizer's rename of
// node_modules/.vite/deps fails with EACCES (blank page, no console error):
// keep Vite's cache on WSL's own disk there. IC_VITE_CACHE_DIR overrides.
const onWslMount = process.platform === "linux" && root.startsWith("/mnt/") && (Boolean(env("WSL_DISTRO_NAME")) || /microsoft/i.test(release()));
const cacheDir = env("IC_VITE_CACHE_DIR") ?? (onWslMount ? join(homedir(), ".cache", "vite", "immortality-cultivation") : undefined);

const shared = {
  sharedRoot,
  routes: { ...DEFAULT_SHARED_ROUTES, "/basis/": join(root, "node_modules/three/examples/jsm/libs/basis") },
};

export default defineConfig({
  base: "/",
  ...(cacheDir === undefined ? {} : { cacheDir }),
  plugins: [serveSharedFolders(shared), copySharedFolders(shared), {
    name: "battle-preload",
    apply: "build",
    transformIndexHtml(html, ctx) {
      if (ctx.path !== "/index.html" || !ctx.bundle) return html;
      const tags = [...firstFrame, ...firstImages].map(href => ({ tag: "link", attrs: { rel: "preload", as: "fetch", crossorigin: "anonymous", href } }));
      for (const chunk of Object.values(ctx.bundle)) {
        if (chunk.type !== "chunk" || !firstModules.includes(chunk.name)) continue;
        tags.push({ tag: "link", attrs: { rel: "modulepreload", as: "script", crossorigin: "anonymous", href: "/" + chunk.fileName } });
      }
      return tags;
    },
  }],
  server: {
    host: env("DEV_HOST") ?? "127.0.0.1",
    port: 3008,
    strictPort: true,
    allowedHosts: (env("DEV_ALLOWED_HOSTS") ?? "tutien.typing-game.local")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
    hmr: hmrHost
      ? {
          host: hmrHost,
          protocol: (env("DEV_HMR_PROTOCOL") as "ws" | "wss" | undefined) ?? "wss",
          clientPort: Number(env("DEV_HMR_CLIENT_PORT") ?? 443),
        }
      : undefined,
    // Vite in WSL does not see edits made from Windows on /mnt/d: poll when asked.
    watch: env("CHOKIDAR_USEPOLLING") === "1" ? { usePolling: true, interval: 300 } : undefined,
  },
  build: {
    target: "es2022",
    rollupOptions: {
      // Three pages: the game, the HN0 bench (Lane 1) and the Tĩnh Tu trial (Lane 8). Dev-only pages (lookdev.html, skills-lab.html) are not built.
      input: {
        main: join(root, "index.html"),
        bench: join(root, "bench.html"),
        "tinh-tu": join(root, "tinh-tu.html"),
      },
      // Keep engine code cacheable without pulling application dependencies into vendor chunks.
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.includes("/node_modules/three/examples/")) {
            return id.includes("/meshopt_decoder") ? "meshopt" : "three-addons";
          }
          if (id.includes("/node_modules/three/")) return "three";
        },
      },
    },
    // three.js alone is ~560 kB minified (140 kB gzip).
    chunkSizeWarningLimit: 600,
  },
});
