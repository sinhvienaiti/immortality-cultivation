import { sceneRoot } from "../theme/paintings";

export const CHAIN_CSS = `
.soul-chain {
  position:absolute; left:clamp(12px,1.66vw,32px); top:38vh; width:21.6vh;
  font:600 max(13px,1.58vh)/1.1 "Be Vietnam Pro",sans-serif;
  font-variant-numeric:lining-nums tabular-nums; white-space:nowrap; text-align:center;
  -webkit-text-stroke:.21em var(--s-ink); paint-order:stroke fill; text-shadow:0 2px 4px var(--s-ink);
}
.chain-caption,.chain-target,.chain-meter,.chain-arrow,.chain-damage,.chain-rewards,
.chain-steady,.chain-ring,.chain-shards,.chain-saved { position:absolute }
.chain-caption,.chain-arrow { left:0; width:13.4vh; top:-1.25vh }
.chain-arrow { top:5.1vh; transform:translateY(-50%); color:var(--s-price); font-size:2vh }
.chain-target { top:9.8vh; left:10.1vh; transform:translateY(-50%); color:var(--s-price); font-weight:700 }
.chain-meter { left:0; top:9.35vh; width:9.7vh; height:.9vh; filter:drop-shadow(0 1px 1px var(--s-ink)) }
.chain-meter::before,.chain-meter i {
  content:""; position:absolute; inset:0; mask:url("${sceneRoot}hud-brush.webp") center/100% 100% no-repeat;
  background:var(--s-muted); opacity:.48;
}
.chain-meter i { opacity:1; background:var(--s-jade); clip-path:inset(0 calc(100% - var(--amount) * 100%) 0 0) }
.soul-field:not(.still) .chain-meter i:not(.restart) { transition:clip-path 120ms ease-out }
.chain-ring,.chain-shards { left:15vh; top:1.35vh; width:4.4vh; height:4.4vh; filter:drop-shadow(0 1px 2px var(--s-ink)) }
.chain-ring,.chain-shards i { background:var(--s-price); mask:url("${sceneRoot}../souls/vong-1.webp") center/contain no-repeat }
.chain-shards i { position:absolute; inset:0; clip-path:inset(0 50% 0 0); animation:chain-crack 300ms ease-out both }
.chain-shards i+i { clip-path:inset(0 0 0 50%); --side:1 }
@keyframes chain-crack { to { transform:translate(calc(var(--side,-1) * .9vh),.6vh) rotate(calc(var(--side,-1) * 28deg)); opacity:0 } }
.chain-steady,.chain-saved { left:17.2vh; transform:translateX(-50%); top:6.1vh; color:var(--s-jade) }
.chain-saved { top:-.8vh; font-size:max(14px,1.67vh); color:var(--s-price) }
.chain-rewards { left:0; top:11.05vh; display:flex; gap:.85vh; color:var(--s-jade); font-weight:700; font-size:max(14px,1.85vh) }
.chain-rewards .full { color:var(--s-paper) }
.chain-rewards:has(span:not([hidden])+span:not([hidden])) { font-size:max(12px,1.58vh) }
.chain-damage { left:0; top:13.25vh; font-size:max(13px,1.67vh); color:var(--s-price) }
`;
