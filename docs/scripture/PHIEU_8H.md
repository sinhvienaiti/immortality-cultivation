# Làn logic · 8h sáng 02/01/2027: soát và sửa lỗi chế độ gõ

`gpt-6.3-astra` high. Thư mục game `games/immortality-cultivation`, nhánh `feat/scripture-ascent`.
Không dựng VFX, không vẽ: chỉ đọc mã, tìm lỗi thật, sửa và viết kiểm tra.

## Luật tiết kiệm hạn mức
- Tối đa 35 lần gọi công cụ. Gộp đọc và sửa. Mỗi lần in dưới 80 dòng. Không đọc lại tệp vừa sửa.
- **Không gọi WSL, không xin quyền ngoài sandbox, không commit.** Node Windows: `D:\_tools\node-v24.11.0-win-x64\node.exe`. Kiểu, Vitest, Chrome do điều phối chạy sau.
- Báo cáo dưới 150 từ: lỗi nào, tệp và dòng, đã sửa ra sao, lỗi nào để lại vì sao.

## Chỉ được sửa
`src/scripture/sim/engine.ts`, `src/scripture/sim/pace.ts`, `src/scripture/store.ts`, `src/scripture/ui/companion.ts`, `src/scripture/ui/page.ts`, `src/scripture/ui/settings.ts`, `src/scripture/ui/units.ts`, `src/scripture/swordsman/index.ts`, `tests/scripture/*.test.ts`.

## Việc
Mã viết đêm 01 và 02/01 chưa được mắt thứ hai soát. Tìm lỗi khiến người chơi thấy sai hoặc mất dữ liệu, theo thứ tự:
1. `engine.ts`: `strict`, `erase`, `minWpm`, `minAccuracy` đi cùng `stop`, `fix`, `difficulty`, vai `flee`, quái, bẫy, bầu hồ lô. Trang `time` có bị trừ giờ xuống dưới 0 không; trang bị dừng có lỡ được tính thắng không; hai lần chạy cùng chuỗi phím có ra cùng kết quả không.
2. `store.ts`: bản lưu cũ hoặc hỏng, `takeOptions` nhận chữ lạ, `playedOnce` qua nửa đêm.
3. `page.ts`: đổi thiết lập giữa trang, "Same page again" sau trang đặc biệt, trang tiếng Việt, trang Review; gõ trong lúc màn bắt kịp đang diễn; bộ gõ tiếng Việt đang ghép chữ thì nhấn Tab hoặc Esc.
4. `companion.ts` và `swordsman/index.ts`: đổi màn lúc đang tải, mất WebGL, rời tab, hai lần đổi màn liền nhau; có rò texture hay vòng lặp vẽ không. Mới thêm đêm nay: `place`, `pages`, `placeNow()`, `companion.at()`, `companion.warm()`; màn chỉ được đổi giữa hai trang, không bao giờ giữa lượt.

Mỗi lỗi sửa kèm một bài kiểm tra hỏng trước khi sửa. Không đổi luật chơi, không đổi chữ trên màn trừ khi sai. Không thấy lỗi ở mục nào thì ghi "không thấy", đừng bịa.

## Kết quả

Codex chạy 08:00–08:12 rồi bị ngắt vì phiên đăng nhập bị thu hồi, nên không có báo cáo; đọc từ phần sửa. Nó sửa: thắng hay thua không còn phụ thuộc nhịp khung hình; sàn tốc độ tính đúng mili giây; giọt cuối của bầu hồ lô; bản lưu hỏng; "Same page again"; bài Everyday không nhảy phần; yêu cầu Review về muộn; Tab và Esc khi đang ghép chữ; rò WebGL.

Điều phối sửa lại hai chỗ của nó: cảnh đầu tiên được hiện cả khi đã gõ; bật kiếm khách giữa trang không làm mất trang. Và tự tìm thêm ba lỗi: Enter trong Settings không mở trang mới; danh sách bài Everyday không hiện; mỗi lần làm lại trang phải nạp lại tranh nền (365 ms, nay dưới 100).

Sau đó chủ dự án dặn không giao Codex nữa; điều phối soát nốt Settings, kết quả, lịch sử, âm thanh. Sửa thêm: bấm Start ngay sau khi sửa một ô số không còn mất cú bấm; Copy my settings chạy cả khi không có HTTPS; Backup báo đã làm xong; tranh giải nén ở luồng phụ (lần mở sau chặn phím khoảng 130 ms thay vì 570).

Độ trễ đo lại khi cảnh đã nạp: 95 % phím hiện trong 9 ms, mỗi khung tốn khoảng 1 ms. Con số 20 ms trước đó là lúc đang nạp tranh. Còn lại: lần mở đầu tiên trên một trình duyệt mới, card hình dịch chương trình vẽ mất khoảng nửa giây.
