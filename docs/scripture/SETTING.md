# Setting: Monkeytype có gì, mình lấy gì

Ngày 01/01/2027. Đã đọc tên và mô tả của mọi setting gốc (`config/metadata.tsx`), và các setting chủ dự án tự thêm (Typing Feel, gõ tiếng Việt, dịch Anh Việt, đọc to, Everyday, kho bài, ôn từ). Chỉ xem cách hoạt động, không chép code.

## Đã có từ trước chặng này
Mode, thời gian, số từ, lặp nhanh (Tab rồi Enter), cỡ chữ, tiếng phím và âm lượng, kiểu con trỏ (phần thưởng), giảm chuyển động, che khi rời trang, nghĩa và phiên âm.

## Đưa sang ở chặng 5
| Setting | Ở đâu trong game | Nguồn |
|---|---|---|
| Punctuation, Numbers | Page, thanh trên | gốc |
| Stop at a mistake, Expert, Master, Blind | Rules | gốc |
| Zen, My text, Review, Everyday | Page | gốc và của bạn |
| Live speed, live accuracy | Screen | gốc |
| Pace caret (mức quen, mức tốt nhất) | Screen | gốc |
| Một hoặc ba hàng, bàn phím trên màn, con trỏ trượt | Screen | gốc |
| Day, Night, As system | Look | gốc, rút còn hai nền |
| Line font (Clean, Book, Typewriter) | Look | gốc |
| Báo Caps Lock | luôn bật | gốc |
| History | thanh trên | gốc |
| Copy, Recall, Listen, Fill the gaps, Order the words | Page, Practice | của bạn |
| Mistakes count: Every one, Once per letter, Only if left wrong | Rules | của bạn (ignore repeated, forgive corrected) |
| Backspace first | Rules | của bạn (keep first wrong letter) |
| Letter effect, Effect strength | Look | của bạn (Typing Feel); mặc định Minimal |
| Read aloud, tốc độ, âm lượng | Learning | của bạn |
| Nguồn từ: cấp, chủ đề, loại từ, ngữ pháp | Page | của bạn |
| Gõ tiếng Việt | tự bật theo trang | của bạn |

"Once per letter" và "Only if left wrong" chỉ đổi độ chính xác **hiển thị**. Mực thưởng vẫn tính theo mọi lỗi, và màn kết quả nói rõ con số đó.

## Thêm đêm 02/01/2027
Chủ dự án: "tôi thấy nó còn thiếu khá nhiều thứ setting". Bảng giờ có tám mục (Page, Rules, Chase, Learning, Sound, Screen, Look, Backup) và một ô tìm, gõ tên là ra, không phải nhớ mục.

| Setting | Ở đâu | Ghi chú |
|---|---|---|
| Thời gian và số từ tự đặt (5–600 giây, 5–500 từ) | Page, "My own" | hiện thêm một nút ở thanh trên |
| Chữ thường, chữ hoa | Page | |
| Backspace: về từ sai, chỉ trong từ, tắt | Rules | Stop cần Backspace thì vẫn dùng được |
| Space sớm là lỗi và ở lại từ | Rules | strict space |
| Tốc độ thấp nhất, độ chính xác thấp nhất | Rules | xét từ giây thứ 8; trang bị dừng nói rõ vì sao |
| Tab thôi cũng ra trang mới | Rules | mặc định vẫn Tab rồi Enter |
| Gõ lại đúng trang vừa rồi | màn kết quả, "Same page again" | trả mực như lần lặp |
| Ẩn hiện từng con số, gợi ý phím, báo Caps Lock | Screen | |
| Đơn vị từ hoặc ký tự mỗi phút, hai số lẻ | Screen | cả kết quả, lịch sử, biểu đồ |
| Độ rộng dòng, từ kế tiếp nổi lên, chữ đã gõ mờ hoặc biến, ẩn chữ thừa | Screen | |
| Con trỏ: nhảy, nhanh, vừa, chậm; cỡ chữ 175 % | Screen | |
| Thời gian trên màn kết quả | kết quả | |
| Place (màn chạy) | Chase | mặc định đổi màn sau mỗi trang, hoặc giữ một màn mình thích |
| Cảnh vật rõ hay mờ | Chase | chữ dễ đọc hơn khi để mờ |
| Phím sai có tiếng riêng hay không | Sound | |
| Chép thiết lập ra chữ, dán vào, đặt lại | Backup | chỉ thiết lập; mực, đồ, trang cũ giữ nguyên |

## Bỏ, và lý do
| Setting | Lý do |
|---|---|
| Min burst, freedom (mở lại từ đúng), delete on error | từ đã trả thưởng không mở lại; Stop đã giữ người chơi ở chỗ sai |
| Funbox, layout, British English, lazy mode | ngoài mục tiêu |
| Tape (một dòng chạy ngang) | phá bố cục ba hàng và hàng nghĩa dưới từ; chọn One row thì gần giống |
| Flip colours, colourful, nền tự chọn, hàng trăm theme | làm rối; màu mực là phần thưởng |
| Time warning | cần âm thu thật |
| Command line | thay bằng ô tìm trong bảng thiết lập |
| Quảng cáo, tài khoản, lưu kết quả lên mạng | thuộc trang web của họ |
| Kiểu, cỡ, màu, vị trí của ô dịch | nghĩa có hàng riêng, không che chữ |
| Số bài mỗi phiên | "One more page" đã làm việc này |
| Chọn giọng đọc | kit tự chọn giọng |
