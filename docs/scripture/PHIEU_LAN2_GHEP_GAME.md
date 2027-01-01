# Làn 2 · Codex · Đưa kiếm khách vào màn gõ

01/01/2027, `gpt-6.3-astra` high. Làm trọn, không dừng hỏi. G là `games/immortality-cultivation`.
Không dựng VFX: chỉ ghép nhân vật đã có vào màn hình.

## Ranh giới tệp
- ĐƯỢC ghi: `G/src/scripture/ui/`, `G/src/scripture/store.ts`, `G/tests/scripture/companion.test.ts` và `store.test.ts`, `G/scripts/scripture/companion.mjs`, `G/docs/scripture/CAN_MAY_CHINH.md`, `G/docs/scripture/BAO_CAO_GHEP.md`.
- CẤM: `G/src/scripture/swordsman/`, `G/scripts/scripture/swordsman/`, `G/tests/scripture/swordsman.test.ts` (làn 1 đang sửa), `src/kit`, mọi thứ ngoài danh sách. Không git, không thêm thư viện, không tạo ảnh, không âm thanh.
- Chỉ dùng kiếm khách qua `G/src/scripture/swordsman/index.ts` (đọc, không sửa): `swordsman(canvas, atlas, picture)` cho `key`, `miss`, `frame`, `still`.
- Node: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Vitest, tsc, Chrome không chạy được trong hộp cát; người điều phối chạy hộ rồi gửi lỗi lại. Đừng thử nhiều lần.

Đọc trước: `G/src/scripture/ui/page.ts`, `settings.ts`, `style.css`, `effects.ts`, `store.ts`, `G/tests/scripture/boundary.test.ts`.

## Việc
1. **`ui/companion.ts`**: một lớp giữ canvas, tải ảnh, vòng vẽ.
   - Ảnh: `assets/scripture/swordsman/atlas.json` và `atlas.png` theo `import.meta.env.BASE_URL`. Chỉ tải khi mục này bật, không chặn lần hiện đầu của trang. Thiếu tệp, hỏng, không có WebGL hoặc mất ngữ cảnh WebGL: ẩn nhân vật, trả lại chỗ trống, không báo lỗi đỏ, gõ vẫn bình thường.
   - Nạp bằng `import()` để bản đầu của trang không nặng thêm.
   - Vòng vẽ chỉ chạy khi: màn gõ đang hiện, tab đang hiện, không mở Settings hay History. Rời trang thì dọn hết.
   - Giảm chuyển động (`app.dataset.motion === "reduce"`): vẽ một hình tĩnh, không chạy vòng vẽ. Máy chủ dự án đang để Windows giảm chuyển động, nên khi Motion là "As system" và hệ thống đang giảm, dưới mục Swordsman trong Settings có một dòng nhắc ngắn: chọn Motion "Full" để nhân vật cử động.
2. **Nối sự kiện** qua `on(event)` và dòng xử lý phím trong `page.ts`; động cơ gõ (`sim/`) giữ nguyên:
   - phím đúng thì `key(false)`; phím hết một từ thì `key(true)`; phím sai thì `miss()`.
   - Phím sửa lại, Backspace, Tab, Esc: không làm gì. Tiếng Việt qua bộ gõ: một lần ghép chữ xong tính một đòn, không đánh dồn.
   - Chế độ giấu lỗi (Blind): phím sai cũng ra `key(false)`, vì nhân vật không được lộ lỗi.
   - Phím không được chờ nhân vật: không đo bố cục, không vẽ trong lúc xử lý phím.
3. **Bố cục.** Nhân vật đứng dưới dòng chữ và dòng nghĩa, giữa trang, cao khoảng 200–230 px, không che, không đẩy dòng chữ nhảy khi hiện hay ẩn. Canvas trang trí: `aria-hidden`, không bắt chuột, không lấy tiêu điểm. Màn thấp (dưới khoảng 720 px) thì nhỏ lại, dưới 560 px thì ẩn. Bàn phím trên màn (mục Keyboard) đang bật thì nhân vật nhường chỗ. Thế giới của kiếm khách là 960 × 680 đơn vị, chân cách mép dưới 16, nhiều khoảng trống phía trên cho đòn nhảy: khoảng trống đó được chồng lên vùng trống, không chiếm bố cục, và vệt kiếm không được đè lên chữ.
4. **Cài đặt**, thẻ Screen, tiếng Anh: `Swordsman` bật hoặc tắt, mặc định bật. Lưu trong `store.ts` theo đúng cách các mục khác; bản lưu cũ thiếu mục này thì nhận mặc định.
5. **Nền đêm** truyền đúng theo `app.dataset.theme`, đổi giữa chừng thì đổi ngay.
6. **Test** `companion.test.ts`: dùng kiếm khách giả; kiểm việc 2 (từng trường hợp), bật tắt, thiếu ảnh, giảm chuyển động, dọn dẹp. Thêm vào `store.test.ts` bản lưu cũ.
7. **`scripts/scripture/companion.mjs`**: kịch bản Chrome cho `src/kit/tools/cdp-run.mjs`, theo mẫu các tệp cạnh nó: gõ thật, chụp nền sáng và đêm ở 1440×900, 1280×720, 1920×1080, đo thời gian khung khi gõ 80 và 130 WPM có và không có nhân vật, kiểm chữ không bị che và không nhảy. Nhớ đặt `prefers-reduced-motion: no-preference` bằng `Emulation.setEmulatedMedia`.
8. **`CAN_MAY_CHINH.md`**: thêm một mục: hai tệp ảnh cần đẩy lên kho media, đường dẫn, và việc thiếu thì nhân vật tự ẩn.

Giữ nét thoáng của màn gõ: chủ dự án từng chê "sao nhìn rối vậy". Không thêm khung, nền, bóng, chữ quanh nhân vật. Ghi chú mã bằng tiếng Anh, ngắn.

## Nộp
`BAO_CAO_GHEP.md` (tiếng Việt, dưới 300 từ): đã làm gì, tệp nào, điều gì chưa kiểm được.
