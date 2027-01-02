# Phiếu mã: lời thoại biết nhìn người chơi

Chạy `gpt-6.3-astra`, `high`. Một phiếu, xong thì dừng. Tối đa 35 lần gọi công cụ. Không dùng WSL, không chạy tsc, vitest hay git: điều phối chạy.

## Luật
TypeScript strict, không thư viện mới, chú thích ngắn bằng tiếng Anh, sửa ít nhất có thể, theo kiểu mã sẵn có. Chữ người chơi thấy là tiếng Anh; tiếng Việt chỉ ở nghĩa. Không đọc mã của `games/monkeytype`.

## Chỉ được sửa
`src/scripture/sim/talk.ts`, `src/scripture/ui/talk.ts`, `src/scripture/ui/companion.ts`, `tests/scripture/{talk,companion}.test.ts`. CSS thì viết đoạn cần thêm trong báo cáo, không sửa `style.css`. Không đụng `data/banter.ts` và `data/talk.ts`: điều phối đang viết thêm câu vào đó, chỉ dùng đúng hình dạng hiện có.

## Việc
`data/banter.ts` có bốn kho: `ON_WORDS`, `ON_PLACES`, `STORIES`, `SAYINGS`. Cho ba nhân vật nói chúng.

1. `Director` nhận thêm kho này (tham số cuối, không bắt buộc) và `Road` thêm `place`. Vẫn thuần, chạy lại được theo seed.
2. Khoảnh khắc mới, có kèm từ: `slip` (một từ kết thúc mà có chữ sai), `again` (từ từng sai, nay viết sạch), `long` (từ sạch từ 9 chữ cái trở lên), `streak` (15 từ sạch liền, rồi 40, 80). Thay `{word}` bằng từ bỏ dấu câu hai đầu, `{spelled}` bằng chữ hoa nối gạch ("F-R-I-E-N-D"). Từ dài quá 12 chữ thì không dùng câu có `{spelled}`. Mỗi trang nhiều nhất ba lần `slip`, hai lần `long`, không nhắc hai lần cùng một từ. Trang chép mù, trang đố (từ bị giấu) và trang tiếng Việt không nói các câu này: điều phối truyền cờ, bạn nhận qua một thuộc tính công khai `wordTalk: boolean` ở `Companion`.
3. Câu không ai hỏi (chỗ gọi `road`, `far`) chọn có trọng số: câu cũ 45 %, nơi đang chạy 20 %, chuyện dài kỳ 20 %, câu nói hay 15 %. Kho trống thì bỏ qua, chia lại. Chuyện dài kỳ kể đúng thứ tự từng phần, hết chuyện thì sang chuyện khác, giữ chỗ qua `reset()`. Cho đọc và đặt chỗ đang kể bằng `storyAt: readonly [number, number]` để sau lưu lại được.
4. `Said` có thêm `vi?: string`. Bong bóng có `vi` thì hiện thêm một dòng nhỏ dưới câu tiếng Anh, `lang="vi"`, và ở lâu hơn (`lasts` tính cả nghĩa, trần 5,2 s). Cờ `meanings: boolean` ở `Talk` (mặc định bật) tắt được dòng này. Bề rộng bong bóng vẫn vừa khít như `say()` đang làm.
5. Luật cũ giữ nguyên: không ai bắt chuyện khi `busy`, câu gấp chen ngang, khoảng lặng giữa hai câu.
6. `Companion` lấy từ sai và từ sạch từ engine nó đang nhận (`on`, `commit`, `progress`), nhớ từ từng sai qua các trang trong bộ nhớ (tối đa 200).

Kiểm tra: thay chỗ trống, giới hạn mỗi trang, thứ tự chuyện dài kỳ qua `reset()`, trọng số khi kho trống, `vi`, `wordTalk` tắt, chạy lại cùng seed ra cùng câu.

## Báo cáo
Dưới 150 từ tiếng Việt: đã làm gì, đoạn CSS cần thêm, chỗ chưa chắc.
