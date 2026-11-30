#!/usr/bin/env python3
"""xa23: chuẩn hóa thành phần có sẵn, không bake sự kiện hoặc tạo âm mới."""
import hashlib, json, re, shutil, subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'art-src/lab/audio'
OUT = ROOT / 'public/assets/immortality-cultivation/audio/sfx/components'
ELEMENTS = ['', 'water', 'thunder', 'wind', 'ice', 'dark', 'light', 'wood', 'earth', 'poison', 'blood', 'void', 'star']
ids = {phase + ('-' + el if el else '') for el in ELEMENTS for phase in ['cast', 'impact-spirit', 'world-close']}
ids |= {f'{phase}-{el}' for el in ['ice', 'fire', 'poison', 'dark', 'earth'] for phase in ['release', 'release-dash', 'flyby', 'impact-stone', 'impact-flesh', 'impact-spirit', 'world-close']}

ids |= {'cast-fire', 'cast-ash'}
source_manifest = json.loads((SOURCE / 'manifest.json').read_text())

def ff(args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-threads', '1', *args], capture_output=True, check=True).stderr.decode()

def meter(path):
    log = ff(['-i', str(path), '-af', 'apad=pad_dur=0.4,ebur128=peak=true', '-f', 'null', '-'])
    momentary = [float(x) for x in re.findall(r'\bM:\s*(-?[\d.]+)', log)]
    peak = float(re.findall(r'Peak:\s*(-?[\d.]+) dBFS', log)[-1])
    return max(momentary), peak

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def main():
    manifest = {'status': 'NOT LISTENED — chủ dự án nghe và chấm', 'source': 'art-src/lab/audio/SOURCES.json', 'ingredients': {}}
    for id in sorted(ids):
        folder = OUT / id; folder.mkdir(parents=True, exist_ok=True)
        entries = []
        for filename in source_manifest[id]:
            take = Path(filename).stem
            src = SOURCE / id / filename
            dest = folder / filename
            if not src.exists(): raise FileNotFoundError(src)
            length = 1.6 if id.startswith('cast') else 1.8 if id.startswith('world-close') else .75 if id.startswith('flyby') else 1.1
            target = -21 if id.startswith('world-close') else -18
            raw = ff(['-i', str(src), '-af', f'atrim=duration={length},apad=pad_dur=0.4,ebur128=peak=true', '-f', 'null', '-'])
            measured = max(float(x) for x in re.findall(r'\bM:\s*(-?[\d.]+)', raw))
            gain = target - measured
            # The limiter is a guard for individual ingredients; event mix has its own output guard.
            filters = f'atrim=duration={length},asetpts=PTS-STARTPTS,volume={gain}dB,afade=t=in:d=0.002,afade=t=out:st={length-.04}:d=0.04,alimiter=limit=0.79:level=false'
            for attempt in range(3):
                ff(['-y', '-i', str(src), '-af', filters, '-ar', '48000', '-ac', '1', '-c:a', 'libopus', '-b:a', '96k', str(dest)])
                lufs, peak = meter(dest)
                if peak <= -1.5: break
                filters += f',volume={-2.0-peak}dB'
            if peak > -1: raise ValueError(f'{id}/{take}: {peak} dBTP')
            entries.append({'file': dest.relative_to(ROOT).as_posix(), 'source': src.relative_to(ROOT).as_posix(), 'sourceSha256': sha(src), 'sha256': sha(dest), 'lufsM': lufs, 'truePeakDb': peak, 'gainDb': gain})
            dest.with_suffix('.prompt.txt').write_text(f'Xử lý thành phần Adobe Firefly có sẵn: {src.relative_to(ROOT)}.\nNguồn và prompt gốc: art-src/lab/audio/SOURCES.json.\nCắt {length} giây; cân đỉnh LUFS-M {target}; fade 2/40 ms; giới hạn đỉnh; mono 48 kHz.\nKhông tạo sinh; không ghép một sự kiện hoàn chỉnh.\n')
        manifest['ingredients'][id] = entries
    (OUT / 'ir').mkdir(exist_ok=True)
    shutil.copy2(SOURCE / 'ir/hall-a.wav', OUT / 'ir/hall-a.wav')
    (OUT / 'SOURCES.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(ids)} thành phần, {sum(len(v) for v in manifest["ingredients"].values())} tệp; đỉnh cao nhất {max(e["truePeakDb"] for v in manifest["ingredients"].values() for e in v)} dBTP')

if __name__ == '__main__': main()
