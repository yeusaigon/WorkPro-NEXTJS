# Tiện ích Chrome: ICC WorkFlow - Đồng bộ Lịch Công tác (v2.3.0)

Tiện ích mở rộng chuyên biệt cho Chuyên viên Trung tâm Thông tin - Truyền thông (ICC) - Trường ĐH Công nghiệp TP.HCM (IUH).

## Tính năng nổi bật
- Tự động nhận diện khi mở trang `https://icc.iuh.edu.vn/online/modules/lichcongtac/`.
- Tự động nhúng 2 nút thao tác nhanh lên thanh công cụ của trang:
  1. **Đẩy sang ICC WorkFlow**: Quét siêu tốc toàn bộ lịch công tác trong tháng được chọn, tự động gom sự kiện nhiều ngày liên tiếp, **tự động bỏ qua nội dung trùng lặp đã đồng bộ trước đó**, và nạp vào phần mềm ICC WorkFlow.
  2. **Xuất file Excel (.xlsx)**: Xuất trực tiếp tệp Excel chuẩn SheetJS (UTF-8 tiếng Việt hoàn hảo) có đầy đủ Ngày, Thứ, Giờ, Nội dung, Địa điểm, Phân công và Nhóm việc chuẩn ICC.

## An toàn & Bảo mật thông tin
- **Không yêu cầu quyền nhạy cảm**: `manifest.json` không xin quyền `cookies`, `tabs`, `history`, hay `<all_urls>`.
- **Giới hạn phạm vi chặt chẽ**: Chỉ chạy trên `https://icc.iuh.edu.vn/online/modules/lichcongtac/*`.
- **Xử lý 100% cục bộ trên trình duyệt**: Không gửi dữ liệu tới bất kỳ máy chủ trung gian hay bên thứ ba nào; truyền dữ liệu an toàn qua URL Hash (`#import_icc=...`) và `window.name`.

## Hướng dẫn cài đặt vào Google Chrome (30 giây)
1. Giải nén file `icc-workflow-extension.zip` vào một thư mục cố định trên máy tính.
2. Mở Google Chrome, truy cập địa chỉ: `chrome://extensions`.
3. Bật công tắc **Developer mode** (Chế độ nhà phát triển) ở góc trên bên phải.
4. Nhấp vào nút **Load unpacked** (Tải tiện ích đã giải nén) và chọn thư mục `icc-workflow-extension`.
5. Mở hoặc tải lại trang `https://icc.iuh.edu.vn/online/modules/lichcongtac/` để sử dụng ngay.
