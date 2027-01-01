# Nguồn của Scripture Ascent

- Toàn bộ `src/scripture/**` viết mới theo phần mô tả hành vi trong `docs/games/tu-tien/design/CHE_DO_GO_THUONG.md` (repo cha). Trong chặng 1–3 không mở và không chép tệp nào của `games/monkeytype` (GPL-3.0): không code, không CSS, không danh sách từ.
- Bài gõ: `shared/typing-texts` (đọc qua `/typing-texts/`). Từ đơn: `shared/vocabulary` (đọc qua `/vocabulary/`).
- Bài dự phòng khi mất mạng (`src/scripture/data/fallback.ts`): tự viết cho chế độ này.
- Số ngẫu nhiên: `src/kit/platform/rng.ts`. Nhận biết bộ gõ tiếng Việt: `src/kit/input/keys.ts`. Lưu: `gameStorage` của `src/app/storage.ts`.
- Màu nền và mực lấy theo bộ Moonlight của game (chỉ chép mã màu, không import `src/ui/theme`).

## Chặng 4
- Để hiểu luật, đã đọc các tệp chủ dự án tự thêm ở `games/monkeytype/frontend/src/ts` (2cc987e8f): `custom/en-vn-translation/dictionary.ts`, `custom/everyday-lessons.ts`, `custom/everyday-sessions.ts`, `learning/learning-memory.ts` (phần đầu), `learning/review-dataset.ts`, `learning/smart-review.ts` (phần đầu). Không mở mã gốc của Monkeytype, không chép đoạn nào; cách tìm nghĩa, danh sách ôn và sự kiện học viết mới.
- Nghĩa Việt và phiên âm: `shared/vocabulary`, qua `src/kit/vocab`.
- Tiếng phím: `src/kit/feedback/typing-fx/audio.ts`, bộ âm của Typing Feel. Không có âm tổng hợp nào trong repo.
- Ghi nhớ học: `src/kit/learning`, `gameId` là `immortality-cultivation`.
