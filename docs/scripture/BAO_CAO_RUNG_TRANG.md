# Rừng trên trang gõ · 01/01/2027

Codex hết hạn mức, điều phối tự làm phần còn lại của [PHIEU_MA_A_TRANG.md](PHIEU_MA_A_TRANG.md) và [PHIEU_MA_B_RUNG_3.md](PHIEU_MA_B_RUNG_3.md).

**Gói tranh, đúng thứ tự:** `node scripts/scripture/swordsman/pack.mjs`, `vfx/pack.mjs`, rồi `world/build.mjs --public`. Tranh mới chỉ cần đặt đúng tên trong `tmp/shots/scripture/rung/{manh-a,manh-b,vat-a}/` rồi chạy lại.

- Trang đọc `world.json`; thiếu thì dùng `vfx.json` như cũ, không có rừng.
- Khung vẽ rộng hết trang, đèn và lửa không còn bị cắt ở mép.
- Thêm hàng cây chân trời mờ, không còn khoảng trống phẳng. Lớp cây xa trôi 0,16 thay cho 0,10.
- Lửa bay thấp hơn; thứ gì lên tới vùng chữ thì mờ đi.
- Có rừng thì trang luôn dùng bảng màu đêm.

**Đã kiểm:** 185 kiểm Vitest, kiểu sạch, 21/21 mục trong Chrome, chữ lệch 0 px.
**Độ lặp:** đủ 10 tờ tranh, 64 mảnh: hai màn hình giống nhau nhất 21 % (đích 35 %).
**Tranh:** cả 10 tờ Gemini đã ghép. Nhận tờ mới bằng `world/them-tranh.mjs <ảnh.png> <ô>`, rồi chạy `world/build.mjs --public`.
**Còn thiếu:** dáng đi `di` và ba tờ chạy chém `ccb`, `ccc`, `ccd`. Trên điện thoại bình exp nằm ngoài khung.

## Đường chạy có sẵn vật (02/01/2027)
Chủ dự án: "mỗi lần chém đều tự nhiên xuất hiện ra cây, quái, chim là sao, đáng lẽ những thứ đó sẽ được gặp trên đường chạy".
Lỗi cũ: mỗi phím tạo một vật sát mũi kiếm. Luật mới, `world.test.ts` canh ở 20–130 WPM:
- Vật được rải ngoài mép phải, đứng yên trên đất và chỉ mất khi bị chém.
- Mỗi phím đúng chém đúng vật kế tiếp. Nhịp gõ kéo người tới vật sau, nên gõ nhanh thì chạy nhanh.
- Chưa gõ thì người dừng trước vật, không chạy xuyên qua.
