# Công cụ M0a (xa92)

`pnpm ic:balance --jobs=4 [--json=/đường/dẫn/runs.json]` chạy 780 trận: 9 bot chuẩn × 3 preset × 20 seed, cộng Chuẩn cơ động, chiến thuật tốt/kém và tắt điều nhịp. Mỗi hàng có 20 seed 1–20. Đây là **M0a heart**, không phải sân Survival hiện hành. Không thay thế các cổng Survival.

Bot dùng `HumanTypist`, đường lệnh thật và bộ từ dự phòng `TRIAL_DECK_WORDS` với hồ sơ lạnh (từ chưa có bản ghi vẫn là mới; từ nền do `buildDeck` đánh dấu). Không đọc portal, không gửi sự kiện học. Bộ từ nằm trong đầu replay. Mua theo thứ tự công cụ Survival sẵn có; bot chỉ gõ không mua, bot không gõ vẫn mua. Bot đứng yên mặc định, cơ động chỉ là đối chứng. Ô ưu tiên Tẩy → Ấn → 5 → 2 → 4 → Hộ thân khi cần → 1. Chiến thuật vừa trì hoãn chọn ô 1–2 giây; kém chọn ngẫu nhiên theo seed. Phím sai bị router từ chối; Backspace giữ độ trễ trong lịch bàn tay, không xóa chữ đúng đã nhập. Nghỉ Enter chờ 15 giây; trần chạy 60 phút sim.

P/I/O/S/N/Q lấy trực tiếp từ `world.director.kit.meter`; không sửa công thức sim. Bảng dùng nguyên `BANDS`, `scoreBand`, `summarizeRuns` và `runGates` của kit. S, Q là trung vị giữa seed; P/I/O/N là trung bình. Mọi hàng luôn in dải chung D15. Lệch dải, thua và timeout không làm lệnh lỗi; lỗi worker/ghi tệp làm exit 1. Thứ tự kết quả cố định theo ma trận, không theo thời điểm worker xong. Không ghi thời gian máy vào kết quả tất định.

`pnpm ic:golden:update` ghi `tests/sim/fixtures/m0a-golden.json` bằng thay thế nguyên tử. `pnpm exec tsx scripts/balance/golden.ts --jobs=4` so fixture, exit 1 nếu khác hoặc thiếu. §25 được hiểu là 20 seed Chuẩn/Cân bằng và **ba ca bổ sung** seed 1: Thư giãn, Thử thách, Cân bằng tắt điều nhịp. Mỗi ca lưu đầu replay, world/local mỗi 600 tick và tick cuối (không trùng mốc). Chỉ cập nhật khi đổi luật/bot có chủ đích.

Giới hạn chứng cứ: CB5 kiểm mọi đòn có đáp án × bốn preset × ba k; test dữ liệu kiểm thêm đòn không gõ. CB6 đếm action/từ hoàn tất mỗi tick và action trùng, kết hợp test giao dịch Esc/repeat; pause giao diện vẫn cần kiểm giao diện. HC2 đếm trần sống và đầu bậc 2 mỗi tick; B9 cần người thật. HC7 dùng nháp `typedWordEvent` và `learningRuleProblems`, không có sender. Không diễn giải những mục thiếu là PASS. Golden là mốc hồi quy của bot này, không thay các fixture replay/Survival khác.

Tham khảo bố cục worker của Dragonhold, viết lại bằng API Tu Tiên; không sao chép hay import mã game khác. Không thay luật, số cân bằng, hình hoặc âm thanh.
