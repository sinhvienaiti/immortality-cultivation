# Làn code · Setting còn thiếu, phần 3: kết quả, theme, bài đọc

`gpt-6.3-astra` high. Làm trong **bản sao** của mã (thư mục đang mở), điều phối sẽ ghép về. Đọc trước: mục "Đối chiếu từng lựa chọn với Monkeytype" cuối `docs/scripture/SETTING.md`.

## Luật
- Tối đa 35 lần gọi công cụ, gộp đọc và sửa, mỗi lần in dưới 80 dòng. Không đọc lại tệp vừa sửa.
- Không gọi WSL, không chạy test hay tsc, không commit. Điều phối chạy sau.
- TypeScript strict, không thêm thư viện, không chép mã của `games/monkeytype` (GPL). Chú thích ngắn bằng tiếng Anh. Chữ trong game bằng tiếng Anh. Không emoji, không vẽ hình bằng mã.
- Viết theo đúng lối của mã quanh đó: `choice(...)`, `toggles(...)`, hằng trong `store.ts`, `data-*` trên `app`, CSS trong `style.css`.

## Chỉ được sửa
`src/scripture/store.ts`, `src/scripture/ui/{settings,notes,page,results,chart,meter,picker,themes}.ts`, `src/scripture/ui/style.css`, `tests/scripture/{store,page,themes,score}.test.ts`, `docs/scripture/SETTING.md`. Được tạo `src/scripture/ui/words.ts` và `tests/scripture/words.test.ts`.

Điều phối đang sửa cùng lúc, **không đụng**: `ui/keyboard.ts`, `ui/line.ts`, `ui/sound.ts`, `sim/engine.ts`, và mọi setting về Keyboard, Tape, Pace caret, Mistake sound, Time warning. Chỉ thêm đúng phần cần, không sắp xếp lại mã cũ, để ghép không vướng.

## Việc
Bản lưu cũ phải đọc được, giá trị lạ về mặc định, mặc định của trang không đổi.

1. **Danh sách từ ở kết quả**: trang kết quả có một dòng "Your words" mở ra được (`details`), mặc định đóng, nằm gần cuối, không đẩy các nút hành động xuống. Mở ra thì thấy mọi từ đã gõ theo thứ tự; màu chữ theo tốc độ từng từ so với chính trang đó (năm bậc, một sắc, từ nhạt tới đậm, có chú giải bằng chữ), từ sai có gạch dưới và chữ đã gõ. Rê chuột hoặc focus thì thấy tốc độ, theo đơn vị đang chọn. Engine đã có thời điểm từng chữ (`word.times`): chỉ đọc, không sửa engine. Dựng nội dung lúc mở, không dựng trước.
2. **Average** (`average`: `off`, `speed`, `accuracy`, `both`, mặc định `off`): trước và trong lúc gõ hiện trung bình 10 trang gần nhất cùng loại (cùng mode, cỡ, bài), nhỏ, cùng hàng số trên trang. Chưa có trang nào thì không hiện. Không được làm hàng chữ xê dịch.
3. **Graph from zero** (`zero`, mặc định bật, như nay): tắt thì trục tốc độ bắt đầu gần số nhỏ nhất, làm tròn đẹp. Nhãn trục phải đúng.
4. **Favourite themes** (`favourites`: danh sách id theme): trong bảng chọn theme nhanh (`picker.ts`) và thẻ Theme có nút đánh dấu yêu thích, theme yêu thích đứng đầu. "Change of theme" thêm lựa chọn Favourites; danh sách rỗng thì theme giữ nguyên. Dùng biểu tượng có sẵn trong `icons.ts`, không có cái hợp thì dùng chữ.
5. **Light and dark pair** (`lightTheme`, `darkTheme`): khi theme là "As this computer", người chơi chọn theme nào cho máy sáng và theme nào cho máy tối. Mặc định là hai theme đang dùng hiện nay.
6. **Chọn đúng bài đọc**: ở thẻ Page, khi mode là Passage hoặc Everyday: danh sách bài có ô tìm, chọn một bài để gõ đúng bài đó, và một nút "Any" để trở lại như nay. Bài đã chọn được nhớ. Bài không còn thì về Any. Danh sách dài phải cuộn trong khung, không kéo dài trang Settings.
7. **Line width**: thêm lựa chọn "My own" với ô số 20 đến 90 chữ mỗi hàng (`widthOwn`). Chữ không được tràn khỏi cửa sổ hẹp.

Mỗi dòng mới có một câu dưới 75 ký tự trong `notes.ts`. Giao diện thoáng: mặc định không thêm gì lên trang gõ.

Kiểm tra: mỗi mục một bài, gồm bản lưu cũ và giá trị lạ.

Cập nhật `SETTING.md`: bảng cho mục mới, bỏ mục đã làm khỏi hai danh sách còn thiếu.

## Báo cáo
Dưới 150 từ tiếng Việt: từng mục đã làm, chỗ chưa chắc, chỗ cần xem bằng mắt.
