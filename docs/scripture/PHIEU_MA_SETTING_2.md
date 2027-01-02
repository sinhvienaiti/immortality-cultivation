# Làn code · Setting còn thiếu, phần 2: luật gõ và hàng chữ

`gpt-6.3-astra` high. Làm trong **bản sao** của mã (thư mục đang mở), điều phối sẽ ghép về. Đọc trước: mục "Đối chiếu từng lựa chọn với Monkeytype" cuối `docs/scripture/SETTING.md`.

## Luật
- Tối đa 35 lần gọi công cụ, gộp đọc và sửa, mỗi lần in dưới 80 dòng. Không đọc lại tệp vừa sửa.
- Không gọi WSL, không chạy test hay tsc, không commit. Điều phối chạy sau.
- TypeScript strict, không thêm thư viện, không chép mã của `games/monkeytype` (GPL). Chú thích ngắn bằng tiếng Anh. Chữ trong game bằng tiếng Anh. Không emoji, không vẽ hình bằng mã.
- Viết theo đúng lối của mã quanh đó: `choice(...)`, `toggles(...)`, hằng trong `store.ts`, `data-*` trên `app`, CSS trong `style.css`.

## Chỉ được sửa
`src/scripture/store.ts`, `src/scripture/rules.ts`, `src/scripture/sim/engine.ts`, `src/scripture/ui/{settings,notes,line,page}.ts`, `src/scripture/ui/style.css`, `tests/scripture/{store,page,themes,modes}.test.ts`, `docs/scripture/SETTING.md`. Chỉ thêm đúng phần cần, không sắp xếp lại mã cũ.

## Việc
Bản lưu cũ phải đọc được, giá trị lạ về mặc định, mặc định của trang không đổi. Engine thuần và chạy lại được: không đọc đồng hồ, không đọc DOM.

1. **End on the last word** (`quickEnd`, mặc định tắt): ở trang có số từ, gõ đủ số chữ của từ cuối là xong trang, cả khi từ đó sai. Hiện nay trang chỉ tự xong khi từ cuối đúng, hoặc khi bấm cách. Không áp cho trang đang "Stop at a mistake", trang luyện đặc biệt, trang tiếng Việt (dấu tới sau chữ), Zen và trang tính giờ.
2. **Lowest word speed** (`minBurst`, 0 là tắt, nhập số WPM như Lowest speed): gõ xong một từ chậm hơn mức này thì trang dừng. Tính từ lúc xong từ trước đến lúc xong từ này; bỏ qua từ đầu tiên và từ vừa qua một lần nghỉ. Dùng đường `fail` và dòng lý do như `minWpm`, thêm lý do riêng.
3. **Clear a wrong word** (`wipe`, mặc định tắt): gõ sai một phím thì cả từ đang gõ bị xóa để gõ lại. Lỗi vẫn tính. Không áp cho trang tiếng Việt, Zen, trang luyện đặc biệt.
4. **Opposite Shift** (`oppositeShift`, mặc định tắt): chữ hoa hay ký hiệu gõ bằng Shift cùng bên tay với phím thì bị từ chối như phím sai. Xét ở `page.ts` bằng `event.code` và Shift trái hay phải đang giữ. Phím giữa bàn phím (`KeyB`, `KeyY`, `Digit6`, phím cách) nhận cả hai. Không áp khi bộ gõ đang ghép chữ hay trang tiếng Việt.
5. **Rows** (`rows`): thêm `all`: hiện cả trang, không cuộn. Trang tính giờ rất dài thì vẫn dùng ba hàng. Nhân vật và các dòng dưới không bị chữ đè lên: trang dài thì để cuộn cả trang.
6. **Row change** (`lift`): `smooth` (như nay), `jump` (hàng chữ nhảy ngay, không lướt).
7. **Away reminder** (`away`, mặc định bật): tắt thì không hiện dòng nhắc và không làm mờ hàng chữ khi rời trang; đồng hồ vẫn dừng như cũ.

Mỗi dòng mới có một câu dưới 75 ký tự trong `notes.ts`. Mục 1 đến 4 ở thẻ Rules, 5 và 6 ở Text, 7 ở Screen.

Kiểm tra: mỗi mục một bài, gồm cả trường hợp không được áp.

Cập nhật danh sách "Chưa có, hợp với game" trong `SETTING.md`: bỏ mục đã làm.

## Báo cáo
Dưới 150 từ tiếng Việt: từng mục đã làm, chỗ chưa chắc, chỗ cần xem bằng mắt.
