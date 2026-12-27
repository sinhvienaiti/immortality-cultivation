from pathlib import Path
import json, subprocess
p=Path('/Volumes/SS990TPRO/htdocs/typing-game/games/immortality-cultivation')
o=Path('/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-08/tu-tien/pause-art')
d=p/'docs/codex-queue/xa121'; src=p/'art-src/ui/pause-panel-v1/panel-frame.v1.png'; rows=[]
def pixels(path,*args):
    return subprocess.check_output(['/opt/homebrew/bin/magick',str(path),*args,'-depth','8','rgb:-'])
for r in json.loads((o/'browser.json').read_text()):
    w=r['width']
    if not r['flag']:
        a=pixels(o/f'before-{w}.png'); b=pixels(o/f'after-{w}.png'); ds=[abs(x-y) for x,y in zip(a,b)]
        rows.append({'width':w,'noFlagMaxChannel':max(ds),'noFlagMeanChannel':sum(ds)/len(ds),'htmlIdentical':(d/f'before/{w}.html').read_bytes()==(d/f'after-{w}.html').read_bytes()})
    else:
        rect=r['rect']; x=round(rect['x']); y=round(rect['y']); rw=round(rect['width']); rh=round(rect['height']); b=round(r['border']); ms=[]
        for sx,sy,dx,dy in [(0,0,x,y),(1020,0,x+rw-b,y),(0,1320,x,y+rh-b),(1020,1320,x+rw-b,y+rh-b)]:
            ref=pixels(src,'-crop',f'180x180+{sx}+{sy}','+repage','-filter','Lanczos','-resize',f'{b}x{b}!','-background','#080a0e','-alpha','remove')
            actual=pixels(o/f'art-{w}.png','-crop',f'{b}x{b}+{dx}+{dy}','+repage')
            ms.append(sum(abs(a-b) for a,b in zip(ref,actual))/len(ref))
        rows.append({'width':w,'cornerMeanRGB_255_TL_TR_BL_BR':ms,'displayCornerPx':b,'sourceCornerPx':180})
result={'method':'Menu cô lập trên nền #080a0e; tắt animation/transition, cùng vị trí chuột (821,197). Góc PNG 180 px thu về 96 px Lanczos, ghép alpha lên cùng nền; MAE RGB thang 255.','measurements':rows,'conversion':json.loads((d/'conversion.json').read_text())}
(o/'measurements.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)); print(json.dumps(rows,indent=2))
