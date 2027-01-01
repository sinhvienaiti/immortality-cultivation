import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

// Build the real URL parser and registry with Vite's production constants, outside Vitest's dev transform.
it("xg15b hides unapproved modes in the production build", () => {
  const result = execFileSync(process.execPath, ["--input-type=module", "-e", `
    import { build } from "vite";
    const entry = process.cwd() + "/mode-test.js";
    const [bundle] = await build({
      mode: "production", configFile: false, logLevel: "error", publicDir: false,
      plugins: [{ name: entry, resolveId(id) { if (id === entry) return id; },
        load(id) { if (id === entry) return \`
          import { optionsFromUrl } from "/src/app/app.ts";
          import { MODES, selectMode } from "/src/content/data/stage-m0a.ts";
          const parse = url => optionsFromUrl(url, import.meta.env.DEV);
          export default [import.meta.env.DEV, parse("?mode=survival&events=1").events ?? null,
            parse("?mode=chapter-1&battle=3").mode ?? "heart", selectMode("chapter-1").id,
            MODES.some(m => m.id === "chapter-1" && !m.hidden)];
        \`; } }],
      build: { write: false, lib: { entry, formats: ["es"] }, rollupOptions: { output: { inlineDynamicImports: true } } },
    });
    const code = Buffer.from(bundle.output[0].code).toString("base64");
    const result = await import("data:text/javascript;base64," + code);
    console.log(JSON.stringify(result.default));
  `], { encoding: "utf8", env: { ...process.env, NODE_ENV: "production" } });
  expect(JSON.parse(result.trim().split("\n").at(-1)!)).toEqual([false, null, "heart", "heart", false]);
});
