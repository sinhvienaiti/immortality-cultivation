# Kiểm chứng xa121

Chỉ phần (a). Không sinh ảnh, không dựng VFX, không nối các điều khiển của phần (b), không làm phép đo phần (c). Khung xem thử chưa được duyệt mỹ thuật.

Mốc trước được chụp trước khi sửa mã. `cwebp` có sẵn tại `/opt/homebrew/bin/cwebp`. Dùng Chrome headless, profile riêng, một phiên qua `.local/bin/heavy.sh --gpu`; không dùng hồ sơ chủ máy. Dev có sẵn tại 3008 thuộc đúng thư mục game; khi tiến trình đó ngừng, mở Vite riêng tại 3018 và đóng sau kiểm tra. Không đóng tiến trình của người khác.

## Phép đo

Hai độ phân giải 1280×720 và 1920×1080, DPR 1, chất lượng Medium mặc định trên Apple M4. Mở trang `?debug=1`, Enter chọn tốc độ mặc định, Escape mở Pause. Chờ tài nguyên và font. Phép so ảnh cô lập menu trên nền `#080a0e`, tắt animation/transition bằng stylesheet chỉ trong phiên kiểm tra; không sửa CSS sản phẩm cho phép đo. Ảnh `context-*.png` giữ cảnh thực để kiểm tra khung trong game. Không dùng ảnh cảnh chuyển động để tuyên bố lệch toàn cảnh bằng 0.

Lần so đầu có lệch 69/255 chỉ trên đường hover của một hàng: vị trí chuột chưa đồng nhất với mốc. Chụp lại ảnh sau với chuột (821,197), đúng vị trí click thẻ tốc độ ban đầu; không thay mốc trước. Kết quả cuối lệch 0/255 và HTML trùng từng byte ở cả hai kích thước.

Góc nguồn 180×180 được thu về 96×96 bằng Lanczos, ghép alpha trên cùng nền rồi so RGB với bốn góc khung trong ảnh. Thứ tự trái-trên, phải-trên, trái-dưới, phải-dưới: 1,217918; 1,233435; 0,651837; 0,658420 /255, giống nhau ở cả hai kích thước. JSON có số đầy đủ và thống kê từng WebP. `round` theo ghi chú cạnh lặp trong JSON nguồn; `fill` giữ vùng giữa. Border trong suốt chỉ dành chỗ cho ảnh; không vẽ vật trang trí thay thế.

Không cờ: không class mới, không style mới trên panel, không request ảnh. Có cờ: trước mở 0 request; sau mở chỉ panel-frame.webp, HTTP 200; slice 180 fill; không console error, exception hoặc request 404.

## Test và giới hạn

Trước: 3142 qua, 3 bỏ qua. Sau: 3145 qua, 3 bỏ qua; 275 tệp qua, 2 tệp bỏ qua. `tsc --noEmit` thành công. Các kỳ vọng xa117/xa118 giữ nguyên. Test DOM dùng thư viện happy-dom đã có trong workspace shared/game-kit; không thêm dependency runtime. Phần canvas xem trước chữ được giả lập bằng DOM đã chụp để test menu không phụ thuộc canvas/font của Node; trình duyệt thật vẫn so toàn bộ innerHTML, không giả lập canvas.

Không có đánh giá mỹ thuật hoặc đồng ý bật mặc định. Chờ chủ duyệt xm80 để bật mặc định. Các điều khiển còn dùng giao diện hiện có, đúng phạm vi phần (a).

## Dọn phiên

Đã đóng Chrome và Vite do phiếu mở; runner tự xóa profile riêng. Không tạo chuỗi khung thô. Chạy capture-prune thử rồi --apply: công cụ từ chối thư mục owner-review với lý do `review-not-captures`, không xóa gì; giữ ảnh bằng chứng theo phiếu, không vượt cổng. Đã tái tạo INDEX.md.
