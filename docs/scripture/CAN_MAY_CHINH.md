# Việc cần máy chính làm cho Scripture Ascent

Ghi ngày 01/01/2027, sau chặng 3. Nhánh `feat/scripture-ascent` không sửa tệp nào ngoài phạm vi; các mục dưới đây nằm ở tệp bị cấm.

## 1. Để chế độ vào được bản phát hành
- `tools/vite-release.ts`: thêm `scripture: join(root, "scripture.html")` vào `rollupOptions.input` nếu muốn giữ trang riêng. Bản `pnpm build` hiện **không** có `scripture.html`; `pnpm dev` thì mở được ngay.

## 2. Nối vào game (ba chỗ của mục 2)
- Thẻ ở màn chọn chế độ → `mountScripture(root, host)` từ `src/scripture/contract.ts`. Gọi `dispose()` khi rời đi. Chế độ nghe phím trên `window` lúc đang mở, nên phải tắt bộ nhận phím của game trong lúc đó.
- Bộ chuyển thưởng: `host.onResult(result)`. Dùng `result.id` để không phát hai lần. `ink` đã nhân chốt độ chính xác, số trang liền nhau và bài lặp trong ngày; không nhân lại.
- Mục Settings: `host.openSettings()` và `host.exit()` đã có nút trong bảng chọn (Esc).

## 3. Phông chữ
Chế độ gọi `Be Vietnam Pro` (chữ gõ) và `Cormorant Garamond` (tên màn) nhưng không tự nạp, vì mục 2 chỉ cho import `src/kit` và `gameStorage`. Trong game thì dùng phông game đã nạp; ở `scripture.html` mở riêng thì rơi về Segoe UI và Georgia. Nếu muốn trang riêng giống game: cho phép `@fontsource/*` trong `tests/scripture/boundary.test.ts`.

## 4. Tranh (đang để nền màu phẳng)
| Chỗ | Cần |
|---|---|
| Nền cả màn | một bức trời, giấy sáng; giữa màn phải yên để đọc chữ |
| Bình Linh Mặc (góc trên) | bình mực có mực dâng; hiện là một thanh màu |
| Bốn rương (Wooden, Jade, Silver, Golden) | hiện chỉ có tên |
| Tám Trang Kinh | hiện chỉ có tên |

## 5. Âm thanh (chưa có tiếng nào)
Repo cấm tổng hợp tiếng, và tiếng phím thuộc chặng 4. Cần tệp thu thật cho: từ xong (cao dần theo bậc chuỗi 0–5), từ vàng, mở Surge, mở rương, và các lớp nhạc theo bậc chuỗi. Chỗ nghe: sự kiện `word`, `chain`, `golden`, `surge`, `end` của `src/scripture/sim/engine.ts`.

## 6. Hướng dẫn chạy trên Windows + WSL
Vitest của repo dùng Unix socket đặt trong thư mục repo, nên không chạy được trên `/mnt/d` (`Operation not supported`). Phải chạy từ bản sao nằm trong ổ của WSL. Sửa tận gốc: đặt socket vào thư mục tạm của hệ thống trong `scripts/checks/watch.ts`.

## 7. Chỗ tài liệu để ngỏ, đã tự chọn
- **Bậc rương** so Linh Mặc với mức quen của chính người chơi (`CHEST.ratio`), nếu không người 30 WPM không thể đạt 60 % của người 90 WPM. Dưới 20 từ thì tối đa bậc 1, để lượt 10 từ không thành chỗ cày rương.
- **Trong rương** là kiểu mực, con trỏ, ánh sáng, danh hiệu và mảnh cuộn (+từ tới Trang Kinh), theo đề xuất ở mục 11.2. Chưa có tiền hay đồ dùng trong trận.
- **Dấu cách** tính là một phím: đúng khi từ đã đủ chữ, sai khi bấm sớm.
- **Mục tiêu gần nhất** là Trang Kinh khi còn từ 60 từ trở xuống, còn lại là bậc chuỗi kế tiếp.
- Từ trọn đời chỉ tính lượt có Linh Mặc; bài lặp trong ngày tính theo cùng hệ số.
