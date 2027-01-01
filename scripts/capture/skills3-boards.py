#!/usr/bin/env python3
"""LAB | GAME boards and real-speed side-by-side clips of the three new skills (skills3-ingame P7), from skills3-ingame.mjs's takes.
python3 scripts/capture/skills3-boards.py [ward|ice|van ...]   needs ffmpeg and magick; PACK=P9 reads and writes another package's folder

A moment is named by the seconds since the cast. The approved films start before their cast (LEAD, frames) and hold on hits, so the
film's frame for a cast tick is tick + LEAD, read at the flashes both share (first ring, each blast)."""
import json, os, statistics, subprocess, sys, tempfile
T = os.environ.get("REVIEW", "/Volumes/SS990TPRO/htdocs/typing-game-review/captures/tu-tien") + "/"
P = T + "skills3-ingame/" + os.environ.get("PACK", "P7") + "/"
FF = "/opt/homebrew/bin/ffmpeg"
FILM = {"ward": T + "sword-guard-v17/APPROVED-r1/r1-TOAN-CANH-1920x1080.mp4", "ice": T + "ice-meteor-v16/APPROVED-s1/s1/v16s1-TOAN-CANH-1920x1080.mp4",
        "van": T + "sword-galaxy-v13/APPROVED-r1/r1-TOAN-CANH-1920x1080.mp4"}
LEAD = {"ward": [(0, 20), (948, 20)], "ice": [(0, -1), (127, -1), (489, 20), (564, 21), (566, 25), (900, 25)], "van": [(0, 24), (474, 24)]}

def film_frame(name, age):
    points = LEAD[name]
    for (a, x), (b, y) in zip(points, points[1:]):
        if age <= b: return round(age + x + (y - x) * (age - a) / (b - a))
    return round(age + points[-1][1])

def frame(video, n, out):
    subprocess.run([FF, "-y", "-loglevel", "error", "-ss", "%.4f" % ((n + .25) / 60), "-i", video, "-frames:v", "1", out], check=True)

def luma(image):
    """Light of the field behind the effect, 0-255 as shown: the darker quarter's edge, so blasts and foes do not count."""
    raw = subprocess.run([FF, "-loglevel", "error", "-i", image, "-vf", "crop=iw*.7:ih*.62:iw*.15:ih*.12,scale=112:56:flags=area,format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    return statistics.quantiles(raw, n=4)[0]

def label(text): return ["-gravity", "NorthWest", "-fill", "white", "-undercolor", "#000b", "-font", "/System/Library/Fonts/Supplemental/Arial.ttf", "-pointsize", "24", "-annotate", "+10+10", " " + text + " "]

numbers = {}
for name in sys.argv[1:] or ["ward", "ice", "van"]:
    take = json.load(open(P + name + "-movie.json"))
    with tempfile.TemporaryDirectory() as tmp:
        idle = [tmp + "/l0.png", tmp + "/g0.png"]
        frame(FILM[name], 0, idle[0]); frame(P + name + ".mp4", max(0, take["castFrame"] - 3), idle[1])
        base = [luma(i) for i in idle]; rows, moments = [], []
        for still in take["stills"]:
            n = film_frame(name, still["got"])
            lab, game, row = tmp + "/l.png", P + still["file"], tmp + "/%02d.png" % len(rows)
            try: frame(FILM[name], n, lab); subprocess.run(["magick", "identify", lab], check=True, capture_output=True)
            except subprocess.CalledProcessError: continue
            t = "%.2f s" % (still["got"] / 60)
            subprocess.run(["magick", "(", lab, "-resize", "960x540!", *label("LAB " + t), ")", "(", game, "-resize", "960x540!", *label("GAME " + t), ")", "+append", row], check=True)
            a, b = luma(lab), luma(game)
            moments.append({"s": round(still["got"] / 60, 3), "filmFrame": n, "lab": a, "game": b})
            rows.append(row); os.remove(lab)
        half = -(-len(rows) // 2)
        for i, part in enumerate([rows[:half], rows[half:]]):
            subprocess.run(["magick", *part, "-append", "-quality", "88", P + "lab-game-%s-%d.jpg" % (name, i + 1)], check=True)
        numbers[name] = {"idle": base, "moments": moments}
        # Both at full speed, the casts on the same frame; the game's sound.
        lead = LEAD[name][0][1]; start = max(0, take["castFrame"] - lead) / 60
        subprocess.run([FF, "-y", "-loglevel", "error", "-i", FILM[name], "-ss", "%.4f" % start, "-i", P + name + ".mp4", "-filter_complex",
            "[0:v]scale=960:540,setsar=1[l];[1:v]scale=960:540,setsar=1[g];[l][g]hstack=shortest=1[v]", "-map", "[v]", "-map", "1:a", "-c:v", "libx264", "-threads", "4", "-crf", "18", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", P + "lab-game-%s.mp4" % name], check=True)
old = json.load(open(P + "brightness.json")) if os.path.exists(P + "brightness.json") else {}
json.dump({**old, **numbers}, open(P + "brightness.json", "w"), indent=1)
for name, n in numbers.items():
    print(name, n["idle"]); print("\n".join("  %6.2f s film %4d  lab %3d  game %3d" % (m["s"], m["filmFrame"], m["lab"], m["game"]) for m in n["moments"]))
