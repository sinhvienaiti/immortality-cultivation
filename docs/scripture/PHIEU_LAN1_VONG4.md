# Làn 1, vòng 4 · Codex · Ba lỗi nhỏ trước khi chủ dự án gõ thử

01/01/2027, `gpt-6.3-astra` high. Ranh giới tệp y như [PHIEU_LAN1_DONG_TAC.md](PHIEU_LAN1_DONG_TAC.md).
Không dựng VFX: chỉ sửa lỗi nhỏ, không đổi động tác.

Người điều phối đã xem vòng 3 trong Chrome và duyệt: mười đòn, kiếm, vệt chém, xoay thấy lưng, choáng, thiền. 135/135 test, tsc sạch. Giữ nguyên tất cả, chỉ sửa:
1. **`lab.html`, nút Night**: nền trang vẫn trắng trong khi chữ đổi sang màu nền đêm, nên chữ và nút gần như biến mất. `body` phải lấy nền đúng như `.sa` trong `src/scripture/ui/style.css`, cả sáng lẫn đêm.
2. **`check.mjs` đọc `public/assets/scripture/swordsman/atlas.json`**, tệp không nằm trong git, nên ở bản tải mới bộ test sẽ đổ. Chỉ nạp khi chạy phép kiểm cần nó; thiếu tệp thì bỏ qua riêng `checkTurnAndHem` và phần cần `bones`, in một dòng báo đã bỏ qua, mọi phép kiểm khác vẫn chạy. Nếu hợp lý hơn, đặt `bones` thành hằng trong mã kiểm.
3. **Xoay**: có một khung 16 ms người mờ trong suốt, thấy lẫn cả trước và sau. Đổi mặt trước và mặt sau dứt khoát đúng lúc thân hẹp nhất (áo choàng che chỗ đổi), không trộn mờ.

Chạy `build.mjs`, `check.mjs`, kiểm cả khi giả thiếu atlas. Cập nhật báo cáo hai ba dòng.
