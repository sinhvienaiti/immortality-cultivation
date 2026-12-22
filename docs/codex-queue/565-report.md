# Phiếu 565 — Phản ứng trúng đòn và chết của thú

Đã thêm lùi, nghiêng thân theo tier, flash theo nguồn đòn, chết sụp từ tư thế đang trúng đòn và pool hạt tàn dùng sprite có sẵn. Reduced motion bỏ lùi/nghiêng/sụp, tối đa hai hạt; công tắc tắt giữ đường phản ứng cũ. 48 test tập trung và TypeScript đạt. Vi-bench: tắt 0,0237 ms, bật 0,0224 ms; chênh lệch nằm trong nhiễu đo. Không tạo media, không sửa sim/local/content, kit hoặc boss-attack/telegraph. Không chạy suite/build theo house rules. Cổng so dấu băm đầu/cuối chưa đạt vì làn khác sửa đồng thời; chi tiết bên dưới. Chưa nghiệm thu thị giác ở camera chơi.

## Tệp đã ghi

- `src/view/actors.ts`: trạng thái thú, hai cổng throttle độc lập, bảng màu, mẫu phản ứng theo thời gian tuyệt đối, chuyển sang tư thế chết liên tục; khởi tạo/cập nhật/giải phóng pool hạt.
- `src/view/crowd.ts`: thêm đúng một vec4 `aHit` (RGB + lean) cho procedural/model, VAT, impostor; hull dùng cùng tư thế. Bảo toàn attribute khi thay geometry glTF, đổi draw mode và dồn slot. Hook `readHit(id, out)` đọc trạng thái CPU cho test.
- `src/view/beast-motes.ts`: tệp mới, một `InstancedMesh` billboard với pool vòng cố định; texture được tiêm, additive, `depthWrite=false`.
- `tests/view/crowd.test.ts`: thêm bốn ca kiểm ba draw mode, hook lean, knock/tint, số draw call, dồn slot và chuyển VAT → impostor.
- `tests/view/beast-reactions.test.ts`: tệp mới, 13 ca gồm vi-bench.
- `docs/codex-queue/565-report.md`: báo cáo này.

Không cần sửa `beast-models.ts` hoặc `actors.test.ts`. Không ghi bất kỳ đường dẫn nào ngoài danh sách được phép của phiếu.

## Hằng số và hình dáng phản ứng

| Tham số | Giá trị |
| --- | --- |
| `ActorsOptions.hitReactions` | Mặc định `true`; `false` giữ flash ngà, recoil/squash và dissolve cũ, không tạo pool hạt |
| `HIT_FLASH_GAP_S` / `HIT_FLASH_S` | 0,12 s / 0,12 s |
| `HIT_FLASH_MAX` | 0,55; giảm tuyến tính liên tục theo tuổi sự kiện |
| `K1_FLASH_GAP_S` / `K1_FLASH` | Giữ 0,15 s / 0,45; nhân cả flash và RGB của ô 1, flash tối đa 0,2475 |
| `HIT_ATTACK_S` / `HIT_RETURN_S` | 0,045 s ease-out / 0,22 s lò xo tắt dần; hết ở 0,265 s |
| `HIT_LEAN_MAX` | π/15 rad = 12°; nhân `(tier + 1) / 6` |
| `HIT_PUSH_M`, tier 0…5 | 0,09 / 0,14 / 0,20 / 0,27 / 0,34 / 0,42 m |
| Boss/general/elite | Hệ số lùi và nghiêng 0,5; impostor bỏ nghiêng, giữ lùi và tint |
| `DEATH_S` / `DEATH_REDUCED_S` | Giữ 0,6 s / 0,3 s; vẫn tăng `rec.dying` bằng `info.dt` |
| Sụp thân | 30% đầu thời gian chết, ease-in bình phương, squash về 0,38, lùi về 0,16 m và nghiêng về 12° trước hệ số thú lớn |
| Chuyển sang chết | Lưu recoil/lean/squash hiện tại; không bật thân về tư thế thẳng trước khi sụp |
| Flash chết khi bật phản ứng, không reduced | `max(flash, 0,55 × (1 − dying × 8))`; reduced giữ công thức cũ |
| `BEAST_MOTE_CAPACITY` | 256, ghi đè slot cũ nhất |
| Số hạt mỗi death | `4 + min(4, tier)`: 4–8; reduced: 2 |
| Tuổi hạt | 0,5–0,9 s; `BEAST_MOTE_MAX_S=0.9` |
| `BEAST_MOTE_ALPHA` | 0,18; lên nhẹ trong 0,06 s rồi giảm theo bình phương tuổi chuẩn hóa |
| Vận tốc hạt | Bay lên 0,28–0,42 m/s; trôi ngang tối đa 0,22 m/s |

Flash ô 1 và nguồn khác có hai đồng hồ riêng; phần chồng lấy max. Cổng ô 1 giữ `continue` trước mọi thay đổi lean/tint. Hit nguồn khác bị chặn màu/lean vẫn gọi kit `reactions.hit` như cũ. Lean và flash màu không lấy tuổi từ `Reactions.sample`; mẫu dựa vào `info.now / 1000` và dấu thời gian trong view. Không sửa bloom, exposure hoặc tone mapping.

`aHit.rgb = (-1, -1, -1)` là sentinel nội bộ khi bỏ trống `hitTint`, để shader dùng đúng màu phát sáng ngà cũ; đây không phải màu hạt hoặc bảng màu đòn. `aHit.w=0` giữ phép chiếu cũ khi không nghiêng.

### Bảng `HIT_TINT` (RGB tuyến tính)

| Nguồn | RGB |
| --- | --- |
| auto | 0,9 / 0,871875 / 0,7875 |
| slot1 | 0,72 / 0,84 / 0,9, sau đó nhân 0,45 |
| slot2 | 0,9 / 0,51 / 0,26 |
| slot4 | 0,64 / 0,52 / 0,9 |
| slot5 | 0,9 / 0,76 / 0,34 |
| seal | 0,36 / 0,78 / 0,9 |
| cleanse | 0,45 / 0,9 / 0,69 |
| mechanism | 0,79 / 0,67 / 0,44 |
| consumable | 0,52 / 0,9 / 0,53 |
| formation | 0,73 / 0,58 / 0,9 |

Bảng có kiểu `Record<HitSource, readonly [number, number, number]>`, đủ mười khóa, không dùng `damageType`. Màu hạt ưu tiên `death.by` hợp lệ, rồi màu đòn cuối, cuối cùng là ngà. Test kiểm cả fallback và trần 0,9.

## Nguồn hình, số lần vẽ và cấp phát

Chỉ dùng lại `public/assets/immortality-cultivation/fx/k1/star_07.png` (Kenney CC0), nạp bằng `THREE.TextureLoader` khi chạy game. Node test tiêm texture giả. Không cần atlas metal-sparkle hoặc circle_05; không tạo/sửa ảnh, âm thanh hay tệp public. Shader chỉ đặt, nhuộm và làm mờ sprite; không vẽ hình sao/hạt bằng code.

`crowd.drawCalls()` không đổi; khi có hạt sống, thêm đúng một draw call, không pass mới. Pool và các attribute được tạo một lần. Test đếm ID `Object3D`, `BufferGeometry`, `Material` để phát hiện instance mới, đồng thời kiểm tham chiếu matrix/attribute giữ nguyên sau 400 lượt phát hạt và sau vòng vi-bench. Đây không phải phép đo mọi cấp phát nội bộ của V8 hay GPU.

## Đo CPU

Lệnh vi-bench nằm trong test mới: 100 thú, 30 hit/khung, 20 khung khởi động, trung vị 200 lần gọi `actors.frame`. Gửi hit trước đoạn tính giờ; cùng đầu vào cho `hitReactions=false` và `true`, chạy một worker Node trên Mac mini M4.

| Đối chứng tắt | Bật | Chênh lệch |
| --- | --- | --- |
| 0,0237 ms | 0,0224 ms | −0,0013 ms |

Không assert thời gian; số đo thấp hơn mục tiêu tăng ≤ 0,3 ms, chênh âm nằm trong nhiễu/JIT và không chứng minh tăng FPS. Chưa đo GPU hoặc số khung ở trình duyệt. Đối chứng là công tắc tắt trên cùng mã crowd mới, không phải phép đo CPU của một checkout trước sửa.

## Kết quả kiểm tra

| Lệnh | Kết quả |
| --- | --- |
| `pnpm test` toàn game trước sửa | Không chạy: house rules cấm suite game; thay bằng hai tệp test tập trung bên dưới |
| `pnpm exec vitest run tests/view/actors.test.ts tests/view/crowd.test.ts --maxWorkers=1 --no-file-parallelism` trước sửa | PASS: 31/31 |
| `pnpm check` | Không chạy: script gọi cả suite và build bị cấm |
| `pnpm test` toàn game sau sửa | Không chạy: cùng giới hạn |
| `pnpm build` | Không chạy: house rules cấm build game |
| `pnpm exec tsc --noEmit --incremental false` | PASS, exit 0 |
| `pnpm exec vitest run tests/view/actors.test.ts tests/view/crowd.test.ts tests/view/beast-reactions.test.ts --maxWorkers=1 --no-file-parallelism` | PASS: 48/48 |
| `git -C games/immortality-cultivation diff --check` | PASS, không có đầu ra |

Các ca mới kiểm: đỉnh lùi/lean, trở về trong 265 ms, tier và thú lớn, reduced motion, throttle 10 hit/0,1 s, cổng ô 1, max khi chồng flash, 600 khung seed 565 với dt 8–40 ms (`|Δflash|≤0,2` ngoài cú bắt đầu), cùng mẫu 60/144 fps tại 50/100 ms (dung sai 0,02), chết liên tục từ tư thế trúng đòn, sụp/dissolve, số hạt, màu `death.by`, fallback, trần pool, hết hạt trong 0,9 s và số lần vẽ.

## Cổng sim/local/content và làn đồng thời

Phiếu 565 chỉ ghi các tệp view/test/báo cáo nêu trên; không sửa sim, local, content hoặc hash/golden. Tuy nhiên không thể đánh dấu PASS cổng dấu băm của toàn cây đang dùng chung.

Lệnh đã chạy trước sửa và sau kiểm cuối:

```sh
git -C games/immortality-cultivation diff -- src/sim src/local src/content | shasum
```

| Mốc | SHA-1 của diff |
| --- | --- |
| Trước sửa, khoảng 21:08 ngày 24/11/2026 | `ace2f0948f2485af6c4ec092a7ad1b80fc01dd1a` |
| Sau kiểm, khoảng 21:19 ngày 24/11/2026 | `6f00b689c2ad4617378a325f640cfbf17549907f` |

Hai giá trị khác nhau. Trong thời gian triển khai, làn khác đã thêm thay đổi ở `src/sim/words.ts` và mở rộng các diff đang có; không hoàn tác hoặc can thiệp các thay đổi đó. Dấu băm sau đã ổn định qua các lần kiểm 21:13–21:19. Không tuyên bố đã xác minh sim/hash toàn repo bất biến; người điều phối cần đối chiếu lại sau khi các làn dừng ghi.

Kết quả `git -C games/immortality-cultivation diff --stat -- src/sim src/local src/content` cuối lượt:

```text
 src/content/rules.ts | 21 ++++++++++++++
 src/content/types.ts | 77 ++++++++++++++++++++++++++++++++++++++++++++++++++--
 src/sim/waves.ts     | 12 ++++++++
 src/sim/words.ts     |  5 +++-
 src/sim/world.ts     | 21 +++++++++++++-
 5 files changed, 131 insertions(+), 5 deletions(-)
```

## Phần cần chủ dự án xem

Chưa chụp ảnh/video (tùy chọn), không phát sinh capture để dọn hoặc cập nhật chỉ mục. Cần xem ở camera chơi: độ đọc của lùi/lean khi nhiều hit, mức sáng ô 1, chuyển sụp sang dissolve và hạt phụ. Chưa có điểm hai giám khảo trên built play host; kết quả này là triển khai đã kiểm tra chức năng, chưa phải nghiệm thu thẩm mỹ. Không commit, push, thêm media hoặc `media:push`.
