# xa91 — Đối chứng golden sau xa90

Ngày 06/12/2026. Chỉ cập nhật test/fixture cho Swordfall 7 m; không đổi luật, runtime hay media.

## Phương pháp

- `pnpm test --maxWorkers=4` ban đầu: **17 lỗi, 3035 qua, 3 bỏ qua** (3055 ca, 266 tệp).
- Worktree tạm `games/.wt-xa91` tại `37f775a^` (`05fb9aa`), cài bằng `pnpm install`. Chạy 14 tệp liên quan ở 3000 mm: **223/223 qua**.
- Tái sinh cả ba fixture ở 3000 mm bằng cùng runner, seed và cấu trúc: không có diff với fixture cũ, kể cả thứ tự JSON.
- Chỉ thay `radiusMm: 3000` thành `7000` của Swordfall trong worktree. Dùng `expect.soft` chỉ trong worktree để thu mọi assertion: đúng **17 ca lỗi**, cùng danh sách ban đầu. Bản sửa giữ assertion cứng.
- Diff `37f775a^..HEAD` ở `src/sim`, `src/content`, `src/app`, `src/local`, `src/typing`, `scripts/balance` chỉ có bán kính Swordfall và chú thích. Không phát hiện ca lệch vì nguyên nhân khác.
- Hash literal được lấy tự động từ `actual`/`expected` của reporter Vitest trong đối chứng 7 m rồi thay bằng chương trình; không ghi tay hash. Các chuỗi `hash@số-thú` của twin-pearl cũng lấy trực tiếp từ assertion.
- Chạy `pnpm ic:survival:golden --update` theo xa87; không gọi `ic:golden:update` đang TODO. `pnpm exec tsx tests/xa91-regenerate.ts` tái sinh slots bằng `matrix(2)` (balanced), bỏ `timing`, chữ ký `matrix().map(survivalHeader)`; Still Mind dùng nguyên `options` của fixture, bỏ `timing`, tính lại SHA-256 của kết quả.
- Cả ba JSON ở HEAD bằng hoàn toàn JSON sinh từ bản trước xa90 chỉ đổi 7 m. Fixture không gõ chỉ đổi header; các trận thi triển Swordfall đổi tập mục tiêu, checkpoint và kết quả. Không nới lỏng phép so sánh.

## Đủ 17 test lỗi ban đầu

Mỗi ca sau đều qua ở 3 m và lỗi ở đối chứng chỉ đổi 7 m:

1. `app/match-header.test.ts` — pins xa85 heart rule hashes and adds both card tables only to survival.
2. `app/match-mode.test.ts` — pins xa85 heart and survival rule hashes.
3. `app/match-mode.test.ts` — hashes all four talisman tables only for survival+talisman, after the legacy parts.
4. `app/slot4-wire.test.ts` — pins xa85 header and replay bytes for an omitted slot4.
5. `sim/arena-fan.test.ts` — pins xa85 no-flag header JSON and isolates the arena rules table.
6. `sim/arena-open.test.ts` — pins xa85 headers while preserving blocked cells and flow hashes.
7. `sim/frost-lance.test.ts` — pins xa85 survival hashes and never adds frostLances on the default heart path.
8. `sim/open-arena-tuning-641.test.ts` — pins the xa85 talisman header and tick-600 world.
9. `sim/still-mind.test.ts` — reproduces every checkpoint and deterministic result byte of the xa52 challenge match.
10. `sim/survival-560.test.ts` — pins the pre-change heart match after 600 deterministic ticks.
11. `sim/survival-561.test.ts` — pins the pre-change 600-tick heart run with an actual Crescent cast.
12. `sim/survival-escort.test.ts` — keeps the heart rules hash byte-for-byte equal to legacy content.
13. `sim/survival-golden.test.ts` — stand, seed 1: always reaches and hashes tick 3600.
14. `sim/survival-golden.test.ts` — mobile, seed 2: always reaches and hashes tick 3600.
15. `sim/survival-golden.test.ts` — no-type, seed 3: always reaches and hashes tick 3600.
16. `sim/survival-talisman-bot.test.ts` — retains option keys and pins the deliberate xa85 header/results when options are absent.
17. `sim/twin-pearl.test.ts` — default headers match the 515 line-volley golden, tick for tick.

## Sai lệch trận đầy đủ

| Fixture / ca | Tick cuối 3 m → 7 m | Checkpoint đầu khác |
| --- | --- | --- |
| survival-golden.json: standard/stand, seed 1 | 35035 → 33467 | 600 |
| survival-golden.json: standard/mobile, seed 2 | 34064 → 33943 | 600 |
| survival-golden.json: no-type/no-type, seed 3 | 2804 → 2804 | không đổi |
| xa52-slots.json: no-type/no-type, seed 1 | 2867 → 2867 | không đổi |
| xa52-slots.json: no-type/no-type, seed 2 | 2986 → 2986 | không đổi |
| xa52-slots.json: standard/stand, seed 1 | 35035 → 33467 | 600 |
| xa52-slots.json: standard/stand, seed 2 | 33771 → 33686 | 600 |
| xa52-slots.json: standard/mobile, seed 1 | 33155 → 33090 | 600 |
| xa52-slots.json: standard/mobile, seed 2 | 34064 → 33943 | 600 |
| xa52-slots.json: child/stand, seed 1 | 36883 → 46408 | 600 |
| xa52-slots.json: child/stand, seed 2 | 24524 → 42050 | 1800 |
| xa52-slots.json: fast/stand, seed 1 | 28498 → 28484 | 600 |
| xa52-slots.json: fast/stand, seed 2 | 29874 → 29493 | 600 |
| xa52-still-mind.json: standard/stand, seed 1 | 33041 → 31560 | 16800 |

## Replay cũ

Giữ nguyên `xa87-pre-radius-replay.json` và test mở replay cũ. Trận replay đó không thi triển ultimate/Swordfall; không suy rộng thành khả năng tái hiện mọi trận dưới luật cũ. Header/replay mới ở `slot4-wire` đổi digest, còn world/local của kịch bản không thi triển Swordfall giữ nguyên. Không thêm cơ chế chuyển phiên bản.

## Kiểm tra sau sửa

- `pnpm test --maxWorkers=4`: **3052 qua, 3 bỏ qua**, 264 tệp qua, 2 tệp bỏ qua.
- `pnpm check`: kit đúng, **3052 test qua, 3 bỏ qua**; TypeScript chỉ lỗi đã biết `src/lab/ice-meteor-rain.ts:40`, TS2345 thiếu `mistDepth`. Vite không chạy vì TypeScript dừng; không sửa lỗi ngoài phạm vi.
- `git diff --check`: sạch. Worktree đối chứng đã xóa.
- Không sửa hoặc stage `src/**`, media, `scripts/copy-frost-lance-assets.mjs`, `tests/view/frost-lance.test.ts`, `tests/view/beast-reactions.test.ts`; không push.
- Một lượt đối chứng toàn bộ trong worktree thưa thiếu media đã không dùng làm tiêu chí; đối chứng chính là 223 test mô phỏng/header trong 14 tệp, đều qua ở 3 m.
