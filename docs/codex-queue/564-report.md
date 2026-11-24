# Phiếu 564 — Presence kit cho đấu trường survival

Đã nối cờ survival từ `matchMode(world.header ?? {})`, tăng ấn trận gấp đôi, dùng nền tối lấy từ mip của ảnh đã duyệt, làm sạch khí bốc và tăng rim light. Release có attack 60 ms, decay 560 ms; chỉ nét lõi lên HDR, thân sáng/halo giữ trần 0,9 mỗi kênh. Heart khớp mốc uniform, shader, scale và hash đo trước sửa. Kiểm tra kiểu TypeScript và đo số trực tiếp đều đạt. Không chạy suite/build vì house rules của lượt này cấm; các lệnh `pnpm` yêu cầu trong phiếu được ghi là chưa chạy. Không thêm media hoặc chụp ảnh. Cần kiểm tra hình ở camera chơi trước khi nghiệm thu thị giác.

## Tệp đã ghi

- `src/view/presence-kit.ts`: thêm `PresenceState.arena`, bộ vật liệu survival dùng lại hai texture; giữ riêng vật liệu và đường cập nhật heart.
- `src/view/player-view.ts`: chỉ thêm import `matchMode` và dòng nối cờ trước `presence.update`, sau khi đã cập nhật vị trí root.
- `tests/view/presence-kit.test.ts`: thêm ca nối chế độ và bám vị trí hero đang di chuyển.
- `tests/view/presence-kit-survival.test.ts`: thêm mốc heart ghi cứng, chuỗi 600 tick, kiểm scale/vị trí, nền tối, trần màu, nhịp thở, release, reduced motion và giải phóng vật liệu.
- `docs/codex-queue/564-report.md`: báo cáo này.

## Tham số survival: trước → sau

| Phần | Trước | Sau, chỉ survival |
| --- | --- | --- |
| Hệ số cỡ theo chiều cao hero | 2,88 | 2,88 × `ARENA_SIGIL_SCALE` (2) = 5,76 |
| Cạnh mặt phẳng với hero 1,8 m | 5,184 m | 10,368 m; bán kính mặt phẳng tăng đúng 2 lần ở idle |
| Độ cao sigil / nền tối | 0,060 / 0,055 m | 0,028 / 0,022 m |
| Chống z-fight | `depthWrite=false` | Giữ, thêm `polygonOffset`, factor/units −1 |
| Nền tối | Đĩa tính từ khoảng cách, alpha 0,4 | Mip bias 5 của chính sigil, lấy độ sáng × alpha; normal blending, alpha 0,58; renderOrder 2 trước sigil 3 |
| `uAmt` idle khi ổn định | Mục tiêu 0,45–0,47 | Mục tiêu 0,72 ± 0,04; làm mượt với bán chu kỳ 0,12 s |
| Nhịp thở | 3,2 s | 3,6 s; biên độ mục tiêu 5,56 % |
| Release | Goal suy giảm theo bán chu kỳ 0,1 s, lọc 0,025 s | Smoothstep theo tuổi release: attack 0,06 s, decay 0,56 s; boost `uAmt` 0,6; chỉ điểm sáng đã vẽ trong texture nhận lõi HDR ×4 |
| Lớp mềm của sigil | Glow riêng được kẹp | Thân và halo gộp dưới cùng trần 0,9; `uTint` tối đa 0,9; HDR chỉ cộng sau mặt nạ nét lõi |
| Wisps | Ngưỡng 0,18–0,75 trên kênh đỏ sau khi trộn khung | Ngưỡng 0,26–0,78 trên max RGB × alpha từng khung, rồi crossfade; màu nhân coverage vào RGB để additive sạch |
| Cường độ wisps tối đa | 0,8 × ready | 0,5 × ready, hạ nhẹ khi flare; vẫn nhuộm `RIMS[element]` / `DEFAULT_RIM` |
| Rim light | 0,18 + 0,12 × flare, màu cố định | 0,55 + 0,1 × ready, màu hệ đã làm mượt, từng kênh ≤ 0,9; giữ tầm 3 m, không bóng |

Sigil vẫn là con của root hero; chỉ triệt tiêu góc quay của root, không nội suy thêm vị trí. Texture, hình học, số lớp vẽ (4) và số đèn (1) giữ nguyên. Vật liệu survival chỉ cấp phát một lần khi bật cờ; cả hai bộ được giải phóng đúng một lần. Reduced motion tiếp tục giữ góc xoay/khung atlas đứng yên, bỏ nhịp thở và biến thiên cỡ; giữ fade. Không sửa bloom, exposure hoặc tone mapping.

## Mốc heart và đo trực tiếp

Trước khi sửa đã đo constructor và chuỗi 180 khung: idle 60 khung → typing 0,8 trong 60 khung → release một lần và chờ 60 khung. Các số cùng SHA-256 shader được ghi cứng trong test mới. Đối chiếu trực tiếp sau sửa khớp: `uAmt=0.46199022765652087`, `uFlare=0.0018700653338417964`, scale sigil `5.184804186376042`, scale nền `5.444044395694845`. Bốn fragment shader heart giữ nguyên SHA-256. Các ca test còn ghim cả vật liệu, vị trí, rotation, uniform, rim và cờ `arena` bỏ trống/false.

Chuỗi heart 600 tick có start, gõ từ và đi/thả phím, đo trước và sau bằng cùng đầu vào: `hashWorld=7b821224`, `hashLocal=c9b3348b`. Kiểm SHA-256 toàn bộ đường dẫn/nội dung trong `src/sim`, `src/local`, `src/content` cũng khớp trước/sau từng byte. Bỏ đúng hai dòng thêm của phiếu khỏi `player-view.ts` cho SHA-256 trùng mốc đầu lượt: phần bẩn có sẵn của làn khác được giữ nguyên.

Đo riêng bằng `node --import tsx --input-type=module`, không gọi Vitest hoặc bộ lệnh build:

- Scale survival ở idle đúng 2 lần heart; 100 lần dịch và xoay root cho sai số vị trí X/Z bằng 0. Nền dùng cùng texture và vẽ trước sigil.
- 600 khung idle, rồi 600 khung giữ release; `dt` 8–40 ms, LCG seed 564: bước `uAmt` lớn nhất ở idle `0,002704625`, ngoài attack release `0,056861576` (< 0,08).
- Idle đo được `0,681683628–0,758294607`; tám lần đổi chiều, nửa chu kỳ nhỏ nhất `1,776 s`, không có dao động nhanh.
- Giữ release true chỉ có một đỉnh; attack đạt đỉnh ở 60 ms. Ở 400 ms sau đỉnh vẫn còn flare, hết ở 560 ms. Chia attack thành ba khung 20 ms hoặc một khung 60 ms cho cùng flare.
- Qua idle/typing/release và sáu lựa chọn màu, kênh mềm tối đa `0,9`; cường độ rim tối đa đo được `0,649999949`.
- Bật/tắt/bật survival tái dùng vật liệu; bốn vật liệu survival phát sự kiện dispose đúng một lần khi gọi dispose hai lần.

## Lệnh kiểm

| Lệnh | Kết quả |
| --- | --- |
| `pnpm test` trước sửa | Không chạy: house rules cấm test suite của game; đã đo mốc uniform/shader/hash trực tiếp trước sửa |
| `pnpm check` sau sửa | Không chạy: script gọi cả `pnpm test` và `pnpm build`, cùng thuộc lệnh cấm |
| `pnpm test` sau sửa | Không chạy: cùng giới hạn; các test mới đã thêm nhưng chưa thực thi bằng Vitest |
| `pnpm build` sau sửa | Không chạy: house rules cấm build game |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | PASS, exit 0; chỉ kiểm kiểu, không phát sinh bản build |
| Đo số trực tiếp bằng Node/tsx | PASS: mốc heart, hash 600 tick, bám root, scale, ánh sáng, nhịp thở, release và vòng đời vật liệu như trên |
| `git diff --check` trên các tệp được phép | PASS |

## Bỏ qua và phần chủ dự án cần xem

Không chụp ảnh/quay video; không tạo thư mục capture hay tệp media. Không sửa tệp ngoài danh sách, không chạy game khác, không thao tác Git ngoài status/diff. Phiếu này không tự chấm điểm hình ảnh hoặc tuyên bố đạt cổng hai giám khảo. Điều phối viên cần chạy các lệnh suite/build khi có phạm vi cho phép, rồi xem survival idle/typing/release và reduced motion ở camera khoảng 55°, trên nền sáng/tối: độ đọc ấn trận, chất lượng wisps, rim và độ chói lõi. Heart cần được đối chiếu hình cùng lượt.
