import type { WebGLRenderer } from "three";

function stats(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b);
  return {
    samples: values.length,
    mean: values.reduce((s, v) => s + v, 0) / values.length,
    median: sorted[Math.floor(sorted.length * 0.5)],
    p95: sorted[Math.ceil(sorted.length * 0.95) - 1],
  };
}

/** Alternate matched frames AB/BA so thermal drift affects both sides.
 * A timer query measures the whole GPU frame including the composer. A blocking
 * 1px readback is a separate end-to-end proxy when Metal exposes no timers. */
export async function profile(renderer: WebGLRenderer, draw: (t: number, on: boolean) => void) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  const pixel = new Uint8Array(4);
  const wait = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
  const rows: { phase: string; t: number; on: boolean; calls: number; triangles: number; ms: number }[] = [];
  const pending: { query: WebGLQuery; index: number }[] = [];
  let invalid = false;
  function collect() {
    if (!ext) return;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) invalid = true;
    while (pending.length && gl.getQueryParameter(pending[0]!.query, gl.QUERY_RESULT_AVAILABLE)) {
      const { query, index } = pending.shift()!;
      rows[index]!.ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
      gl.deleteQuery(query);
    }
  }
  const phases = ["flight", "impact"];
  for (const phase of phases) {
    for (let i = -12; i < 72; i++) {
      const t = phase === "flight" ? 1.2 + (2.55 * ((i + 72) % 72)) / 72 : 4 + ((i + 72) % 24) / 60;
      for (let j = 0; j < 2; j++) {
        const on = ((i + j) & 1) === 0;
        const query = ext && i >= 0 ? gl.createQuery() : null;
        if (query) gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
        const start = performance.now();
        draw(t, on);
        if (query) gl.endQuery(ext.TIME_ELAPSED_EXT);
        if (!ext) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        const ms = performance.now() - start;
        if (i < 0) continue;
        if (query) pending.push({ query, index: rows.length });
        const { calls, triangles } = renderer.info.render;
        rows.push({ phase, t, on, calls, triangles, ms });
      }
      if (i % 3 === 0) {
        await wait();
        collect();
      }
    }
  }
  for (let i = 0; i < 100 && pending.length; i++) {
    await wait();
    collect();
  }
  if (invalid || pending.length) throw Error("GPU disjoint or unavailable query results");
  const summary = phases.map((phase) => {
    const subset = rows.filter((r) => r.phase === phase);
    const a = subset.filter((r) => r.on),
      b = subset.filter((r) => !r.on);
    return {
      phase,
      on: stats(a.map((r) => r.ms)),
      off: stats(b.map((r) => r.ms)),
      delta: stats(a.map((v, i) => v.ms - b[i]!.ms)),
      peakCalls: Math.max(...a.map((r) => r.calls)),
      baselineCalls: b[0]!.calls,
      peakTriangles: Math.max(...a.map((r) => r.triangles)),
    };
  });
  return {
    method: ext ? "EXT_disjoint_timer_query_webgl2" : "CPU + GPU + readPixels",
    summary,
    renderer: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    agent: navigator.userAgent,
    foes: 200,
    memory: renderer.info.memory,
    rows,
  };
}
