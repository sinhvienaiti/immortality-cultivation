# Ghép kiếm khách vào màn gõ · 01/01/2027

Làn 2 · Phiếu `gpt-6.3-astra` high.

- `src/scripture/ui/companion.ts` tải riêng mã kiếm khách và hai tệp atlas. Mất WebGL hoặc tải hỏng thì gỡ canvas. Khi ẩn tab hay mở bảng, vòng vẽ dừng. Giảm chuyển động chỉ hiện hình tĩnh.
- `ui/page.ts` gom sự kiện theo phím, bỏ qua lần sửa và chỉ ra một đòn khi bộ gõ chốt chữ. Blind giấu đòn báo sai. `ui/style.css` giữ vị trí chữ cố định khi bật tắt, giới hạn hình dưới dòng nghĩa và nhường chỗ cho Keyboard.
- `ui/settings.ts` và `store.ts` thêm Swordsman trong Screen, mặc định bật cả với bản lưu cũ. Hai đường dẫn cần đẩy lên kho media ở mục 11 của `CAN_MAY_CHINH.md`.

## Đã kiểm

Node chạy động cơ thật với kiếm khách giả, kiểm phím, bộ gõ mô phỏng, chuyển nền, dừng, dọn và bản lưu. Đã kiểm đường dẫn với hai tệp thật, mô phỏng lỗi tải, giải mã và mất WebGL. Đã chạy thử luồng lệnh Chrome với trình duyệt giả.

## Cần máy chính

Chưa chạy Vitest (`tests/scripture/companion.test.ts`, `store.test.ts`), tsc hoặc Chrome trong hộp cát. Chạy `node src/kit/tools/cdp-run.mjs scripts/scripture/companion.mjs` để lấy sáu ảnh và số đo 80/130 WPM. Cần xem cả hai nền, nhất là đòn nhảy ở 1280 × 720, và thử bộ gõ tiếng Việt thật. Trên Windows đang giảm chuyển động, chọn **Look → Motion → Full** để xem đòn.
