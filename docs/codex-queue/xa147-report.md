# xa147 — Lượt tiếng Anh Tu Tiên

## Tóm tắt

Sửa hud.ts, hud.test.ts, english-panels.test.ts; thêm capture/english-pass-xa147.mjs và báo cáo. Đổi “Thiết Bối Lang Vương” → “Iron-Back Wolf King”. Quét 928 kết quả: A88/B339/C33/D455/E13; A thuộc trận đấu chỉ 1, 87 nhãn Tĩnh Tu giữ/chờ quyết. Test chặn bắt hoàn tác (1 trượt), sau sửa đạt. Trước: 3.190 đạt/3 bỏ qua/1 lỗi; sau: 3.239 đạt/3 bỏ qua. Tsc, build và pnpm check đạt. Bốn ảnh, scan.json, checks.json, ABOUT.md ở `typing-game-review/owner-review/2026-12-11/tu-tien/english-pass/`. DOM sạch, không exception/lỗi mạng. HUD thiếu tên boss vì production chặn devTools; đã ghi ngoại lệ. Không sửa ngoài phạm vi.

## Phạm vi và phân loại

Quét AST toàn bộ src/**/*.ts (kể cả vùng cấm sửa) và chữ/thuộc tính HTML gốc trừ tinh-tu.html; bỏ chú thích HTML. Regex giữ nguyên từ test. Số đếm là từng literal/phần template, không phải chuỗi duy nhất. `rg` không có trên máy; dùng AST Node và `grep -RIn` để tìm nơi dùng.

{'A': 88, 'B': 339, 'C': 33, 'D': 455, 'E': 13}

Nhóm A trong phạm vi trận đấu: 1. Có thêm 87 literal nhãn thuộc Tĩnh Tu bị loại khỏi phạm vi theo phiếu; không dịch chúng và không áp dụng hạn mức dịch 15 để mở rộng sang vùng cấm. Không có chuỗi A trong src/app cần bổ sung vào test. Test quét đệ quy 48 tệp UI, giữ hai ca cũ; chỉ loại styles/game-css.ts vì chú thích CSS, chưa cần ngoại lệ nghĩa từ.

## Chờ chủ dự án quyết

- `src/tinh-tu/ui/page.ts`: 72 literal/phần template là nhãn và hướng dẫn hiển thị trên trang Tĩnh Tu.
- `src/tinh-tu/sim/topics.ts:50–64`: 15 nhãn chủ đề; page.ts:186 đọc `topicGroup(group).vi`. Phiếu cấm sửa Tĩnh Tu; cần phiếu riêng nếu quyết định dịch.
- Tên trong boss.ts:23 và stage-m0a.ts:82 không hiện qua đường UI hiện tại; giữ dữ liệu. Nghĩa từ trial-set có hiện trong học và được giữ theo luật.

## Kiểm chứng

- Trước sửa: `pnpm test`: 3.190 đạt, 3 bỏ qua, 1 lỗi; 277 tệp đạt, 2 bỏ qua, 1 lỗi. Lỗi có sẵn: `tests/view/results-fx-clear.test.ts:113`, danh sách bộ đếm thiếu `presence`.
- Test riêng HUD + English: 56/56 đạt. Không đổi kỳ vọng cũ nào ngoài `hud.test.ts:75`.
- Thử trượt: sửa tạm đúng literal HUD về tiếng Việt, chạy `pnpm exec vitest run tests/ui/english-panels.test.ts`: 1 trượt (hud.ts), 49 đạt, exit 1; khôi phục ngay bằng `finally`. Không dùng stash.
- `pnpm exec tsc --noEmit`: exit 0; `pnpm build`: exit 0 (cảnh báo chunk lớn hơn 600 kB, không phải lỗi).
- Lượt `pnpm test` sau sửa đầu tiên trùng tải với các suite khác: 3.215 đạt, 22 bỏ qua, 5 trượt, 4 worker errors/timeout; không dùng lượt này để kết luận regression. Đã dừng lượt check trùng tải của chính xa147, không can thiệp tiến trình làn khác, chạy lại test với `--maxWorkers=2`, rồi check tuần tự.
- Không còn `Thiết Bối Lang Vương` trong `src/ui` (grep thay rg vì máy không có rg). Canon tên tiếng Anh: `../../docs/games/tu-tien/BOSS_ROSTER.md:15`.
- Ảnh bản build trên URL đúng phiếu, 1280×720, DPR 1, q=medium. Chọn tốc độ mặc định bằng Enter; vào đợt bằng Enter; Escape mở Pause; ArrowDown + Enter chọn Settings; Escape quay lại; Escape mở Pause, ArrowUp chọn Retreat, Enter hai lần xác nhận. Bốn ảnh đã mở xem.
- DOM mỗi ảnh không có chuỗi khớp VIETNAMESE (0 chuỗi nhóm A–E); 0 exception, 0 console error/warning, 0 phản hồi mạng ≥400. Không có từ được gõ trong phiên này, nên không có nghĩa từ trên Results.
- Ngoại lệ HUD được phiếu cho phép: `summonBoss(14, "thiet-boi-lang-vuong")` trả false; chờ 10 giây vẫn không có tên. `__ic.world()` cho `header.devTools` undefined, `waves.bossStarted=false`, danh sách boss rỗng, `postureName=null`. Nguồn: `app.ts:847` chỉ bật devTools khi `dev && options.debug`; production không bật dù URL có debug. **Ảnh HUD không chứng minh tên boss**; unit test xác nhận hàm trả đúng tên. Không sửa app/renderer để vượt chặn.
- Chỉ một Chrome headless với profile `/tmp/prof-xa147-*`, qua heavy.sh --gpu; đã đóng Chrome, xoá profile, tắt Vite preview của xa147. Chỉ giữ bốn PNG, không sinh khung thô phụ. Đã chạy review-index.mjs.

### Tệp thay đổi của xa147

- `src/ui/hud.ts:65`: "Thiết Bối Lang Vương" → "Iron-Back Wolf King" (chỉ literal).
- `tests/ui/hud.test.ts:75`: cùng thay đổi kỳ vọng.
- `tests/ui/english-panels.test.ts`: mở rộng AST, 48 tệp UI + giữ hai ca cũ.
- `scripts/capture/english-pass-xa147.mjs`: quét AST (`--scan`), chụp CDP điều khiển bằng JSON-line qua stdin, dọn Chrome trong finally.
- `docs/codex-queue/xa147-report.md`: báo cáo này.

Đầu ra: `/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-11/tu-tien/english-pass/` gồm hud.png, pause.png, settings.png, results.png, scan.json, checks.json, ABOUT.md. `scan.json` giữ nguyên chuỗi đầy đủ từ lần quét trước sửa và bổ sung nhóm/lý do/xử lý; không cắt dữ liệu gốc.

Chạy lại `pnpm test --maxWorkers=2`: **3.239 đạt, 3 bỏ qua**, 278 tệp đạt, 2 bỏ qua, exit 0. Lỗi presence ở baseline không tái hiện; xa147 không sửa test/logic presence, không kết luận nguyên nhân khi cây làm việc đang dùng chung. `pnpm check`: **exit 0**; verify-kit khớp 97 tệp, 3.239 test đạt / 3 bỏ qua, tsc và vite build đạt.

### Đối chiếu mốc cuối

HEAD giữ nguyên `0a7f4ab`. So status với mốc đầu chỉ thêm đúng năm đường dẫn xa147 được phép. Diff stat phần đã theo dõi của xa147: 3 tệp, 35 dòng thêm / 3 dòng bỏ; hai tệp script và báo cáo mới chưa theo dõi. Không git add/commit/push, không đổi hash/golden/snapshot. Stat toàn cây cuối vẫn chứa các thay đổi có sẵn của làn khác:

```text
 scripts/balance/m0a-bot.ts            |   13 +-
 scripts/balance/run.ts                |   15 +-
 scripts/capture/dragon-motion-v3.mjs  |    4 +-
 scripts/capture/perf-full-match.mjs   |   21 +-
 scripts/capture/xiangliu-emerge.mjs   |    6 +-
 scripts/copy-frost-lance-assets.mjs   |   11 +-
 scripts/copy-sword-fx-assets.mjs      |    2 +-
 src/app/app.ts                        |   82 +-
 src/app/match.ts                      |    2 +-
 src/app/quick.ts                      |   14 +-
 src/audio/catalog.ts                  |   24 +
 src/audio/hooks.ts                    |   89 +-
 src/audio/letter-effects.ts           |    3 +-
 src/content/types.ts                  |    3 +
 src/lab/dragon-motion.ts              | 1540 ++++++++++++++++++++++++++++++++-
 src/lab/dragon-paths.ts               |    5 +
 src/lab/dragon-skills-v3.ts           |  109 ++-
 src/sim/words.ts                      |   12 +-
 src/sim/world.ts                      |    6 +-
 src/ui/ban-quyet.ts                   |    2 +-
 src/ui/hud.ts                         |    2 +-
 src/ui/menu.ts                        |   45 +-
 src/ui/results.ts                     |  140 ++-
 src/ui/skin.ts                        |    6 +
 src/ui/slot4-choice.ts                |   40 +-
 src/ui/styles/game-css.ts             |  141 +++
 src/view/actors.ts                    |   32 +-
 src/view/beast-motes.ts               |    4 +
 src/view/boss-model.ts                |    1 +
 src/view/feedback-profile.ts          |    2 +-
 src/view/fx.ts                        |   43 +-
 src/view/fx/formation.ts              |    2 +
 src/view/health-bars.ts               |   12 +-
 src/view/hitfx.ts                     |   34 +-
 src/view/line-volley-fx.ts            |   15 +
 src/view/player-view.ts               |   13 +
 src/view/presence-kit.ts              |   32 +
 src/view/prewarm.ts                   |   66 +-
 src/view/screen-fx.ts                 |    6 +
 src/view/skills/element-stage.ts      |    8 +-
 src/view/skills/flipbook.ts           |    2 +
 src/view/skills/frost-lance-parts.ts  | 1103 ++++++++++++++++++-----
 src/view/skills/frost-lance.ts        |   82 +-
 src/view/skills/frost-rain-parts.ts   |    8 +-
 src/view/skills/fxkit.ts              |   19 +-
 src/view/skills/ice-meteor-rain-fx.ts |   81 +-
 src/view/skills/sword-fx-bridge.ts    |   42 +-
 src/view/skills/sword-rain-mass-fx.ts |   13 +-
 src/view/skills/sword-skills.ts       |    6 +-
 src/view/stage.ts                     |   15 +-
 src/view/swords.ts                    |   13 +
 src/view/taotie-boss.ts               |   18 +-
 src/view/taotie-devour.ts             |    1 +
 src/view/taotie-strike-fx.ts          |    4 +-
 src/view/trails.ts                    |   12 +
 src/view/xiangliu-boss.ts             |   45 +-
 src/view/xiangliu-fx/emerge-fx.ts     |  251 +++---
 src/view/xiangliu-fx/skill-fx.ts      |    3 +
 tests/app/app-options.test.ts         |    6 +
 tests/app/quick.test.ts               |   96 +-
 tests/app/save-migrate.test.ts        |   21 +
 tests/audio/cards.test.ts             |   10 +-
 tests/audio/key-audio.test.ts         |    4 +-
 tests/audio/letter-effects.test.ts    |    7 +-
 tests/audio/realm-audio.test.ts       |    4 +-
 tests/ui/english-panels.test.ts       |   34 +-
 tests/ui/hud.test.ts                  |    2 +-
 tests/ui/learning-events.test.ts      |   53 ++
 tests/ui/menu.test.ts                 |  175 +++-
 tests/ui/results.test.ts              |  240 ++++-
 tests/ui/slot4-choice.test.ts         |   82 ++
 tests/view/beast-reactions.test.ts    |    8 +-
 tests/view/frost-lance.test.ts        |  109 ++-
 tests/view/fx-preload.test.ts         |    3 +
 tests/view/health-bars.test.ts        |    2 +
 tests/view/presence-kit.test.ts       |   41 +
 tests/view/prewarm.test.ts            |   79 +-
 tests/view/stage.test.ts              |   32 +
 tests/view/xiangliu-emerge.test.ts    |    4 +-
 tests/view/xiangliu-preload.test.ts   |   35 +-
 80 files changed, 4745 insertions(+), 627 deletions(-)
```


## Mốc trước sửa

```text
 M scripts/balance/m0a-bot.ts
 M scripts/balance/run.ts
 M scripts/capture/dragon-motion-v3.mjs
 M scripts/capture/perf-full-match.mjs
 M scripts/capture/xiangliu-emerge.mjs
 M scripts/copy-frost-lance-assets.mjs
 M scripts/copy-sword-fx-assets.mjs
 M src/app/app.ts
 M src/app/match.ts
 M src/app/quick.ts
 M src/audio/catalog.ts
 M src/audio/hooks.ts
 M src/audio/letter-effects.ts
 M src/content/types.ts
 M src/lab/dragon-motion.ts
 M src/lab/dragon-paths.ts
 M src/lab/dragon-skills-v3.ts
 M src/sim/words.ts
 M src/sim/world.ts
 M src/ui/ban-quyet.ts
 M src/ui/menu.ts
 M src/ui/results.ts
 M src/ui/skin.ts
 M src/ui/slot4-choice.ts
 M src/ui/styles/game-css.ts
 M src/view/actors.ts
 M src/view/beast-motes.ts
 M src/view/boss-model.ts
 M src/view/feedback-profile.ts
 M src/view/fx.ts
 M src/view/fx/formation.ts
 M src/view/health-bars.ts
 M src/view/hitfx.ts
 M src/view/line-volley-fx.ts
 M src/view/player-view.ts
 M src/view/presence-kit.ts
 M src/view/prewarm.ts
 M src/view/screen-fx.ts
 M src/view/skills/element-stage.ts
 M src/view/skills/flipbook.ts
 M src/view/skills/frost-lance-parts.ts
 M src/view/skills/frost-lance.ts
 M src/view/skills/frost-rain-parts.ts
 M src/view/skills/fxkit.ts
 M src/view/skills/ice-meteor-rain-fx.ts
 M src/view/skills/sword-fx-bridge.ts
 M src/view/skills/sword-rain-mass-fx.ts
 M src/view/skills/sword-skills.ts
 M src/view/stage.ts
 M src/view/swords.ts
 M src/view/taotie-boss.ts
 M src/view/taotie-devour.ts
 M src/view/taotie-strike-fx.ts
 M src/view/trails.ts
 M src/view/xiangliu-boss.ts
 M src/view/xiangliu-fx/emerge-fx.ts
 M src/view/xiangliu-fx/skill-fx.ts
 M tests/app/app-options.test.ts
 M tests/app/quick.test.ts
 M tests/app/save-migrate.test.ts
 M tests/audio/cards.test.ts
 M tests/audio/key-audio.test.ts
 M tests/audio/letter-effects.test.ts
 M tests/audio/realm-audio.test.ts
 M tests/ui/learning-events.test.ts
 M tests/ui/menu.test.ts
 M tests/ui/results.test.ts
 M tests/ui/slot4-choice.test.ts
 M tests/view/beast-reactions.test.ts
 M tests/view/frost-lance.test.ts
 M tests/view/fx-preload.test.ts
 M tests/view/health-bars.test.ts
 M tests/view/presence-kit.test.ts
 M tests/view/prewarm.test.ts
 M tests/view/stage.test.ts
 M tests/view/xiangliu-emerge.test.ts
 M tests/view/xiangliu-preload.test.ts
?? .media-pulled
?? docs/changelog/2026-11-28-xiangliu-ingame.md
?? docs/codex-queue/565-report.md
?? docs/codex-queue/585-report.md
?? docs/codex-queue/xa121-report.md
?? docs/codex-queue/xa121/
?? docs/codex-queue/xa137-report.md
?? docs/codex-queue/xm99-report.md
?? dragon-b3-lab.html
?? dragon-tube-lab.html
?? m.mvg
?? scripts/audio/build-callouts.py
?? scripts/balance/583d-logs/
?? scripts/balance/583e-logs/
?? scripts/balance/600-logs/
?? scripts/balance/600b-logs/
?? scripts/balance/602b-gates.json
?? scripts/balance/602c-gates.json
?? scripts/balance/606-gates.json
?? scripts/balance/611-logs/
?? scripts/balance/612-logs/
?? scripts/balance/614-logs/
?? scripts/balance/614b-logs/
?? scripts/balance/622-baseline.json
?? scripts/balance/622-logs/
?? scripts/balance/627b-after-summary.json
?? scripts/balance/627b-after.json
?? scripts/balance/627b-baseline.json
?? scripts/balance/627b-before-duplicates.json
?? scripts/balance/627b-before-summary.json
?? scripts/balance/627b-before.json
?? scripts/balance/627b-logs/
?? scripts/balance/628-logs/
?? scripts/balance/641-1-summary.json
?? scripts/balance/641-1.json
?? scripts/balance/641-2-summary.json
?? scripts/balance/641-2.json
?? scripts/balance/641-3-summary.json
?? scripts/balance/641-3.json
?? scripts/balance/641-logs/
?? scripts/balance/647-after-summary.json
?? scripts/balance/647-after.json
?? scripts/balance/647-before-summary.json
?? scripts/balance/647-before.json
?? scripts/balance/647-controls-647b-summary.json
?? scripts/balance/647-controls-647b.json
?? scripts/balance/647-controls-647c-summary.json
?? scripts/balance/647-controls-647c.json
?? scripts/balance/647-controls-summary.json
?? scripts/balance/647-controls.json
?? scripts/balance/647-field-fix.patch
?? scripts/balance/647-logs/
?? scripts/balance/647-open-smoke.json
?? scripts/balance/647-replay-probe.json
?? scripts/balance/human-match.ts
?? scripts/capture/dragon-long-skin.mjs
?? scripts/capture/dragon-rigged.mjs
?? scripts/capture/dragon-tube.mjs
?? scripts/capture/perf-spikes-xa77.mjs
?? scripts/capture/results-fx-clear.mjs
?? scripts/capture/summarize-spikes-xa77.mjs
?? scripts/capture/taotie-v7.mjs
?? scripts/capture/taotie-v8.mjs
?? src/lab/dragon-b3-look.ts
?? src/lab/dragon-rig.ts
?? src/lab/dragon-tube.ts
?? src/lab/dragonHeadSdf.ts
?? src/lab/vendor/
?? src/view/buffer-upload.ts
?? src/view/keep-resident.ts
?? src/view/skills/frost-crystal-3d.ts
?? src/view/skills/sword-command-fx.ts
?? tests/audio/callouts.test.ts
?? tests/balance/human-match.test.ts
?? tests/capture/perf-stalls-xa77.test.ts
?? tests/ui/btn-art.test.ts
?? tests/view/buffer-upload.test.ts
?? tests/view/fx-clear-vs-dispose.test.ts
?? tests/view/keep-resident.test.ts
?? tests/view/results-fx-clear.test.ts
?? tests/view/results-presence-bars-clear.test.ts

 scripts/balance/m0a-bot.ts            |   13 +-
 scripts/balance/run.ts                |   15 +-
 scripts/capture/dragon-motion-v3.mjs  |    4 +-
 scripts/capture/perf-full-match.mjs   |   21 +-
 scripts/capture/xiangliu-emerge.mjs   |    6 +-
 scripts/copy-frost-lance-assets.mjs   |   11 +-
 scripts/copy-sword-fx-assets.mjs      |    2 +-
 src/app/app.ts                        |   82 +-
 src/app/match.ts                      |    2 +-
 src/app/quick.ts                      |   14 +-
 src/audio/catalog.ts                  |   24 +
 src/audio/hooks.ts                    |   89 +-
 src/audio/letter-effects.ts           |    3 +-
 src/content/types.ts                  |    3 +
 src/lab/dragon-motion.ts              | 1540 ++++++++++++++++++++++++++++++++-
 src/lab/dragon-paths.ts               |    5 +
 src/lab/dragon-skills-v3.ts           |  109 ++-
 src/sim/words.ts                      |   12 +-
 src/sim/world.ts                      |    6 +-
 src/ui/ban-quyet.ts                   |    2 +-
 src/ui/menu.ts                        |   45 +-
 src/ui/results.ts                     |  140 ++-
 src/ui/skin.ts                        |    6 +
 src/ui/slot4-choice.ts                |   40 +-
 src/ui/styles/game-css.ts             |  141 +++
 src/view/actors.ts                    |   32 +-
 src/view/beast-motes.ts               |    4 +
 src/view/boss-model.ts                |    1 +
 src/view/feedback-profile.ts          |    2 +-
 src/view/fx.ts                        |   43 +-
 src/view/fx/formation.ts              |    2 +
 src/view/health-bars.ts               |   12 +-
 src/view/hitfx.ts                     |   34 +-
 src/view/line-volley-fx.ts            |   15 +
 src/view/player-view.ts               |   13 +
 src/view/presence-kit.ts              |   32 +
 src/view/prewarm.ts                   |   66 +-
 src/view/screen-fx.ts                 |    6 +
 src/view/skills/element-stage.ts      |    8 +-
 src/view/skills/flipbook.ts           |    2 +
 src/view/skills/frost-lance-parts.ts  | 1103 ++++++++++++++++++-----
 src/view/skills/frost-lance.ts        |   82 +-
 src/view/skills/frost-rain-parts.ts   |    8 +-
 src/view/skills/fxkit.ts              |   19 +-
 src/view/skills/ice-meteor-rain-fx.ts |   81 +-
 src/view/skills/sword-fx-bridge.ts    |   42 +-
 src/view/skills/sword-rain-mass-fx.ts |   13 +-
 src/view/skills/sword-skills.ts       |    6 +-
 src/view/stage.ts                     |   15 +-
 src/view/swords.ts                    |   13 +
 src/view/taotie-boss.ts               |   18 +-
 src/view/taotie-devour.ts             |    1 +
 src/view/taotie-strike-fx.ts          |    4 +-
 src/view/trails.ts                    |   12 +
 src/view/xiangliu-boss.ts             |   45 +-
 src/view/xiangliu-fx/emerge-fx.ts     |  251 +++---
 src/view/xiangliu-fx/skill-fx.ts      |    3 +
 tests/app/app-options.test.ts         |    6 +
 tests/app/quick.test.ts               |   96 +-
 tests/app/save-migrate.test.ts        |   21 +
 tests/audio/cards.test.ts             |   10 +-
 tests/audio/key-audio.test.ts         |    4 +-
 tests/audio/letter-effects.test.ts    |    7 +-
 tests/audio/realm-audio.test.ts       |    4 +-
 tests/ui/learning-events.test.ts      |   53 ++
 tests/ui/menu.test.ts                 |  175 +++-
 tests/ui/results.test.ts              |  240 ++++-
 tests/ui/slot4-choice.test.ts         |   82 ++
 tests/view/beast-reactions.test.ts    |    8 +-
 tests/view/frost-lance.test.ts        |  109 ++-
 tests/view/fx-preload.test.ts         |    3 +
 tests/view/health-bars.test.ts        |    2 +
 tests/view/presence-kit.test.ts       |   41 +
 tests/view/prewarm.test.ts            |   79 +-
 tests/view/stage.test.ts              |   32 +
 tests/view/xiangliu-emerge.test.ts    |    4 +-
 tests/view/xiangliu-preload.test.ts   |   35 +-
 77 files changed, 4710 insertions(+), 624 deletions(-)
```

## Phụ lục — toàn bộ 928 kết quả

| Tệp:dòng | Chuỗi (tối đa 60 ký tự) | Nhóm | Lý do / bằng chứng nơi dùng | Xử lý |
|---|---|---|---|---|
| src/app/learning.ts:169 | `: Học trước without hintUsed` | C | learningRuleProblems/kiểm tra sự kiện học; thông báo chẩn đoán, không phải nhãn UI | Giữ |
| src/audio/catalog.ts:26 | `Tĩnh Tu` | E | SoundMilestone: khoá kiểu, không hiển thị | Giữ |
| src/audio/catalog.ts:71 | `Phù Phàm rơi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:71 | `lụa chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:71 | `ngọc chạm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:71 | `dây đàn gảy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:71 | `ngân nhẹ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:72 | `Phù Linh rơi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:72 | `lụa chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:72 | `ngọc ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:72 | `dây đàn và chuông` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:72 | `hào quang tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:73 | `Phù Thiên rơi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:73 | `lụa chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:73 | `chuông ngọc sáng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:73 | `chuông lớn và đàn nhiều lớp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:73 | `ngân trời xa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:74 | `Phù vào túi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:74 | `ngọc chạm lụa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:74 | `dây đàn ấm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:74 | `ngân tắt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:75 | `Túi phù đầy hoặc bị chặn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:75 | `bút chạm giấy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:75 | `dây trầm ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:75 | `tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:76 | `Dừng trận, mở cuộn Ngộ Đạo Cảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:76 | `lụa giãn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:76 | `cuộn giấy mở` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:76 | `đàn và chuông ngọc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:76 | `gió trời ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:77 | `Cuộn giấy khép, trận tiếp tục` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:77 | `lụa chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:77 | `cuộn giấy khép` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:77 | `dây đàn hạ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:77 | `gió giấy tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:78 | `Thư Linh ngân không lời bằng chuông và cổ cầm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:78 | `dây đàn rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:78 | `chuông ấm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:78 | `ngân trầm hiền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:78 | `dư âm trời` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:79 | `Phím đúng trong thử thách` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:79 | `bút chạm giấy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:79 | `dây đàn mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:79 | `tắt ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:80 | `Phím sai trong thử thách` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:80 | `nét bút khựng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:80 | `dây đàn trầm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:80 | `tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:81 | `Nhắc mười giây cuối` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:81 | `ngọc chạm nhẹ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:81 | `dây đàn đơn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:81 | `tắt ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:82 | `Hạng Heaven-Sent` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:82 | `dây đàn dâng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:82 | `đại chuông sáng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:82 | `chuông ngọc và hợp âm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:82 | `vọng trời dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:83 | `Hạng Mastery` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:83 | `dây đàn dâng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:83 | `chuông sáng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:83 | `hợp âm ngọc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:83 | `ngân dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:84 | `Hạng Adept` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:84 | `chuông ngọc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:84 | `dây đàn ấm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:84 | `ngân vừa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:85 | `Hạng Novice` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:85 | `dây đàn gảy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:85 | `ngọc ngân ấm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:85 | `đuôi mềm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:86 | `Tẩu Hỏa, khí lực đứt nhịp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:86 | `khí chùng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:86 | `ấn rạn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:86 | `chiêng và dây trầm rền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:86 | `ngân đứt tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:87 | `Phù bị niêm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:87 | `giấy căng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:87 | `ấn son chạm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:87 | `pháp ấn khép` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:87 | `ngân tắt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:88 | `Phù tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:88 | `giấy rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:88 | `ấn vỡ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:88 | `lụa và ánh ngọc tản` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:88 | `ngân tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:101 | `Phím chữ đúng trên Bàn Quyết` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:101 | `Phím sai` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:101 | `Phím đầu khóa một ô` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:101 | `Chữ cuối: từ thành nét thư pháp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:111 | `gõ gỗ khô` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:111 | `nét bút và dây đàn mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:111 | `đuôi thấp rất ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:112 | `gõ sơn mài trầm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:112 | `tiếng gỗ tắt nhanh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:112 | `đuôi thấp tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:113 | `chạm mộc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:113 | `rung dây ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:113 | `đuôi thấp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:114 | `hít khí ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:114 | `nét bút quét` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:114 | `vệt khí bay` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:114 | `đuôi vang thấp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:116 | `Phi Kiếm (đánh nền)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:116 | `rút kiếm khẽ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:116 | `vút` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:116 | `kiếm xé gió` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:116 | `đuôi gió ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:117 | `Ngự Kiếm Quyết: băng 3 kiếm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:117 | `ngân kim loại` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:117 | `ba tiếng vút nối nhau` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:117 | `kiếm lượn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:117 | `đuôi hẻm núi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:118 | `Nhất Tuyến Xuyên Vân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:118 | `tụ khí` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:118 | `phóng thẳng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:118 | `xé dài theo tuyến` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:118 | `vọng hẻm núi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:119 | `Hồi Kiếm Hộ Thân: vòng hộ thân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:119 | `kiếm xoay` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:119 | `khóa vòng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:119 | `ngân đều` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:119 | `tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:120 | `Hộ thân đỡ một đòn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:120 | `va kim loại dày` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:120 | `ngân rền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:120 | `đuôi vang vừa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:121 | `Lưu Quang Bộ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:121 | `dồn chân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:121 | `lướt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:121 | `vệt gió` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:121 | `đuôi ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:122 | `Lạc Kiếm Trận: vùng kiếm rơi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:122 | `kiếm bay lên` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:122 | `mưa kiếm cắm đất` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:122 | `nhịp kiếm rơi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:122 | `đuôi đất vọng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:123 | `Thiên Hà Kiếm Vũ: vạn kiếm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:123 | `vạn kiếm ngân dần` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:123 | `ba loạt rơi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:123 | `kiếm trút như mưa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:123 | `vọng hẻm núi dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:125 | `Trấn Quyền (đánh nền)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:125 | `quyền nện` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:125 | `đất rung nhẹ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:125 | `đuôi thấp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:126 | `Chấn Địa Quyền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:126 | `dồn lực` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:126 | `đấm nón` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:126 | `đất vỡ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:126 | `đuôi đất` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:127 | `Phá Sơn Chưởng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:127 | `gồng 0,4 s` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:127 | `chưởng nặng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:127 | `đá nứt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:127 | `vọng sâu` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:128 | `Kim Cương Thân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:128 | `hít sâu` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:128 | `thân hóa đá` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:128 | `rền thấp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:128 | `tắt dần` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:129 | `Thạch Bích dựng tường` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:129 | `đất chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:129 | `tường trồi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:129 | `đá kết` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:129 | `bụi lắng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:130 | `Thạch Bích vỡ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:130 | `nứt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:130 | `sụp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:130 | `đá lăn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:130 | `bụi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:131 | `Sơn Hà Trấn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:131 | `núi rền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:131 | `nện đất r 7 m` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:131 | `sóng đất lan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:131 | `vọng hẻm núi dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:132 | `Điểm khiêu khích` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:132 | `gõ đá` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:132 | `ngân thấp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:132 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:134 | `Lớp nền triều bầy theo mật độ (xa, gần, sát)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:134 | `bầy rì rào` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:134 | `lặp liền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:135 | `Chuỗi tan khói của nhiều thú chết gần nhau` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:135 | `khói mực tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:135 | `chuỗi xì khói` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:135 | `đuôi gió` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:136 | `Thú nhỏ trúng đòn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:136 | `vệt mực chém` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:136 | `rách gió` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:136 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:137 | `Thú vừa trúng đòn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:137 | `va thịt dày` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:137 | `gầm ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:137 | `đuôi thấp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:138 | `Thú nhỏ tan khói` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:138 | `khói phụt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:138 | `đuôi gió` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:139 | `Thú vừa tan khói` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:139 | `rên` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:139 | `đổ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:139 | `khói mực bốc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:139 | `vọng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:140 | `Phong Lang hú` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:140 | `hít` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:140 | `hú` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:140 | `vọng núi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:140 | `đuôi dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:141 | `Sói cắn mép Trận Tâm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:141 | `cắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:141 | `giằng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:141 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:142 | `Hỏa Nha bổ nhào` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:142 | `kêu cao` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:142 | `lao xuống` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:142 | `cánh xé gió` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:142 | `chạm đất` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:143 | `Nham Viên ném đá` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:143 | `gầm gồng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:143 | `quăng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:143 | `đá bay` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:143 | `đá vỡ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:144 | `Thiết Giáp Trư húc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:144 | `cào đất` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:144 | `giáp nện` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:144 | `đất rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:145 | `Thiết Giáp Trư chiếm nhãn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:145 | `đè nhãn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:145 | `rền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:145 | `tắt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:146 | `Tinh anh lộ diện` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:146 | `khí ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:146 | `rung nền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:146 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:147 | `Lang Đầu Đàn Tru Đàn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:147 | `hít sâu` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:147 | `tru dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:147 | `đàn đáp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:147 | `vọng hẻm núi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:149 | `Thiết Bối Lang Vương gầm chuyển pha` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:149 | `hít rền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:149 | `gầm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:149 | `núi rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:149 | `vọng rất dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:150 | `Vồ Xé (nón 6 m)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:150 | `gồng vuốt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:150 | `vồ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:150 | `xé` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:150 | `đuôi đất` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:151 | `Thiết Bối Xung: nạp và húc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:151 | `cào đất dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:151 | `giáp sắt nện` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:151 | `đất vỡ vọng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:152 | `Vương đâm Trận Trụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:152 | `đá sắt va` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:152 | `đá nứt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:152 | `vọng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:153 | `Gọi Đàn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:153 | `hít` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:153 | `tru gọi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:153 | `đàn đáp xa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:153 | `vọng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:154 | `Thú Vương ngã` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:154 | `rên dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:154 | `đổ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:154 | `khói mực bốc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:154 | `lặng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:156 | `Báo đợt (5 s)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:156 | `trống xa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:156 | `trống dồn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:156 | `tiếng cổng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:156 | `đuôi trống` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:157 | `Hết đợt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:157 | `chiêng nhỏ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:157 | `ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:157 | `đuôi dài êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:159 | `Trận Tâm bị cắn, mất Trận Lực` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:159 | `đá rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:159 | `ngân trận` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:159 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:160 | `Trận Lực dưới 30 %` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:160 | `trận rền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:160 | `nhịp cảnh báo` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:160 | `lặp thưa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:161 | `Tâm nhãn tắt (bị chiếm)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:161 | `trận vỡ nhịp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:161 | `rè` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:161 | `tắt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:162 | `Tâm nhãn sáng lại; Linh Dịch` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:162 | `trận ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:162 | `sáng dần` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:162 | `đuôi êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:164 | `Mua, đặt, nâng cơ quan, đan phù` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:164 | `gỗ chạm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:164 | `ngân nhỏ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:164 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:165 | `Bán cơ quan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:165 | `gỗ trượt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:165 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:166 | `Lệnh bị từ chối` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:166 | `gõ gỗ trầm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:166 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:167 | `Mở, đóng bảng (cửa hàng, menu)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:167 | `giấy lật` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:167 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:169 | `Lộ bộ thẻ bậc Thường` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:169 | `giấy chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:169 | `mép thẻ lật` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:169 | `giấy lướt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:169 | `gió giấy tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:170 | `Lộ bộ thẻ có bậc Hiếm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:170 | `giấy chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:170 | `mép thẻ lật` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:170 | `ngọc ngân sáng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:170 | `hào quang tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:171 | `Lộ bộ thẻ có bậc Huyền` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:171 | `giấy chuyển` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:171 | `mép thẻ lật` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:171 | `ngọc vàng ngân nhiều lớp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:171 | `hào quang ngân xa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:172 | `Nhận thẻ đã gõ đúng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:172 | `ngọc chạm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:172 | `khí sáng nhập thẻ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:172 | `ngân tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:173 | `Đổi bộ ba thẻ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:173 | `giấy cuộn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:173 | `lật giấy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:173 | `khí sáng đảo chiều` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:173 | `ngân tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:174 | `Bỏ qua lượt thẻ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:174 | `cuộn giấy đóng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:174 | `giấy trượt xa` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:174 | `gió giấy tắt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:175 | `Hỏa Mặc bén lửa trên đích` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:175 | `lửa bén sắc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:175 | `than cháy rít` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:175 | `tàn lửa sáng tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:176 | `Lôi Khí nhảy qua đích` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:176 | `sét nứt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:176 | `điện xé nhánh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:176 | `tia điện ngân tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:177 | `Khiên thẻ kết thành` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:177 | `khí tụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:177 | `vòng hộ thân khép` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:177 | `khiên ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:177 | `ánh kim tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:178 | `Thẻ hồi Sinh lực` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:178 | `linh dịch nhập thân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:178 | `khí ấm dâng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:178 | `đốm sáng tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:180 | `Tĩnh Tâm Hộ Thể lên tầng 1` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:180 | `khí tụ mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:180 | `ngọc kết vòng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:180 | `ngân ấm một lớp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:180 | `ánh ngọc tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:181 | `Tĩnh Tâm Hộ Thể lên tầng 2` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:181 | `khí tụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:181 | `ngọc kết vòng kép` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:181 | `ngân ấm dày hơn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:181 | `ánh ngọc lan tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:182 | `Tĩnh Tâm Hộ Thể lên tầng 3` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:182 | `khí dâng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:182 | `ba vòng ngọc khép` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:182 | `hợp âm ngọc sáng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:182 | `hào quang ngân tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:183 | `Tĩnh Tâm Hộ Thể mất tầng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:183 | `khí chùng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:183 | `vòng ngọc mở` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:183 | `ngân hạ mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:183 | `khí tan êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:184 | `Tĩnh Tâm Hộ Thể đẩy bầy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:184 | `vòng khí nén` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:184 | `ngọc ngân lan tròn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:184 | `sóng khí mở rộng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:184 | `vọng sáng tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:185 | `Mở ô kỹ năng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:185 | `ấn ngọc rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:185 | `khóa ấn mở` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:185 | `dây đàn dâng sáng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:185 | `ngân đón ô mới` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:186 | `Nâng bậc ô kỹ năng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:186 | `nét ấn tụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:186 | `ngọc khắc thêm nét` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:186 | `hợp âm nâng bậc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:186 | `ngân sáng tắt êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:187 | `Các ô kỹ năng đã đầy bậc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:187 | `ấn ngọc rung` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:187 | `ấn khép trọn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:187 | `hợp âm ổn định` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:187 | `ngân ấm ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:188 | `Sửa nét bằng Backspace trong thử thách` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:188 | `bút lùi trên giấy` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:188 | `sợi giấy lướt mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:188 | `tắt êm rất ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:189 | `Nộp một mục thử thách` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:189 | `nét bút khép` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:189 | `chấm mực xác nhận` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:189 | `dây đàn ngọc mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:189 | `ngân ngắn êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:190 | `Thẻ Echo Thread phát đòn vọng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:190 | `dây khí kéo` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:190 | `kiếm vọng nối nhịp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:190 | `ngân kim mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:190 | `vệt kiếm tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:191 | `Thẻ Scholar's Echo phát kiếm phụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:191 | `nét chữ tụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:191 | `kiếm phụ rời nét` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:191 | `ngân ngọc mảnh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:191 | `ánh chữ tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:192 | `Thẻ Grand Lexicon mở sóng chữ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:192 | `chữ tụ thành vòng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:192 | `sóng thư pháp mở` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:192 | `hợp âm ngọc lan rộng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:192 | `vọng chữ sáng tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:193 | `Thẻ Shatter Armor làm rạn giáp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:193 | `giáp rạn sắc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:193 | `kim loại rung tách lớp` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:193 | `ngân kim tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:194 | `Thẻ Scribe's Blessing hồi Sinh lực` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:194 | `nét chữ tụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:194 | `linh dịch nhập thân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:194 | `khí ngọc ấm dâng` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:194 | `ánh chữ ngân tan` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:201 | `Lá phù hiện trên mặt nước` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:201 | `nước gợn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:201 | `lá trôi` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:201 | `đuôi nước` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:201 | `Tĩnh Tu` | E | SoundMilestone: khoá kiểu, không hiển thị | Giữ |
| src/audio/catalog.ts:202 | `Gõ xong một từ Minh` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:202 | `chuông đá nhỏ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:202 | `ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:202 | `đuôi êm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:202 | `Tĩnh Tu` | E | SoundMilestone: khoá kiểu, không hiển thị | Giữ |
| src/audio/catalog.ts:203 | `Gõ xong một từ Thường` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:203 | `gõ mộc` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:203 | `ngắn` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:203 | `đuôi nước` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:203 | `Tĩnh Tu` | E | SoundMilestone: khoá kiểu, không hiển thị | Giữ |
| src/audio/catalog.ts:204 | `Chọn nhầm Tâm ma` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:204 | `nước đục` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:204 | `trầm` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:204 | `tắt` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:204 | `Tĩnh Tu` | E | SoundMilestone: khoá kiểu, không hiển thị | Giữ |
| src/audio/catalog.ts:205 | `Lĩnh ngộ (100 điểm)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:205 | `khí tụ` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:205 | `chuông ngân` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:205 | `sáng dần` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:205 | `vọng dài` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:205 | `Tĩnh Tu` | E | SoundMilestone: khoá kiểu, không hiển thị | Giữ |
| src/audio/catalog.ts:413 | `Sword Qi, Strike! (ô 1)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:414 | `Flash Step! (Lưu Quang Bộ)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/audio/catalog.ts:415 | `Milky-Way Sword Rain! (tối thượng)` | D | card/purpose/shape: metadata thiết kế âm thanh; tìm toàn src không có nơi đọc purpose để hiển thị | Giữ |
| src/content/data/boss.ts:23 | `Thiết Bối Lang Vương` | D | Trường name không được UI đọc; HUD dùng speciesName, không dùng BOSSES.name; tìm .name trong app/ui/sim không có nơi hiển thị tên stage | Giữ |
| src/content/data/stage-m0a.ts:82 | `Thanh Thạch Ải` | D | Trường name không được UI đọc; HUD dùng speciesName, không dùng BOSSES.name; tìm .name trong app/ui/sim không có nơi hiển thị tên stage | Giữ |
| src/content/data/trial-set.ts:33 | `tốt; hay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:34 | `tệ, xấu, tồi, dở` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:35 | `to, lớn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:36 | `nhỏ; bé` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:37 | `già; lớn tuổi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:38 | `trẻ; non; còn nhỏ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:39 | `mới` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:40 | `vui vẻ; hạnh phúc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:41 | `buồn; buồn bả; buồn rầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:42 | `nóng, nóng bức` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:43 | `lạnh; rét` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:44 | `dễ; dễ dàng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:45 | `khó, khó khăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:46 | `đúng, chính xác` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:48 | `xin; làm ơn; xin vui lòng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:49 | `lời cảm ơn; sự biết ơn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:50 | `ngày; một ngày đêm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:51 | `đêm, ban đêm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:52 | `buổi sáng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:53 | `chiều tối` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:54 | `thời gian; thì giờ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:55 | `năm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:56 | `tuần, tuần lễ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:57 | `hôm nay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:58 | `nhà, chỗ ở, nơi ở` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:59 | `nhà, căn nhà` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:60 | `phòng; căn phòng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:61 | `trường học, trường` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:62 | `công việc, việc làm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:63 | `công việc; nghề nghiệp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:64 | `gia đình` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:65 | `bạn, người bạn thân` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:66 | `người, người ta` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:67 | `người, con người` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:68 | `đàn ông` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:69 | `phụ nữ, đàn bà` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:70 | `đứa trẻ, đứa bé` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:71 | `mẹ, má` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:72 | `cha; bố; ba` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:74 | `chị gái; em gái` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:75 | `tên; tên gọi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:76 | `sách; quyển sách` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:77 | `từ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:78 | `câu hỏi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:79 | `câu trả lời; lời đáp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:80 | `ý tưởng, ý niệm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:81 | `sớm; trước giờ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:82 | `muộn, trễ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:83 | `luôn luôn; lúc nào cũng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:84 | `chưa bao giờ, không bao giờ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:85 | `thường; hay; thường xuyên` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:86 | `cùng nhau; với nhau` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:87 | `lại, lần nữa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:88 | `đã, rồi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:89 | `có lẽ, có thể` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:90 | `thực sự, thật sự` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:91 | `có thể (xảy ra/tồn tại)` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:92 | `đơn giản, dễ dàng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:93 | `đủ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:94 | `chắc chắn, không nghi ngờ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:95 | `miễn phí` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:96 | `đầy` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:112 | `thời tiết; phía đón gió; hướng gió` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:113 | `mặt trời; ánh nắng, ánh mặt trời; người rực rỡ như mặt trời` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:114 | `mưa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:115 | `mây; làm mây mù; che phủ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:116 | `nóng, nóng bức` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:117 | `khô; sấy; hong` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:128 | `nấu; nấu chín; nấu ăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:129 | `đun; đun sôi; luộc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:130 | `thanh thiếu niên, người trẻ; chiên; rán` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:131 | `lưới; nướng vĩ; nướng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:132 | `pha; hỗn hợp khô (bán sẵn); sự pha trộn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:133 | `thêm vào; cộng; nói thêm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:144 | `vui vẻ; hạnh phúc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:145 | `buồn; buồn bả; buồn rầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:146 | `giận; tức` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:147 | `lo lắng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:148 | `bị kích thích` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:149 | `bình tĩnh, điềm tĩnh; lặng gió, yên tĩnh; sự bình tĩnh, sự đ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:156 | `đáng sợ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:157 | `nghị trình; chương trình nghị sự` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:158 | `không khí` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:159 | `phi cơ; máy bay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:160 | `dị ứng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:161 | `phân tích` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:162 | `cánh tay; tay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:163 | `nghệ thuật; mỹ thuật` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:164 | `họa sĩ; nghệ sĩ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:165 | `hỏi, yêu cầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:167 | `khán giả; quý vị` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:168 | `cô; dì` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:169 | `trung bình; bình thường` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:170 | `lưng; sống lưng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:171 | `nướng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:172 | `ban công` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:173 | `giỏ; rổ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:174 | `buồng tắm; phòng tắm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:175 | `phòng ngủ; buồng ngủ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:176 | `tốt hơn; khá hơn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:177 | `xe đạp; đạp xe` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:178 | `chai; đóng chai` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:180 | `trình duyệt; người xem qua loa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:181 | `xây dựng, lắp ráp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:182 | `nội các; tủ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:184 | `máy ảnh, máy chụp hình; máy quay phim, camera truyền hình` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:185 | `xe hơi; ô tô` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:186 | `sự chăm sóc, săn sóc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:187 | `xe ngựa; xe tải` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:188 | `gây ra; tạo nên` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:189 | `ghế` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:190 | `bộ nạp điện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:191 | `rẻ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:192 | `đứa trẻ, đứa bé` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:193 | `sự lựa chọn, sự chọn lựa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:194 | `sạch; sạch sẽ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:195 | `thông minh` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:196 | `khí hậu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:197 | `quần áo; đồ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:198 | `cà phê` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:199 | `màu sắc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:200 | `công ty, doanh nghiệp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:201 | `xác nhận` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:202 | `nấu nướng; việc nấu ăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:203 | `ho; sự ho` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:204 | `khóa học` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:205 | `giòn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:206 | `thuế hải quan, thuế quan` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:207 | `cắt, chặt, chém` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:208 | `đi xe đạp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:209 | `nguy hiểm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:210 | `cơ sở dữ liệu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:211 | `con gái` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:212 | `ngày; một ngày đêm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:213 | `ghi nợ; hạch toán bên nợ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:214 | `chuyển phát; giao` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:215 | `tráng miệng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:216 | `thiết bị; dụng cụ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:217 | `bất đồng, không đồng ý; không giống nhau, khác nhau` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:218 | `thảo luận` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:219 | `bác sĩ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:220 | `cửa, cánh cửa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:221 | `uống` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:222 | `lái (xe)` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:223 | `người lái; tài xế` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:224 | `bụi; phủi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:225 | `tai; bông` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:226 | `hướng đông, phía đông` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:228 | `cảm xúc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:229 | `nhân viên` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:230 | `động cơ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:231 | `mục từ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:232 | `lỗi; sai số` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:233 | `chiều tối` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:234 | `ví dụ; trường hợp điển hình` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:235 | `cớ; cho nghỉ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:236 | `sự thật, sự kiện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:237 | `thất bại` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:238 | `xa; ở xa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:239 | `sốt` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:240 | `phim; phim ảnh` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:241 | `bìa hồ sơ; thư mục` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:242 | `đi theo; theo sau` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:243 | `thức ăn, đồ ăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:244 | `bàn chân` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:245 | `rừng; trồng rừng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:246 | `tủ lạnh` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:247 | `bạn, người bạn thân` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:248 | `niềm vui, trò vui` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:249 | `rác` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:250 | `tỏi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:251 | `rộng lượng; hào phóng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:252 | `kính mắt; cặp kính` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:253 | `toàn cầu; hình cầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:254 | `khách` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:255 | `hacker; tin tặc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:256 | `tóc; lông` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:257 | `bàn tay; tay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:258 | `đẹp trai` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:259 | `khó, khó khăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:260 | `đầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:261 | `chứng nhức đầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:262 | `khỏe mạnh; tốt cho sức khỏe` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:263 | `tim, trái tim` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:264 | `hơi nóng; đun` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:265 | `bếp lò; lò` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:266 | `lời chào; xin chào` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:267 | `cầm, nắm, giữ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:268 | `nhà, chỗ ở, nơi ở` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:269 | `bài tập; bài tập về nhà` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:270 | `thành thật` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:271 | `ngựa; cung cấp ngựa, thắng ngựa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:272 | `khách sạn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:273 | `giờ, tiếng đồng hồ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:274 | `nhà, căn nhà` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:275 | `thu nhập` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:276 | `thương tích; thương tật` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:277 | `sâu bọ; côn trùng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:278 | `sự quan tâm; hứng thú` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:279 | `mạng internet; mạng lưới toàn cầu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:280 | `vấn đề` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:281 | `công việc; nghề nghiệp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:282 | `nước ép; nước` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:283 | `ấm; bình đun siêu tốc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:284 | `loại, hạng, kiểu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:285 | `hồ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:286 | `đèn; đèn điện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:287 | `chủ nhà; địa chủ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:288 | `học, học hỏi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:289 | `ít hơn, kém hơn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:290 | `bài; bài học` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:291 | `thích` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:292 | `giới hạn; hạn chế` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:293 | `đường kẻ, vạch, nét` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:294 | `sư tử` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:295 | `địa phương; cục bộ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:296 | `yêu, thương, yêu thương` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:297 | `hành lý` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:298 | `quan trọng; chủ chốt` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:299 | `bữa; bữa cơm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:300 | `thịt` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:301 | `thuộc y học; y khoa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:302 | `gặp; gặp gỡ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:303 | `tàu điện ngầm; metro` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:304 | `sữa; vắt sữa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:305 | `tháng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:306 | `buổi sáng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:307 | `mẹ, má` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:308 | `núi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:309 | `di chuyển; chuyển động` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:310 | `gần; sắp tới` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:311 | `cổ; hôn hít, ôm ấp (say đắm)` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:312 | `hồi hộp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:313 | `tin tức, tin` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:314 | `phương bắc; hướng bắc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:315 | `già; lớn tuổi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:316 | `hành tây; hành` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:317 | `hữu cơ; phân hữu cơ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:318 | `sắp xếp; tổ chức` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:319 | `lò; lò nướng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:320 | `nước sơn; sơn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:321 | `bãi đỗ xe` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:322 | `hộ chiếu; giấy thông hành` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:323 | `mật khẩu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:324 | `trả tiền, thanh toán` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:325 | `người, người ta` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:326 | `phần trăm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:327 | `cho phép; sự cho phép` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:328 | `sân ga; nền tảng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:329 | `điểm; ý chính` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:330 | `lịch sự; lễ phép` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:331 | `vị trí; quan điểm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:332 | `nồi; trồng vào chậu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:333 | `chuẩn bị` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:334 | `máy in` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:335 | `sự ưu tiên` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:336 | `sự riêng tư` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:337 | `vấn đề, rắc rối, khó khăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:338 | `bảo vệ, che chở; bảo hộ (thương mại)` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:339 | `tự hào; hãnh diện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:340 | `chứng minh` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:341 | `công cộng, công khai` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:342 | `chất lượng; phẩm chất` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:343 | `yên tĩnh; im lặng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:344 | `tốc độ; tỷ lệ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:345 | `đọc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:346 | `công thức; công thức nấu ăn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:347 | `tái chế` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:348 | `thư giãn; thoải mái` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:349 | `đạo; tôn giáo` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:350 | `thay thế` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:351 | `trở về, quay lại` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:352 | `thu nhập` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:353 | `đúng, chính xác` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:354 | `sông` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:355 | `chạy; chạy bộ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:356 | `đường băng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:357 | `an toàn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:358 | `lương` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:359 | `mặn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:360 | `giống; tương tự` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:361 | `nói; nói ra` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:362 | `người bán` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:363 | `cừu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:364 | `giá sách; giá` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:365 | `ngắn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:366 | `vai; vác` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:367 | `cho thấy; chỉ ra` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:368 | `tương tự, giống nhau` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:369 | `chị gái; em gái` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:370 | `cười; cười mỉm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:371 | `bữa ăn nhẹ, đồ ăn vặt; ăn nhẹ, ăn vặt` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:372 | `tuyết; có tuyết rơi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:374 | `hướng nam, phía nam` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:375 | `có gia vị; cay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:376 | `ở lại, lưu lại` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:377 | `dừng lại; đỗ lại` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:378 | `cửa hàng; tiệm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:379 | `truyện, câu chuyện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:380 | `chiến lược` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:381 | `học sinh; sinh viên` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:382 | `triệu chứng; chứng trạng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:383 | `hệ thống` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:384 | `phiến` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:385 | `nói chuyện, trò chuyện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:386 | `cao; cỡ quần áo cho người cao` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:387 | `giáo viên, thầy giáo, cô giáo` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:388 | `nói, kể` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:389 | `quần vợt; ten-nít` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:390 | `cảm ơn, cám ơn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:391 | `lời cảm ơn; sự biết ơn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:392 | `nhà hát; rạp hát` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:393 | `thời gian; thì giờ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:394 | `mệt mỏi; mệt nhọc` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:395 | `hôm nay` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:396 | `cùng nhau; với nhau` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:397 | `ngày mai; tương lai gần` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:398 | `chủ đề` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:399 | `xe lửa; tàu hỏa` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:400 | `tàu điện; đi xe điện` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:401 | `chuyến đi; hành trình` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:402 | `tải lên` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:403 | `thung lũng` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:404 | `phiên bản; cách kể, cách giải thích (của một người)` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:405 | `quan điểm; góc nhìn` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:406 | `sinh tố; vi ta min` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:407 | `ví; bóp` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:408 | `xem, theo dõi` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:409 | `yếu` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:410 | `đám cưới` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:411 | `tuần, tuần lễ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:412 | `hướng tây` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:413 | `vợ; người vợ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:414 | `cửa sổ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:415 | `rút tiền; rút lui` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:416 | `gỗ` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:417 | `thợ; công nhân` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:418 | `viết; sáng tác` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/content/data/trial-set.ts:419 | `năm` | B | Nghĩa từ .vi; learning.ts:322,300 → gloss → results/review-card; có hiển thị học | Giữ |
| src/kit/input/keys.ts:45 | `àáạảãâầấậẩẫăằắặẳẵ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/kit/input/keys.ts:46 | `èéẹẻẽêềếệểễ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/kit/input/keys.ts:47 | `ìíịỉĩ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/kit/input/keys.ts:48 | `òóọỏõôồốộổỗơờớợởỡ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/kit/input/keys.ts:49 | `ùúụủũưừứựửữ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/kit/input/keys.ts:50 | `ỳýỵỷỹ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/kit/input/keys.ts:51 | `đ` | E | Bảng ký tự bộ gõ IME; dùng nhận diện/chuyển ký tự, không phải nhãn UI | Giữ |
| src/lab/dragon-motion.ts:88 | ` ↵     uniform sampler2D uPath; uniform float uTime; uniform f` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/dragon-motion.ts:187 | ` ↵     void main() { ↵       float s = vS, v = abs(vAng) / 3.141` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/dragon-motion.ts:1200 | ` ↵     uniform sampler2D uBody; uniform sampler2D uMane; unifo` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/dragon-motion.ts:1319 | ` ↵     uniform sampler2D uBody; uniform float uTime; uniform f` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1169 | `Phi Kiếm · Flying Sword` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1170 | `Ngự Kiếm Quyết · Threefold Sword Command` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1171 | `Nhất Tuyến Xuyên Vân · Cloud-Piercing Line` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1172 | `Hồi Kiếm Hộ Thân · Returning Sword Aegis` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1173 | `Lưu Quang Bộ · Flowing-Light Step` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1174 | `Lạc Kiếm Trận · Falling Sword Array` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1175 | `Thiên Hà Kiếm Vũ · Milky-Way Sword Rain` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/lab/skills-main.ts:1176 | `Vạn Kiếm Triều Tông · Ten-Thousand Sword Convergence` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/tinh-tu/sim/learning.ts:145 | `Minh or Khẩu Quyết without hintUsed` | C | learningRuleProblems/kiểm tra sự kiện học; thông báo chẩn đoán, không phải nhãn UI | Giữ |
| src/tinh-tu/sim/learning.ts:150 | `event for a Tâm ma word` | C | learningRuleProblems/kiểm tra sự kiện học; thông báo chẩn đoán, không phải nhãn UI | Giữ |
| src/tinh-tu/sim/topics.ts:50 | `Thiên nhiên, môi trường` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:51 | `Du lịch` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:52 | `Giao thông` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:53 | `Mua sắm, tiền bạc` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:54 | `Công nghệ` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:55 | `Sức khỏe, cơ thể` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:56 | `Ăn uống` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:57 | `Nhà ở` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:58 | `Công việc, kinh doanh` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:59 | `Giao tiếp, truyền thông` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:60 | `Con người, quan hệ` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:61 | `Đời sống hằng ngày` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:62 | `Xã hội, văn hóa` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:63 | `Giáo dục` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/sim/topics.ts:64 | `Học thuật` | A | TopicGroup.vi → page.ts:186 groupVi; nhãn chủ đề có hiển thị, Tĩnh Tu cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:58 | `Nhập Môn` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:58 | `Tham Ngộ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:140 | `<header class="tt-top"><span><b>Tu Tiên Thủ Ải</b> · Tĩnh Tu` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:141 | `<div class="tt-ime" role="status" hidden>Bộ gõ tiếng Việt đa` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:182 | `hồ sơ gõ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:184 | `chưa biết (dùng ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:200 | `Sổ từ mới: còn ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:200 | ` từ trong 20 phút` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:212 | ` (ô ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:212 | `)</span><br><span class="tt-detail">Bài "` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:212 | `" · nhóm ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:213 | ` · bài mới: 6 từ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:214 | ` <span class="tt-done">Lĩnh ngộ</span>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:217 | `</span><span><span class="tt-title">Phiên ôn</span><br><span` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:218 | `"><span class="tt-num">·</span><span class="tt-choice">Bậc: ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:219 | `mọi lá phù có nhãn` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:219 | `hiện chủ đề của bài; 1/3 Tâm ma không nhãn` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:220 | `"><span class="tt-num">·</span><span class="tt-choice">Tốc đ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:222 | `<section class="tt-home" data-screen="home"><h1>Tĩnh Thất</h` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:223 | `Bản ghi học: từ portal.` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:223 | `Bộ thử dự phòng (không có portal): độ thuộc của Thường và Tâ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:226 | `<kbd>↑</kbd><kbd>↓</kbd> chọn · <kbd>←</kbd><kbd>→</kbd> đổi` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:246 | `Sổ từ mới còn ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:246 | ` từ: còn ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:246 | ` phút nữa đủ ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:246 | ` từ cho bài mới. Trong lúc chờ, chọn Phiên ôn (chỉ Thường).` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:327 | `<section class="tt-card" data-screen="khau-quyet"><h1>Khẩu Q` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:328 | `<p class="tt-muted">Bài "` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:328 | `" · nhóm ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:328 | `. 6 từ mới: đọc nghĩa, IPA rồi gõ lại mỗi từ một lần. Không ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:330 | `Đã gõ đủ 6 từ. Enter: vào phiên 60 s (` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:330 | `Phát âm: bản thử M0a không phát âm (hộp xám im lặng).` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:331 | `<kbd>Enter</kbd> vào phiên · <kbd>Esc</kbd> về Tĩnh Thất` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:331 | `Gõ từ đang sáng · <kbd>Backspace</kbd> xóa một chữ · <kbd>Es` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:389 | `<span><i></i> Giấy trơn: Thường (từ đến hạn), +2</span><span` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:390 | ` Minh: từ mới của bài, +5</span>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:391 | `<span><i></i> Giấy trơn: Thường` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:391 | ` cùng chủ đề` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:392 | ` Thường khác chủ đề, +2</span>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:393 | ` Tâm ma: đừng gõ, −3</span>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:394 | `<span>Tham Ngộ: 1/3 Tâm ma trông như giấy trơn; xét từ có th` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:397 | `Phiên ôn` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:398 | `<div class="tt-topic">Chủ đề của bài: <b>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:402 | `Gõ chữ trên lá phù · <kbd>Backspace</kbd> xóa · <kbd>Esc</kb` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:440 | `Điểm phiên: ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:475 | `Esc lần nữa để bỏ phiên (không tính điểm).` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:501 | `Đã bỏ phiên: không tính điểm.` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:539 | `Phiên ôn: không tính vào lĩnh ngộ.` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:541 | `Hoàn thành phiên: đã gõ đủ 6 từ Minh (điểm từ 40 tới 100).` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:542 | `Chưa hoàn thành: còn ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:542 | ` từ Minh chưa gõ (` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:542 | `), không có sàn 40.` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:546 | `<h2>Từ Minh của bài</h2><ul class="tt-words">` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:550 | `· chưa gõ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:557 | `<h2>Thường đã gõ</h2><ul class="tt-words">` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:564 | `<h2>Chọn nhầm</h2><p class="tt-muted">Không có: bạn đã tránh` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:565 | `<h2>Chọn nhầm (Tâm ma đã gõ, −3 mỗi lần; không ghi vào sổ họ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:569 | ` · nhóm ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:569 | `, cách bài ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:569 | ` bậc` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:575 | `<section class="tt-end" data-screen="end"><h1>Kết phiên · ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:575 | `Phiên ôn` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:576 | `<p class="tt-end-score">Điểm phiên: ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:577 | ` · Thường ×` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:577 | ` · Chọn nhầm ×−` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:578 | `<p class="tt-progress">Tiến độ lĩnh ngộ: <b>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:578 | ` phiên` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:578 | `<span class="tt-linh-ngo">Lĩnh ngộ</span>` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:580 | `<kbd>Enter</kbd> phiên tiếp (cùng bài) · ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:580 | `<kbd>Enter</kbd> về Tĩnh Thất · ` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:580 | `<kbd>Esc</kbd> về Tĩnh Thất` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/page.ts:665 | `<p class="tt-muted" data-screen="loading">Đang mở Tĩnh Thất…` | A | render trang Tĩnh Tu (home/khau-quyet/play/end); có hiển thị, ngoài phạm vi và cấm sửa | Giữ; chờ chủ dự án |
| src/tinh-tu/ui/styles.ts:9 | ` ↵ :root { color-scheme: dark; } ↵ * { box-sizing: border-box; }` | C | Chú thích CSS/GLSL trong template; không hiển thị chữ (SIGIL_FRAGMENT hoặc stylesheet) | Giữ |
| src/ui/hud.ts:65 | `Thiết Bối Lang Vương` | A | speciesName → postureName (hud.ts:97,447), wave-card.ts:81; tên hiển thị | Iron-Back Wolf King |
| src/ui/styles/game-css.ts:28 | ` ↵ } ↵ /* The Bàn Quyết band's height (screen-zones.ts quyetBand` | C | Chú thích CSS/GLSL trong template; không hiển thị chữ (SIGIL_FRAGMENT hoặc stylesheet) | Giữ |
| src/ui/styles/game-css.ts:160 | `; } ↵  ↵ /* ── HUD (canon §6.6): Sinh lực + khiên, Chân Nguyên, ` | C | Chú thích CSS/GLSL trong template; không hiển thị chữ (SIGIL_FRAGMENT hoặc stylesheet) | Giữ |
| src/ui/styles/game-css.ts:241 | `; } ↵ .ic-shopmode { z-index: 35; } ↵  ↵ /* ── Thu Hoạch (canon §1` | C | Chú thích CSS/GLSL trong template; không hiển thị chữ (SIGIL_FRAGMENT hoặc stylesheet) | Giữ |
| src/view/bench/main.ts:74 | `Ca 0 nền, A đám đông procedural, B VAT, C vạn kiếm, D impost` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/main.ts:213 | ` tam giác thân, ` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/main.ts:213 | ` xương` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/main.ts:428 | ` · KHÔNG HỢP LỆ: ` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/meter.ts:109 | `vẽ phần mềm (` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/meter.ts:232 | `không có bộ đếm GPU` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/meter.ts:234 | `không tin cậy trên ANGLE/Metal (đo được ` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/bench/meter.ts:235 | `không tin cậy: dài hơn cả khung (` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| src/view/skills/fxkit.ts:1495 | ` ↵ uniform float uTime; ↵ uniform float uReveal;   // typing pro` | C | Chú thích CSS/GLSL trong template; không hiển thị chữ (SIGIL_FRAGMENT hoặc stylesheet) | Giữ |
| src/view/skills/sword-skills.ts:910 | `: the Kiếm skills take swords only (the ` | C | console.warn tại sword-skills.ts:910; không hiển thị UI | Giữ |
| src/view/skills/weapons.ts:328 | `Hàn Mạch` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:329 | `Lôi Ấn` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:330 | `Bích Chi` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:331 | `Diệm Phong` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:332 | `Trấn Nhạc` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:333 | `Triều Nguyệt` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:334 | `Thiên Ty` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:335 | `Ngân Minh` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| src/view/skills/weapons.ts:336 | `Lôi Châm` | D | weapon.hanViet chỉ khai báo trong weapons.ts:112,256,319–336; không có nơi đọc ngoài tệp, không hiển thị | Giữ |
| aaa-vfx-test.html:6 | `Tu Tiên · AAA VFX Lab` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| bench.html:6 | `Tu Tiên Thủ Ải · Bench HN0` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| lookdev.html:6 | `Tu Tiên Thủ Ải · Lookdev` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
| skills-lab.html:6 | `Tu Tiên · Skills Lab` | C | Trang bench/lab/lookdev hoặc mã src/lab; chỉ công cụ phát triển | Giữ |
