#!/usr/bin/env python3
"""Ticket 582: recorded realm cues assembled from existing Firefly components."""
import array
import argparse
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
OUT = ROOT / "public/assets/immortality-cultivation/audio/sfx/realm"
# Cue duration and recorded (layer, offset seconds, relative dB) components.
RECIPES = {
    "talisman-drop-mortal": (.66, [("keys-silk-zither-space", 0, 0), ("reward-linh-sa-pickup", .02, -9)]),
    "talisman-drop-spirit": (.82, [("reward-linh-sa-pickup", 0, 0), ("keys-silk-zither-space", .015, -5), ("cutin-bell-tail", .04, -10)]),
    "talisman-drop-heaven": (.96, [("twin-bronze-bell-high", 0, 0), ("reward-dao-fruit-reveal", .025, -5), ("keys-silk-zither-space", .01, -7)]),
    "talisman-pickup": (.46, [("reward-linh-sa-pickup", 0, 0), ("ui-panel-close", .008, -8)]),
    "talisman-pouch-full": (.36, [("keys-silk-zither-space", 0, 0), ("ui-panel-close", .008, -8)]),
    "realm-open": (1.14, [("ui-panel-open", 0, 0), ("seal-formation", .025, -7), ("keys-silk-zither-space", .04, -8)]),
    "realm-close": (.75, [("ui-panel-close", 0, 0), ("keys-silk-zither-space", .015, -7)]),
    "scribe-voice": (1.14, [("cutin-bell-tail", 0, -4), ("keys-silk-zither-space", .02, 0)]),
    "trial-key": (.11, [("keys-silk-zither-space", 0, 0), ("ui-panel-open", .001, -12)]),
    "trial-error": (.21, [("keys-silk-zither-space", 0, 0), ("ui-panel-close", .002, -10)]),
    "trial-tick": (.18, [("keys-silk-zither-space", 0, 0), ("reward-linh-sa-pickup", .001, -10)]),
    "grade-heaven": (1.54, [("cutin-bell-tail", 0, 0), ("twin-bronze-bell-high", .025, -3), ("reward-dao-fruit-reveal", .05, -5), ("keys-silk-zither-space", .01, -8)]),
    "grade-mastery": (1.14, [("twin-bronze-bell-high", 0, 0), ("reward-dao-fruit-reveal", .02, -4), ("keys-silk-zither-space", .01, -6)]),
    "grade-adept": (.75, [("cutin-bell-tail", 0, 0), ("reward-linh-sa-pickup", .015, -5), ("keys-silk-zither-space", .01, -7)]),
    "grade-novice": (.46, [("keys-silk-zither-space", 0, 0), ("reward-linh-sa-pickup", .01, -6)]),
    "backlash": (.96, [("elite-seal-break", 0, 0), ("cutin-bell-tail", .005, -5), ("keys-silk-zither-space", .01, -8)]),
    "talisman-seal": (.57, [("ui-confirm", 0, 0), ("seal-formation", .008, -8)]),
    "talisman-burn": (.75, [("elite-seal-break", 0, -4), ("ui-panel-close", .008, 0), ("cutin-bell-tail", .02, -10)]),
}
TARGETS = {"grade-heaven": -9.5, "grade-mastery": -10, "grade-adept": -11, "grade-novice": -12, "backlash": -11}
LIMITS = dict(zip(RECIPES, [1, 1, 1, .5, .4, 1.2, .8, 1.2, .12, .25, .2, 1.6, 1.2, .8, .5, 1, .6, .8]))

RATE = 48000
AUDIO_PYTHON = os.environ.get("AUDIO_LAB_PYTHON", str(Path.home() / "AudioLab/.venv/bin/python"))
FALLBACKS = {"cutin-seal-stamp": "ui-confirm + seal-formation", "gong-hit": "cutin-bell-tail",
             "keys-silk-zither-keys": "các nốt riêng trong keys-silk-zither-space", "twin-bell-giant": "cutin-bell-tail + twin-bronze-bell-high"}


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
            "decodedDuration": len(samples) / RATE,
            "decodedPcmSha256": hashlib.sha256(samples.tobytes()).hexdigest(),
            "lastMsDbFS": 20 * math.log10(max(1e-10, max(abs(x) for x in samples[-48:])))}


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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--only", choices=RECIPES, help="Ghép lại một id; giữ các id đã có trong SOURCES.json")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    existing = json.loads((OUT / "SOURCES.json").read_text()) if args.only else None
    manifest = {"ticket": 582, "tool": "Adobe Firefly Audio, thành phần có sẵn trong repo",
                "encoder": "libsndfile qua soundfile 0.14.0 có sẵn trong Audio Lab, Ogg Vorbis, compression_level 0.5",
                "status": "NOT LISTENED — chưa nghiệm thu bằng tai hoặc bản chơi",
                "licence": "Nguồn Adobe Firefly; chưa đối chiếu hồ sơ quyền tài khoản trong phiếu này",
                "sampleRate": RATE, "channels": 1, "uiTargetLufsM": -20, "stingerTier": "T5 (-12 đến -9 LUFS-M)",
                "fallbacks": FALLBACKS, "missing": [], "excludedSources": [], "sounds": {}, "sourceMeasurements": {}}
    if existing:
        manifest["sounds"] = existing["sounds"]
    for layer in FALLBACKS:
        try:
            clean_sources(layer, manifest["excludedSources"])
        except ValueError:
            pass
    pools = {layer: clean_sources(layer, manifest["excludedSources"])
             for layer in sorted({layer for _, layers in RECIPES.values() for layer, _, _ in layers})}
    with tempfile.TemporaryDirectory(prefix="tt-realm-582-") as temp:
        tmp = Path(temp)
        for cue, (duration, layers) in RECIPES.items():
            if args.only and cue != args.only:
                continue
            entries = []
            for take in range(1, 5 if cue == "trial-key" else 4):
                output = array.array("f", [0]) * round(duration * RATE)
                sources, prompts, stride = [], [], 1
                for layer, offset, db in layers:
                    pool = pools[layer]
                    source = pool[((take - 1) // stride) % len(pool)]
                    stride *= len(pool)
                    prompt = source.with_suffix(".prompt.txt")
                    raw = ffmpeg("-i", source, "-ac", 1, "-ar", RATE, "-f", "f32le", "pipe:1").stdout
                    samples = array.array("f"); samples.frombytes(raw)
                    # Keep the recorded action from its real onset, including its body.
                    peak = max(abs(x) for x in samples)
                    onset = next(i for i, x in enumerate(samples) if abs(x) >= max(.0001, peak * .01))
                    # Trial keys use four body windows from the clean sustained zither recording.
                    if layer == "keys-silk-zither-space" and cue == "trial-key":
                        candidate = onset + round((take - 1) * .08 * RATE)
                        onset = candidate + next((i for i, x in enumerate(samples[candidate:]) if abs(x) >= max(.0001, peak * .01)), 0)
                    if layer == "keys-silk-zither-space":
                        step = RATE // 100
                        envelope = [max(abs(x) for x in samples[i:i + step]) for i in range(0, len(samples), step)]
                        starts = [onset]
                        for frame in range(2, len(envelope)):
                            position = frame * step
                            if (envelope[frame] >= peak * .15 and envelope[frame] > max(envelope[frame-2:frame]) * 1.8
                                    and position - starts[-1] > RATE * .18):
                                starts.append(position)
                        candidate = starts[(take - 1) % len(starts)]
                        onset = candidate + next((i for i, x in enumerate(samples[candidate:]) if abs(x) >= max(.0001, peak * .01)), 0)
                    onset = max(0, onset - 24)
                    start = round(offset * RATE)
                    gain = 10 ** (db / 20)
                    for i, value in enumerate(samples[onset:onset + len(output) - start]):
                        output[start + i] += value * gain
                    role = "tail" if "tail" in layer else "body" if "zither" in layer or "panel" in layer else "accent"
                    sources.append({"file": str(source.relative_to(ROOT)), "sha256": sha(source),
                                    "role": role, "promptFile": str(prompt.relative_to(ROOT)),
                                    "startSample": onset, "offsetSeconds": offset, "gainDb": db, "rawClipGate": "PASS"})
                    prompts.append(str(prompt.relative_to(ROOT)) + "\n" + prompt.read_text())
                # Remove DC; fade 0.5 ms in and 60 ms out, preserving the recorded body and tail.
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
                target_level = TARGETS.get(cue, -20)
                gain = target_level - level["lufsM"]
                target = OUT / f"{cue}-{take}.ogg"
                ceiling = .76
                for attempt in range(24):
                    compression = "acompressor=threshold=0.18:ratio=3:attack=3:release=80:makeup=1,"
                    if cue in TARGETS:
                        compression += "asoftclip=type=tanh:threshold=0.85:output=1,volume=2.2,"
                    chain = (f"volume={gain}dB,{compression}alimiter=limit={ceiling}:level=0:latency=1,highpass=f=70,"
                             f"afade=t=in:d=0.0005,afade=t=out:st={duration-.072}:d=0.06,"
                             f"atrim=duration={duration-.012},apad=whole_dur={duration}")
                    normalized = tmp / "normalized.wav"
                    ffmpeg("-i", master, "-af", chain, "-ar", RATE, "-ac", 1, "-c:a", "pcm_f32le", normalized)
                    subprocess.run([AUDIO_PYTHON, "-c",
                                    "import soundfile as s,sys; a,r=s.read(sys.argv[1]); "
                                    "s.write(sys.argv[2],a,r,format='OGG',subtype='VORBIS',compression_level=.5)",
                                    str(normalized), str(target)], check=True)
                    measured = measure(target)
                    if measured["truePeakDb"] <= -1 and abs(measured["lufsM"] - target_level) <= .5:
                        break
                    if measured["truePeakDb"] > -1:
                        ceiling *= 10 ** ((-1.3 - measured["truePeakDb"]) / 20)
                    gain += target_level - measured["lufsM"]
                if measured["truePeakDb"] > -1 or abs(measured["lufsM"] - target_level) > .5:
                    raise ValueError(f"Mức xuất trượt: {target.name}: {measured}")
                target.with_suffix(".prompt.txt").write_text(
                    f"Phiếu 582 · {cue} · biến thể {take}\n"
                    "Cách làm: ghép tay các thành phần Firefly đã có; prompt nguồn nguyên văn ở dưới.\n"
                    "Chủ đích: tiên hiệp hoàng gia, ngọc sáng, cổ cầm ấm, lụa và gió trời; hành động có thân, điểm nhấn và dư âm.\n"
                    f"Xuất: mono 48 kHz, Ogg Vorbis (libsndfile, compression_level 0.5), {duration} s, LUFS-M {target_level}, gain {gain:.2f} dB, "
                    f"chuỗi xử lý: {chain}; lọc cao 35 Hz trước, fade đầu 0,5 ms, đuôi 60 ms, "
                    "12 ms im lặng cuối; runtime đổi cao độ ±3 %.\n\n" + "\n\n".join(prompts))
                entries.append({"file": target.name, "sha256": sha(target), "duration": duration,
                                "sources": sources, "normalizationGainDb": round(gain, 2), "limiterCeiling": ceiling,
                                "rawLufsM": level["lufsM"], "rawTruePeakDb": level["truePeakDb"], "targetLufsM": target_level,
                                "processing": chain, **measured, **decoded_hygiene(target)})
            manifest["sounds"][cue] = entries
            (OUT / f"{cue}.prompt.txt").write_text(
                f"Phiếu 582 · {cue}\nAdobe Firefly Audio — ghép thành phần đã thu trong repo.\n"
                "Tiên hiệp hoàng gia, chuông ngọc và cổ cầm ấm, lụa chuyển và gió trời.\n"
                + ("Thư Linh: ngân chuông và cổ cầm không lời, hiền hòa, trầm ấm.\n" if cue == "scribe-voice" else "")
                + f"Công thức chính xác: {json.dumps(layers, ensure_ascii=False)}\n"
                + "Nguồn và prompt nguyên văn từng biến thể ở <id>-<n>.prompt.txt; các điểm cắt trong SOURCES.json.\n")
            print(cue, len(entries), "bản,", duration, "s", flush=True)
    for paths in pools.values():
        for source in paths:
            key = str(source.relative_to(ROOT))
            if key not in manifest["sourceMeasurements"]:
                manifest["sourceMeasurements"][key] = {"sha256": sha(source), "promptFile": str(source.with_suffix(".prompt.txt").relative_to(ROOT)), **measure(source)}
    for cue, entries in manifest["sounds"].items():
        for entry in entries:
            if "decodedDuration" not in entry:
                entry.update(decoded_hygiene(OUT / entry["file"]))
            if entry["decodedDuration"] / .97 > LIMITS[cue]:
                raise ValueError(f"Thời lượng giải mã vượt trần: {entry['file']}")
        if len({entry["decodedPcmSha256"] for entry in entries}) != len(entries):
            raise ValueError(f"Biến thể trùng PCM: {entries[0]['file']}")
    (OUT / "LICENSE.txt").write_text(
        "Nguồn: Adobe Firefly Audio, các take và prompt do dự án tạo ngày 05/11/2026.\n"
        "Mỗi nguồn có đường dẫn, SHA-256 và prompt gốc trong SOURCES.json và hồ sơ cạnh OGG.\n"
        "Không dùng Kenney hoặc nguồn bên thứ ba trong bộ này.\n"
        "Chưa đối chiếu hồ sơ quyền tài khoản/điều khoản Adobe của lượt tạo; điều phối cần kiểm trước phát hành.\n"
        "Tệp này ghi xuất xứ, không cấp lại giấy phép CC0 cho âm Firefly.\n")
    (OUT / "SOURCES.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")


if __name__ == "__main__":
    main()
