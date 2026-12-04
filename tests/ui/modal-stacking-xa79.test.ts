import { expect, it } from "vitest";

// Uses the sweep's one existing headless Chrome; never launches a browser.
it.skipIf(!process.env.XA79_BROWSER)("paints Results and Settings above skill slots in the real stylesheet", async () => {
  const response = await fetch("http://127.0.0.1:3179", {
    method: "POST",
    body: JSON.stringify({ op: "eval", code: `(() => {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;transform:translateZ(0);pointer-events:none';
      const overlay = document.createElement('div'); overlay.className = 'ic-overlay';
      const wing = document.createElement('div'); wing.className = 'ic-bq ic-hud-wings';
      wing.style.cssText = 'inset:0;width:100%;height:100%;pointer-events:auto';
      const results = document.createElement('div'); results.className = 'ic-results';
      const menu = document.createElement('div'); menu.className = 'ic-menu-veil';
      for (const panel of [results, menu]) panel.style.cssText = 'position:absolute;inset:0;translate:none;width:100%;height:100%;max-height:none;pointer-events:auto';
      overlay.append(results, menu); host.append(overlay, wing); document.body.append(host);
      try {
        const rows = [];
        for (const panel of [results, menu]) {
          results.hidden = panel !== results; menu.hidden = panel !== menu;
          rows.push({panel:panel.className, top:document.elementFromPoint(20,20) === panel,
            overlayZ:Number(getComputedStyle(overlay).zIndex), wingZ:Number(getComputedStyle(wing).zIndex)});
        }
        results.hidden = true; menu.hidden = true;
        return {rows, closedZ:Number(getComputedStyle(overlay).zIndex), wingZ:Number(getComputedStyle(wing).zIndex)};
      } finally {host.remove();}
    })()` }),
  });
  const result = await response.json() as { result: { rows: { panel: string; top: boolean; overlayZ: number; wingZ: number }[]; closedZ: number; wingZ: number }; error?: string };
  expect(result.error).toBeUndefined();
  for (const row of result.result.rows) {
    expect(row.top, row.panel).toBe(true);
    expect(row.overlayZ, row.panel).toBeGreaterThan(row.wingZ);
  }
  expect(result.result.closedZ).toBeLessThan(result.result.wingZ);
});
