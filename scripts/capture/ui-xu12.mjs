// After pnpm build: ../../.local/bin/heavy.sh --gpu node scripts/capture/ui-xu12.mjs --latency
// Add --video to also record the tour.
// --hold accepts 720, 1080, matrix, video and quit without a second Chrome.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createCapture, closeProcess, poll } from "./lib/capture-core.mjs";

const root = resolve(import.meta.dirname, "../..");
const reviewRoot = resolve(root, "../../../typing-game-review");
const out = join(reviewRoot, "captures/tu-tien/ui-xu12");
const base = "http://127.0.0.1:3038/";
const exceptions = [], networkErrors = [];
const capture = createCapture({ root, reviewRoot, exceptions, networkErrors,
  chrome:"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  launch(command,args,opts) {
    return spawn(command, [...args,"--use-mock-keychain","--password-store=basic",
      "--disable-features=DialMediaRouteProvider","--mute-audio"], opts);
  }
});
const { send, evaluate } = capture;
await mkdir(out, {recursive:true});
const preview = spawn("pnpm",["exec","vite","preview","--port","3038","--strictPort","--host","127.0.0.1"],
  {cwd:root,detached:true,stdio:["ignore","pipe","inherit"]});
let log = "";
preview.stdout.on("data", b => log += b);
async function run(command) {
  if(!["720","1080","matrix","video"].includes(command))throw Error("Unknown command");
  exceptions.length = networkErrors.length = 0;
  const { tour } = await import("./lib/ui-tour.mjs?run=" + Date.now());
  try { await tour({ capture, out, base, reviewRoot, command }); }
  finally { await writeFile(join(out,command+"-errors.json"),JSON.stringify({exceptions,networkErrors},null,2)); }
  if (exceptions.length || networkErrors.length) throw Error(JSON.stringify({exceptions,networkErrors}).slice(0,900));
}
try {
  await poll(()=>log.includes("3038"),{label:"preview",timeoutMs:15000});
  process.env.TMPDIR="/tmp";
  await capture.start();
  await send("Network.setCacheDisabled",{cacheDisabled:true});
  await send("Page.addScriptToEvaluateOnNewDocument",{source:`window.addEventListener("keydown",e=>{
    window.probeKey?.(e,performance.now());
  },true)`});
  if (!process.argv.includes("--hold")) {
    await run("matrix");
    await import("./ui-xu12-check.mjs");
    if(process.argv.includes("--video"))await run("video");
  }
  else {
    console.log("Ready");
    for await (const cmd of createInterface({input:process.stdin})) {
      if (cmd==="quit") break;
      try { await run(cmd.trim()); }
      catch(e) {
        console.error(e);
        console.log(await evaluate("({url:location.href,focus:document.activeElement?.className,text:document.body?.innerText.slice(0,700)})").catch(()=>null));
      }
      console.log("Ready");
    }
  }
} finally {
  if (process.argv.includes("--hold")) process.stdin.pause();
  try { await capture.cleanup(); } finally { await closeProcess(preview,true); }
}
