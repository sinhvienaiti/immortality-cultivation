# 20/12/2026 · Hồi Kiếm Hộ Thân r16 vào game

Chủ dự án ngày 20/12: "đưa kỹ năng vào game thì bạn tự làm đi". Bản duyệt là lab r16 (`?guard=claude`, DECISIONS 13/12). Kế hoạch: `docs/work/tasks/sword-guard-r16-ingame.md` ở repo cha (phương án B).

- **Sim.** Luật ward giữ nguyên. Thêm `src/sim/sword-aegis.ts`: ba kiếm đâm cụm quái cách hero 8–16 m, nổ ở tick 192 / 492 / 792 với vòng 8,5 / 8,5 / 11 m. Sát thương ở tâm là 0,6 / 0,6 / 1,0 W, giảm còn 48 % ở mép, trần 4 W mỗi lần tung. Nguồn đòn mới là `slot3`. Ở survival, quái bị đẩy 3,7 / 3,7 / 4,6 m × sức. Tung lại, hero ngã hay hết trận thì các kiếm chưa phóng bị huỷ. Sự kiện `skill-fx` mới: `aegis-*`.
- **Hình.** Thêm `src/view/skills/sword-guard-r16.ts`, port từ lab, chạy theo đồng hồ sim, có ba thể hiện. Phản ứng quái `aegis-hit` nằm trong `actors.ts`. Bản cũ trong `sword-skills.ts` vẫn giữ, chỉ thôi nối.
- **Âm.** Thêm `src/audio/sword-guard-r16.ts` với 50 mốc của lab. Có 14 take dùng chung với Lạc Kiếm Trận v3; ba take mới được chép bằng `scripts/copy-sword-guard-r16-assets.mjs`. Lúc ward bắt đầu không còn phát `kiem-ward`.
- **Test.** Thêm test sim, hình và âm mới. Dựng lại golden. Ghim lại rulesHash.
