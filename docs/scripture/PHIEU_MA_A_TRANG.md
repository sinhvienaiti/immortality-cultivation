# Làn A · Đưa rừng lên trang gõ

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Không dựng VFX: chỉ gói tranh có sẵn, nạp vào trang và chỉnh bố cục.

## Luật tiết kiệm hạn mức
Mỗi lần gọi công cụ là gửi lại toàn bộ hội thoại, nên **ít lần gọi, ít chữ in ra**.
- Tối đa 35 lần gọi công cụ. Gộp nhiều lệnh đọc, nhiều chỗ sửa vào một lần. Mỗi lần in dưới 80 dòng.
- Chỉ đọc tệp nêu trong phiếu. Không đọc lại tệp vừa sửa. Xem tối đa 3 ảnh, mỗi ảnh một lần.
- **Không gọi WSL, không xin quyền ngoài sandbox.** Node Windows: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Kiểm kiểu, Vitest, Chrome và việc xem tranh do điều phối làm sau khi bạn xong.
- Xong đúng các mục dưới thì dừng. Báo cáo dưới 120 từ, chỉ trong lời cuối.

## Hiện trạng
Lab `scripts/scripture/swordsman/world/build.mjs` đã chạy rừng bằng tranh thật. Trang (`src/scripture/swordsman/index.ts`, hàm nạp `world`) chờ `map.world.images` và `layout.cells` trong `vfx.json`, nhưng `public/assets/scripture/swordsman/` chưa có.

## Việc
1. Lệnh gói ghi trang tranh rừng (`world/pack.mjs`) vào `public/assets/scripture/swordsman/forest-*.png` và khai trong `vfx.json` đúng dạng `index.ts` đọc. Một lệnh duy nhất gói tất cả đúng thứ tự: khung người, VFX, rừng. Tờ thiếu thì bỏ qua.
2. Gói cả `bo-4/{chay,cca,nga,bat}.png` vào bộ khung của trang.
3. Khi có rừng, chữ trên trang dùng màu cho nền tối ở cả giao diện sáng: chữ sắp gõ ≥ 4,5:1, chữ đã gõ ≥ 7:1, sai vẫn đỏ rõ. Chữ không xê dịch một px. Small và Off giữ nghĩa cũ.

Tệp được sửa: `src/scripture/swordsman/index.ts`, `src/scripture/ui/{companion.ts,page.ts,style.css}`, `scripts/scripture/swordsman/{pack,build}.mjs`, `scripts/scripture/swordsman/vfx/pack.mjs`, `scripts/scripture/swordsman/world/pack.mjs`.
