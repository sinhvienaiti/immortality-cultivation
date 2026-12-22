# 28/11/2026 — Đưa Tương Liễu (Xiangliu) vào game

Chủ dự án duyệt chuyển động vòng 10 của lab ("Đạt, đưa vào game"). Thay đổi:

- **`src/view/xiangliu-boss.ts` (mới):** bản trình bày Tương Liễu chuyển từ `src/lab/xiangliu.ts`, gói trong một closure cho mỗi boss: 9 đầu Tripo trên cổ đã tạc (spline), hố dung nham, tàn lửa, khói, sóng nhiệt (một ShaderPass chèn sau RenderPass, gỡ khi dispose), dáng và idle riêng từng đầu, ba kiểu đớp (snap / rise / hook), rung camera và FOV khép lúc cắn (chỉ quanh lần vẽ cảnh). Toạ độ cục bộ của hố, thu nhỏ ×0,65 cho sân chơi (hố ≈ 4,1 m, đầu ≈ 7 m).
- **Hành vi:** hố mở ở chỗ thân boss, các đầu trồi lên trong 2,6 s; telegraph của sim (`bossAttackFor`) kích một cú đớp canh đúng tick chạm, nhắm hero gần nhất; trúng đòn thì các đầu giật lùi; chết thì chìm về hố (cửa sổ chết riêng `deathS` ≈ 2,4 s qua hook trong `actors.ts`). Đã bỏ mẹo view "chui xuống rồi trồi lên khi thân lệch quá 3,2 m" vì boss không còn di chuyển. Đầu đánh giữ thêm cổ dự trữ để cú đớp với tới hero cách ≈ 9–10 m.
- **Nối vào game:** `content/boss-assets.ts` thêm `CODE_BOSSES` / `BossPresentationId`; `view/actors.ts` nạp Xiangliu khi `?boss=xiangliu`, và mỗi khung đưa vị trí hero gần nhất cho boss biết nhắm; `app/app.ts` nhận `?boss=xiangliu`.
- **Boss sim mới, đứng yên (đổi luật có chủ đích, chỉ cho boss này):** `tuong-lieu` (Tương Liễu, V08, họ "thu") trong `SUMMONED_BOSSES` (`content/data/boss.ts`), `BossActDef.stationary: true`; `sim/beasts.ts` `moveBoss` giữ nguyên chỗ khi cờ bật (không đuổi theo flow field). Đòn chính `tuong-lieu-cuu-dau-kich` (telegraph hình nón, tầm 10 m, rộng 10 m, nạp 2 s, 60 máu người chơi) trong `SUMMONED_TELEGRAPHS`, cận chiến 10 m; đòn chỉ trúng hero trong tầm. `sim/boss.ts` `stageBoss` ưu tiên loài của boss đang sống; `sim/targeting.ts` biết thêm boss triệu. `src/sim` vẫn thuần: số nguyên, rng có seed, không lượng giác.
- **Golden không đổi:** boss và telegraph mới được gắn vào `BOSSES` / `TELEGRAPHS` dạng thuộc tính không liệt kê (non-enumerable), nên `matchRulesHash` và mọi golden cũ giữ nguyên; không chạy `pnpm ic:golden:update`. Trận thường không bao giờ sinh `tuong-lieu`; boss này chỉ vào trận qua lệnh triệu.
- **Hook dev (sim, tất định, chỉ khi `devTools`, có ghi trong replay):** `dev-summon-boss { aheadMm, boss? }` đưa boss vào trận cách hero `aheadMm` về phía địch; `dev-damage-boss { amount }` gây sát thương phép lên boss. `__ic.summonBoss(aheadM = 9, boss = "tuong-lieu")` và `__ic.damageBoss(amount)` gửi hai lệnh này. Ở chế độ đánh trực diện hố nằm giữa phía trên màn hình, cách hero 9 m, không chồng lên trận pháp của hero, mọi đầu trong khung. HUD hiện "Xiangliu".
- **Asset:** `scripts/copy-xiangliu-assets.mjs` chép đầu, cổ bản LOD (64 × 12 mỗi đoạn, resample bằng Blender để biến dạng CPU nhẹ), ảnh hố đã làm sạch mép và các flipbook thư viện vào `public/assets/...` (bị ignore, không có media trong git).
- **Đo:** Vite 3021, `?mode=survival&debug=1&boss=xiangliu`, `__ic.summonBoss(9)`, Chrome headless 1920×1080, Apple M4, chất lượng medium: boss đứng yên suốt clip (z không đổi), hai telegraph, giết bằng `damageBoss` ở ≈ 16 s và thấy chìm về hố; khung ổn định ≈ 17,1 ms (p95 16,8 ms), CPU ≈ 5,7 ms; khựng lúc nạp asset ≈ 300 ms (có lần 2–3 s khi ≈ 187 MB GLB/ảnh chưa vào cache).
- **Kiểm tra:** typecheck sạch; vitest chỉ còn 3 lỗi có từ trước của làn khác (557b phủ icon thẻ, 615b arena-demo-capture `navigateCapture is not defined`, 602b open arena quá giờ khi chạy cả bộ, chạy riêng thì qua).

Còn lại: Tương Liễu chưa có lịch xuất hiện trong trận thật (chỉ qua lệnh triệu dev); việc đặt nó vào wave nào do làn thiết kế quyết.

## Cập nhật tối 28/11 — đứng xa hơn, to hơn, nhả cầu theo từng đầu

Chủ dự án: "nó nên đứng xa ra 1 chút … khi thực hiện cắn, nó nhả thêm ra 1 quả cầu theo từng loại đầu để dạng tấn công xa", rồi thêm "hoặc … cho nó to hơn ra, để nó cắn tới nhân vật". Đã làm cả hai.

- **Khoảng cách và cỡ:** `__ic.summonBoss()` mặc định 13,5 m trước hero (trước là 9 m). Hố nằm giữa phía trên màn hình, mọi đầu trong khung, không chạm trận pháp của hero. `XIANGLIU_WORLD_SCALE` 0,65 → 0,9: hố bán kính ≈ 5,7 m, đầu cao ≈ 9,7 m. Đầu cắn giữ 9,5 đoạn cổ dự trữ (trước là 7), nên cú cắn với tới hero ở 13,5 m. Đầu nhả cầu giữ 1,2 đoạn.
- **Sim (đổi luật có chủ đích, chỉ cho boss này):**
  - Cửu Đầu Kích giờ là hình nón tầm 15 m, rộng 6 m ở cuối, nạp 2 s.
  - Đòn mới Độc Cầu `tuong-lieu-doc-cau`: vòng tròn 2 m khoá vào chỗ hero đứng lúc bắt đầu, nạp 3,2 s (2 s vươn cổ rồi 1,2 s cầu bay), 60 máu. Tầng local trừ máu ở tick chạm nếu hero còn trong vòng, nên né được.
  - `BossActDef.spit` (`every: 2`, `reachMm: 24_000`, `travelMs: 1200`): cứ hai đòn thì một đòn là nhả cầu; hero ngoài tầm cắn thì chỉ nhả cầu. Bộ đếm `BossState.strikes` chỉ xuất hiện ở boss có `spit`.
  - Boss đứng yên chờ 3 s lúc trồi lên rồi mới đánh. Nhịp đánh 4,5 s.
  - Nội dung vẫn không liệt kê (non-enumerable), nên `matchRulesHash` và các golden không đổi; không chạy `pnpm ic:golden:update`. `src/sim` vẫn thuần số nguyên.
  - Test mới `tests/sim/survival-xiangliu.test.ts`: đứng yên, chờ trồi lên, xen kẽ cắn và nhả, vòng khoá vào hero, trúng hero, ngoài tầm cắn thì chỉ nhả cầu.
- **View:**
  - `bossAttackFor` nhận thêm telegraph nhả cầu. `BossModel.attack` nhận `def`, `toX`, `toZ`.
  - Khi nhả cầu, đầu vươn bằng 45 % cú cắn, không dùng kiểu móc ngang. Cầu rời hàm 1,2 s trước tick chạm và rơi đúng tâm vòng của sim.
  - Gọi Đàn: đầu vua ngẩng lên gọi, không cắn nữa.
- **Hiệu ứng cầu (5 pha, toàn ảnh thư viện, tô màu theo đầu):**
  - Tụ lực: `*-orb-loop` lớn dần trong miệng.
  - Phóng: `*-release` ở hàm; lửa dùng `fire-ring-burst`.
  - Bay: `*-comet` làm vỏ và đuôi, xoay theo đường bay trên màn hình; lõi `*-orb-loop` là điểm nhấn; hạt `cutin-ember-drift` và quầng sáng dưới đất để nhạt.
  - Chạm: `*-impact` đẩy sáng hơn làm điểm nhấn chính, cầu vỡ ra, vòng `fire-ring-burst` nhạt dưới đất.
  - Dư âm: khói `beast-death-ink-smoke` nhạt.
  - `scripts/copy-xiangliu-assets.mjs` chép 17 atlas vào `public/assets/.../fx/xiangliu/orb/`, giảm còn một nửa kích thước để tiết kiệm bộ nhớ GPU. Không tạo ảnh mới.
- **Nguyên tố theo đầu:**
  - head-5 (vua): dung nham, fire tô vàng nóng, cầu ×1,35.
  - head-1: lửa.
  - head-2: lửa đỏ thẫm.
  - head-3: bóng tối, khói trắng `dark-comet-white` tô tím.
  - head-4: độc, `poison`.
  - head-6: đá dung nham, `earth`.
  - head-7: tro và khói, khói trắng tô xám.
  - head-8: độc rêu, `poison` tô xanh rêu.
  - head-9: than hồng, `dark`.
- **Nợ:** ~~bóng tối, tro và than hồng chưa có lõi riêng~~ — đã trả đêm 28/11: lõi cầu dùng ảnh khối cầu xm9c (xem mục dưới cùng). Vỏ, đuôi và vụ nổ của ba hệ này vẫn mượn bộ thư viện gần nhất có tô màu (`dark-comet-white`, `dark-comet-v2`, `dark-impact*`).
- **Đo:**
  - Đo trên Apple M4, chất lượng medium.
  - Khung ổn định ≈ 16,7–17,2 ms (p95 16,8). CPU ≈ 8,4 ms, tăng từ 5,7 ms vì cổ đầu cắn dài hơn. Lúc nạp asset khựng một lần ≈ 2,7 s.
  - Typecheck sạch. Vitest chỉ còn 3 lỗi có từ trước: 557b, 615b, 602b.

## Cập nhật đêm 28/11 — Tương Liễu vào trận thật

Chủ dự án duyệt bản trên ("Đạt, làm tiếp phần phụ").

- **Chỗ đặt:**
  - Theo `BOSS_ROSTER.md`, Xiangliu là boss #8, gợi ý cho chương 9. Game hiện chỉ có một ải (`thanh-thach-ai`) và tài liệu chưa nêu chỗ nào khác, nên đặt vào **trận boss cuối của survival đánh trực diện** (sân mở, sinh quái phía trước).
  - Sân hình quạt, chế độ `spawn=ring` và chế độ giữ Trận Tâm vẫn đánh Thiết Bối Lang Vương.
- **Sim (đổi luật có chủ đích):**
  - `OPEN_FRONT_BOSS` trong `content/data/boss.ts`. Khi survival + `arena=open` + `spawn` khác `ring`, `createWorld` đổi `world.stage.boss` thành `tuong-lieu`. Vì thế mọi chỗ đọc đều theo: đợt boss sau đợt 6 (`waves.ts enterBoss`), cờ `beast.boss`, `stageBoss`, thẻ đợt boss trên UI.
  - Boss đứng yên không đi vào từ cổng. Nó trồi lên cách hero gần nhất 13,5 m về phía địch (`BossActDef.aheadMm`, hàm `placeAheadOfHero`). Lệnh dev triệu boss dùng chung hàm này.
  - `matchRulesHash` của sân mở băm thêm `OPEN_FRONT_BOSS` (gồm định nghĩa boss triệu) và `SUMMONED_TELEGRAPHS`. Vì thế rulesHash của trận sân mở đổi, replay sân mở cũ không còn khớp.
  - Không có golden nào chạy sân mở (golden survival dùng sân mặc định của script), nên không phải cập nhật fixture nào. Các test ghim hash cũ vẫn qua.
- **HUD:** thanh Thế ghi "Posture · Xiangliu". Thẻ đợt boss đọc `world.stage`, nên cũng ra Xiangliu.
- **Nạp trước model:** từ đợt cuối, `view/actors.ts` nạp sẵn Xiangliu khi boss của ải là Xiangliu. Vì thế lúc boss ra, hố mở và các đầu trồi lên ngay, không còn khối giữ chỗ đứng thay vài giây. Sóng nhiệt chỉ bật khi boss đang hiện.
- **Test:** `tests/sim/survival-xiangliu.test.ts` có thêm 2 ca:
  - chỉ sân mở + `front` mới đổi boss;
  - boss tự vào sau đợt cuối, cách hero 13,5 m.
- **Kiểm trong trận thường:**
  - Trận `?mode=survival&review=0&debug=1&seed=7`, không dùng lệnh dev triệu hay đánh boss. Hero do bot gõ đúng các từ hiện trên thanh kỹ năng bằng phím thật; thẻ phúc chọn bằng cách gõ từ của thẻ. Tua ×3 qua 6 đợt (chỉ dùng `setSpeed`), về ×1 khi boss vào.
  - Xiangliu tự vào sau quãng nghỉ cuối đợt 6, ở z −31,5 m (hero ở −18 m). HUD hiện "Posture · Xiangliu" và "Boss arrived". Boss cắn, nhả cầu độc, cắn lần nữa, rồi chết sau khoảng 20 s: thắng trận.
  - Khung trung bình 16,7 ms (p95 16,8, max 33), CPU 6,7 ms (p95 8,2).
- Typecheck sạch. Vitest chỉ còn 3 lỗi có từ trước: 557b, 615b, 602b.

## Cập nhật đêm 28/11 — ảnh telegraph thay tam giác đỏ

Chủ dự án duyệt ảnh telegraph (Codex image_gen, phiếu xm9 và xm9b).

- **`src/view/telegraphs.ts`:**
  - Bảng `ART_TELEGRAPHS`: đòn `tuong-lieu-cuu-dau-kich` dùng ảnh quạt, đòn `tuong-lieu-doc-cau` dùng vòng khoá (bản grey). Với hai đòn này, hình tô bằng code và bản x-ray bị ẩn; huy hiệu "!" giữ nguyên.
  - Decal nằm phẳng trên đất, gồm hai lớp. Lớp dưới làm tối đất theo độ sáng của ảnh để đọc rõ trên nền đá xám; lớp trên là ảnh cộng sáng. Cả hai vẽ trên trận pháp của hero (renderOrder 6/7).
  - Hiện dần trong lúc nạp, nhịp sáng chậm; 0,3 s cuối sáng mạnh lên; lúc đòn chạm thì loé rồi tắt trong 0,15 s. Vòng khoá xoay chậm.
- **Cỡ khớp vùng trúng thật:**
  - Quạt: đỉnh ở boss. Giữa vòng cung (0,889 chiều cao ảnh) ứng với tầm 15 m. Bề rộng ảnh ở hàng 0,80 ứng với bề rộng hình nón tại đó, nên tới 15 m rộng đúng 6 m (`fanQuad`).
  - Vòng: viền trận ở 0,88 bán kính ảnh ứng với bán kính 2 m.
- **Màu vòng khoá theo đầu nhả:**
  - `src/view/telegraph-tint.ts` giữ màu theo id telegraph. Xiangliu ghi màu theo hệ của đầu nhả nhân với màu riêng của đầu.
  - `BossModel.attack` nhận thêm `id`.
- **Asset:**
  - `scripts/copy-xiangliu-assets.mjs` chép `telegraph-fan.png`, `lock-ring.png`, `lock-ring-grey.png` vào `public/assets/.../fx/xiangliu/telegraph/` (bị ignore).
  - `docs/games/THIRD_PARTY.md` có thêm hai dòng.
- **Lõi cầu chưa đổi:** đang chờ phiếu xm9c.
- **Ghi chú:**
  - Ảnh quạt có tỉ lệ ≈ 1 : 1,1, trong khi vùng trúng là 6 m × 15 m (1 : 2,5). Phải kéo dọc khoảng 2,2 lần, nên viền chữ cổ thành nét mảnh như hai vệt. Muốn đẹp hơn thì cần ảnh quạt hẹp đúng 1 : 2,5 (prompt xm9 có yêu cầu nhưng ảnh ra không theo), hoặc nới bề rộng hình nón của sim.
  - Vòng khoá thật chỉ có bán kính 2 m, nên nằm gọn trong trận pháp của hero.
- **Kiểm tra:** typecheck sạch. Vitest chỉ còn 3 lỗi có từ trước: 557b, 615b, 602b.

## Cập nhật đêm 28/11 — lõi cầu khối cầu cho bóng tối, tro, than hồng

Chủ dự án duyệt ảnh khối cầu try1 của cả 3 hệ (Codex image_gen, phiếu xm9c).

- **Ảnh:** `art-src/kings/xiangliu-v4/fx/orb-{shadow,ash,ember}.v2-try1.png`. `scripts/copy-xiangliu-assets.mjs` chép bản 512 px vào `public/assets/.../fx/xiangliu/orb/orb-*.png` (bị ignore).
- **`src/view/xiangliu-boss.ts`:**
  - `HEAD_ORB` có thêm trường `core`: head-3 dùng `orb-shadow`, head-7 dùng `orb-ash`, head-9 dùng `orb-ember`.
  - Lõi là một billboard luôn quay về camera, xoay chậm, phồng xẹp nhẹ. Quad rộng 2,6 m, quả cầu khoảng 2 m.
  - Hoà màu kiểu thường kèm mặt nạ đĩa (không cộng sáng), nên đá tối và khói của quả cầu tro vẫn đọc được.
  - Dùng cho cả ba lúc: tụ trong miệng, lúc bay, và lúc vỡ ra khi chạm. Vỏ comet, đuôi, hạt, quầng sáng dưới đất, lúc phóng, vụ nổ và khói dư âm giữ nguyên.
- **Thứ tự đầu nhả đổi** thành `[3, 8, 7, 6, 0, 5, 2, 4, 1]`: ba lần nhả đầu tiên là bóng tối, tro, than hồng, rồi tới độc, dung nham và các hệ còn lại.
- **Ảnh quạt:** vẫn giữ quạt hiện tại. Phiếu xm9d sẽ vẽ lại quạt đúng tỉ lệ 1 : 2,5, có ảnh thì chỉ cần thay file.
- **Đo:** khung ổn định 16,7 ms (p95 16,7), CPU 8,3 ms.
- **Kiểm tra:** typecheck sạch. Vitest chỉ còn 3 lỗi có từ trước: 557b, 615b, 602b.

## Cập nhật đêm 28/11 — quạt hẹp v2

- Chủ dự án duyệt `telegraph-fan.v2-try1.png` (1024 × 2560, đúng 1 : 2,5; Codex image_gen, phiếu xm9d).
- `scripts/copy-xiangliu-assets.mjs` giờ chép bản v2 thành `telegraph-fan.png`.
- `FAN_ART` trong `src/view/telegraphs.ts` đo lại theo ảnh mới: đỉnh 0,0625; hai cạnh thẳng hết ở 0,8125, chỗ đó quạt rộng 0,844; giữa vòng cung 0,93. Vẫn trải đúng hình nón 15 m × 6 m của sim.
- Hai chiều chỉ lệch nhau 12 % (bản v1 lệch 2,2 lần), nên viền chữ cổ giữ được độ dày. Ghi chú "quạt bị kéo" ở mục trước đã được giải quyết.
- Typecheck sạch.

## Cập nhật đêm 28/11 — sửa head-3 (cổ dài, dáng xấu)

Chủ dự án: "chỉ còn mỗi cái đầu này, nó nhìn rất xấu vì làm vừa dài, dáng vừa xấu".

- **Đầu bị chê:** head-3 (sừng gạc, ô 3, đầu cắn kiểu móc), khớp với ảnh cắt của chủ dự án. Đầu này giữ 9,5 đoạn cổ dự trữ để cắn tới hero. Dáng "side" (vươn sang ngang, fan 2,0) làm phần cổ trên miệng hố dài hơn phần cổ được phép hiện, nên lộ cả đoạn dự trữ thành một vòng dài sát đất.
- **Sửa:**
  - Dáng mới "noble": vươn thẳng, gọn như các đầu bên cạnh. Ô 3 đổi h 0,86, lean 0,12, fan 1,1, lenK 0,9.
  - Cá tính giữ ở nhịp nghiêng đầu (idle "tilt").
  - Luật chung trong `poseNeck`: ngoài lúc đớp, phần cổ trên miệng hố không bao giờ dài quá phần cổ được phép hiện (nếu dài hơn thì thu nhỏ dáng). Đoạn dự trữ nằm trong hố và chỉ thò ra khi đớp.
- **Đòn cắn móc của head-3** vẫn đọc được: cổ cong tới hero, lúc lấy đà không còn vung dài sang ngang.
- Typecheck sạch.

## 29/11 — head-3 ra phía trước, bỏ cảnh báo dưới đất, tích chiêu bằng VFX

- **Head-3** (chủ dự án: "nên được đưa ra phía trước"):
  - Chân cổ dời ra mép trước bên trái của hố (a −0,95, r 0,7, h 0,66, lean 0,3, fan 1,3); dáng "noble" nghiêng về phía hero. Đòn đánh đổi sang "snap" thẳng tới trước, không còn móc ngang.
  - Các đầu bên trái xếp lại: ô 1 a −0,3; ô 5 cao 0,92; ô 7 a −2,4, cao 0,6. Ở camera 55° không đầu nào che đầu nào.
- **Bỏ cảnh báo dưới đất cho Xiangliu** (chủ dự án: "k cần thêm cảnh báo làm gì, tập trung vào vfx thôi"):
  - `NO_GROUND_TELEGRAPH` trong `src/view/telegraphs.ts` ẩn cả quạt lẫn vòng khoá của hai đòn. Ảnh và đường code vẫn giữ để dùng lại.
  - Huy hiệu "!" là huy hiệu chung của mọi telegraph (mọi quái và boss có đòn báo trước đều dùng), nên giữ nguyên.
- **Tích chiêu thay cho cảnh báo** (2 s gồng của sim giữ nguyên, vẫn né được nhờ nhìn đầu):
  - **Cắn, lúc tích:** đầu lùi dần về sau; miệng và đường dung nham trên cổ nóng dần (emissive tăng tới 1,25); lửa phồng to trong miệng (`fire-orb-loop`), xoáy tụ (`fire-charge-gather-w2`) và tàn lửa tụ về hàm. Âm thanh: thêm hook `vuong-voxe` lúc bắt đầu tích.
  - **Cắn, lúc chạm:** nổ lửa lớn (`fire-big-burst-v2`, 11 m), tia sáng (`light-impact`), các lớp chạm cũ (vòng, bụi, nứt, tia lửa), đèn nổ, rung màn hình 0,32 và hit-stop 0,07 s.
  - **Nhả cầu, lúc tích:** cầu nguyên tố lớn và sáng dần trong hàm suốt 2 s, xoáy hạt nguyên tố quanh cầu. Âm thanh: hook `vien-throw`.
  - **Nhả cầu, lúc nổ:** nổ diện rộng đúng bán kính trúng trong sim, gồm bùng nguyên tố lớn (16 m, là điểm nhấn), tia sáng, sóng đất phủ kín vòng, đợt sóng thứ hai, vết cháy nứt phủ cả vùng, đèn nổ, rung 0,2 và hit-stop 0,06 s.
- **Sim (đổi luật có chủ đích, chỉ cho boss này):** vòng trúng của Độc Cầu nới từ bán kính 2 m lên **4 m**, đúng cỡ vụ nổ nhìn thấy. Nội dung này băm cùng sân mở, nên rulesHash sân mở đổi; không có golden nào bị ảnh hưởng.
- **Asset:** `copy-xiangliu-assets.mjs` chép thêm `fire-charge-gather-w2`, `fire-big-burst-v2`, `light-impact` bản nửa cỡ.
- **Clip duyệt tổng** `xiangliu-review-full.mp4`: trận thường, đủ trồi lên, idle, 3 đòn cắn, 3 lần nhả cầu (bóng tối, tro, than hồng), boss trúng đòn, chết chìm về hố. Khung 16,7 ms (p95 16,8), CPU 6,8 ms.
