# Đuổi kẻ cướp: luật chơi và nhân vật

Ngày 02/01/2027. Theo lời chủ dự án: kiếm khách đuổi kẻ bắt cóc mỹ nhân, tốc độ gõ quyết định tốc độ đuổi; vật chém thưa và ngẫu nhiên; quái tự đi tới; bình bay quanh người, đầy thì bấm Ctrl để uống.

## Luật (số nằm ở `src/scripture/rules.ts`)

| Việc | Luật |
| --- | --- |
| Gõ thường | Chỉ chạy. Không phím nào tự chém. |
| Từ đỏ | Từ có quái (trước 02/01/2027 là màu vàng). Cứ 5–9 từ lại có một, rút theo hạt giống của trang, từ có từ 3 chữ trở lên, báo trước vài từ. |
| Giao đấu | Gõ tới từ đỏ thì quái đã tới trước mặt. Mỗi phím đúng là một nhát, gõ đúng cả từ thì hạ. |
| Gõ sai ở từ đỏ | Bị đánh theo ký tự: trang tính giờ mất 1 giây, mỗi con đánh tối đa 3 lần. Mọi trang: kẻ cướp chạy xa thêm 4 m. |
| Từ đỏ gõ xong mà còn sai | Quái chưa chết, chờ ở từ kế. |
| Bình | Đầy sau 90 phím đúng, hạ một quái tính 10 phím. Gõ lại chữ cũ không tính. |
| Uống | Nhấp Ctrl một mình (dưới 0,35 giây). Chạy nhanh hơn 1,6 lần trong 10 giây. Giữ Ctrl vẫn là xem nghĩa. |
| Từ vàng kim | Từ có quà, xem mục Vật phẩm. |

Luật chỉ bật khi kiếm khách hiện, máy không giảm chuyển động, không ở Zen và không ở trang luyện riêng. Tắt được ở Settings, mục The chase. Uống bình hiện chỉ tăng tốc độ chạy trên cảnh, **không** đổi điểm và mực.

Cây cỏ không chặn đường và không cần gõ: người lướt qua thì cành rạp, rụng lá; đứng trong tầm nhát chém thì đứt theo.

## Bẫy và khoảng cách

Chủ dự án, 02/01/2027: "tới cạm bẫy mà gõ sai thì bị dính bẫy… dịch chuyển lùi lại về 1 đoạn… nhân vật biểu hiện nhấp nháy… có 1 số cạm bẫy k phát hiện ra". Quái lấy **thời gian**, bẫy lấy **quãng đường**.

| Việc | Luật |
| --- | --- |
| Bẫy thấy được | Từ tím, gạch chân **răng cưa** (từ quái gạch thẳng). Cứ 12–18 từ có một. |
| Bẫy ẩn | Từ không đổi màu. Trong cảnh chỉ có một bụi cây lóe sáng nhẹ. Cứ 25–30 từ có một. |
| Gõ sai ở từ có bẫy | Phím sai đầu tiên làm sập bẫy: ngã, bị kéo lùi, nhấp nháy 1 giây, kẻ cướp xa thêm 12 m. Chữ không lùi. Mỗi bẫy sập một lần. |
| Gõ đúng cả từ | Nhảy qua. Bẫy thấy được cho thêm 6 phím vào bình. |
| Nương tay | Trong 1 giây nhấp nháy không gì đánh thêm. Bẫy cách quái và cách bẫy kia ít nhất 3 từ. Đang say bình thì bẫy không bắt được. |
| Khoảng cách | Bắt đầu 30 m. Mỗi phím đúng mới gần 0,6 m, đang say thì 1,5 lần. Kẻ cướp chạy bằng 94 % tốc độ quen của người chơi, chưa có số quen thì theo trang này. Gần 5 m thì hắn vọt đi khoảng 20 m. |

Kẻ cướp đang ở trong khung thì hắn tự thả bẫy thấy được; không thì bẫy nằm sẵn ngoài mép phải. Ba loại đang chờ tranh: thòng lọng, hố phủ lá, nấm bào tử (`vat-b/bay`, prompt ở `tmp/shots/scripture/gemini-3/prompt-bay.html`). Trong lúc chờ, game dùng nấm và rễ cây đã có. Cảnh bị treo ngược cần thêm dáng kiếm khách, tờ 2 cùng trang đó.

**Đã chốt (02/01/2027):** bắt kịp kẻ cướp thì được "ôm bế công chúa cười thắng lớn". Vật trên đường tuỳ màn, xem `CAC_MAN.md`.

## Chơi nhiều người (chưa làm)

Engine thuần và phát lại được từ hạt giống, nên mỗi người một engine với cùng hạt giống là cùng quái, cùng bẫy, cùng quà. Còn phải chốt: uống bình có cản đối thủ không, ai bắt kịp kẻ cướp trước thì thắng thế nào.

## Khung nhân vật

- Máy quay ngang, nền đất ở mép dưới; người cao khoảng 300 điểm trên khung 900.
- Kẻ cướp chạy sang phải, ở nửa phải màn hình, lúc gần lúc ra khỏi khung. Gần thì ngoái lại, mắt tròn, toát mồ hôi.
- Mỹ nhân vắt trên vai, mặt quay về phía người chơi, vẫy gọi. Người lớn, áo kín, không bị thương, bực hơn là sợ.
- Cùng nét mực, cùng tông xám với kiếm khách; chỉ dải buộc tóc có màu đỏ trầm.
- Ảnh mẫu: `ve-1/a1.png` (nét), `bo-4/chay.png` (nhịp chân).

Ba tờ Gemini đã vào game ngày 02/01/2027: `vat-b/ke-cuop`, `vat-b/ke-cuop-ngoai`, `vat-b/quai-di`. Ô cuối mỗi tờ dính dấu của Gemini nên không dùng; nhịp chạy của kẻ cướp lặp lại hình 3, ong lặp hình 2. Prompt: `tmp/shots/scripture/gemini-2/prompt-ke-cuop.html`.

## Màu chữ trên đường (chủ dự án chốt 02/01/2027)

| Màu | Nghĩa | Gạch chân |
| --- | --- | --- |
| Vàng kim `--lucky` | quà: rương, đồ mỹ nhân ném | chấm tròn, có ánh chạy qua |
| Đỏ cam `--foe` | có quái, gõ đúng để chém | thanh liền, màu chảy |
| Tím `--snare` | có bẫy, gõ đúng để nhảy qua | răng cưa |

Chữ gõ sai trên ba loại từ này là **ô tô đặc**, để không lẫn với màu đỏ của quái. Ba màu đạt tương phản từ 5,0:1 trên nền của cả 42 theme. Settings › Chase có bảng chú giải ba màu bằng chính các chữ màu đó.

## Vật phẩm (`GIFT` trong rules.ts)

Trong trang đuổi, mỗi từ vàng kim có một món; phải gõ sạch cả từ mới nhặt được, sai thì món quà trôi qua. Từ vàng kim cách quái và bẫy ít nhất `TRAP.apart` từ.

| Món | Được gì |
| --- | --- |
| Rương báu | mực ×5, nằm sẵn trên đường |
| Gói quà | mực ×4 |
| Quả đào | mực ×2, thêm 2 giây (trang không tính giờ: gần thêm 6 m) |
| Bình rượu | mực ×2, hồ lô đầy thêm bằng 30 phím đúng |
| Chiếc hài | mực ×2, bay trúng kẻ cướp, gần thêm 8 m |

Mỹ nhân đang trong khung hình thì nàng vung tay ném món đó lại (trừ rương), không thì nó nằm sẵn ngoài mép phải. Vai kẻ cướp chỉ gặp rương. Tranh: `vat-b/vat-pham`, `vat-b/my-nhan-nem`.

## Kẻ cướp tự chạy

Hắn có tốc độ riêng (`world/chase.js`, `own`). Người ngã hay dừng thì hắn vẫn chạy tới khuất, ngoái lại cười chỉ tay (`thiefLaugh`, tranh `vat-b/ke-cuop-cuoi`). Người chạy lại thì hắn chậm dần cho tới đúng số mét của engine, không bao giờ trượt lùi trong khung. Khi đang bỏ xa, cứ 11–18 giây hắn ló mặt ra cười một trận rồi vọt đi.

## Thoại

- Lời ở `src/scripture/data/talk.ts`: mỗi nhân vật trên 200 câu riêng, chia theo tình huống, thêm các màn đối đáp 2–4 câu. Tải cùng kiếm khách, không nặng trang gõ.
- Ai nói, lúc nào: `src/scripture/sim/talk.ts` (thuần, có kiểm thử). Ngã, dính bẫy, bị đánh thì kẻ cướp nói ngay và cắt lời người khác; còn lại phải có quãng lặng. Không ai bắt chuyện khi con trỏ đang ở hoặc sắp tới từ màu. Câu nào cũng phải đợi nửa kho của nó qua mới lặp.
- Cách hiện: `src/scripture/ui/talk.ts`. Bong bóng nhỏ nhất đủ chữ, tối đa 2 dòng, một cái bên kiếm khách và một cái bên hai người kia, luôn nằm dưới hàng chữ, đi theo đầu người nói, 1,6–3,8 giây thì tắt. Người nói ở ngoài khung thì bong bóng nép mép và đuôi chỉ ra phía đó.
- Settings › Chase › Chatter: Off, Now and then (mặc định), Often.
- Kiểm bằng phím thật: `scripts/scripture/talk.mjs`.
