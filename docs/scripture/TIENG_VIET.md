# Gõ tiếng Việt: lỗi đã ghi của Monkeytype và luật của mình

Nguồn lỗi: `games/monkeytype/docs/CUSTOM_VIETNAMESE_IME_ACCEPTANCE.md` và `CUSTOM_TYPING_FEEL.md`. Bài kiểm: `tests/scripture/vietnamese.test.ts`, `scripts/scripture/vietnamese.mjs`.

**Luật gốc: chữ cái chấm ngay, dấu chấm khi hết từ.** Lúc đang gõ, game không thể biết bộ gõ còn sửa gì nữa.

| Tình huống gây lỗi | Luật của mình |
|---|---|
| `laf`, `phes`, `rawngf`, `nguowif`, `dduowngf`: chữ trần bị tính sai trước khi có dấu | chữ trần cùng gốc là đúng; chỉ xét dấu khi bấm cách |
| `awf` và `afw` cho cùng `ằ`, thứ tự dấu khác nhau | so kết quả, không so thứ tự phím |
| `uo` thành `ươ`: bộ gõ viết lại nhiều chữ | mỗi chỗ chỉ được tính đúng một lần, viết lại không cộng hay trừ |
| Bộ gõ tự xoá (UniKey) bị hiểu là người xoá | đọc nội dung ô nhập sau khi nó đứng yên, không đọc từng lệnh xoá |
| `hòa` và `hoà` | cả hai đều đúng |
| Gõ nhầm dấu rồi sửa | không tính lỗi nếu sửa trước khi bấm cách |
| Gõ nhầm **chữ cái** rồi sửa | vẫn là một lỗi, không tính hai lần khi dấu đổi |
| Từ cuối bài kết thúc bằng chữ có dấu | bài chỉ hết khi từ đó đủ dấu |
| Bộ gõ không ghép từ nào đó, hoặc đang tắt: phím thô `motoj`, `nhaats` nằm nguyên trong ô (chủ dự án gặp với EVKey, 02/01/2027) | game tự đọc phím Telex và VNI, dấu theo **mọi thứ tự**: `compose()` trong `sim/vietnamese.ts`. Đã thử 12.590 từ, gần 67.000 cách gõ |
| Bộ gõ chèn một ký tự rỗng trước khi viết lại từ | bỏ ký tự đó, không coi là dấu cách |
| `bông` và `boong` cùng phím `boong` | đúng theo chữ của trang |
| Dấu cách tới trước khi bộ gõ chốt chữ | chữ đang chờ vẫn được tính vào từ trước dấu cách |
| Stop at the letter chặn bộ gõ giữa chừng | trang tiếng Việt tự đổi thành dừng ở cuối từ |
| Từ tiếng Anh trong bài Việt bị biến dạng (`process` thành `procé`) | dựng lại phím thật từ các bước bộ gõ đã viết |
| Trang tiếng Anh bị luật tiếng Việt đụng vào | trang tiếng Anh không dùng luật này |

**Chưa kiểm được:** UniKey, EVKey và Telex của Windows thật. Chrome ở đây chỉ **giả lập** hai kiểu (composition, và Backspace rồi viết lại). Cần chủ dự án gõ thử.
