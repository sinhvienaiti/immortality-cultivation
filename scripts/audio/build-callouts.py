#!/usr/bin/env python3
"""xa108: pick and master the four approved callouts (callout-k1/dash/ult/twin) for the game.

Reads the Firefly Speech takes in art-src (never modified), measures each take
(EBU R128 integrated loudness, true peak, length, leading silence, voiced span,
tail), picks the two best takes per id by numbers, then trims the leading
silence to <= 10 ms, high-passes at 120 Hz, fades the tail and writes mono
48 kHz Ogg Vorbis at -16 +/-0.5 LUFS-I, <= -1.0 dBTP, plus SOURCES.json.
Output: public/assets/immortality-cultivation/audio/sfx/callouts (outside git).
"""
import array
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "art-src/lab/firefly-sprint-2026-11-05/callouts"
OUT = ROOT / "public/assets/immortality-cultivation/audio/sfx/callouts"
IDS = ["callout-k1", "callout-dash", "callout-ult", "callout-twin"]
RATE = 48000
TARGET_LUFS = -16.0
CEILING_DBTP = -1.0
AUDIO_PYTHON = os.environ.get("AUDIO_LAB_PYTHON", str(Path.home() / "AudioLab/.venv/bin/python"))


def ffmpeg(*args):
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *map(str, args)],
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        raise RuntimeError(result.stderr.decode())
    return result


def loudness(path):
    log = ffmpeg("-i", path, "-af", "ebur128=peak=true", "-f", "null", "-").stderr.decode()
    integrated = float(re.findall(r"I:\s*(-?[\d.]+) LUFS", log)[-1])
    peak = float(re.findall(r"Peak:\s*(-?[\d.]+) dBFS", log)[-1])
    return integrated, peak


def samples(path):
    data = array.array("f")
    data.frombytes(ffmpeg("-i", path, "-ac", 1, "-ar", RATE, "-f", "f32le", "pipe:1").stdout)
    return data


def measure(path):
    data = samples(path)
    integrated, peak = loudness(path)
    gate = 10 ** (-40 / 20)
    loud = [i for i, x in enumerate(data) if abs(x) > gate]
    first, last = (loud[0], loud[-1]) if loud else (0, len(data) - 1)
    tail = data[-int(.05 * RATE):]
    return {"lufsI": integrated, "truePeakDb": peak, "durationS": round(len(data) / RATE, 4),
            "leadSilenceMs": round(first / RATE * 1000, 1), "voicedS": round((last - first) / RATE, 4),
            "tailPeakDb": round(20 * __import__("math").log10(max(1e-10, max(abs(x) for x in tail))), 1)}


def score(m, median_voiced):
    """Lower is better: a full sentence (voiced span near the takes' median, not cut),
    a quiet tail (no clipped last word) and a clean, short onset."""
    s = abs(m["voicedS"] - median_voiced) * 4
    s += max(0, m["tailPeakDb"] + 40) * .05      # a loud last 50 ms risks a cut word
    s += m["leadSilenceMs"] / 1000                # shorter onset preferred
    s += max(0, m["truePeakDb"] + 3) * .2         # hot raw takes need more limiting
    return round(s, 4)


def master(src, dst_wav, lead_ms, gain_db):
    start = max(0, lead_ms - 6) / 1000
    # Trim to <= 10 ms of leading silence, high-pass 120 Hz, level, 10 ms fade-in guard
    # on the trimmed start, 60 ms tail fade, then a true-peak-safe limiter.
    duration = float(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                                              "-of", "csv=p=0", str(src)]).decode()) - start
    chain = (f"atrim=start={start},asetpts=PTS-STARTPTS,highpass=f=120:poles=2,volume={gain_db}dB,"
             f"afade=t=in:d=0.004,afade=t=out:st={max(0, duration - .06):.4f}:d=0.06,"
             f"alimiter=limit={10 ** ((CEILING_DBTP - .6) / 20):.5f}:attack=1:release=40:level=false:asc=false")
    ffmpeg("-i", src, "-af", chain, "-ac", 1, "-ar", RATE, "-c:a", "pcm_f32le", dst_wav)


def encode(wav, ogg):
    subprocess.run([AUDIO_PYTHON, "-I", "-c",
                    "import soundfile as s,sys; a,r=s.read(sys.argv[1]); "
                    "s.write(sys.argv[2],a,r,format='OGG',subtype='VORBIS',compression_level=0.5)",
                    str(wav), str(ogg)], check=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"ticket": "xa108", "status": "NOT LISTENED — chọn và xử lý bằng số đo, chưa nghe",
                "tool": "Adobe Firefly Generate Speech, giọng Brittney (05/11/2026, chủ dự án duyệt câu)",
                "encoder": "libsndfile qua soundfile (Audio Lab), Ogg Vorbis, compression_level 0.5",
                "processing": "trim lặng đầu <= 10 ms, high-pass 120 Hz, fade đuôi 60 ms, limiter, mono 48 kHz",
                "target": {"lufsI": TARGET_LUFS, "toleranceLu": .5, "maxDbtp": CEILING_DBTP}, "callouts": {}}
    with tempfile.TemporaryDirectory(prefix="tt-callouts-xa108-") as temp:
        tmp = Path(temp)
        for cid in IDS:
            takes = sorted((SOURCE / cid).glob("take*.wav"))
            raw = {t.stem: measure(t) for t in takes}
            voiced = sorted(m["voicedS"] for m in raw.values())
            median = voiced[len(voiced) // 2]
            for m in raw.values():
                m["score"] = score(m, median)
            picked = sorted(raw, key=lambda k: raw[k]["score"])[:2]
            entry = {"line": next(l.split(":", 1)[1].strip() for l in (SOURCE / cid / "take1.prompt.txt").read_text().splitlines() if l.startswith("line:")),
                     "measuredTakes": raw, "picked": picked, "files": []}
            for n, take in enumerate(picked, 1):
                src = SOURCE / cid / (take + ".wav")
                gain = TARGET_LUFS - raw[take]["lufsI"]
                for _ in range(4):
                    wav, ogg = tmp / f"{cid}-{n}.wav", OUT / f"{cid}-{n}.ogg"
                    master(src, wav, raw[take]["leadSilenceMs"], gain)
                    encode(wav, ogg)
                    lufs, tp = loudness(ogg)
                    if abs(lufs - TARGET_LUFS) <= .3 and tp <= CEILING_DBTP:
                        break
                    gain += TARGET_LUFS - lufs
                after = measure(ogg)
                if abs(after["lufsI"] - TARGET_LUFS) > .5 or after["truePeakDb"] > CEILING_DBTP:
                    raise ValueError(f"{ogg.name}: {after}")
                entry["files"].append({"file": "/assets/immortality-cultivation/audio/sfx/callouts/" + ogg.name,
                                       "source": str(src.relative_to(ROOT)), "sourceSha256": hashlib.sha256(src.read_bytes()).hexdigest(),
                                       "prompt": str(src.with_suffix(".prompt.txt").relative_to(ROOT)),
                                       "before": raw[take], "after": after, "gainDb": round(gain, 2)})
            manifest["callouts"][cid] = entry
            print(cid, "picked", picked, [(f["after"]["lufsI"], f["after"]["truePeakDb"], f["after"]["durationS"]) for f in entry["files"]])
    (OUT / "SOURCES.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
