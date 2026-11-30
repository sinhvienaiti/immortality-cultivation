#!/usr/bin/env python3
"""Phiếu 586: ghép tiếng phím UX8 từ thành phần Firefly đã có (phát triển từ 582)."""
import argparse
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
OUT = ROOT / "public/assets/immortality-cultivation/audio/sfx/keys"
RATE = 48000
AUDIO_PYTHON = os.environ.get("AUDIO_LAB_PYTHON", str(Path.home() / "AudioLab/.venv/bin/python"))
# Recorded layer, placement, relative level, low-pass cutoff, role.
RECIPES = {
    "key-letter": (.100, [("wood-hit-light", 0, 0, 3200, "attack"),
                           ("ui-panel-close", .001, -13, 4200, "brush"),
                           ("keys-silk-zither-space", .003, -17, 1800, "body")]),
    "key-wrong": (.080, [("wood-hit-light", 0, 0, 1300, "attack"),
                          ("ui-panel-close", .001, -20, 1600, "body"),
                          ("keys-silk-zither-space", .002, -28, 900, "tail")]),
    "key-lock": (.150, [("wood-hit-light", 0, 0, 2600, "attack"),
                         ("ui-confirm", .003, -18, 1500, "body"),
                         ("keys-silk-zither-space", .006, -17, 1200, "tail")]),
    "key-word": (.390, [("cutin-ink-whoosh", 0, -7, 3200, "prepare-travel"),
                         ("ui-panel-open", 0, 0, 3800, "brush"),
                         ("keys-silk-zither-space", .012, -13, 900, "tail")]),
    "key-word-short": (.220, [("cutin-ink-whoosh", 0, -7, 3200, "prepare-travel"),
                               ("ui-panel-open", 0, 0, 3800, "brush"),
                               ("keys-silk-zither-space", .012, -13, 900, "tail")]),
}
LIMITS = {"key-letter": .12, "key-wrong": .11, "key-lock": .18, "key-word": .42, "key-word-short": .25}
INTENTS = {
    "key-letter": "Chạm gỗ khô gần tai, nét bút tre mảnh, gảy đàn tranh rất nhẹ, thân gọn và đuôi thấp.",
    "key-wrong": "Gõ sơn mài trầm, thân mộc chắc, nét bút khựng rồi tắt êm trong 110 ms.",
    "key-lock": "Chạm mộc xác nhận khóa ô, đầu tiếng tức thì, dây đàn ấm rất ngắn.",
    "key-word": "Hít khí, bút quét thành nét, vệt khí lướt đi, dư âm đàn thấp dưới giọng đọc.",
    "key-word-short": "Hít khí, bút quét thành nét, vệt khí lướt đi với đuôi thấp rút trong 250 ms ở nhịp từ nhanh.",
}
FALLBACKS = {
    "keys-silk-zither-keys": "Các cửa sổ thân khác nhau của keys-silk-zither-space/take4.wav (582).",
    "cutin-seal-stamp": "ui-confirm + seal-formation (582); phím khóa dùng ui-confirm rất nhẹ.",
    "ui-reject": "wood-hit-light/take1.wav và take3.wav: lấy riêng đầu chạm gỗ sạch, lọc trầm và rút đuôi.",
}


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


def clean_sources(layer, excluded):
    """Reject clipped or flat-topped raw channels before downmixing and normalization."""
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


def decode(path):
    samples = array.array("f")
    samples.frombytes(ffmpeg("-i", path, "-ac", 1, "-ar", RATE, "-f", "f32le", "pipe:1").stdout)
    return samples


def hygiene(path):
    samples = decode(path)
    onset = next(i for i, x in enumerate(samples) if abs(x) > .001) / RATE * 1000
    dc = abs(sum(samples) / len(samples))
    tail = 20 * math.log10(max(1e-10, max(abs(x) for x in samples[-48:])))
    if onset > 10 or dc >= .001 or tail > -55:
        raise ValueError(f"Vệ sinh giải mã trượt {path.name}: onset={onset}, DC={dc}, đuôi={tail}")
    return {"onsetMs": onset, "dcPercent": dc * 100, "lastMsDbFS": tail,
            "decodedDuration": len(samples) / RATE,
            "decodedPcmSha256": hashlib.sha256(samples.tobytes()).hexdigest()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", choices=RECIPES)
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    previous = json.loads((OUT / "SOURCES.json").read_text()) if args.only and (OUT / "SOURCES.json").exists() else None
    manifest = {"ticket": 586, "tool": "Adobe Firefly Audio — ghép thành phần thật có sẵn, theo 582",
                "status": "NOT LISTENED — Claude làm clip nghe; chủ dự án nghiệm thu tiếng phím ở cổng chung 9",
                "licence": "Adobe Firefly, tài khoản của chủ dự án; điều phối đối chiếu quyền tài khoản trước phát hành",
                "sampleRate": RATE, "channels": 1, "targetLufsM": -20,
                "encoder": "soundfile/libsndfile Ogg Vorbis, compression_level=0.5 (Audio Lab)",
                "runtimeGainDb": {"key-letter": -12, "key-wrong": -6, "key-lock": -10, "key-word": -10, "key-word-short": -10},
                "runtimePitch": [.97, 1.03], "fallbacks": FALLBACKS, "excludedSources": [],
                "sounds": previous["sounds"] if previous else {}, "sourceMeasurements": {}}
    for layer in FALLBACKS:
        try:
            clean_sources(layer, manifest["excludedSources"])
        except ValueError:
            pass
    pools = {layer: clean_sources(layer, manifest["excludedSources"])
             for layer in sorted({item[0] for _, recipe in RECIPES.values() for item in recipe})}
    # Preserve the clean takes chosen by 582, and prefer the quieter paper articulation.
    pools["ui-panel-open"] = pools["ui-panel-open"][:2]
    pools["ui-panel-close"] = [p for p in pools["ui-panel-close"] if p.name in {"take1.wav", "take3.wav", "take4.wav"}]
    filtered = {}
    with tempfile.TemporaryDirectory(prefix="tt-keys-586-") as folder:
        temp = Path(folder)
        for cue, (duration, recipe) in RECIPES.items():
            if args.only and args.only != cue:
                continue
            entries = []
            for take in range(1, 5):
                output = array.array("f", [0]) * round(duration * RATE)
                sources, prompts, stride = [], [], 1
                for layer, offset, relative_db, lowpass, role in recipe:
                    pool = pools[layer]
                    path = pool[((take - 1) // stride) % len(pool)]
                    stride *= len(pool)
                    # Separate real zither windows, as in trial-key in 582. No offline pitch clones.
                    cache = (path, lowpass)
                    chain = f"highpass=f=150,lowpass=f={lowpass}"
                    if cache not in filtered:
                        samples = array.array("f")
                        samples.frombytes(ffmpeg("-i", path, "-ac", 1, "-ar", RATE, "-af", chain, "-f", "f32le", "pipe:1").stdout)
                        filtered[cache] = samples
                    samples = filtered[cache]
                    peak = max(abs(x) for x in samples)
                    threshold = max(.0001, peak * .01)
                    start = next(i for i, x in enumerate(samples) if abs(x) >= threshold)
                    if layer == "keys-silk-zither-space":
                        candidate = start + round((take - 1) * .08 * RATE)
                        start = candidate + next((i for i, x in enumerate(samples[candidate:]) if abs(x) >= threshold), 0)
                    start = max(0, start - 24)
                    destination = round(offset * RATE)
                    segment = samples[start:start + len(output) - destination]
                    # Dry wood transient occupies only the first 35 ms of the recorded hit.
                    if role == "attack":
                        segment = segment[:round(.035 * RATE)]
                    layer_peak = max(abs(x) for x in segment)
                    gain = .35 / layer_peak * 10 ** (relative_db / 20)
                    for i, value in enumerate(segment):
                        envelope = min(1, i / 24, (len(segment) - 1 - i) / (.008 * RATE))
                        output[destination + i] += value * gain * max(0, envelope)
                    prompt = path.with_suffix(".prompt.txt")
                    sources.append({"file": str(path.relative_to(ROOT)), "sha256": sha(path), "promptFile": str(prompt.relative_to(ROOT)),
                                    "rawClipGate": "PASS", "role": role, "startSample": start, "sampleCount": len(segment),
                                    "offsetSeconds": offset, "relativeGainDb": relative_db, "appliedGain": gain, "processing": chain})
                    prompts.append(str(prompt.relative_to(ROOT)) + "\n" + prompt.read_text())
                # Move repeated-word energy below speech after the initial brush articulation.
                if cue.startswith("key-word"):
                    low = 0.0
                    coefficient = math.exp(-2 * math.pi * 850 / RATE)
                    for i, value in enumerate(output):
                        low = (1 - coefficient) * value + coefficient * low
                        blend = min(1, max(0, (i / RATE - .055) / .025))
                        output[i] = value * (1 - blend) + low * blend
                master = temp / "master.wav"
                raw = temp / "mix.f32"; raw.write_bytes(output.tobytes())
                master_processing = "highpass=f=150,acompressor=threshold=0.08:ratio=4:attack=0.1:release=20:makeup=1"
                ffmpeg("-f", "f32le", "-ar", RATE, "-ac", 1, "-i", raw, "-af", master_processing, "-c:a", "pcm_f32le", master)
                level = measure(master)
                gain = -20 - level["lufsM"]
                target = OUT / f"{cue}-{take}.ogg"
                ceiling = .76
                for attempt in range(24):
                    fade = .045 if cue.startswith("key-word") else .025
                    chain = (f"volume={gain}dB,"
                             f"alimiter=limit={ceiling}:level=0:latency=1,"
                             f"afade=t=in:d=0.0005,afade=t=out:st={duration - .024 - fade}:d={fade},"
                             f"atrim=duration={duration - .024},apad=whole_dur={duration}")
                    normalized = temp / "normalized.wav"
                    ffmpeg("-i", master, "-af", chain, "-ar", RATE, "-ac", 1, "-c:a", "pcm_f32le", normalized)
                    # Zero the finite crop's DC using a tapered correction, retaining silent margins.
                    subprocess.run([AUDIO_PYTHON, "-c", "import soundfile as s,sys,numpy as n; a,r=s.read(sys.argv[1]); "
                                    "i=n.arange(len(a)); end=len(a)-round(.024*r)-1; "
                                    "w=n.clip(n.minimum(i/24,(end-i)/(.025*r)),0,1); a-=w*a.sum()/w.sum(); "
                                    "s.write(sys.argv[2],a,r,format='OGG',subtype='VORBIS',compression_level=.5)",
                                    str(normalized), str(target)], check=True)
                    measured = measure(target)
                    if measured["truePeakDb"] <= -1 and abs(measured["lufsM"] + 20) <= .5:
                        break
                    if measured["truePeakDb"] > -1:
                        ceiling *= 10 ** ((-1.3 - measured["truePeakDb"]) / 20)
                    gain += -20 - measured["lufsM"]
                if measured["truePeakDb"] > -1 or abs(measured["lufsM"] + 20) > .5:
                    raise ValueError(f"Mức xuất trượt {target.name}: {measured}")
                entry = {"file": target.name, "sha256": sha(target), "duration": duration, "sources": sources,
                         "targetLufsM": -20, "runtimeGainDb": manifest["runtimeGainDb"][cue],
                         "rawLufsM": level["lufsM"], "rawTruePeakDb": level["truePeakDb"],
                         "masterProcessing": master_processing, "normalizationGainDb": gain, "limiterCeiling": ceiling,
                         "dcRemoval": "Trừ trung bình có trọng số fade đầu 24 mẫu / cuối 25 ms, giữ 24 ms im cuối",
                         "processing": chain, **measured, **hygiene(target)}
                if entry["decodedDuration"] / .97 > LIMITS[cue]:
                    raise ValueError(f"Thời lượng thực ở cao độ chậm vượt trần {target.name}")
                entries.append(entry)
                target.with_suffix(".prompt.txt").write_text(
                    f"Phiếu 586 · {cue} · biến thể {take}\nAdobe Firefly Audio — ghép thành phần thật trong repo, theo 582.\n"
                    f"Chủ đích: {INTENTS[cue]}\n"
                    f"Xuất: mono 48 kHz, Ogg Vorbis, compression_level=0.5, {duration} s, −20 LUFS-M; "
                    f"gain runtime {manifest['runtimeGainDb'][cue]} dB, cao độ ±3 %.\n"
                    "Lọc dải 1–4 kHz của âm xong từ xuống dưới 850 Hz từ 55–80 ms.\n"
                    f"Chuỗi master: {master_processing}\nChuỗi xuất: {chain}\n"
                    f"DC hữu hạn trước mã hóa: {entry['dcRemoval']}.\nĐiểm cắt, gain và bộ lọc từng lớp chính xác:\n"
                    + json.dumps(sources, ensure_ascii=False, indent=2)
                    + "\n\nPrompt nguồn nguyên văn (hồ sơ lịch sử):\n\n" + "\n\n".join(prompts))
            if len({e["decodedPcmSha256"] for e in entries}) != 4:
                raise ValueError(f"PCM biến thể trùng: {cue}")
            manifest["sounds"][cue] = entries
            (OUT / f"{cue}.prompt.txt").write_text(
                f"Phiếu 586 · {cue}\nAdobe Firefly Audio — thành phần thật có sẵn.\n{INTENTS[cue]}\n"
                f"Công thức: {json.dumps(recipe, ensure_ascii=False)}\n"
                "Prompt nguồn nguyên văn và mọi phép xử lý trong từng <id>-<n>.prompt.txt và SOURCES.json.\n")
            print(cue, "4 bản", duration, "s", flush=True)
        for paths in pools.values():
            for path in paths:
                manifest["sourceMeasurements"][str(path.relative_to(ROOT))] = {"sha256": sha(path), **measure(path)}
    (OUT / "LICENSE.txt").write_text(
        "Nguồn: Adobe Firefly Audio, take và prompt của dự án trong thư viện sprint 05/11/2026.\n"
        "SOURCES.json ghi SHA-256, nguồn, điểm cắt, bộ lọc, gain và số đo từng bản.\n"
        "Điều phối đối chiếu hồ sơ quyền tài khoản/điều khoản lượt tạo trước phát hành; đây là hồ sơ xuất xứ.\n"
        "Chủ dự án nghe và nghiệm thu theo cổng tiếng phím dùng chung 9.\n")
    (OUT / "SOURCES.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()


