"""xa44: plot soak JSON with Pillow from tools/vfx-flipbook/.venv/bin/python."""
import json
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(
    "/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-02/tu-tien/soak"
)
paths = [folder / "soak.json", *sorted(folder.glob("soak-candidate*.json"))]
runs = [json.loads(p.read_text()) for p in paths if p.exists()]
if not runs:
    raise SystemExit("Không có số đo soak")
panels = [
    ("Heap trước GC (MiB)", lambda s: s["heap"]["used"] / 1048576),
    ("Heap sau GC (MiB)", lambda s: s["heapAfterGC"]["used"] / 1048576),
    ("Geometries", lambda s: s["renderer"]["geometries"]),
    ("Textures", lambda s: s["renderer"]["textures"]),
    ("Shader programs", lambda s: s["renderer"]["programs"]),
    ("Đối tượng scene", lambda s: s["sceneObjects"]),
    ("Draw calls (mẫu tức thời)", lambda s: s["renderer"]["calls"]),
    ("p95 khung hình từng phút (ms)", lambda s: s["frames"]["p95Ms"]),
    ("Lệnh replay giữ trong trận", lambda s: s["state"]["commands"]),
]
colours = ["#2677bd", "#d25c22", "#2b945d"]
font_path = "/System/Library/Fonts/Supplemental/Arial.ttf"
fonts = {size: ImageFont.truetype(font_path, size) for size in [12, 13, 15, 16, 17, 19, 26]}
canvas = Image.new("RGB", (1600, 1270), "#f7f9fc")
draw = ImageDraw.Draw(canvas)
def text(x, y, content, size, colour="#192b43", anchor="la"):
    draw.text((x, y), content, font=fonts[size], fill=colour, anchor=anchor)

text(50, 16, "Tu Tiên · soak xa44 · medium · Chrome Metal · rAF thật", 26)
text(50, 52, "Đường: mẫu mỗi 60 giây. Dấu vuông: ba lần khởi động lại; GC được tách khỏi khoảng đo khung hình.", 16)
for i, run in enumerate(runs):
    text(900 + i * 210, 82, run["label"], 17, colours[i % 3])
for panel, (title, value) in enumerate(panels):
    left = 65 + panel % 3 * 520
    top = 165 + panel // 3 * 360
    width, height = 440, 245
    series = [[(s["elapsedSeconds"] / 60, value(s), s["kind"]) for s in r["samples"] if value(s) is not None] for r in runs]
    all_values = [v for row in series for _, v, _ in row]
    low, high = min(all_values, default=0), max(all_values, default=1)
    padding = max((high - low) * .1, high * .01, .1)
    low, high = max(0, low - padding), high + padding
    max_x = max(20, max((x for row in series for x, _, _ in row), default=20))
    sx = lambda x: left + x / max_x * width
    sy = lambda y: top + height - (y - low) / (high - low) * height
    text(left, top - 30, title, 19)
    for i in range(5):
        y = top + height * i / 4
        number = high - (high - low) * i / 4
        draw.line([(left, y), (left + width, y)], fill="#d4deeb")
        text(left - 7, y, f"{number:.1f}", 12, anchor="rm")
    for minute in [0, 5, 10, 15, 20]:
        text(sx(minute), top + height + 10, str(minute), 13, anchor="ma")
    text(left + width, top + height + 32, "phút", 13, anchor="ra")
    for i, row in enumerate(series):
        colour = colours[i % 3]
        points = [(sx(x), sy(y)) for x, y, _ in row]
        if len(points) > 1:
            draw.line(points, fill=colour, width=3)
        for x, y, kind in row:
            cx, cy = sx(x), sy(y)
            if kind.startswith("restart"):
                draw.rectangle((cx - 4, cy - 4, cx + 4, cy + 4), fill=colour)
            else:
                draw.ellipse((cx - 3, cy - 3, cx + 3, cy + 3), fill=colour)
text(50, 1225, "Heap: đối chiếu lịch sử replay, thời điểm tải, pool và các vòng restart trước khi kết luận rò.", 15)
canvas.save(folder / "soak.png")

summaries = []
for run in runs:
    active = [s for s in run["samples"] if s["kind"] in ["start", "minute"]]
    restarts = [s for s in run["samples"] if s["kind"].startswith("restart")]
    def compact(sample):
        return {"seconds": sample["elapsedSeconds"], "heapMiB": sample["heap"]["used"] / 1048576,
                "retainedMiB": sample["heapAfterGC"]["used"] / 1048576, **sample["renderer"],
                "sceneObjects": sample["sceneObjects"], "replayCommands": sample["state"]["commands"]}
    summaries.append({"label": run["label"], "failure": run.get("failure"),
                      "start": compact(active[0]), "end": compact(active[-1]),
                      "restarts": [compact(s) for s in restarts],
                      "minuteP95Ms": [s["frames"]["p95Ms"] for s in active[1:]],
                      "coverage": run.get("coverage", active[-1].get("bot")),
                      "exceptions": len(run["exceptions"]), "networkErrors": len(run["networkErrors"])})
(folder / "summary.json").write_text(json.dumps(summaries, ensure_ascii=False, indent=2) + "\n")
print(folder / "soak.png")
