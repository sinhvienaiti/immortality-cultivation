# Ghép kiếm khách vào màn gõ · 01/01/2027

Làn 2 · Vòng 3 · Phiếu `gpt-6.3-astra` high.

## Kết quả trên máy chính

Người điều phối xác nhận kiếm khách hiện đúng, `tsc` không báo lỗi và các bài kiểm thử của làn 2 đều đạt. Kịch bản Chrome `companion.mjs` đạt **17/18** trước vòng sửa này. Gõ sai khiến kiếm khách choáng, nghỉ 7 giây thì vào thiền. Blind giấu lỗi đúng cách. Khi giảm chuyển động, kiếm khách hiện tĩnh và chỉ vẽ một lần.

## Sửa phép đo

Chỉ `day-1440x900` trượt. Kịch bản lấy mốc khi hiệu ứng vào trang trong `page.ts` còn dịch cả vùng gõ 5 px trong 190 ms, nên tính nhầm phần dịch này vào `shift`.

Trong `scripts/scripture/companion.mjs`, `watchLayout` giờ chờ các hiệu ứng trên chính `.sa-stage` kết thúc rồi mới ghi vị trí chữ. Giữ nguyên ngưỡng `shift < 0,5 px` và mã trò chơi.

Node kiểm tra cú pháp đạt. Khi mô phỏng hiệu ứng chạy xong, bị hủy hoặc không chạy, cả ba trường hợp đều phát hiện chữ dịch thêm 1 px sau khi lấy mốc.

## Xác nhận

Người điều phối đã chạy lại trong Chrome sau khi sửa: **18/18 đạt**, chữ dịch 0 px ở cả sáu cảnh, trung vị khung hình 4,2 ms khi có và không có kiếm khách. Chưa thử bộ gõ tiếng Việt thật.
