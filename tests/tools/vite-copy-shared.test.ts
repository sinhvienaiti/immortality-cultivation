import { mkdtemp, mkdir, writeFile, readFile, readdir, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { DEFAULT_SHARED_ROUTES, resolveSharedFile, sharedMounts } from "../../src/kit/tools/vite-shared-plugin";
import { copySharedFolders, sharedBuildFiles } from "../../tools/vite-copy-shared";
import config from "../../vite.config";

async function files(folder: string, prefix = ""): Promise<string[]> {
  return (await Promise.all((await readdir(folder, { withFileTypes: true })).map(async entry => {
    const path = prefix + entry.name;
    return entry.isDirectory() ? files(join(folder, entry.name), path + "/") : [path];
  }))).flat().sort();
}

describe("557b: shared folders in production", () => {
  it("wires the serve and build counterparts with their respective apply modes", () => {
    const plugins = config.plugins as ReturnType<typeof copySharedFolders>[];
    expect(plugins.map(p => [p.name, p.apply])).toEqual([["game-kit-shared-folders", "serve"], ["ic-copy-shared-folders", "build"], ["ic-release", "build"], ["battle-preload", "build"]]);
  });

  it("lists exactly every file mounted by dev at the same URL, including the loaded index", async () => {
    const root = process.cwd(), sharedRoot = resolve(root, "../../shared");
    const mounts = sharedMounts(root, { sharedRoot });
    expect(mounts.map(m => m.prefix).sort()).toEqual(Object.keys(DEFAULT_SHARED_ROUTES).sort());
    const expected = (await Promise.all(mounts.map(async m => (await files(m.folder)).map(p => m.prefix.slice(1) + p)))).flat().sort();
    const copied = await sharedBuildFiles(root, { sharedRoot });
    expect(copied.map(f => f.fileName).sort()).toEqual(expected);
    expect(expected).toContain("vocabulary/index.json");
    expect(expected).toContain("typing-texts/index.json");
    for (const file of copied) expect(resolveSharedFile(mounts, "/" + file.fileName)).toBe(file.sourcePath);
  });

  it("emits byte-identical nested files into outDir without copying unrelated shared folders", async () => {
    const root = await realpath(await mkdtemp(join(tmpdir(), "ic-557b-shared-")));
    try {
      const sharedRoot = join(root, "shared");
      await mkdir(join(sharedRoot, "vocabulary/levels"), { recursive: true });
      await mkdir(join(sharedRoot, "typing-texts"), { recursive: true });
      await mkdir(join(sharedRoot, "other"), { recursive: true });
      await writeFile(join(root, "index.html"), '<script type="module" src="/entry.js"></script>');
      await writeFile(join(root, "entry.js"), 'console.log("557b");');
      await writeFile(join(sharedRoot, "vocabulary/index.json"), '{"levels":[1]}');
      await writeFile(join(sharedRoot, "vocabulary/levels/1.json"), '{"word":"river","vi":"sông"}');
      await writeFile(join(sharedRoot, "typing-texts/index.json"), '{"texts":[]}');
      await writeFile(join(sharedRoot, "other/secret.txt"), "not mounted");
      await build({ root, configFile: false, publicDir: false, logLevel: "silent", plugins: [copySharedFolders({ sharedRoot })], build: { outDir: "dist" } });
      const mounted = await sharedBuildFiles(root, { sharedRoot });
      for (const file of mounted) expect(await readFile(join(root, "dist", file.fileName))).toEqual(await readFile(file.sourcePath));
      expect(await files(join(root, "dist"))).not.toContain("other/secret.txt");
    } finally { await rm(root, { recursive: true, force: true }); }
  });
});
