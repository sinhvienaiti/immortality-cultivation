# Làn 2, vòng 3 · Codex · Hai việc nhỏ để khép lại

01/01/2027, `gpt-6.3-astra` high. Ranh giới tệp y như [PHIEU_LAN2_GHEP_GAME.md](PHIEU_LAN2_GHEP_GAME.md).
Không dựng VFX: chỉ sửa kịch bản kiểm và báo cáo.

Người điều phối đã chạy: nhân vật hiện đúng, tsc sạch, test của bạn đạt, `companion.mjs` đạt 17/18, choáng, thiền, Blind và giảm chuyển động đều đúng.
1. Phép `day-1440x900` trượt với `shift` 5: đó là hiệu ứng vào trang có sẵn trong `page.ts` (`translateY(5px)`, 190 ms), không phải chữ bị đẩy. `watchLayout` phải lấy mốc sau khi `document.getAnimations()` của `.sa-stage` đã xong. Không sửa `page.ts` vì việc này.
2. Viết lại `BAO_CAO_GHEP.md` theo kết quả mới (dưới 250 từ).
