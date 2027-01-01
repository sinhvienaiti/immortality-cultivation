// Scenario for src/kit/tools/cdp-run.mjs and a local Vite dev server.
// Use the union of all frames, even in Low mode. No clock dependence.
export default async function overlap(page) {
  const origin = process.env.NPC_ORIGIN ?? "http://127.0.0.1:3977";
  const index = await (await fetch(origin+"/assets/npc-clips/index.json")).json();
  await page.goto(origin+"/tools/npc-clips/check.html",{settle:400});
  const cast = {shop:"F1",defeat:"M5"};
  const rows = [];
  for (const [tab,id] of Object.entries(cast)) {
    if (!index[id]) continue;
    for (const width of [1366,1920,2560]) {
      await page.viewport(width,width===1366 ? 768 : width*9/16);
      const row = await page.eval("window.checkNpc("+JSON.stringify(tab)+")");
      if (row?.id!==id || row.overlap!==0) throw Error(JSON.stringify(row));
      rows.push({...row,clips:index[id].clips});
    }
  }
  if (!rows.length) throw Error("Chưa có phim để kiểm tra");
  return rows;
}
