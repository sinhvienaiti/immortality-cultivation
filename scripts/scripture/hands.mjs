/** Real key presses for the browser scenarios (src/kit/tools/cdp-run.mjs). */
export const URL_ = process.env.URL ?? "http://127.0.0.1:3018/scripture.html";
export const OUT = process.env.OUT_DIR ?? "tmp/shots/scripture";

export function hands(page) {
  const named = { Enter: "\r", Tab: undefined, Escape: undefined, Backspace: undefined };
  const keyCode = { Enter: 13, Tab: 9, Escape: 27, Backspace: 8, ArrowRight: 39, ArrowLeft: 37 };
  return {
    async press(key, modifiers = 0) {
      const text = key in named ? named[key] : key.length === 1 && modifiers === 0 ? key : undefined;
      const base = { key, code: key, modifiers, windowsVirtualKeyCode: keyCode[key] ?? key.toUpperCase().charCodeAt(0) };
      await page.send("Input.dispatchKeyEvent", { type: text === undefined ? "rawKeyDown" : "keyDown", text, ...base });
      await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
    },
    /** Types `text` with each key at its own due time, so slow calls do not add up. */
    async type(text, wpm, { jitter = 0, slip = 0, until = () => false } = {}) {
      let due = Date.now();
      let n = 1;
      const random = () => (n = (n * 16807) % 2147483647) / 2147483647;
      const wait = async () => { due += (12000 / wpm) * (1 + jitter * (random() * 2 - 1)); const ms = due - Date.now(); if (ms > 0) await page.sleep(ms); };
      for (const c of text) {
        if (await until()) return;
        if (c !== " " && random() < slip) { await wait(); await this.press(c === "e" ? "r" : "e"); await wait(); await this.press("Backspace"); }
        await wait();
        await this.press(c);
      }
    },
    text: () => page.eval("document.querySelector('.sa-spoken').textContent"),
    view: () => page.eval("document.querySelector('.sa').dataset.view"),
    /** Starts from a clean or given save, full motion. */
    async open(save = {}) {
      await page.goto(URL_, { settle: 300 });
      await page.eval("(() => { const k = 'immortality-cultivation:scripture:v1'; localStorage.removeItem(k + ':bak'); localStorage.setItem(k, " + JSON.stringify(JSON.stringify({ v: 1, ...save })) + "); })()");
      await page.goto(URL_, { settle: 300 });
      for (let i = 0; i < 100 && !(await this.text()); i += 1) await page.sleep(100);
      await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
      await page.sleep(300);
    },
  };
}
