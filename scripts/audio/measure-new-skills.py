#!/usr/bin/env python3
"""Đo clip xa23 đã quay: cửa sổ âm trộn thật của từng mốc sim/view."""
import json, re, subprocess
from pathlib import Path
OUT = Path('/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-11-30/tu-tien/audio-new-skills')
WORK = Path('/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien/audio-new-skills')

def meter(path, start=None, duration=None):
    args = ['ffmpeg', '-hide_banner', '-nostdin', '-threads', '1']
    if start is not None: args += ['-ss', str(max(0, start))]
    args += ['-i', str(path)]
    if duration is not None: args += ['-t', str(duration)]
    args += ['-vn', '-af', 'apad=pad_dur=0.4,ebur128=peak=true', '-f', 'null', '-']
    log = subprocess.run(args, capture_output=True, check=True).stderr.decode()
    momentary = [float(x) for x in re.findall(r'\bM:\s*(-?[\d.]+)', log)]
    return {'lufsM': max(momentary), 'truePeakDb': float(re.findall(r'Peak:\s*(-?[\d.]+) dBFS', log)[-1])}

def main():
    levels = {'status': 'NOT LISTENED — chỉ đo máy; chủ dự án chấm bằng tai',
      'method': 'ffmpeg ebur128 400 ms; từng mốc đo 1,6 giây của bản AAC trộn thật, có cả lớp chồng; không phải mức solo của tệp nguyên liệu',
      'segments': {}, 'events': []}
    offset = 0
    for name in ['frost', 'talismans', 'xiangliu']:
        record = json.loads((WORK / (name + '-events.json')).read_text())
        movie = WORK / (name + '.mp4')
        levels['segments'][name] = {'untrimmed': meter(movie), 'reviewGainDb': -1}
        events = [e for e in record['events'] if (e['type'] == 'skill-fx' and e.get('stage') in ['frost-charge', 'frost-fall', 'frost-impact']) or e['type'] in ['talisman-drop', 'talisman-magnet', 'talisman-pickup', 'talisman-consumed']]
        events += record['view']
        events.sort(key=lambda e: e['at'])
        for e in events:
            at = e['at'] - record['start']
            if not (0 <= at < record['frameCount'] / 30): continue
            id = e.get('stage') or (e['kind'] + '-' + e['phase'] if 'kind' in e else e['type'])
            takes = [t for t in record['takes'] if abs(t['page'] - e['at']) < .04]
            levels['events'].append({'segment': name, 'id': id, 'at': round(at, 4), 'tick': e.get('tick'), 'element': e.get('element'),
              'tier': e.get('tier'), 'final': e.get('final'), 'clipAt': round(offset+at,4), 'files': sorted({t['file'] for t in takes}), **meter(OUT / 'audio-new-skills.mp4', offset+at, min(1.6, record['frameCount']/30-at))})
        offset += float(subprocess.check_output(['ffprobe','-v','error','-show_entries','format=duration','-of','default=nw=1:nk=1',str(movie)]))
    levels['clip'] = meter(OUT / 'audio-new-skills.mp4')
    (OUT / 'levels.json').write_text(json.dumps(levels, ensure_ascii=False, indent=2) + '\n')
    assert levels['clip']['truePeakDb'] <= -1, levels['clip']
    assert (OUT / 'audio-new-skills.mp4').stat().st_size <= 25_000_000
    print(len(levels['events']), 'mốc; clip', levels['clip'])

if __name__ == '__main__': main()
