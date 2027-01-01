# Rừng chạy chém · 01/01/2027

Làn B, phiếu `gpt-6.3-astra` high. Chạy `node scripts/scripture/swordsman/world/build.mjs`, mở `tmp/shots/scripture/rung/rung-thu.html`. Đổi lớp ở `src/scripture/swordsman/world/layers.js`. Đặt PNG trong suốt cạnh lab, dựng lại. `#sheet` có bốn mốc mỗi loại. Hàng thiếu tranh chỉ thử cắt đèn, hạt thiếu tự tắt.

Xem [Hollow Knight](https://www.hollowknight.com/) để chừa sáng sau người, [LIMBO](https://playdead.com/games/limbo/) để tách bóng gần xa, [Ori](https://www.neoseeker.com/ori-and-the-will-of-the-wisps/Gorlek_Ore) để giữ cành tối ở rìa. Chỉ dùng tranh của dự án. Theo [bảng pha](THIET_KE_DEN_LINH_HOA.md), giữ nét cọ và lửa cũ, cắt trên ảnh nguyên để đổi được vật và hướng kiếm.

## Tự soi phóng lớn

1. 6/10. Bóng cây kép, mảnh đèn chen chân. Thu vùng nối, giảm độ đậm sau 210 ms.
2. 7/10. Đọc rõ hai nửa, còn lỗi nền khi đổi cảnh. Đã sửa trạng thái WebGL.
3. 7,5/10. Đủ 36 ô, còn thiếu tranh thật.

Chrome, 130 WPM, lặp một ảnh bảy lớp để đo tải. CPU P95 1,5–1,9 ms, khung P95 4,3 ms, tối đa 11 lệnh. Nền vùng 20–55% của A/B/C đổi 0% qua năm mẫu trong một giây. Kiểm tra riêng qua 30/60/240 Hz. Vitest kẹt socket WSL. Chưa kiểm bản chơi, tranh tách lớp, dáng `nga`, `bat` mới.

## Ảnh cần vẽ

| Tên PNG | Cỡ mỗi ảnh | Bản mỗi tên |
|---|---|---|
| sky, far, trunks, mist, shrubs, ground, foreground | 2048×1280 | 2 |
| grass, bush, branch, bamboo, vine, mushroom, crow, spirit, root | 384×384 | 1 |
| leaf, seed, twig, berry, chip, sawdust, joint, drop, fiber, spore, feather, bark | 96×96 | 3 |
| smoke | 192×192 | 3 |
| crack | 512×128 | 1 |

Biến thể dùng tên gốc rồi thêm 2, 3.
