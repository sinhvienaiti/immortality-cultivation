// xa60: ship the existing lab sheets unchanged. All media remains ignored.
import {copyFile, mkdir, readFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
if(!/^public\/assets\/\*\*\s*$/m.test(await readFile(resolve(root,'.gitignore'),'utf8')))throw Error('Assets must stay ignored');
const sheets=['circle_05','star_09','star_07','trace_06','slash_02','smoke_07','dirt_02','dirt_03','circle_02','circle_03','light_01','twirl_01'];
const files=sheets.map(n=>[`art-src/lab/tex/${n}.png`,`tex/${n}.png`]);
files.push(['art-src/lab/vfx/aura/qi-streak-3.png','aura/qi-streak-3.png'],['art-src/lab/vfx/sigils/metal-crack.png','sigils/metal-crack.png']);
// 05/12 in-game v2: approved Metal components (VFX_LIBRARY), unchanged.
files.push(['art-src/lab/vfx/metal-components/shockring.v1-try1-round.png','impact/shockring-round.png'],['art-src/lab/vfx/metal-ult/impact-crack-b.png','impact/metal-crack-radial.png'],['art-src/lab/vfx/metal-components/sheath.v1-try1.png','aura/metal-sheath.png']);
// 05/12 in-game Swordfall: the owner-approved mass-rain parts (sword-rain-mass-fx.ts), sub-paths kept under mass/.
for (const n of ['concept/sword-rain-v2/D4.v1-alpha.png','concept/sword-rain-v2/D4.v3-alpha.png','concept/sword-rain-mass/C4-alpha.png',
  'concept/sword-rain-v3/big/C7-alpha.png','concept/sword-rain-v3/big/debris-alpha.png','concept/sword-rain-v3/energy/gold-G2d.png',
  ...['release-r1','tremor-v2','burst-v2','shock-w2','dust2-b','dust2-c','contact-C2','contact-big1'].map(f=>`concept/sword-rain-v3/${f}.png`),
  'lab/tex/star_07.png','lab/tex/light_01.png','lab/vfx/metal-components/shockring.v1-try1-round.png','lab/vfx/metal-components/caster-seal.v1-try1.alpha.png','lab/vfx/metal-components/sword-streak.v1-try3.alpha.png','lab/vfx/metal-components/core-burst.v1-try1.alpha.png','lab/vfx/metal-components/sheath.v1-try1.png','lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.v1.glb','lab/vfx/metal-ult/models3d/tripo/ult-metal-sword.nobase.platinum.lod1200.glb','lab/vfx/metal-ult/impact-crack-b.png','lab/vfx/metal-ult/impact-crack-b-glow.png','vfx/frost-lance-demo2d/d2-cracks-radial-glow.png'])
  files.push([`art-src/${n}`, `mass/${n}`]);
for (const n of ["radial-rays", "sword-streak-field", "burst-star", "slash-crescent", "cracked-brush-burst"]) files.push([`art-src/skills/impact-tex/${n}-mask.png`, `impact/${n}-mask.png`]);
// Metal intentionally declares zero flipbooks (element-metal.ts). Crescent already ships its Metal atlas.
for(const [src,dest]of files){const to=resolve(root,'public/assets/immortality-cultivation/fx/sword',dest);await mkdir(dirname(to),{recursive:true});await copyFile(resolve(root,src),to);}
console.log(`Sword VFX: ${files.length} unchanged lab sheets copied; Metal has no additional flipbooks.`);

// LOD is mechanical derivation of the SAME runtime sword, not new art. Original, UVs and all PBR maps remain.
import {spawnSync} from 'node:child_process';
for (const [tier,budget] of [['high',2000],['medium',2000]]) {
  const source=resolve(root,'public/assets/immortality-cultivation/hero/sword.glb');
  const dest=source.replace('.glb',`-fx-${tier}.glb`);
  const result=spawnSync('/Applications/Blender.app/Contents/MacOS/Blender',['--background','--threads','4','--python',resolve(root,'scripts/models/sword-fx-lod.py'),'--',source,dest,String(budget)],{stdio:'inherit'});
  if(result.status!==0)throw Error(`Sword ${tier} LOD failed`);
}
