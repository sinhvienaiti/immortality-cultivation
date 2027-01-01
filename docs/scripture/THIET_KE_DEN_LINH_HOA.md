# Kiếm khách chém đèn linh hỏa · Thiết kế

01/01/2027. Chủ dự án: "vệt chém cần đẹp hơn, nhìn vfx hơn… k thể để mỗi vệt mỏng như vậy"; "k thể chỉ để kiếm sĩ chém không khí… cần thiết kế dạng vật liệu hoặc thứ gì đó thật hay, đẹp, mỗi khi chém ra có hiệu ứng ngọn lửa… bay về bình exp". Người: vẽ liền cả người từng thế (ông duyệt cách này).

## Ý chính
Đèn lồng giấy trôi từ phải vào như một dòng hoa đăng. **Mỗi phím đúng chém đôi một chiếc.** Lửa bên trong thoát ra, cuộn một nhịp rồi bay qua đầu kiếm khách vào **bình hồ lô thủy tinh** bên trái. Hết từ là **đèn lớn** và đòn kết. Toàn cảnh đen xám; **chỉ lửa có màu**, nên mắt thấy ngay thứ mình kiếm được.
- Gõ sai: cục giấy vò bay vào đầu như cũ; đèn không vỡ, chỉ chao và tối đi.
- Ngừng gõ: dòng đèn trôi chậm, dập dềnh. Ngồi thiền: đèn lùi xa, lửa trong bình thở theo người.
- Chuỗi (flow) đổi lửa: ×1,0 cam son; từ ×1,5 vàng kim, lõi trắng; từ ×2,4 ngọc lam rực. Đổi dần 400 ms.
- Bình đầy theo phần lượt đã xong, không thêm số, không đổi luật thưởng. Chữ vẫn là thứ rõ nhất màn hình.

## Tách rời, để đổi được
Chủ dự án, 01/01/2027 tối: các dạng chém là việc chính, vật chém sẽ chọn sau. Năm phần độc lập: **người** (tờ sáu thế, không vẽ vật gì), **vệt chém** (mã và nét cọ), **vật chém** (một tờ tranh và `vfx/target.js`), **lửa**, **bình**. Chúng chỉ gặp nhau ở điểm chạm. Đổi vật chém không vẽ lại người. Đèn lồng là vật tạm.

## Học từ game khác
| Nguồn | Lấy |
|---|---|
| Muse Dash (https://en.wikipedia.org/wiki/Muse_Dash, https://gamingtrend.com/reviews/dash-dash-revolution-muse-dash-review/) | mục tiêu tới từ bên phải, một phím hạ một cái. Người chơi than chói mắt khi hiệu ứng quá dày: giữ vùng chữ sạch |
| Dead Cells (https://www.gamedeveloper.com/design/designing-each-of-the-50-weapons-in-i-dead-cells-i-to-feel-distinctive) | khựng hình và hạt theo game đối kháng |
| Zelda VFX (https://80.lv/articles/creating-stylized-combat-vfx-in-the-zelda-style/) | dải lưới cong, hoa văn trượt dọc, xói dần |
| "Light Sword", chủ dự án khen mạnh nhất (`docs/work/tasks/hoi-kiem-v17-light-sword.md`) | năng lượng có dòng chảy bên trong, lóe rất ngắn, dư âm cháy tan thành tàn lửa đổi màu |

Chỉ đọc bài và mô tả, chưa xem được phim của ba game đầu.

## Bảng pha
| Pha | Người chơi thấy | Thành phần | Môi trường (Environment) | Âm |
|---|---|---|---|---|
| 1. Tụ lực (Charge) | thế lấy đà của đòn sau; đèn kế tiếp đã trôi vào đúng tầm; vài tàn lửa bị hút về lưỡi | hình người, đèn, tàn lửa | đèn chao theo gió áo | tiếng phím hiện có |
| 2. Phóng (Release) | khung đầu sau phím: lưỡi kiếm đã vung, vệt bắt đầu quét | vệt chém | áo choàng, tàn lửa bị gió kéo theo | tiếng phím hiện có |
| 3. Bay (Travel) | vệt quét theo đúng mũi kiếm; sau đó lửa bay về bình | vệt chém; lửa, đuôi lửa, tàn | đèn khác dạt ra; kiếm khách được viền sáng khi lửa bay ngang | tiếng phím hiện có |
| 4. Va chạm (Impact), đèn nhỏ | đèn tách đôi theo đúng góc chém, mép cháy sáng, tia lửa bắn theo chiều chém | hai nửa đèn, tia, vụn giấy | vũng sáng dưới đất, đèn kế bên chao | tiếng phím hiện có |
| 4. Va chạm (Impact), đèn lớn | khựng 35 ms, chớp vệt ngang mảnh, quầng lửa bung, 4 ngọn lửa bay | như trên, lớn hơn | bụi mực dạt hai bên chân | tiếng phím hiện có |
| 5. Dư âm (Aftermath) | vệt xói từ đuôi, còn tàn lửa; giấy cháy dở rơi; bình nuốt lửa, phồng nhẹ, mực lửa dâng và sóng sánh | xói, tàn, bình | ánh bình hắt xuống đất | tiếng phím hiện có |

## Bảng thành phần
| Phần | Cách làm | Nguồn |
|---|---|---|
| Kiếm khách | phát hình vẽ liền người | `kiem-khach/lien-1/`, `kiem-khach/bo-2/` |
| Vệt chém | lưới quét theo đường mũi kiếm + shader nhiều lớp + hoa văn cọ vẽ tay | `kiem-khach/vat/co.png` |
| Đèn nhỏ, lớn và hai nửa | ảnh, code đặt, xoay, xé | `kiem-khach/vat/den.png` |
| Lửa bay, lửa trong đèn, lửa trong bình | 8 hình vẽ tay phát vòng, trộn hai hình kề, nhuộm màu bằng code | `kiem-khach/vat/lua.png` |
| Bình hồ lô | ảnh viền mực; lửa lỏng, sóng, ánh kính bằng shader | `kiem-khach/vat/binh.png` |
| Tia, vụn giấy, tàn, bụi mực | ảnh nhỏ, hạt | `kiem-khach/vat/co.png` |

## Cấm
- Vệt mỏng trơ, hoặc hình lưỡi liềm hiện ra một phát (ông chê 13/12, 23/12): vệt phải được VUNG ra theo tay, đậm đặc, có mép cắt sáng gắt.
- Ngôi sao, chùm sáng dán ở mũi kiếm (20/12). Vệt thẳng trắng như laze. Màn sương mờ thay cho kiếm khí.
- Lửa khối lớn vẽ bằng nhiễu thuần code (20/12). Vệt thứ hai bám cứng sau kiếm.
- Cộng sáng trên nền sáng: sẽ mất hình. Dùng trộn thường, có viền tối.
- Che chữ, chớp cả màn hình, rung trang.

## Hợp đồng giữa hai làn mã
Thế giới 1600 × 680 đơn vị, x giữa là 0, mặt đất y = 0 cách mép dưới 16, y lên trên. Kiếm khách đứng quanh x = −40, cao khoảng 250 cả nón. Miệng bình quanh (−560, 250). Đèn vào từ x = 860.
```
// vfx/show.js · làn B viết, làn A gọi
class Show {
  constructor(gl, picture, map)
  aim(hit:[x,y], big:boolean, left:number)  // điểm chạm của đòn SẮP tới; left: số đèn còn lại của từ
  strike(blow)   // ngay lúc bấm phím
  miss()
  rest(seated:boolean)
  energy(fill 0..1, flow 1..3)
  step(ms)       // ms đã trừ khựng hình
  back(night); front(night)  // vẽ sau lưng, trước mặt kiếm khách
  get hold(): number  // ms khựng hình đang xin, làn A dừng hình người chừng đó
}
blow = { contact:ms, path:[{t,tip:[x,y],grip:[x,y]}…], hit:[x,y], angle:độ, big, gap:ms }
```
Mỗi bên tự đặt lại program, buffer, texture, blend trước khi vẽ; trộn `ONE, ONE_MINUS_SRC_ALPHA`, màu đã nhân alpha.
