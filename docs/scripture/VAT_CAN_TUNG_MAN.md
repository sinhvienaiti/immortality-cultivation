# Vật cản, trò của kẻ cướp và người dân từng màn

Chủ dự án, 02/01/2027: "mỗi map cần có sự đa dạng riêng, thiết kế riêng… kẻ cướp cũng phải tạo ra vật cản… màn liên quan đến thành, phố, thôn thì cần vẽ cảnh nhà và người khá nhiều, lại phải kèm các cử động như thật".

## Luật
- Từ đỏ: kẻ cướp gây ra một vật cản, gõ đúng thì chém. Từ tím: bẫy, gõ đúng thì nhảy qua. Từ thường vẫn chỉ để chạy.
- Thấy kẻ cướp trong khung thì chính hắn ra tay: **ném**, **đá** hoặc **giậm đất**. Hắn ở ngoài khung thì vật cản tự tới từ mép phải.
- Ba vật cản liền nhau luôn khác nhau. Hai màn bất kỳ trùng nhau nhiều nhất ba loại.
- Mỗi vật vỡ ra mảnh đúng chất liệu: sành, gỗ, rơm, vải, giấy, ruột quả, pha lê, cánh hoa, bùn.

| Màn | Ném | Đá | Giậm đất | Bẫy thấy được | Bẫy giấu |
|---|---|---|---|---|---|
| Dark pines | | bụi cho quạ, bướm, ong bay ra; khúc gỗ | mộc tinh | bẫy rừng cũ | bẫy rừng cũ |
| Lantern city | dưa hấu, xửng hấp, vò rượu, cá chép, cuộn lụa | thùng rượu, xe hàng | | sọt cam đổ, ghế dài | phiến đá lật |
| Cloud market | phi kiếm, bùa, lọ đan | tinh thạch, lò đan, cuộn kinh | rối gỗ | khay đan, trận pháp | cờ trận |
| Rice village | bí đỏ, bắp cải, củ cải, rổ tre | cuộn rơm, ngỗng, quạ | | bồ cào, vũng bùn | hố phủ rơm |
| Wisteria garden | chậu hoa, cá koi, ô giấy | cầu hoa, tổ ong, ong, bướm | hạc | rễ tử đằng, chậu nước | tấm cánh hoa |
| Moonlit palace | bình sứ, gương đồng, mặt nạ | trống đỏ, cầu vàng | sư tử đá | thảm cuộn, ngọc trai | gạch vàng lún |
| Hollow village | củ cải ma | chum mộ, bánh xe, quạ | đèn ma, ô ma, búp bê giấy, tinh linh | tay rễ, đầm lầy | ván mục |

## Người hai bên đường
Thành 12 người, trấn 9, thôn 9. Mỗi người sáu hình vẽ cả thân:
- Người làm việc: bốn hình vòng việc, một hình giật mình khi kẻ cướp lướt qua, một hình cười hoặc chỉ đường. Kiếm khách ngã thì người quanh đó cười.
- Người đi đường: sáu hình bước, tự đi trên đường với tốc độ riêng.
- Rút từng người trong túi: hết lượt mới gặp lại, và không ai gặp lại trong ba người liền.
- Họ tối hơn hai nhân vật chính một bậc và đứng mép trong của đường, nên không giành mắt với chữ.

## Chỗ sửa
- Số liệu: `src/scripture/swordsman/world/things.js`. Thêm một vật là thêm một dòng ở đây và một ô tranh.
- Cách vẽ: `props.js` (vật cản, bẫy), `folk.js` (người), `chase.js` (động tác kẻ cướp), `burst.js` (mảnh vỡ).
- Tranh riêng của màn nằm trong `cast-<màn>.png`, chỉ tải khi vào màn đó (0,7 tới 2,3 MB).
- Kiểm tra: `tests/scripture/things.test.ts`.

## Tham khảo
- Aladdin (Mega Drive), màn chợ Agrabah: lính và dân ném đồ trong chợ, hàng quán thành vật cản. Đã xem ảnh màn hình ở [Hardcore Gaming 101](https://www.hardcoregaming101.net/aladdin-sega-virgin/); đọc thêm [Inverse](https://www.inverse.com/gaming/aladdin-sega-genesis-30-year-anniversary), [Sega-16](https://www.sega-16.com/2014/03/behind-the-design-disneys-aladdin/).
- Chưa tìm được tài liệu tốt về đám đông trong game kiếm hiệp.

## Nguồn tranh
Gemini vẽ ngày 02/01/2027 từ tranh của chính mình, nền xanh. Tranh gốc ở `tmp/shots/scripture/rung/` (không vào git).
