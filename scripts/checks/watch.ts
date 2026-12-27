import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext { cpuSocket: string }
}

export default async function setup(project: TestProject) {
  const dir = mkdtempSync(".checks-cpu-");
  const socket = dir + "/watch";
  const child = spawn("python3", ["scripts/checks/watch.py", socket], { stdio: ["pipe", "pipe", "inherit"] });
  const exit = once(child, "exit");
  try {
    await Promise.race([
      once(child.stdout, "data"),
      exit.then(() => { throw Error("CPU watchdog failed to start"); }),
    ]);
    project.provide("cpuSocket", socket);
  } catch (error) {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  }
  return async () => {
    child.stdin.end();
    const [code] = await exit;
    rmSync(dir, { recursive: true, force: true });
    if (code !== 0) throw Error("CPU watchdog stopped unexpectedly");
  };
}
