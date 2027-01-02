# Việc cần máy chính làm cho Scripture Ascent

Ghi ngày 01/01/2027, cập nhật sau chặng 5. Nhánh `feat/scripture-ascent` không sửa tệp nào ngoài phạm vi; các mục dưới đây nằm ở tệp bị cấm.

## 1. Để chế độ vào được bản phát hành
- `tools/vite-release.ts`: thêm `scripture: join(root, "scripture.html")` vào `rollupOptions.input` nếu muốn giữ trang riêng. Bản `pnpm build` hiện **không** có `scripture.html`; `pnpm dev` thì mở được ngay.

## 2. Nối vào game (ba chỗ của mục 2)
- Thẻ ở màn chọn chế độ → `mountScripture(root, host)` từ `src/scripture/contract.ts`. Gọi `dispose()` khi rời đi. Chế độ nghe phím trên `window` lúc đang mở, nên phải tắt bộ nhận phím của game trong lúc đó.
- Bộ chuyển thưởng: `host.onResult(result)`. Dùng `result.id` để không phát hai lần. `ink` đã nhân chốt độ chính xác, số trang liền nhau và bài lặp trong ngày; không nhân lại.
- Mục Settings: `host.openSettings()` và `host.exit()` đã có nút trong bảng chọn (Esc).

## 3. Phông chữ
`scripture.html` tự nạp Be Vietnam Pro và Cormorant Garamond. Khi gắn vào game thì dùng phông game đã nạp; cần có đủ nét 400, 500, 600 của Be Vietnam Pro. Kiểu Typewriter dùng phông có sẵn trong máy (Cascadia Mono, Consolas, Menlo). Muốn giống Monkeytype hơn thì thêm một phông đơn cách có tiếng Việt qua `@fontsource`; nhánh này không được thêm thư viện.

## 4. Tranh (đang để nền màu phẳng)
| Chỗ | Cần |
|---|---|
| Nền cả màn | một bức trời, giấy sáng; giữa màn phải yên để đọc chữ |
| Bình Linh Mặc (góc trên) | bình mực có mực dâng; hiện là một thanh màu |
| Bốn rương (Wooden, Jade, Silver, Golden) | hiện chỉ có tên |
| Tám Trang Kinh | hiện chỉ có tên |

## 5. Âm thanh
**Tiếng phím** đã nối vào Typing Feel qua kit, nhưng chỉ kêu khi bản chạy có `VITE_TYPING_FEEL_ORIGIN` (ví dụ `https://feel.typing-game.local`) và máy chủ đó có đủ tệp OGG. Cần đặt biến này trong lệnh `dev:tutien:app` và `build:tutien` của `package.json` ở repo cha. Không có thì trang im lặng và mục Key sound không hiện. Ở máy Dell chỉ có danh mục, chưa có OGG, nên mới thử bằng âm giả; **chưa ai nghe bộ âm thật trong chế độ này**.

**Tiếng thưởng** chưa có; repo cấm tổng hợp tiếng. Cần tệp thu thật cho: từ xong (cao dần theo bậc chuỗi 0–5), từ vàng, mở Surge, mở rương, và các lớp nhạc theo bậc chuỗi. Chỗ nghe: sự kiện `word`, `chain`, `golden`, `surge`, `end` của `src/scripture/sim/engine.ts`.

## 6. Hướng dẫn chạy trên Windows + WSL
Vitest của repo dùng Unix socket đặt trong thư mục repo, nên không chạy được trên `/mnt/d` (`Operation not supported`). Phải chạy từ bản sao nằm trong ổ của WSL. Sửa tận gốc: đặt socket vào thư mục tạm của hệ thống trong `scripts/checks/watch.ts`.

## 7. Chỗ tài liệu để ngỏ, đã tự chọn
- **Bậc rương** so Linh Mặc với mức quen của chính người chơi (`CHEST.ratio`), nếu không người 30 WPM không thể đạt 60 % của người 90 WPM. Dưới 20 từ thì tối đa bậc 1, để lượt 10 từ không thành chỗ cày rương.
- **Trong rương** là kiểu mực, con trỏ, ánh sáng, danh hiệu và mảnh cuộn (+từ tới Trang Kinh), theo đề xuất ở mục 11.2. Chưa có tiền hay đồ dùng trong trận.
- **Dấu cách** tính là một phím: đúng khi từ đã đủ chữ, sai khi bấm sớm.
- **Mục tiêu gần nhất** là Trang Kinh khi còn từ 60 từ trở xuống, còn lại là bậc chuỗi kế tiếp.
- Từ trọn đời chỉ tính lượt có Linh Mặc; bài lặp trong ngày tính theo cùng hệ số.
- **Trang Review:** từ sai tới hạn ngay; gõ sạch đúng hạn thì chờ 1, 3, 7, 16 ngày rồi ra khỏi danh sách. Mỗi từ xuất hiện hai lần, trang tối thiểu 20 từ. Thưởng +25 % khi cả trang là từ ôn, ít từ ôn thì giảm theo tỉ lệ.
- **Sự kiện học:** mỗi từ có trong từ điển gửi một lần mỗi trang, tính lần gõ đầu; `hintUsed` là đúng khi nghĩa đang hiện. Dạng biến đổi ("helped") có hiện nghĩa của từ gốc nhưng không gửi. Chơi ngoài trang chủ thì chờ trong hàng đợi riêng `immortality-cultivation:scripture:learning-queue:v1`.

## 8. Everyday cần chép bài vào kho chung
Chạy trong repo cha: `node scripts/scripture/everyday.mjs games/monkeytype/adobe_commerce_lessons_1_180_package/02_Typing_Files shared/typing-texts/everyday`. Không có thì nút Everyday không hiện.

## 9. Từ điển thiếu từ thường gặp
Trong 300 bài, khoảng 46 % lượt từ không có đúng dạng trong `shared/vocabulary`. Nhiều nhất là từ chức năng (the, a, and, to, was, could, because, every) và dạng biến đổi (became, children, students). Dạng có quy tắc đã được suy về từ gốc; số còn lại để trống dòng nghĩa. Muốn hiện đủ thì bổ sung vào `shared/vocabulary`.

## 10. Chặng 5: tự chọn, và chưa kiểm được
- Zen chỉ đổ mực, không có rương. Trang hỏng (Expert, Master) giữ mực nhưng không vào lịch sử. Trang đặc biệt tới sau mỗi ba trang, tắt được.
- Hiệu ứng chữ mặc định là Minimal: các kiểu khác che chữ khi gõ nhanh (chủ dự án chê rối ngày 01/01/2027).
- Màu chữ ba mức: đã gõ, từ đang gõ (rõ nhất), từ sau. Nên ghi vào `docs/games/OWNER_TASTE.md`: khen Monkeytype thoáng, chê vòng hiệu ứng chồng lên chữ.
- **Gõ tiếng Việt thật** chưa thử: xem `TIENG_VIET.md`. Máy này không có giọng đọc tiếng Việt.
- **Khựng lúc đầu:** lần gõ đầu của một Chrome vừa mở có vài khung dài 50–300 ms, kể cả khi tắt hiệu ứng, chuyển động hay nền. Trang mở lại trong cùng Chrome thì không thấy nữa. Nguyên nhân (đo 02/01/2027): Chrome tự dựng shader để vẽ chữ của trang, không phải mã của game.
- Nhân vật ra đòn theo phím: `NHAN_VAT_COMBO.md`.

## 11. Đưa kiếm khách lên kho media
Đẩy cùng lúc hai tệp từ `games/immortality-cultivation/public/`, giữ nguyên đường dẫn dưới đây trong bản phát hành.

- `assets/scripture/swordsman/atlas.json` chứa vị trí các mảnh và khớp.
- `assets/scripture/swordsman/atlas.png` chứa tranh đã tách mảnh.

Thiếu hoặc hỏng một trong hai tệp, kiếm khách tự ẩn. Người chơi vẫn gõ bình thường.

## Tranh rừng trên web (01/01/2027)
Rừng và khung người đang là PNG, tổng khoảng 21 MB trong `public/assets/scripture/swordsman/`. Trước khi đưa lên web cần nén sang WebP và để chung kho tranh; `public/assets` không nằm trong git nên máy Mac phải chép hoặc gói lại.

## Font khi ghép vào trang chính (02/01/2027)
`scripture.html` nạp thêm Be Vietnam Pro 700 và Noto Sans 400, 500, 700. Trang chính mở chế độ này cũng phải nạp các tệp đó, không thì font Plain và nét Bold rơi về font của máy.

## Tấm biểu tượng (02/01/2027)
`public/assets/scripture/icons.png` (640×640, 25 ô) không nằm trong git: cần đưa lên kho tranh cùng các tệp của kiếm khách. Vẽ bằng Gemini theo tranh của mình, cắt bằng `scripts/scripture/icons/make.mjs`. Thiếu tệp thì chỉ mất biểu tượng, chữ trên nút vẫn đủ.
