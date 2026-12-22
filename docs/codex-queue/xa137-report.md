# xa137 — Chặn ở tài nguyên

Thêm 10 WebP trong `public/assets/immortality-cultivation/ui/popup-brush/`; chưa gắn runtime. Không sửa mã/test/kit/art-src.

Nguồn `art-src/ui/popup-brush-kit-v1/panel-parchment.v1.png`, pixel (0,1023), alpha=1/255; chuyển đúng lệnh không thể đạt bốn góc alpha=0. Sửa nguồn nằm ngoài danh sách cho phép nên dừng.

Tổng 2.025,82 KiB >1.536; PSNR thấp nhất 34,18 dB (rồng, q42, 393,86 KiB). Nhiều tiêu đề/nút ở q92 cũng dưới 38 dB. Lệnh/số từng tệp: `webp.json`.

Test trước: 3.182 đạt/3 bỏ qua; chưa chạy sau/check/build. Chụp trước hết hạn chờ `ready`; 0 exception/404 ghi nhận. Đã đóng Chrome/Vite; bỏ script chụp chưa hoàn chỉnh. Slice, đè chữ, tương phản, truy cập, pixel cờ tắt: chưa đo.

Đầu ra: `/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-09/tu-tien/popup-brush-pause-settings/`.

Cần chủ dự án điều chỉnh ràng buộc hoặc cho phép xử lý lại nguồn.
