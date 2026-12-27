// Reuse the exact same tests and resolution graph against the frozen game source.
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { defineConfig } from "vitest/config";
import base from "../../../vitest.config";

const root = resolve("src") + sep;
export default defineConfig({
  test: base.test,
  plugins: [{
    name: "xa286-original",
    enforce: "pre",
    load(id) {
      if (id.startsWith(root) && id.endsWith(".ts")) {
        return readFileSync(resolve(".base-xa286/src", id.slice(root.length)), "utf8");
      }
    },
  }],
});
