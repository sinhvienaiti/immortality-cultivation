# Âm Mưa thiên thạch băng · xa71

Chỉ dùng trong lab xa70, phím **M**. Hình và sát thương không đổi. Hình tham chiếu: `art-src/concept/ice-meteor-rain/board-xm26.jpg`. Theo Q6, `AUDIO_PIPELINE.md` và `game-art-pipeline/references/audio.md` §5. **NOT LISTENED**, chưa nghiệm thu bằng tai hoặc phát hành.

## Thành phần và thời điểm

| Pha / lớp | Nguyên liệu Firefly sẵn có | Thời điểm theo xa70 | Vai trò |
|---|---|---|---|
| Tụ / gather | `tt-sfx-ice-vortex-loop`, take 1–3 | 0 s, dài 1,15 s | Gió lạnh xoáy trong pha tụ |
| Phóng / release | `tt-sfx-ice-flying-sword-launch`, take 1–3 | 1,15 + 0,36·i s | Đầu phóng băng có lực |
| Phóng / releaseBody | Tái dùng `body-1..3.ogg` từ `tt-sfx-ice-big-burst` | Phóng +3 ms, dài 0,28 s | Thân băng đẩy, gain 0,35, send 0,20 |
| Phóng / releaseLow | Tái dùng `low-1..3.ogg` từ `tt-sfx-common-sub` | Phóng +6 ms, dài 0,22 s | Áp lực trầm dưới thân và vệt bay, gain 0,60, không send |
| Bay / travel | `tt-sfx-ice-travel-loop`, take 1–3 | Cùng lần phóng +8 ms, dài 0,78 s | Rít băng, hạ cao độ dần 10 % theo đường lao |
| Trúng / head | `tt-sfx-ice-hit-heavy`, take 1–3 | Hook va chạm thật, khoảng 1,93 + 0,36·i s | Vỡ băng sắc, không phát theo số quái |
| Trúng / body | `tt-sfx-ice-big-burst`, take 1–3 | Va chạm +3 ms | Thân nổ băng dày 0,48 s |
| Trúng / low | `tt-sfx-common-sub`, biến thể 1–3 | Va chạm +6 ms | Áp lực trầm từ bản ghi Firefly, không tổng hợp |
| Trúng / tail | Đoạn đuôi của `tt-sfx-ice-big-burst`, take 1–3 | Va chạm +55 ms | Đuôi vang nướng sẵn 2,4 s, lọc cao 200 Hz |
| Dư âm / sweetener | `tt-sfx-ice-tail`, take 1–3 | Va chạm +0,55 s, lệch thêm 10 ms | Mảnh băng lách tách và tan |

`i = 0..5`. Các lớp là nguyên liệu độc lập; không có tệp âm nguyên khối của chiêu. Mỗi lớp chọn ngẫu nhiên một trong ba bản, tránh lặp bản liền trước; cao độ đầu ±3 %. Độ lệch thời điểm nằm trong công thức, không dời đầu vỡ băng khỏi hook. Cú đầu đủ lực, năm cú sau bằng 0,82; lớp phóng/bay có mức riêng. Không đổi RNG của sim.

## Trộn và vòng đời

`ice-meteor-rain-audio.ts` giữ toàn bộ mức, độ dài, độ lệch và giới hạn lớp. Tối đa 24 voice, riêng đuôi vang tối đa hai; lấy tiếng cũ cùng lớp, fade 10 ms. Đuôi và return vang hạ còn 0,6 trong 120 ms sau đầu trúng, hồi trong 300 ms. Send dùng IR chung `components/ir/hall-a.wav`, trễ 25 ms → lọc cao 200 Hz → convolution → lọc thấp 6,5 kHz. Giữ đường dry gần unity; chỉ có chặn đỉnh an toàn cuối đồ thị, không compressor nhanh trên bus chiến đấu.

Giải mã sẵn 24 bản và IR trước khi lab sẵn sàng. AudioContext mở/resume bằng cử chỉ thật; âm chưa mở không xếp hàng để phát muộn. Reset, đổi chiêu, ẩn trang và pagehide hủy tiếng, return và cạnh pha còn chờ. Không tác động sound bus của các chiêu khác.

Xa72 thêm hai vai trò phóng nhưng dùng lại sáu buffer body/low đã có, vẫn chỉ tải 25 tệp gồm IR. Giới hạn hai voice mỗi vai trò phóng tách khỏi body/low của va chạm; không lấy mất tiếng trúng cùng vai trò. Không tạo hoặc xử lý lại nguyên liệu, không thêm âm nguyên khối. Đầu phóng, thân và sub có cạnh riêng; bản thân sub không thay cho thân và đuôi theo Q6.

## Nguồn và tái dựng

- Bản gốc: `art-src/lab/firefly-sprint-2026-11-05/sound/tt-sfx-*/take*.wav`; lớp trầm từ `~/AudioLab/inbox/firefly/immortality-cultivation/tt-sfx-common-sub/`.
- Stem: `art-src/audio/stems/ice-meteor-rain/`; bản runtime: `public/assets/immortality-cultivation/audio/sfx/components/ice-meteor-rain/`. Mỗi nơi có `SOURCES.json`, SHA-256, đường nguồn và số đo; prompt gốc được giữ cạnh bản runtime. Không thêm media vào Git.
- Tái dựng: `/Users/toandx/AudioLab/.venv/bin/python scripts/audio/build-ice-meteor-rain.py`. Chỉ xử lý tệp có sẵn; không gọi mô hình, không oscillator, không Sonniss. Script cân LUFS-M có đệm im lặng và chặn bằng true peak; không dùng loudnorm cho one-shot. Phóng và bay được giảm crest trước khi cân mức; giữ nguyên transient vỡ băng.
- Nguồn kế thừa hồ sơ Adobe của thư viện, chưa được duyệt phát hành mới. Không thiếu lớp theo danh mục; chất liệu chỉ được chốt sau khi chủ dự án nghe. Nếu phải thay, Claude dùng Firefly Adobe từng thành phần, không sinh lại cả chiêu.

## Kiểm tra và giới hạn

Hai vòng trộn đã hết; giữ vòng 2. Bản nghe, số đo từng pha, nguồn và lỗi ở `typing-game-review/owner-review/2026-12-04/tu-tien/ice-meteor-rain-sfx/ABOUT.md`. Clip dùng đúng decoder, pan, envelope, duck và IR của Web Audio qua OfflineAudioContext; hình fixed-step 30 fps, hook chạy 60 Hz. Bản AAC nghe thử hạ thêm 1 dB để tránh overshoot codec, không sửa công thức runtime.

Phiếu xa72 giữ vòng trộn đầu: pha phóng từ 1,17 % lên 47,05 % năng lượng dưới 150 Hz (FFT trên PCM giải mã bằng ffmpeg), −13,0 LUFS-M và −1,7 dBTP. Kiểm lọc trầm riêng bằng ffmpeg cho 0,85 % → 36,07 %; khác FFT vì dải chuyển tiếp của bộ lọc. Pha trúng riêng vẫn −11,3 LUFS-M/−1,7 dBTP, 76,66 % dưới 150 Hz; công thức trúng không đổi. Biến thể ngẫu nhiên khác khi thêm hai vai trò, nên số trúng trước/sau không phải cùng một take. **NOT LISTENED**; chủ dự án nghe clip hậu tố `-xa72` trước khi chốt chất tiếng. Lệnh `scripts/capture/ice-meteor-rain-xa72.mjs` tái lập đo/quay bằng một Chrome headless riêng.

Đây là hai lần cast đơn lẻ trong 20 s, chưa phải mix toàn trận 2–5 phút. Chưa kiểm che tiếng phím, lời đọc, warning hoặc mỏi tai 20–30 phút; không suy diễn nghiệm thu âm thanh từ số đo. Tính thẩm mỹ hình xa70 vẫn chưa đạt 8 và không thuộc phiếu này.

## xb01 — lực trầm, 07/12/2026 (thay thông số xa71/xa72 phía trên)

Giữ vòng trộn 2, **NOT LISTENED**, chỉ trong lab. HEAD 35 ms; BODY bão hòa 220 ms; SUB 200 ms, trễ 6 ms, lọc thấp 85 Hz; đuôi bake 2,4 s. Mỗi nhóm dùng ba nguồn xa72 không đổi, tránh lặp liền, ±1,5 bán cung và offset nguồn 0–15 ms. Thời gian envelope cố định, không kéo dài do đổi pitch. Thêm gió nền từ gather lặp, gió bay từ body lọc thấp, swell đảo đuôi và lọc thấp; cắt 60 ms trước phóng. Chất gió lặp/swell chưa được nghe duyệt.

Gộp cú trúng trong 38 ms; cú cuối P0 thay nhóm thường đang dồn. Hơn sáu trong 100 ms dùng một nhóm mass mạnh hơn và hủy nhóm cũ. Ba nhóm trúng, hai đuôi; khi lấy voice cũ chỉ hủy lớp còn sống. P0 duck routine riêng của chiêu về 0,6 trong 10 ms, giữ 200 ms, hồi 300 ms. Gió và đuôi nhường mọi va chạm. Không nối vào mixer chung hoặc thay mức xa78; duck combat của game thật còn chờ tích hợp, không tuyên bố đã hoàn thành phần đó.

Đo va chạm: −9,3 LUFS-M / −1,8 dBTP, RMS 30–80 Hz từ −23,89 lên −21,29 dBFS trên cùng 20 s: **+2,60 dB, thiếu 3,40 dB**. Phóng +8,27 dB không thay cho cổng va chạm. Vòng 1 quá to (−6,1 LUFS-M), loại; không trộn vòng ba. Bài cộng PCM xa78 + sáu cast trong 180 s đạt −17,5 LUFS-I nhưng +0,3 dBTP, chưa đạt; không sửa mixer chung để che lỗi.

Nguyên liệu cần Claude tạo: sub mạnh hơn (`Massive ice meteor impact, deep pressure wave, powerful, isolated`); nếu cần thân riêng (`Massive glacier explosion, dense crushing ice, powerful, dry, isolated`). Không sinh oscillator hoặc nguồn mới trong phiếu.

Bằng chứng: `/Volumes/SS990TPRO/htdocs/typing-game-review/owner-review/2026-12-07/tu-tien/ice-meteor-rain-weight/ABOUT.md`. Video 0–20 s xa72, 20–40 s xb01, hình lặp nguyên vẹn. Do lab thiếu mistDepth từ hợp đồng hình đang sửa, dùng lại nhịp event xa72 và Web Audio offline trong Chrome; chưa kiểm live sau khi lab được sửa. Mốc trúng khớp 0 ms; phóng/dư âm lệch tối đa một frame 16,7 ms.

Tái dựng bằng `scripts/capture/ice-meteor-rain-xb01.mjs` và `ice-meteor-rain-xb01-audio.mjs`; baseline lấy code b1ebd0f. Đo bằng `scripts/audio/measure-ice-meteor-xb01.py`. API đã đối chiếu: [offset nguồn](https://developer.mozilla.org/en-US/docs/Web/API/AudioBufferSourceNode/start), [giữ gain khi hủy automation](https://developer.mozilla.org/en-US/docs/Web/API/AudioParam/cancelAndHoldAtTime). Chỉ kiểm Chromium, chưa khẳng định tương thích mọi trình duyệt.
