# Làn 2, vòng 2 · Codex · Kiếm khách đang vô hình trong màn gõ

01/01/2027, `gpt-6.3-astra` high. Ranh giới tệp và cách nộp: y như [PHIEU_LAN2_GHEP_GAME.md](PHIEU_LAN2_GHEP_GAME.md). Làn 1 đang sửa `swordsman/`, đừng đụng.
Không dựng VFX: chỉ sửa lỗi ghép.

Người điều phối đã chạy trong Chrome: tsc sạch, 132 test đạt, dòng chữ không nhảy, mã gọn. Còn các lỗi sau.

1. **Canvas rộng 0 px.** `.sa-companion` có `width: auto`, `stage.js` đặt `canvas.width = clientWidth × tỉ lệ`; lần vẽ đầu chạy lúc canvas còn `hidden` nên `clientWidth` là 0, `canvas.width` thành 0, tỉ lệ khung mất và kẹt ở 0 mãi. Sáu phép kiểm trong `companion.mjs` trượt vì thế. Sửa cả hai phía trong phần của bạn: `aspect-ratio: 960 / 680` trong CSS, và hiện canvas trước lần vẽ đầu (không nháy hình trống). Vá tạm bằng `aspect-ratio` thì nhân vật hiện đúng chỗ ở 1440×900, 1280×720, 1920×1080.
2. **`companion.mjs` không được báo ổn khi nhân vật vô hình.** `visible` phải đòi bề rộng, bề cao lớn hơn 100 px VÀ có điểm ảnh không trong suốt (đọc canvas ngay trong khung vừa vẽ, hoặc bọc `getContext` bằng `preserveDrawingBuffer` chỉ trong kịch bản). Các phép đo khung hình "on" cũng phải đòi điều này.
3. **Test** trong `companion.test.ts` cho thứ tự: canvas hết `hidden` trước khi `frame` đầu chạy.
4. Kịch bản phải xong dưới 60 giây: rút quãng chờ thừa, không bớt phép kiểm.
5. Thêm vào kịch bản: gõ sai một phím (chụp lúc choáng), nghỉ 7 giây (chụp lúc thiền), bật Blind rồi gõ sai (không được choáng), `motion: "reduce"` (hình tĩnh vẫn hiện, không có vòng vẽ).

Cập nhật `BAO_CAO_GHEP.md`.
