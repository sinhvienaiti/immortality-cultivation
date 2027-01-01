# Làn A · Đi, chạy, ngã, bật dậy

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`, TypeScript strict, không thư viện mới.
Không dựng VFX: làn này chỉ giữ dáng người, tốc độ và trang gõ; cảnh và vật cản là của làn B.

**Làm tiếp, lượt trước bị cắt vì hết hạn mức (22:33).** Mã để lại đã sạch kiểu, 179 kiểm đạt. Đọc `git diff` trước, làm nốt việc còn thiếu, viết báo cáo. Tờ `bo-4` có tờ nào gói tờ đó. Một việc thêm: mục "Blind strikes instead of stunning" trong `companion.mjs` trượt vì mỗi lượt xáo chiêu khác nhau; cho bài kiểm cố định hạt giống, không nới điều kiện.

Đọc [RUNG_CHAY_CHEM.md](RUNG_CHAY_CHEM.md) và làm đúng theo đó, rồi [CHIEU_LIEN_HOAN.md](CHIEU_LIEN_HOAN.md). Bộ rút chiêu của lượt trước **đã chạy, 159 kiểm đạt**; điều phối sửa một chỗ trong `strings.js`: tờ `cam` chém ở hình 2 và cắm ở hình 4. Giữ bộ rút đó.

Tệp của bạn: `src/scripture/swordsman/{index.ts,frames.js,frames.d.ts,motion.js,motion.d.ts,strings.js,strings.d.ts,pace.js,pace.d.ts,stage.js,stage.d.ts}`, `scripts/scripture/swordsman/*` (không phải `vfx/`), `scripts/scripture/companion.mjs`, `src/scripture/ui/{companion.ts,style.css,page.ts}` (chỉ phần nhân vật và nền), `tests/scripture/{swordsman,companion,pace}.test.ts`, `docs/scripture/BAO_CAO_CHIEU.md`. Làn B chạy cùng lúc trên `vfx/**` và `world/**`; chỉ đọc.

1. `pace.js`: thuần, tốc độ theo bảng, làm mượt theo thời gian thật, kết quả không đổi theo số khung mỗi giây. WPM trừ lỗi trong 3 giây. Nghỉ < 1,2 giây không chậm lại.
2. Dáng theo tốc độ: đi, chạy; bước chân tính theo **quãng đường đã trôi**, không theo giờ, để chân không trượt. Đổi dáng đúng lúc chân chạm đất.
3. Chém khi chạy: bốn tờ `cca`–`ccd`, mỗi phím một nhát một bước, nối tờ bắt đầu chân phải với tờ bắt đầu chân trái. Giữa hai phím chậm thì chen hình chạy khớp chân. Trên 90 WPM một bước chở hai nhát. Chiêu trên không chen vào được ở mọi tốc độ; chiêu đứng đất khi đang chạy thành cú trượt, cảnh vẫn trôi, tối đa một phần ba số chiêu. Tốc độ 1–20 WPM dùng chiêu đứng đất. Thêm `lane` cho mỗi nhát: `low` hoặc `high`.
4. Gõ sai: `nga`, chạm đất trong 260 ms, trượt tới trước theo đà rồi cảnh dừng. Phím đúng kế tiếp cắt ngay lập tức sang `bat`: hình 1–2 thoáng qua ≤ 70 ms, hình 4 chạm, rồi chạy tiếp; phím sau đó không phải đợi. Sai liên tiếp thì vẫn nằm, không phát lại từ đầu. Chưa có tờ `nga`, `bat` thì dùng `choang` và `nhay`.
5. Gửi `run`, `travel`, `fall`, `leap`, `aim` mở rộng theo hợp đồng. `eta` lấy trung vị năm khoảng phím gần nhất.
6. Trang: nền cảnh kín trang phía sau chữ, người đứng ở 36 % bề ngang, chân ở 84 % chiều cao, cao khoảng 24 % màn hình. Chữ không xê dịch một px. Chưa có cảnh thì trang như hiện nay. Cỡ Small và Off giữ nguyên ý nghĩa.
7. `pack.mjs` nhận `bo-4/{di,chay,cca,ccb,ccc,ccd,nga,bat}.png`, đang được vẽ, hiện dần; gói tối đa bốn trang 4096×2048, hoặc thu cỡ còn 0,8 để vừa ba trang; đo mũi kiếm rồi soi bằng mắt.
8. Kiểm: chân trụ trượt so với đất ≤ 3 px ở 30, 60, 100 WPM; 5.000 phím có 8 % lỗi không kẹt dáng; phím đúng sau ngã ra hình bật trong ≤ 16 ms; khung ≤ 8,3 ms. Lab có thanh WPM 0–140, nút gõ sai, nút từ dài.

Để mã chạy được sau mỗi mục; 1–5 làm trước với tranh đang có. Báo cáo dưới 250 từ, nói rõ gì chưa kiểm.
