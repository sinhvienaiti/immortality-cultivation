# Phiếu mã: ba từ trước khi đi

Chạy `gpt-6.3-astra`, `high`. Một phiếu, xong thì dừng. Tối đa 30 lần gọi công cụ. Không dùng WSL, không chạy tsc, vitest hay git: điều phối chạy.

## Luật
TypeScript strict, không thư viện mới, chú thích ngắn bằng tiếng Anh, theo kiểu mã sẵn có. Chữ người chơi thấy là tiếng Anh; tiếng Việt chỉ ở nghĩa. Không biểu tượng vẽ bằng mã, không emoji.

## Chỉ được tạo
`src/scripture/sim/quiz.ts`, `src/scripture/ui/quiz.ts`, `tests/scripture/quiz.test.ts`. Không sửa tệp nào khác: điều phối nối vào trang kết quả. CSS cần thêm thì viết trong báo cáo. Câu nói đã có ở `src/scripture/data/quiz.ts`, chỉ dùng.

## Việc
Trang kết quả hỏi lại ba từ của chính trang vừa gõ. Người chơi nhìn nghĩa tiếng Việt và **gõ** từ tiếng Anh. Đây là nhớ lại chủ động, không phải trắc nghiệm.

1. `sim/quiz.ts`, thuần:
   - `quizOf(words, glosses, slow?)` chọn tối đa 3 từ khác nhau: chỉ từ đã gõ xong, có nghĩa khớp đúng (`span.exact`, một từ), `reviewable`, từ 3 chữ cái. Từ gõ sai trước, rồi từ chậm nhất mỗi chữ (`word.times`), rồi từ dài hơn. Kèm nghĩa, phiên âm và câu chứa từ đó (dùng `sentencesOf`, tối đa 14 từ quanh nó, từ cần đoán thay bằng "___"); trang không có câu thì không kèm.
   - Lớp `Quiz`: `key(c)`, `hint()`, `back()`, trạng thái `{ at, typed, shown, done, results }`. Chữ đầu hiện sẵn, số chữ cái hiện bằng ô trống. Gõ sai thì không đi tiếp; sai hai lần ở cùng chữ thì hiện chữ đó và tính là có giúp. Xong từ thì sang từ kế. `results`: mỗi từ `"alone" | "helped"`. Không phân biệt hoa thường.
2. `ui/quiz.ts`: lớp `QuizCard` với `root: HTMLElement`, nhận `{ quiz, random, hear(word): void, finished(results): void }`, có `key(event): boolean` (true khi đã dùng phím). Một câu hỏi một lúc: nghĩa lớn, câu có chỗ trống nhỏ hơn, hàng chữ cái, dòng nhắc "Type the English word. → shows a letter." Trả lời xong một từ: hiện từ đầy đủ, phiên âm, nút chữ "Hear it", một câu trong `RIGHT` hoặc `HELPED` kèm tên người nói (The swordsman, The bandit, The lady); phím chữ kế tiếp, phím cách hoặc 1,6 giây thì sang từ sau. Cuối cùng: "2 of 3 on your own" và câu trong `ALL` hoặc `DONE`. Không lấy Enter, Tab, Esc, số 1 đến 3, và phím có Ctrl/Alt/Meta: đó là phím của trang kết quả. Hẹn giờ phải dọn được bằng `dispose()`.
3. Khả năng tiếp cận: chữ cái có `aria-live` gọn, nghĩa có `lang="vi"`. Không dùng màu làm dấu hiệu duy nhất.

Kiểm tra: cách chọn từ, từ trùng, từ không có nghĩa, câu có chỗ trống, hai lần sai mới hiện chữ, gợi ý, kết quả, phím không được lấy.

## Báo cáo
Dưới 150 từ tiếng Việt: đã làm gì, cách nối vào `results.ts`/`page.ts`, đoạn CSS cần thêm, chỗ chưa chắc.
