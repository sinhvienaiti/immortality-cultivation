/** Build counterpart of the kit's read-only dev mounts; keep URL paths intact. */
import { readdir, readFile } from "node:fs/promises";
import { join, posix } from "node:path";
import type { Plugin } from "vite";
import { sharedMounts, type SharedFoldersOptions } from "../src/kit/tools/vite-shared-plugin";

export async function sharedBuildFiles(root: string, options: SharedFoldersOptions = {}) {
  const files: { fileName: string; sourcePath: string }[] = [];
  async function walk(folder: string, prefix: string): Promise<void> {
    const entries = await readdir(folder, { withFileTypes: true });
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const sourcePath = join(folder, entry.name);
      const fileName = posix.join(prefix, entry.name);
      if (entry.isDirectory()) await walk(sourcePath, fileName);
      else if (entry.isFile()) files.push({ fileName, sourcePath });
    }
  }
  for (const mount of sharedMounts(root, options)) await walk(mount.folder, mount.prefix.replace(/^\/+/, ""));
  return files;
}

export function copySharedFolders(options: SharedFoldersOptions = {}): Plugin {
  let root = "";
  return {
    name: "ic-copy-shared-folders",
    apply: "build",
    configResolved(config) { root = config.root; },
    async generateBundle() {
      for (const file of await sharedBuildFiles(root, options)) {
        this.addWatchFile(file.sourcePath);
        const data = await readFile(file.sourcePath);
        // Keep schema identifiers relative to the deployment, independent of the dev portal.
        const source = file.fileName.endsWith("schema.json")
          ? data.toString("utf8").replace(/("\$id"\s*:\s*")https:\/\/typing-game\.local\//g, "$1/")
          : data;
        this.emitFile({ type: "asset", fileName: file.fileName, source });
      }
    },
  };
}
