# xa87 — Đối chứng golden sau xa85

Ngày 05/12/2026. Chỉ cập nhật test/fixture; không đổi luật, hình ảnh hay mã runtime.

## Phương pháp

- `pnpm test` ban đầu: 16 lỗi, 3026 qua, 1 bỏ qua; thêm một timeout RPC worker. Lần kiểm tra sau giới hạn 4 worker.
- Worktree tạm ở `0c5514c^` (`a972b8f`), cài bằng `pnpm install`. 13 tệp liên quan: **186/186 qua** với bán kính 6000 mm.
- Chỉ thay bán kính thành 11000 mm trong worktree: đúng **16 test lỗi**. Dùng assertion mềm ở worktree để kiểm tra cả các assertion sau lỗi đầu tiên; không đưa assertion mềm vào bản sửa.
- Diff từ bản trước xa85 đến HEAD trong `src/sim`, `src/content`, `src/app`, `src/local`, `src/typing` và `scripts/balance` chỉ có bán kính và chú thích của Celestial Sword Rain.
- Tái sinh đầy đủ hai fixture ở 6000 mm: dữ liệu JSON bằng hoàn toàn `xa52-slots.json` và `survival-golden.json` cũ. Cùng bộ sinh, cùng seed, chỉ đổi 11000 mm: lấy kết quả mới. Các trường khác và mọi checkpoint vẫn được so sánh nghiêm ngặt.
- `pnpm ic:golden:update` trả lỗi vì `scripts/balance/golden.ts` vẫn là TODO. Không sửa script ngoài phạm vi. Chạy script hiện có `pnpm ic:survival:golden --update`; đầu ra bằng hoàn toàn kết quả đối chứng 11000 mm. Fixture slots được tái sinh bằng `matrix(2)`, `runSurvival`, bỏ `timing` theo cấu trúc cũ; chữ ký dùng `matrix().map(survivalHeader)`.

## Đủ 16 test lỗi ban đầu

Mọi mục dưới đều qua ở 6 m và lỗi khi chỉ đổi 11 m. Hash luật bao gồm bảng kỹ năng dùng chung nên header heart cũng đổi dù trận không thi triển ultimate.

1. `app/match-header.test.ts` — keeps pre-C1 heart rule hashes and adds both card tables only to survival.
2. `app/match-mode.test.ts` — pins unchanged heart hashes and the deliberate xa53 survival balance.
3. `app/match-mode.test.ts` — hashes all four talisman tables only for survival+talisman, after the legacy parts.
4. `app/slot4-wire.test.ts` — keeps the pre-530b header and replay bytes for an omitted slot4.
5. `sim/arena-fan.test.ts` — pins xa53 no-flag header JSON and isolates the arena rules table.
6. `sim/arena-open.test.ts` — pins xa53 headers while preserving blocked cells and flow hashes.
7. `sim/frost-lance.test.ts` — pins xa53 survival hashes and never adds frostLances on the default heart path.
8. `sim/open-arena-tuning-641.test.ts` — pins the xa53 talisman header and tick-600 world.
9. `sim/still-mind.test.ts` — reproduces every checkpoint and deterministic result byte of the xa52 challenge match.
10. `sim/survival-560.test.ts` — pins the pre-change heart match after 600 deterministic ticks.
11. `sim/survival-561.test.ts` — pins the pre-change 600-tick heart run with an actual Crescent cast.
12. `sim/survival-escort.test.ts` — keeps the heart rules hash byte-for-byte equal to legacy content.
13. `sim/survival-golden.test.ts` — stand, seed 1: always reaches and hashes tick 3600.
14. `sim/survival-golden.test.ts` — mobile, seed 2: always reaches and hashes tick 3600.
15. `sim/survival-golden.test.ts` — no-type, seed 3: always reaches and hashes tick 3600.
16. `sim/survival-talisman-bot.test.ts` — retains option keys and pins the deliberate xa50 header/results when options are absent.

## Sai lệch trận đầy đủ

| Fixture / ca | Tick cuối 6 m → 11 m | Checkpoint đầu khác |
| --- | --- | --- |
| golden: standard/stand, seed 1 | 35922 → 35035 | 6000 |
| golden: standard/mobile, seed 2 | 34177 → 34064 | 13800 |
| golden: no-type/no-type, seed 3 | 2804 → 2804 | không đổi |
| slots: no-type/no-type, seed 1 | 2867 → 2867 | không đổi |
| slots: no-type/no-type, seed 2 | 2986 → 2986 | không đổi |
| slots: standard/stand, seed 1 | 35922 → 35035 | 6000 |
| slots: standard/stand, seed 2 | 34318 → 33771 | 13200 |
| slots: standard/mobile, seed 1 | 33866 → 33155 | 6000 |
| slots: standard/mobile, seed 2 | 34177 → 34064 | 13800 |
| slots: child/stand, seed 1 | 34867 → 36883 | 9000 |
| slots: child/stand, seed 2 | 24348 → 24524 | 13800 |
| slots: fast/stand, seed 1 | 29124 → 28498 | 10800 |
| slots: fast/stand, seed 2 | 30029 → 29874 | 10800 |

Bán kính rộng hơn đổi tập mục tiêu và cách chia sát thương; các trận slots có thi triển ultimate đổi diễn tiến. Trận không gõ chỉ đổi header. Fixture `xa52-still-mind.json` chỉ đổi `header.rulesHash`; toàn bộ kết quả và SHA-256 kết quả giữ nguyên.

## Replay cũ

`xa87-pre-radius-replay.json` được xuất từ mã trước xa85 ở bán kính 6 m, seed 7, heart, đến tick 1200. Test `app/xa87-legacy-replay.test.ts` mở JSON v1 qua cả `rebuild` và `runLog`, kiểm tra hai checkpoint, giữ nguyên hash luật cũ và không sửa dữ liệu đầu vào. Replay này không thi triển Celestial Sword Rain: kiểm chứng khả năng mở replay cũ, không khẳng định trận có ultimate 6 m sẽ tái hiện giống dưới luật 11 m. Hệ thống hiện tại giữ `v`/`rulesHash` trong header, không tự chuyển phiên bản hay khôi phục luật cũ; không thêm cơ chế mới.

## Kiểm tra sau sửa

- `pnpm test --maxWorkers=4`: 3043 qua, 1 bỏ qua; không lỗi worker.
- Đã xóa worktree đối chứng sau khi lưu fixture và bằng chứng.
- `pnpm check`: kit đúng; 3043 test qua, 1 bỏ qua; TypeScript chỉ lỗi đã biết `src/lab/ice-meteor-rain.ts:40`, TS2345 thiếu `mistDepth`. Vite chưa chạy do TypeScript dừng.
