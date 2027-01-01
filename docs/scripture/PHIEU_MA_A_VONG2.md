# Làn A · vòng 2 · Hình người và màn gõ

01/01/2027, `gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`.
Không dựng VFX: làn này chỉ phát hình người, ghép trang và đóng gói.
Vòng 1 dừng giữa chừng vì hết hạn mức; mã đã lưu, chạy được: 139 bài kiểm và 20 mục trang đều đạt, 4,2 ms một khung. Giữ nguyên danh sách tệp và mọi yêu cầu của [PHIEU_MA_A_HINH_NGUOI.md](PHIEU_MA_A_HINH_NGUOI.md). Làn B chạy cùng lúc trên `vfx/**`, không đụng.

Người điều phối đã sửa đường dẫn khung trong `pack.mjs` và đo tay bảy mũi kiếm trong `frames.meta.json`; giữ lại.

## Còn lỗi, soi gần trong Chrome
1. `xoay2`: mũi kiếm trong tranh lấn sang ô bên, nên bị cụt và để lại vụn ở `xoay1`. Cắt theo **vùng liền nhau** của từng người (bỏ vụn nhỏ không dính), không cắt cứng theo ô 512.
2. `swordsman.test.ts` hỏng khi chưa có `frames.json` (máy mới tải về, máy Mac). Thiếu tranh thì bỏ qua đúng phần cần tranh, phần luật vẫn kiểm. Trang cũng phải chạy được khi thiếu.
3. Dư ảnh sau người đang hiện thành bóng xám rõ hai khung trên nền sáng: hạ xuống ≤ 12 % và chỉ kéo theo hướng chuyển động.
4. Thu rồi giơ lại còn gắt khi chỉ có một phím. Dùng hình 5, 6 và dịch thân cho đủ nhịp.
5. Nối các tờ mới trong `bo-2/` (`dam`, `nhay`, `ket`, `choang`, `thien`): xem thư mục lúc đầu và lúc cuối, có tờ nào gói tờ đó, tự kiểm mũi kiếm từng hình bằng ảnh có chấm. Đủ tờ thì hết từ dùng `ket`, sai dùng `choang`, nghỉ dùng `thien`.
6. Điểm chạm gửi cho `aim` không được cao quá nón hoặc sát mặt: đèn nên nằm trước mũi kiếm ở hai phần ba ngoài của lưỡi.

Xong thì viết `BAO_CAO_HINH_NGUOI.md` dưới 250 từ, nói rõ gì chưa kiểm.
