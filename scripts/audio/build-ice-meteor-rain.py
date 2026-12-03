"""xa71: derive reusable stems from existing Adobe recordings; never bake a skill."""
import hashlib
import json
import re
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / "art-src/lab/firefly-sprint-2026-11-05/sound"
MASTER = ROOT / "art-src/audio/stems/ice-meteor-rain"
OUT = ROOT / "public/assets/immortality-cultivation/audio/sfx/components/ice-meteor-rain"
# One material per stem; duration and bands follow the material's role.
PARTS = {
    "gather": ("ice-vortex-loop", 1.15, -18, "highpass=f=180,lowpass=f=6500", 0),
    "release": ("ice-flying-sword-launch", .32, -14, "highpass=f=160,lowpass=f=8500", 0),
    "travel": ("ice-travel-loop", .78, -18.5, "highpass=f=280,lowpass=f=7500", 0),
    "head": ("ice-hit-heavy", .12, -18, "highpass=f=1800,lowpass=f=10000", 0),
    "body": ("ice-big-burst", .48, -13.5, "highpass=f=80,lowpass=f=4500", 0),
    "low": ("common-sub", .38, -17, "highpass=f=30,lowpass=f=140", 0),
    "tail": ("ice-big-burst", 2.4, -23, "highpass=f=200,lowpass=f=6500,equalizer=f=2200:t=q:w=1:g=-3", .5),
    "sweetener": ("ice-tail", 1.6, -25, "highpass=f=1200,lowpass=f=9000", 0),
}


def ff(args):
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", *args], capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode())
    return result


def measure(path):
    s = ff(["-v", "verbose", "-i", str(path), "-af", "apad=pad_dur=3,ebur128=peak=true:framelog=verbose", "-f", "null", "-"]).stderr.decode()
    momentary = max(float(n) for n in re.findall(r" M:\s*(-?[\d.]+)", s))
    peak = float(re.findall(r"Peak:\s*(-?[\d.]+) dBFS", s)[-1])
    pcm = np.frombuffer(ff(["-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", "48000", "-"]).stdout, dtype="<f4")
    rms = float(np.sqrt(np.mean(pcm ** 2)))
    spectrum = abs(np.fft.rfft(pcm)) ** 2
    low = float(spectrum[np.fft.rfftfreq(len(pcm), 1 / 48000) < 150].sum() / max(1e-20, spectrum.sum()))
    return {"momentaryMax": momentary, "truePeak": peak, "crestDb": round(float(20 * np.log10(max(1e-12, abs(pcm).max()) / max(1e-12, rms))), 2), "energyBelow150": round(low, 4), "duration": len(pcm) / 48000}


def main():
    MASTER.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    sources = []
    for role, (source, duration, target, bands, skip) in PARTS.items():
        for variant in range(1, 4):
            raw = RAW / f"tt-sfx-{source}" / f"take{variant}.wav"
            if source == "common-sub":
                raw = Path.home() / f"AudioLab/inbox/firefly/immortality-cultivation/tt-sfx-common-sub/tt-sfx-common-sub.v1-try1-var{variant}.wav"
            pcm = np.frombuffer(ff(["-v", "error", "-i", str(raw), "-f", "f32le", "-ac", "1", "-ar", "48000", "-"]).stdout, dtype="<f4")
            windows = np.sqrt(np.mean(pcm[:len(pcm) // 240 * 240].reshape(-1, 240) ** 2, axis=1))
            onset = max(0, int(np.argmax(windows > windows.max() * .16)) * .005 - .005)
            start = onset + skip
            name = f"{role}-{variant}"
            master = MASTER / f"{name}.wav"
            filters = f"atrim=start={start}:duration={duration},asetpts=N/SR/TB,aresample=48000,{bands},afade=t=in:d=0.004,afade=t=out:st={duration * .65}:d={duration * .35},apad=whole_dur={duration},atrim=duration={duration}"
            ff(["-v", "error", "-y", "-i", str(raw), "-af", filters, "-ac", "2", "-c:a", "pcm_f32le", str(master)])
            before = measure(master)
            if role in ("release", "travel"):
                # Tame an ingredient's excessive crest before tiering; never flatten the impact head.
                shaped = MASTER / f"{name}-shaped.wav"
                ff(["-v", "error", "-y", "-i", str(master), "-af", f"volume={6 - before['truePeak']}dB,asoftclip=type=tanh:threshold=0.8", "-c:a", "pcm_f32le", str(shaped)])
                shaped.replace(master)
                before = measure(master)
            gain = min(target - before["momentaryMax"], -2 - before["truePeak"])
            file = OUT / f"{name}.ogg"
            ff(["-v", "error", "-y", "-i", str(master), "-af", f"volume={gain}dB", "-c:a", "libopus", "-b:a", "160k", str(file)])
            prompt_file = raw.with_suffix(".prompt.txt")
            prompt = prompt_file.read_text() if prompt_file.exists() else "Nguồn Firefly sẵn có: tt-sfx-common-sub; hồ sơ art-src/lab/audio/SOURCES.json. Không sinh mới."
            (OUT / f"{name}.prompt.txt").write_text(prompt + f"\nxa71 processing: source={raw}; {filters}; gain={gain:.4f} dB; Ogg Opus 160k.\n")
            sources.append({"role": role, "variant": variant, "source": str(raw), "sourceSha256": hashlib.sha256(raw.read_bytes()).hexdigest(), "promptFile": str(prompt_file) if prompt_file.exists() else None, "sourceMetrics": measure(raw), "file": str(file.relative_to(ROOT)), "sha256": hashlib.sha256(file.read_bytes()).hexdigest(), "trimStart": start, "gainDb": gain, "targetMomentary": target, "metrics": measure(file)})
    record = {"status": "NOT LISTENED — chỉ dùng lab; chờ chủ dự án nghe", "tool": "Tái dùng Adobe Firefly Audio trong tài khoản chủ dự án; không sinh mới", "licence": "Kế thừa hồ sơ nguồn sẵn có; chưa nghiệm thu phát hành", "reference": "art-src/concept/ice-meteor-rain/board-xm26.jpg", "sources": sources}
    (MASTER / "SOURCES.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n")
    (OUT / "SOURCES.json").write_text(json.dumps(record, ensure_ascii=False, indent=2) + "\n")
    print(json.dumps({"stems": len(sources), "maxTruePeak": max(x["metrics"]["truePeak"] for x in sources)}, ensure_ascii=False))


if __name__ == "__main__":
    main()
