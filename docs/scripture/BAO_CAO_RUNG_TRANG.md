# Rừng trên trang gõ · 01/01/2027

Codex hết hạn mức, điều phối tự làm phần còn lại của [PHIEU_MA_A_TRANG.md](PHIEU_MA_A_TRANG.md) và [PHIEU_MA_B_RUNG_3.md](PHIEU_MA_B_RUNG_3.md).

**Gói tranh, đúng thứ tự:** `node scripts/scripture/swordsman/pack.mjs`, `vfx/pack.mjs`, rồi `world/build.mjs --public`. Tranh mới chỉ cần đặt đúng tên trong `tmp/shots/scripture/rung/{manh-a,manh-b,vat-a}/` rồi chạy lại.

- Trang đọc `world.json`; thiếu thì dùng `vfx.json` như cũ, không có rừng.
- Khung vẽ rộng hết trang, đèn và lửa không còn bị cắt ở mép.
- Thêm hàng cây chân trời mờ, không còn khoảng trống phẳng. Lớp cây xa trôi 0,16 thay cho 0,10.
- Lửa bay thấp hơn; thứ gì lên tới vùng chữ thì mờ đi.
- Có rừng thì trang luôn dùng bảng màu đêm.

**Đã kiểm:** 185 kiểm Vitest, kiểu sạch, 21/21 mục trong Chrome, chữ lệch 0 px.
**Chưa đạt:** với 22 mảnh đang có, hai màn hình giống nhau nhất 46 % (đích 35 %). Với đủ danh mục 64 mảnh, tính trước là 25 %; cần 10 tờ tranh còn thiếu.
**Vật cản thật (tranh Gemini):** `vat-1` và `vat-2` đã ghép. Nhận tờ mới bằng `node scripts/scripture/swordsman/world/them-tranh.mjs <ảnh.png> <ô>`, rồi chạy `world/build.mjs --public`.
**Chưa có:** mảnh vụn bay ra khi chém (tờ `manh-vo`), 7 tờ cây và cảnh riêng, dáng đi `di` và ba tờ chạy chém `ccb`, `ccc`, `ccd`. Trên điện thoại bình exp nằm ngoài khung.
