# Đuổi kẻ cướp: luật chơi và nhân vật

Ngày 02/01/2027. Theo lời chủ dự án: kiếm khách đuổi kẻ bắt cóc mỹ nhân, tốc độ gõ quyết định tốc độ đuổi; vật chém thưa và ngẫu nhiên; quái tự đi tới; bình bay quanh người, đầy thì bấm Ctrl để uống.

## Luật (số nằm ở `src/scripture/rules.ts`)

| Việc | Luật |
| --- | --- |
| Gõ thường | Chỉ chạy. Không phím nào tự chém. |
| Từ vàng | Từ có quái. Cứ 5–9 từ lại có một, rút theo hạt giống của trang, từ có từ 3 chữ trở lên, báo trước vài từ. |
| Giao đấu | Gõ tới từ vàng thì quái đã tới trước mặt. Mỗi phím đúng là một nhát, gõ đúng cả từ thì hạ. |
| Gõ sai ở từ vàng | Bị đánh theo ký tự: trang tính giờ mất 1 giây, mỗi con đánh tối đa 3 lần. Mọi trang: kẻ cướp chạy xa thêm 4 m. |
| Từ vàng gõ xong mà còn sai | Quái chưa chết, chờ ở từ kế. |
| Bình | Đầy sau 90 phím đúng, hạ một quái tính 10 phím. Gõ lại chữ cũ không tính. |
| Uống | Nhấp Ctrl một mình (dưới 0,35 giây). Chạy nhanh hơn 1,6 lần trong 10 giây. Giữ Ctrl vẫn là xem nghĩa. |
| Từ thưởng mực | Đổi từ vàng sang tím để không lẫn với từ có quái. |

Luật chỉ bật khi kiếm khách hiện, máy không giảm chuyển động, không ở Zen và không ở trang luyện riêng. Tắt được ở Settings, mục The chase. Uống bình hiện chỉ tăng tốc độ chạy trên cảnh, **không** đổi điểm và mực.

Cây cỏ không chặn đường và không cần gõ: người lướt qua thì cành rạp, rụng lá; đứng trong tầm nhát chém thì đứt theo.

## Bẫy và khoảng cách

Chủ dự án, 02/01/2027: "tới cạm bẫy mà gõ sai thì bị dính bẫy… dịch chuyển lùi lại về 1 đoạn… nhân vật biểu hiện nhấp nháy… có 1 số cạm bẫy k phát hiện ra". Quái lấy **thời gian**, bẫy lấy **quãng đường**.

| Việc | Luật |
| --- | --- |
| Bẫy thấy được | Từ vàng, gạch chân **răng cưa** (từ quái gạch thẳng). Cứ 12–18 từ có một. |
| Bẫy ẩn | Từ không đổi màu. Trong cảnh chỉ có một bụi cây lóe sáng nhẹ. Cứ 25–30 từ có một. |
| Gõ sai ở từ có bẫy | Phím sai đầu tiên làm sập bẫy: ngã, bị kéo lùi, nhấp nháy 1 giây, kẻ cướp xa thêm 12 m. Chữ không lùi. Mỗi bẫy sập một lần. |
| Gõ đúng cả từ | Nhảy qua. Bẫy thấy được cho thêm 6 phím vào bình. |
| Nương tay | Trong 1 giây nhấp nháy không gì đánh thêm. Bẫy cách quái và cách bẫy kia ít nhất 3 từ. Đang say bình thì bẫy không bắt được. |
| Khoảng cách | Bắt đầu 30 m. Mỗi phím đúng mới gần 0,6 m, đang say thì 1,5 lần. Kẻ cướp chạy bằng 94 % tốc độ quen của người chơi, chưa có số quen thì theo trang này. Gần 5 m thì hắn vọt đi khoảng 20 m. |

Kẻ cướp đang ở trong khung thì hắn tự thả bẫy thấy được; không thì bẫy nằm sẵn ngoài mép phải. Ba loại đang chờ tranh: thòng lọng, hố phủ lá, nấm bào tử (`vat-b/bay`, prompt ở `tmp/shots/scripture/gemini-3/prompt-bay.html`). Trong lúc chờ, game dùng nấm và rễ cây đã có. Cảnh bị treo ngược cần thêm dáng kiếm khách, tờ 2 cùng trang đó.

**Đã chốt (02/01/2027):** bắt kịp kẻ cướp thì được "ôm bế công chúa cười thắng lớn". Vật trên đường tuỳ màn, xem `CAC_MAN.md`.

## Chơi nhiều người (chưa làm)

Engine thuần và phát lại được từ hạt giống, nên mỗi người một engine với cùng hạt giống là cùng quái, cùng từ vàng. Còn phải chốt: uống bình có cản đối thủ không, ai bắt kịp kẻ cướp trước thì thắng thế nào.

## Khung nhân vật

- Máy quay ngang, nền đất ở mép dưới; người cao khoảng 300 điểm trên khung 900.
- Kẻ cướp chạy sang phải, ở nửa phải màn hình, lúc gần lúc ra khỏi khung. Gần thì ngoái lại, mắt tròn, toát mồ hôi.
- Mỹ nhân vắt trên vai, mặt quay về phía người chơi, vẫy gọi. Người lớn, áo kín, không bị thương, bực hơn là sợ.
- Cùng nét mực, cùng tông xám với kiếm khách; chỉ dải buộc tóc có màu đỏ trầm.
- Ảnh mẫu: `ve-1/a1.png` (nét), `bo-4/chay.png` (nhịp chân).

Ba tờ Gemini đã vào game ngày 02/01/2027: `vat-b/ke-cuop`, `vat-b/ke-cuop-ngoai`, `vat-b/quai-di`. Ô cuối mỗi tờ dính dấu của Gemini nên không dùng; nhịp chạy của kẻ cướp lặp lại hình 3, ong lặp hình 2. Prompt: `tmp/shots/scripture/gemini-2/prompt-ke-cuop.html`.
