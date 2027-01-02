# Phiếu mã: món quà đố

Chạy `gpt-6.3-astra`, `high`. Một phiếu, xong thì dừng. Tối đa 35 lần gọi công cụ. Không dùng WSL, không chạy tsc, vitest hay git: điều phối chạy.

## Luật
TypeScript strict, không thư viện mới, chú thích ngắn bằng tiếng Anh, sửa ít nhất có thể. Chữ người chơi thấy là tiếng Anh; tiếng Việt chỉ ở nghĩa. Engine thuần, chạy lại được: cùng cấu hình và cùng phím thì ra cùng trang.

## Chỉ được sửa
`src/scripture/rules.ts`, `src/scripture/sim/{engine,score}.ts`, `src/scripture/store.ts`, `src/scripture/ui/{page,line,settings,notes}.ts`, `src/scripture/ui/style.css`, `tests/scripture/{engine,page,store,points}.test.ts`, `docs/scripture/SETTING.md`.

## Việc
Trong cuộc đuổi, thỉnh thoảng cô nương ném một **món quà đố**: từ vàng che bớt chữ, người chơi nhớ ra từ nhờ nghĩa tiếng Việt.

1. Cấu hình engine thêm `riddles?: readonly number[]`: các chỗ được phép thành câu đố (trang tính sẵn: từ có nghĩa khớp đúng, `reviewable`, từ 4 tới 10 chữ cái). Vì nghĩa tải sau lúc trang bắt đầu, thêm phương thức `allowRiddles(places)` gọi được một lần khi chưa gõ tới; việc này ghi vào nhật ký đầu vào nếu engine có ghi, để chạy lại khớp.
2. Khi hiện từ vàng trong cuộc đuổi, nếu chỗ đó được phép thì 1 trên 3 lần thành câu đố (dòng ngẫu nhiên riêng, không làm lệch các dòng khác). Chỉ thành câu đố lúc từ còn cách ít nhất 4 từ. Sự kiện `golden` thêm `riddle: boolean`, engine có `riddle: number | null`.
3. Trên hàng chữ: chữ đầu hiện, các chữ sau là ô gạch chân giữ đúng bề rộng (không chữ nào dịch). Gõ đúng chữ nào hiện chữ đó. Sai hai lần ở cùng chữ, hoặc phím → , thì hiện chữ đó. Dùng lại `word.hint` và cách vẽ `sa-gap`, `sa-hint` đang có ở trang đố.
4. Dòng nghĩa hiện nghĩa của câu đố ngay khi con trỏ tới từ đó, với "?" thay từ và không có phiên âm, như trang Recall đang làm.
5. Đúng, không nhờ chữ nào: quà trả gấp đôi mực và `SCORE.riddle` điểm (đặt bằng hai lần `SCORE.gift`). Có nhờ hoặc sai: như từ vàng thường.
6. Bot và trang không có cuộc đuổi, trang tiếng Việt, chép mù, Zen, trang đố: không có câu đố.
7. Setting `riddles` (mặc định bật), ở thẻ chọn cuộc đuổi, tên "Riddle presents", một câu dưới 75 ký tự trong `notes.ts`.

Kiểm tra: chạy lại khớp, xác suất, không dịch chữ, trả thưởng, gợi ý, setting tắt, trang không được phép.

## Báo cáo
Dưới 150 từ tiếng Việt: đã làm gì, chỗ chưa chắc, chỗ cần xem bằng mắt.
