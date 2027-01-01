import { once } from "node:events";
import { createConnection } from "node:net";
import { relative } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeEach, expect, inject, vi } from "vitest";

const file = relative(process.cwd(), expect.getState().testPath!).replaceAll("\\", "/");
const socket = createConnection(inject("cpuSocket"));
const send = (value: unknown) => socket.write(JSON.stringify(value) + "\n");
async function confirm(value: unknown) {
  const reply = once(socket, "data");
  send(value);
  await Promise.race([reply, closed]);
}
const closed = once(socket, "close").then(() => { throw Error("CPU watchdog disconnected"); });
await confirm([process.pid, file]);
beforeEach(({ task }) => { send(task.name); });
afterAll(async () => {
  await confirm(null);
  socket.end();
});

// Same retry interval and fake-clock step as vi.waitFor, without its wall timer.
export async function waitForReady<T>(check: () => T | Promise<T>): Promise<T> {
  let waiting = false;
  for (;;) {
    if (vi.isFakeTimers()) vi.advanceTimersByTime(50);
    try {
      const result = await check();
      if (waiting) send({ ready: true });
      return result;
    } catch (error) {
      // A retrying assertion alone is not evidence that loading progressed.
      if (!waiting) send({ waiting: String(error).split("\n")[0]?.slice(0, 200) });
      waiting = true;
      await sleep(50);
    }
  }
}
