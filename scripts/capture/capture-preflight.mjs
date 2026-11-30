import { readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { run, sleep } from "./lib/capture-core.mjs";

export function captureUrl(value) {
  const url = new URL(value);
  url.searchParams.set("debug", "1");
  return url;
}

async function latestSourceTime(path) {
  let latest = (await stat(path)).mtimeMs;
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const child = join(path, entry.name);
    latest = Math.max(latest, entry.isDirectory() ? await latestSourceTime(child) : (await stat(child)).mtimeMs);
  }
  return latest;
}

async function buildTime(root) {
  try { return (await stat(join(root, "dist/index.html"))).mtimeMs; }
  catch (error) { if (error.code === "ENOENT") return 0; throw error; }
}

export async function ensureCaptureBuild(root, { build = () => run("pnpm", ["build"], { cwd: root }) } = {}) {
  let sourceMs = await latestSourceTime(join(root, "src"));
  let distMs = await buildTime(root);
  const rebuilt = distMs === 0 || distMs < sourceMs;
  if (rebuilt) {
    await build();
    // A concurrent source edit must not silently invalidate this take.
    sourceMs = await latestSourceTime(join(root, "src"));
    distMs = await buildTime(root);
  }
  if (distMs === 0 || distMs < sourceMs) throw new Error("dist/ is missing or older than src/ after pnpm build; capture stopped");
  return { dist: join(root, "dist"), builtAt: new Date(distMs).toISOString(), latestSourceAt: new Date(sourceMs).toISOString(), rebuilt };
}

export async function prepareCapture({ root, out, url, build }) {
  const info = await ensureCaptureBuild(root, { build });
  if (out) await writeFile(join(out, "run.json"), JSON.stringify({ startedAt: new Date().toISOString(), url: String(url), build: info }, null, 2) + "\n");
  return info;
}

export async function waitForCaptureReady(capture, { api = "__ic", now = () => performance.now(), pause = sleep } = {}) {
  const timeoutMs = 30_000, deadline = now() + timeoutMs;
  while (now() < deadline) {
    try {
      const ready = await capture.evaluate(`window.${api}?.ready === true`, Math.max(1, deadline - now()));
      if (ready && now() <= deadline) return;
    } catch (error) {
      if (now() >= deadline) break;
      if (!/context.*(destroyed|not found)|Cannot find context|navigat/i.test(error.message)) throw error;
    }
    await pause(Math.min(100, Math.max(0, deadline - now())));
  }
  throw new Error(`window.${api} was not ready within 30 s; capture stopped (debug=1 required)`);
}

export async function navigateCapture(capture, url, { api = "__ic" } = {}) {
  // Clear the preceding document's ready flag, including reloads of the same URL.
  await capture.evaluate(`window.${api} = undefined`);
  await capture.send("Network.setCacheDisabled", { cacheDisabled: true });
  const result = await capture.send("Page.navigate", { url: String(captureUrl(url)) });
  if (result.errorText) throw new Error(`Capture navigation failed: ${result.errorText}`);
  await waitForCaptureReady(capture, { api });
}
