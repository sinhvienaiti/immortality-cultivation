# Nhân vật ra đòn theo phím: ý tưởng, chưa làm

**Đã chọn hướng A (01/01/2027).** Dạng người, trạng thái và cách làm chuyển động mới: [NHAN_VAT_DANG.md](NHAN_VAT_DANG.md), thay mục "Cách làm đề nghị" và dòng "Gõ sai" dưới đây.

Chủ dự án, 01/01/2027: một nhân vật ít màu nhưng cuốn hút, ra một chuỗi combo liên tục khi người chơi gõ, như con khỉ của Monkeytype nhưng là của riêng mình.

## Học từ game khác (đọc bài viết, chưa xem phim)
| Game | Điều dùng được |
|---|---|
| One Finger Death Punch | người que đơn giản nên làm được rất nhiều động tác; mỗi lần bấm là một đòn |
| Hi-Fi Rush | người chơi bấm lệch thì game co giãn đoạn lấy đà, để **điểm chạm** luôn rơi đúng nhịp; bấm lệch không bị phạt |
| God of War | đòn sau được phép cắt đòn trước ở một khung định sẵn, nên chuỗi không khựng |
| Devil May Cry | có bậc; lặp một đòn thì không lên bậc, nên chuỗi luôn đổi |
| Shadow Fight 2 | bóng đen trên nền, sức hút nằm ở chuyển động |

## Cách ghép với việc gõ
Gõ 60 WPM là 200 ms một phím, 120 WPM là 100 ms. Không đủ cho một đòn trọn vẹn, nên:
- Một phím đúng đưa nhân vật tới **tư thế chạm** kế tiếp ngay trong khung hình đó; đoạn nối co giãn theo nhịp gõ.
- Hết từ: đòn kết ngắn. Từ vàng: đòn kết riêng.
- Chuỗi 0–5: múa bút, quyền, kiếm, kiếm và thân pháp, ngự kiếm, kiếm trận. Surge: tuyệt chiêu.
- Gõ sai: khựng 150 ms, rồi nối lại từ thế thủ. Dừng gõ: thu thế, thở.
- Mỗi bậc 3–4 chuỗi, không lặp chuỗi vừa dùng.
- Đứng dưới hàng nghĩa, cao khoảng 200 px, một màu mực và một màu nhấn. Không che chữ; có nút tắt; giảm chuyển động thì đứng yên.

## Ba hướng
| | Hướng | Được | Mất |
|---|---|---|---|
| A | **Mặc Kiếm Khách**: kiếm khách bóng mực, dải lụa là màu nhấn | hợp tu tiên nhất, combo rõ | cần nhiều tư thế đẹp |
| B | **Mặc Hồ**: cáo mực nhỏ, đuôi là bút lông, viết rồi vẽ ra rồng | dễ thương, dễ nhớ như con khỉ | kém chất chiến đấu |
| C | **Trấn Mặc**: kiếm khách và yêu thú mực, mỗi từ hạ một con | giống trò chơi nhất | nhiều thứ động, dễ rối |

Đề nghị **A**.

## Cách làm đề nghị
Một bộ xương 3D, diễn đòn rồi kết xuất thành khung hình một màu (Blender). Vẽ bằng AI từng tư thế thì hơn 40 tư thế khó giữ cùng một người. Trước đó phải có ảnh nhân vật chủ dự án duyệt, theo cổng G10–G12 và `KHUNG_NHAN_VAT.md`. Việc này cần máy chính.
