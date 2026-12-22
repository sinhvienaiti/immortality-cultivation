# Phiếu 585 — Tiền tố từ thẻ và khớp mọi ứng viên

Ngày 25/11/2026. Đã lọc xung đột tiền tố trọn với `pass` và `renew` trước khi đếm pool, giữ luật ba tiền tố hai chữ khác nhau. Ô gõ giữ mọi ứng viên còn khớp, chờ khi đích bằng bộ đệm vẫn có đích dài hơn. Thêm 18 ca: fuzz 10.000 lượt, DOM highlight, các nhánh nối tiếp, bộ chốt trận/phù và phiên ghép cặp kit. Không commit, không media.

## Tệp đã ghi

Các đường dẫn dưới đây tính từ `games/immortality-cultivation/`:

- `src/sim/cards.ts`: `wordPool` loại cả hai chiều tiền tố trọn với hai lệnh, luôn tính `renew`. Lọc dùng chung cho chia đầu và `applyCard` renew; không thêm lượt RNG.
- `src/ui/run-cards.ts`: `letter()` chỉ xác nhận khi không còn đích dài hơn khớp bộ đệm. Giữ nguyên nhánh nhận phím theo bất kỳ ứng viên và biểu thức highlight mọi thẻ còn khớp.
- `tests/sim/cards-draw.test.ts`: ba ca về pool, dự phòng và fuzz 10.000 lượt.
- `tests/ui/run-cards.test.ts`: 12 ca về chia nhánh, lỗi giữ bộ đệm, phòng thủ và DOM highlight.
- `tests/typing/words-sim.test.ts`: ba ca kiểm phiên kit và từ trận/phù; mock kỹ năng giữ phần khởi tạo thật để dựng world tích hợp.
- `docs/codex-queue/585-report.md`: báo cáo này, đặt trong game theo danh sách quyền của phiếu.

## Các chỗ gõ nhiều đích đã kiểm

| Chỗ | Kết quả và bằng chứng |
| --- | --- |
| Thẻ — `RunCardsInput.letter` | Sửa phần xác nhận sớm. Offer dựng tay `new/need/nerve`: `ne` chưa chọn; `w`, `ed`, `rve` đều chọn đúng. `x` sau `ne` tăng một mistake và giữ `ne`. |
| Highlight thẻ | Đã đúng, không sửa. Test chạy presenter với DOM giả: cả ba `data-highlight=true` sau `ne` và sau phím sai; bộ đệm vẫn `ne`, chưa gửi lệnh. Đây là bằng chứng hành vi DOM, không phải nghiệm thu thị giác. |
| Lệnh/thẻ | Offer dựng tay `pass/path`: `pa` giữ cả hai; `ss` chọn pass, `th` chọn path. `renew/red`: `re` giữ cả hai; `new` chọn renew, `d` chọn red. Không có mistake. |
| Offer sai bất biến | `guard/guardian`: gõ `guard` chưa chọn, `ian` chọn guardian. `pass/passage` cũng chưa chọn sớm, kể cả khi renew bị khóa. |
| Trận/ô — `src/sim/words.ts` | Đã đúng trong trạng thái hợp lệ: cả `open` và `claim` chỉ nhận tier 1, nên hai từ cùng chữ đầu không cùng sống. Test mới chạy 20 seed/chế độ với deck có `new/need/nerve/north`, gõ hết từng từ sống không có wrong/stray. Các ca HC1/HC8 và giữ từ đang gõ hiện có đều đạt. Không sửa tệp nguồn đang bẩn của làn khác. |
| Thần Thông Phù — `src/sim/talismans.ts`, `dealTalismanWord` trong `words.ts` | Đã đúng: pickup gắn ô, gọi bộ chia/phiên chung; trigger cũng chỉ tier 1. Test mới nhặt ba phù, kiểm chữ đầu riêng và gõ hoàn tất mọi ô sống. 27 ca `talisman-pouch` hiện có cũng đạt. Không sửa nguồn. |
| `src/kit/typing/session.ts`, `letters.ts`, `router.ts` | Không thấy lỗi ở trạng thái kit cho phép. Test mới dựng cặp hợp lệ `new/north`: `n` mở nhóm, chưa khóa từ; chữ thứ hai chọn đúng cả hai nhánh. `claim` từ chối `need/nerve` khi `new` đang sống vì cùng chữ thứ hai. Kit không hỗ trợ hai từ cùng `ne` cùng sống; bộ chia game đã chặn trường hợp này. Không sửa kit, không cần đề xuất test đỏ. |
| `src/app/input-router.ts` | Chỉ chuyển phím. Test tích hợp thẻ hiện có đạt: ưu tiên thẻ, không lọt phím/lệnh trận, giữ thống kê. Không sửa. |
| Vấn Tâm — `src/app/trial-build.ts`, `src/app/trial-score.ts`, dữ liệu `trial-set.ts` | Có nhiều lựa chọn trong một câu, nhưng builder chọn distractor khác chữ đầu với mọi đáp án; scorer nhận lựa chọn sau ít nhất hai chữ theo luật riêng của trial. Test hiện có `uses distinct initials...` chạy nhiều seed và `commits choices only after at least two matching letters...` đều đạt. Các trial gõ đầy đủ còn lại chỉ có một đích tại một thời điểm. Không sửa dữ liệu/scorer/realm. |

## Fuzz, HC1/HC8 và dự phòng

- 10.000 offer trên 556 seed, đủ 18 tổ hợp đợt 1–6 × số renew 0–2. Không cặp nào trong ba thẻ + hai lệnh là tiền tố trọn của nhau; ba tiền tố hai chữ luôn khác nhau, kể cả lúc không còn renew.
- Mọi từ lấy từ deck và lịch sử đã thấy của đúng ghế; từ chưa thấy, chưa gặp và chỉ ghế khác thấy không lọt vào offer. Bộ đếm gặp từ, hạn mức từ mới và lịch sử seen không đổi khi chia/renew. Luồng RNG kit không đổi.
- Hai world cùng seed và chuỗi lệnh có JSON offer, sự kiện và trạng thái cards giống từng byte; các test replay thật `runLog` hiện có đều đạt.
- Cho phép chung phần đầu một phần với lệnh: `pathway/pass`, `redwood/renew` được chia ở lượt đầu và cả hai renew. `path/red` ngắn hơn sàn 5 chữ nên chỉ kiểm bằng offer dựng tay.
- Pool chỉ còn `river/stone` sau lọc dùng đúng dự phòng cũ: không mở offer, không bịa từ, không đổi pick/RNG/học, không phát sự kiện mới. Đây là một ca cố ý thiếu pool; 10.000 lượt fuzz không thiếu pool.

## Hash và golden

Không đổi kỳ vọng hoặc ghi lại golden/replay. Số mốc ghim bị đổi trong các kiểm tra đã chạy: **0**.

- Heart tick 0 world/local: `643efb57 / 41985141`; tick 300: `168f1f6e / f6e272f8`.
- Bất biến tick 600, cả mặc định và `skillMode=slots`: Heart `8ec23f68 / 725f950c`; survival-ô `2336843c / 51e2051b`.
- `survival-golden.test.ts`: ba cấu hình × sáu checkpoint đến tick 3600, **18/18** trùng fixture hiện có.
- `survival-talisman-bot.test.ts`: suite đối chiếu lại 10 trận balanced seed 1–2 với mốc 578, **437/437 checkpoint** trùng, cùng seed/outcome/endTick/damage. Chữ ký header của ma trận 200 trận giữ `ab88923905d1b268db6cf5f119397960953439eb05204f665c0e090d3950a7ea`; không tuyên bố đã chạy lại cả 200 trận.
- Deck có từ bị cấm mới có thể đổi offer và băm cards kể từ lượt chia; các deck/mốc ghim được suite kiểm ở trên không cần đổi.

## Kiểm tra

Chạy trong game qua bộ khóa CPU `.local/bin/heavy.sh` của repo; `VITEST_MAX_THREADS=4`, `VITEST_MAX_FORKS=4`.

| Lệnh | Kết quả |
| --- | --- |
| Test nền trước sửa, bảy tệp liên quan | Đạt 114/114. |
| `pnpm test --maxWorkers=4` | Đạt **1.983/1.983**, **166/166 tệp**; 31,37 giây. |
| `pnpm build` | Đạt TypeScript và Vite; 239 module, Vite 1,45 giây. Còn cảnh báo GLTFLoader import động/tĩnh ngoài phạm vi. |
| `pnpm check` | Đạt, exit 0: kit **73/73**, toàn bộ **1.983 test**, TypeScript và Vite build. Lượt đầu bắt kiểu `gloss` giả trả undefined; đã sửa thành null trước lượt kiểm cuối. |
| `git diff --check` | Đạt. |

Không mở trình duyệt/quay video: phiếu không media; bằng chứng tương tác là test presenter DOM và router tích hợp. Nghiệm thu cảm giác gõ/IME thật thuộc lượt QA tiếp của coordinator.

## Git diff --stat

`git diff --stat -- src/sim/cards.ts src/ui/run-cards.ts tests/sim/cards-draw.test.ts tests/ui/run-cards.test.ts tests/typing/words-sim.test.ts`:

```text
 tests/typing/words-sim.test.ts | 57 +++++++++++++++++++++++++++++++++++++++++-
 1 file changed, 56 insertions(+), 1 deletion(-)
```

Bốn tệp cards/run-cards nguồn và test đã tồn tại nhưng chưa được Git theo dõi khi nhận phiếu, nên `git diff` không liệt kê chúng; không chạy `git add`. Tệp báo cáo mới cũng chưa theo dõi. Tổng `git diff --stat` của game lúc kiểm: 56 tệp, 3.399 thêm / 686 xóa, gồm công việc có sẵn của các làn khác; phiếu này chỉ sửa năm tệp mã/test đã liệt kê. Không revert các thay đổi đó.

## Cần xem

Không có lỗi nguồn ngoài kit cần sửa thêm, không có quyết định thiết kế mới. Coordinator có thể kiểm thao tác gõ trên host thật; chú ý bộ dự phòng cố ý bỏ lượt thẻ khi deck sau lọc không đủ ba tiền tố.
