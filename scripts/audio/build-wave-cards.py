#!/usr/bin/env python3
"""Phiếu 558: ghép thành phần Firefly có sẵn, xuất 40 OGG và hồ sơ nguồn."""
import array
import hashlib
import json
import math
import os
from pathlib import Path
import re
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "art-src/lab/firefly-sprint-2026-11-05/sound"
OUT = ROOT / "public/assets/immortality-cultivation/audio/sfx/cards"
# id: độ dài, [(thành phần, offset giây, mức tương đối dB)]
RECIPES = {
    "card-reveal-common": (.58, [("ui-card-deal", 0, 0), ("ui-panel-open", .01, -8)]),
    "card-reveal-rare": (.90, [("ui-card-deal", 0, 0), ("reward-rare-drop", .035, -5)]),
    "card-reveal-legendary": (1.15, [("ui-card-deal", 0, 0), ("reward-rare-drop", .035, -3), ("twin-glint-shimmer", .08, -10)]),
    "card-pick": (.70, [("ui-confirm", 0, 0), ("reward-beast-core-pickup", .02, -7)]),
    "card-renew": (.75, [("ui-panel-open", 0, 0), ("reverse-shimmer", .015, -9)]),
    "card-pass": (.40, [("ui-panel-close", 0, 0)]),
    "proc-burn": (.46, [("fire-crackle-bright", 0, 0), ("fire-glint", 0, -5)]),
    "proc-chain": (.46, [("thunder-hit-light", 0, 0), ("metal-glint", .025, -12)]),
    "proc-shield": (.46, [("seal-formation", 0, 0), ("metal-glint", 0, -5)]),
    "proc-heal": (.46, [("reward-elixir-drop", 0, 0), ("spirit-motes", .015, -10)]),
}
RATE = 48000
AUDIO_PYTHON = os.environ.get("AUDIO_LAB_PYTHON", str(Path.home() / "AudioLab/.venv/bin/python"))


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def ffmpeg(*args):
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostdin", "-y", *map(str, args)],
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode:
        raise RuntimeError(result.stderr.decode())
    return result


def measure(path):
    result = ffmpeg("-i", path, "-af", "apad=pad_dur=0.4,ebur128=peak=true", "-f", "null", "-")
    log = result.stderr.decode()
    momentary = [float(x) for x in re.findall(r"\bM:\s*(-?[\d.]+)", log)]
    peak = float(re.findall(r"Peak:\s*(-?[\d.]+) dBFS", log)[-1])
    return {"lufsM": max(momentary), "truePeakDb": peak}


def decoded_hygiene(path):
    samples = array.array("f")
    samples.frombytes(ffmpeg("-i", path, "-ac", 1, "-ar", RATE, "-f", "f32le", "pipe:1").stdout)
    dc = abs(sum(samples) / len(samples))
    onset = next(i for i, value in enumerate(samples) if abs(value) > .001) / RATE * 1000
    if dc >= .001 or onset > 2:
        raise ValueError(f"Vệ sinh sau giải mã trượt: {path.name}: DC {dc}, đầu tiếng {onset} ms")
    return {"dcPercent": dc * 100, "onsetMs": onset,
            "lastMsDbFS": 20 * math.log10(max(1e-10, max(abs(x) for x in samples[-48:])))}


def clean_sources(layer, excluded):
    """L1 trên từng kênh gốc, trước trộn/chuẩn hóa: loại đỉnh bẹt hoặc clip."""
    clean = []
    for path in sorted((SOURCE / ("tt-sfx-" + layer)).glob("take*.wav")):
        info = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "stream=channels",
                                                  "-of", "json", str(path)]))["streams"][0]
        channels = info["channels"]
        samples = array.array("f"); samples.frombytes(ffmpeg("-i", path, "-f", "f32le", "pipe:1").stdout)
        reason = None
        for channel in range(channels):
            clipped, flat, previous = 0, 0, 0
            for sample in samples[channel::channels]:
                clipped = clipped + 1 if abs(sample) >= .999 else 0
                flat = flat + 1 if abs(sample) > .1 and abs(sample - previous) < 1e-8 else 1
                if clipped >= 3 or flat >= 4:
                    reason = "clip ≥3 mẫu" if clipped >= 3 else "đỉnh bẹt ≥4 mẫu trên −20 dBFS"
                    break
                previous = sample
            if reason:
                break
        if reason:
            excluded.append({"file": str(path.relative_to(ROOT)), "reason": reason})
        else:
            clean.append(path)
    if not clean:
        raise ValueError(f"Không có nguồn sạch L1 cho {layer}")
    return clean


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = {"ticket": 558, "tool": "Adobe Firefly Audio, thành phần có sẵn trong repo",
                "encoder": "libsndfile qua soundfile 0.14.0 có sẵn trong Audio Lab, Ogg Vorbis, compression_level 0.5",
                "status": "NOT LISTENED — chưa nghiệm thu bằng tai hoặc bản chơi",
                "licence": "Nguồn Adobe Firefly; chưa đối chiếu hồ sơ quyền tài khoản trong phiếu này",
                "sampleRate": RATE, "channels": 1, "targetLufsM": -20, "excludedSources": [], "sounds": {}}
    pools = {layer: clean_sources(layer, manifest["excludedSources"])
             for layer in sorted({layer for _, layers in RECIPES.values() for layer, _, _ in layers})}
    with tempfile.TemporaryDirectory(prefix="tt-cards-558-") as temp:
        tmp = Path(temp)
        for cue, (duration, layers) in RECIPES.items():
            entries = []
            for take in range(1, 5):
                output = array.array("f", [0]) * round(duration * RATE)
                sources, prompts, stride = [], [], 1
                for layer, offset, db in layers:
                    pool = pools[layer]
                    source = pool[((take - 1) // stride) % len(pool)]
                    stride *= len(pool)
                    prompt = source.with_suffix(".prompt.txt")
                    raw = ffmpeg("-i", source, "-ac", 1, "-ar", RATE, "-f", "f32le", "pipe:1").stdout
                    samples = array.array("f"); samples.frombytes(raw)
                    # Lấy phần hành động từ đầu tiếng thực; tránh cắt chỉ còn một đỉnh trầm.
                    peak = max(abs(x) for x in samples)
                    onset = next(i for i, x in enumerate(samples) if abs(x) >= max(.0001, peak * .01))
                    onset = max(0, onset - 24)
                    start = round(offset * RATE)
                    gain = 10 ** (db / 20)
                    for i, value in enumerate(samples[onset:onset + len(output) - start]):
                        output[start + i] += value * gain
                    sources.append({"file": str(source.relative_to(ROOT)), "sha256": sha(source),
                                    "startSample": onset, "offsetSeconds": offset, "gainDb": db, "rawClipGate": "PASS"})
                    prompts.append(str(prompt.relative_to(ROOT)) + "\n" + prompt.read_text())
                # Lọc DC nhẹ; fade đầu 0,5 ms và đuôi 60 ms, giữ thân và dư âm của nguồn thật.
                previous, filtered = 0.0, 0.0
                coefficient = math.exp(-2 * math.pi * 35 / RATE)
                for i, value in enumerate(output):
                    filtered = coefficient * (filtered + value - previous); previous = value
                    envelope = min(1, i / 24, (len(output) - 1 - i) / (.06 * RATE))
                    output[i] = filtered * max(0, envelope)
                rawpath = tmp / "mix.f32"; rawpath.write_bytes(output.tobytes())
                master = tmp / "master.wav"
                ffmpeg("-f", "f32le", "-ar", RATE, "-ac", 1, "-i", rawpath, "-c:a", "pcm_f32le", master)
                level = measure(master)
                gain = -20 - level["lufsM"]
                target = OUT / f"{cue}-{take}.ogg"
                ceiling = .76
                for attempt in range(8):
                    chain = (f"volume={gain}dB,alimiter=limit={ceiling}:level=0:latency=1,highpass=f=70,"
                             f"afade=t=in:d=0.0005,afade=t=out:st={duration-.072}:d=0.06,"
                             f"atrim=duration={duration-.012},apad=whole_dur={duration}")
                    normalized = tmp / "normalized.wav"
                    ffmpeg("-i", master, "-af", chain, "-ar", RATE, "-ac", 1, "-c:a", "pcm_f32le", normalized)
                    subprocess.run([AUDIO_PYTHON, "-c",
                                    "import soundfile as s,sys; a,r=s.read(sys.argv[1]); "
                                    "s.write(sys.argv[2],a,r,format='OGG',subtype='VORBIS',compression_level=.5)",
                                    str(normalized), str(target)], check=True)
                    measured = measure(target)
                    if measured["truePeakDb"] <= -1 and abs(measured["lufsM"] + 20) <= .5:
                        break
                    if measured["truePeakDb"] > -1:
                        ceiling *= 10 ** ((-1.3 - measured["truePeakDb"]) / 20)
                    gain += -20 - measured["lufsM"]
                if measured["truePeakDb"] > -1 or abs(measured["lufsM"] + 20) > .5:
                    raise ValueError(f"Mức xuất trượt: {target.name}: {measured}")
                target.with_suffix(".prompt.txt").write_text(
                    f"Phiếu 558 · {cue} · biến thể {take}\n"
                    "Cách làm: ghép tay các thành phần Firefly đã có; prompt nguồn nguyên văn ở dưới.\n"
                    f"Xuất: mono 48 kHz, Ogg Vorbis (libsndfile, compression_level 0.5), {duration} s, LUFS-M −20, gain {gain:.2f} dB, "
                    "lọc cao 35 Hz trước và 70 Hz sau limiter, fade đầu 0,5 ms, đuôi 60 ms, "
                    "12 ms im lặng cuối; runtime đổi cao độ ±3 %.\n\n" + "\n\n".join(prompts))
                entries.append({"file": target.name, "sha256": sha(target), "duration": duration,
                                "sources": sources, "normalizationGainDb": round(gain, 2), "limiterCeiling": ceiling,
                                **measured, **decoded_hygiene(target)})
            manifest["sounds"][cue] = entries
            print(cue, "4 bản,", duration, "s", flush=True)
    (OUT / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
