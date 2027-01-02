# Làn code · Setting còn thiếu, phần 1: chữ và số trên trang

`gpt-6.3-astra` high. Làm trong **bản sao** của mã (thư mục đang mở), điều phối sẽ ghép về. Đọc trước: mục "Đối chiếu từng lựa chọn với Monkeytype" cuối `docs/scripture/SETTING.md`.

## Luật
- Tối đa 35 lần gọi công cụ, gộp đọc và sửa, mỗi lần in dưới 80 dòng. Không đọc lại tệp vừa sửa.
- Không gọi WSL, không chạy test hay tsc, không commit. Điều phối chạy sau.
- TypeScript strict, không thêm thư viện, không chép mã của `games/monkeytype` (GPL). Chú thích ngắn bằng tiếng Anh. Chữ trong game bằng tiếng Anh. Không emoji, không vẽ hình bằng mã.
- Viết theo đúng lối của mã quanh đó: `choice(...)`, `toggles(...)`, hằng trong `store.ts`, `data-*` trên `app`, CSS trong `style.css`.

## Chỉ được sửa
`src/scripture/store.ts`, `src/scripture/ui/{settings,notes,units,line,meter,page}.ts`, `src/scripture/ui/style.css`, `tests/scripture/{store,page,themes}.test.ts`, `docs/scripture/SETTING.md`. Trong `meter.ts`, `page.ts`, `store.ts` chỉ thêm đúng phần cần, không sắp xếp lại: người khác đang thêm điểm số vào ba tệp đó.

## Việc
Bản lưu cũ phải đọc được; giá trị lạ về mặc định. Mặc định của trang không đổi.

1. **Stands out** (`highlight`): thêm `letter` (chỉ chữ cái sắp gõ nổi lên), `two` và `three` (từ này và hai, ba từ kế). Giữ `off`, `word`, `next`. Từ kế nằm đầu hàng dưới cũng phải sáng. Từ quái, bẫy, vàng giữ màu riêng.
2. **Written words** (`done`): thêm `dots`: từ đã gõ đúng thành một hàng chấm nhỏ, không đổi bề rộng, chữ không nhảy chỗ. Từ sai vẫn đọc được.
3. **Wrong letters** (`typos`): thêm `both`: chữ gõ sai hiện thay chỗ, chữ đúng của trang hiện nhỏ ở dưới.
4. **Speed in** (`unit`): thêm `wps`, `cps`, `wph`. Số mỗi giây luôn có ít nhất một chữ số thập phân, `wph` là số tròn. Bản lưu, luật và sàn tốc độ vẫn tính bằng WPM.
5. **Numbers on the page**: thêm công tắc "Word speed" (tốc độ từ vừa gõ xong, mặc định tắt, không hiện ở từ đầu) và lựa chọn "Number size": `small` (như nay), `large` (cho các số tốc độ, độ chính xác, tốc độ từ).
6. **Left to go** (`leftStyle`): thêm `flash`: số chỉ hiện khoảng 1,5 giây, ở mỗi 15 giây của trang tính giờ hoặc mỗi 10 từ của trang tính từ, và trong 5 giây hay 5 từ cuối thì ở yên. Chỗ của nó giữ nguyên để hàng chữ không nhảy.

Mỗi dòng mới trong Settings có một câu giải thích dưới 75 ký tự trong `notes.ts`, chữ trên nút ngắn. Năm hay sáu nút phải xuống dòng gọn, không tràn ở màn 390 px.

Kiểm tra: mỗi mục một bài trong tệp test đã có, gồm giá trị mặc định, giá trị lạ và `data-*` hoặc con số hiện ra.

Cập nhật bảng trong `SETTING.md`: mục nào đủ thì bỏ khỏi bảng "thiếu lựa chọn".

## Báo cáo
Dưới 150 từ tiếng Việt: từng mục đã làm, chỗ chưa chắc, chỗ cần xem bằng mắt.
