"""Chẩn đoán chỉ đọc: tổng PCM xa78 + xb01, đỉnh 4x và stem ±50 ms.

Không ghi media; không coi tổng các stem solo qua limiter là tổng mix.
Chạy từ thư mục game: python3 scripts/audio/diagnose-ice-meteor-xb02.py
"""
import array
import json
import math
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path('/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review')
ICE = ROOT / '2026-12-07/tu-tien/ice-meteor-rain-weight'
BASE = ROOT / '2026-12-04/tu-tien/audio-wiring/audio-wiring-60s.mp4'


def ffmpeg(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *args],
                          capture_output=True, check=True)


def db(value):
    return 20 * math.log10(max(value, 1e-12))


def main():
    label = sys.argv[1] if len(sys.argv) > 1 else 'round-2'
    raw_label = sys.argv[2] if len(sys.argv) > 2 else 'xb01-raw'
    # Một chu kỳ 60 s; cả ba chu kỳ có cùng PCM, cùng đỉnh và vị trí tương đối.
    graph = ('[0:a]aresample=48000,apad,atrim=duration=60[b];'
             '[1:a]apad,atrim=duration=60[i];'
             '[b][i]amix=inputs=2:normalize=0:duration=longest[m]')
    args = ('-i', str(BASE), '-i', str(ICE / f'{label}-mix.wav'))
    pcm = array.array('f', ffmpeg('-v', 'error', *args, '-filter_complex',
                      graph + ';[m]aresample=192000[o]', '-map', '[o]',
                      '-ac', '2', '-f', 'f32le', '-').stdout)
    index = max(range(len(pcm)), key=lambda i: abs(pcm[i]))
    at = (index // 2) / 192000
    result = {'baseline': str(BASE), 'ice': str(ICE / f'{label}-mix.wav'),
              'peakTimeSeconds': at, 'channel': index % 2,
              'peak4xDbFS': db(abs(pcm[index])), 'stems': {}}
    # 180 s đúng ba vòng, không limiter và không tự cân bằng gain.
    log = ffmpeg(*args, '-filter_complex', graph +
                 ';[m]aloop=loop=2:size=2880000,atrim=duration=180,'
                 'ebur128=peak=true[o]', '-map', '[o]', '-f', 'null', '-').stderr.decode()
    result['mix180'] = {
        'integratedLUFS': float(re.findall(r'I:\s*(-?[\d.]+) LUFS', log)[-1]),
        'truePeakDbTP': float(re.findall(r'Peak:\s*(-?[\d.]+) dBFS', log)[-1])}
    for name, path in [('xa78', BASE), ('ice-mix', ICE / f'{label}-mix.wav')] + [
            (name, ICE / f'{label}-{name}.wav') for name in
            ['gather', 'release', 'travel', 'impact', 'sweetener', 'wind']]:
        samples = array.array('f', ffmpeg('-v', 'error', '-i', str(path),
            '-af', f'aresample=192000,atrim=start={max(0, at-.05)}:end={at+.05}',
            '-ac', '2', '-f', 'f32le', '-').stdout)
        if not samples:
            result['stems'][name] = None
            continue
        center = min(len(samples)-1, round(.05 * 192000) * 2 + index % 2)
        result['stems'][name] = {
            'windowPeakDbFS': db(max(map(abs, samples))),
            'windowRmsDbFS': db(math.sqrt(sum(x*x for x in samples)/len(samples))),
            'signedValueNearMixPeak': samples[center]}
    result['linearPreGuardStems'] = {}
    for name in ['mix', 'gather', 'release', 'releaseLow', 'releaseBody', 'travel', 'travelWind', 'impact', 'head', 'body', 'low', 'tail', 'sweetener', 'wind']:
        path = ICE / f'{raw_label}-{name}.wav'
        samples = array.array('f', ffmpeg('-v','error','-i',str(path),'-af',f'volume=8,aresample=192000,atrim=start={at-.05}:end={at+.05}', '-ac','2','-f','f32le','-').stdout)
        center = min(len(samples)-1, round(.05*192000)*2+index%2)
        result['linearPreGuardStems'][name] = {'windowPeakDbFS':db(max(map(abs,samples))), 'windowRmsDbFS': db(math.sqrt(sum(x*x for x in samples)/len(samples))), 'signedValueNearMixPeak': samples[center]}
    result['note'] = 'Stem linear trước guard, bù x8 cho tap PCM16; stem solo sau guard không cộng được. Cửa sổ ±50 ms.'
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
