# NHẬT KÝ PHÁT TRIỂN DỰ ÁN (WORKLOG)

Dự án: **WorkPro-NEXTJS**  
Stack: **Next.js + React + TypeScript + Firebase**

---

## NGUYÊN TẮC LÀM VIỆC (WORKFLOW RULES)
1. **Tự động Commit**: Sau khi hoàn thành bất kỳ tính năng, sửa lỗi hoặc thay đổi nào, tiến hành cập nhật nhật ký này và tự động thực hiện commit Git với thông điệp rõ ràng, súc tích.
2. **Push Git**: **CHỈ thực hiện `git push` khi người dùng yêu cầu trực tiếp**. Tuyệt đối không tự ý push lên remote.
3. **Bảo mật**: Không bao giờ commit file chứa thông tin nhạy cảm (`.env.local`, file chứng thực riêng tư).

---

## LỊCH SỬ THAY ĐỔI & CẢI TIẾN

### [2026-09-07]
#### 1. Thiết lập môi trường dự án sau khi clone
- **Cài đặt thư viện**: Hoàn tất cài đặt toàn bộ dependencies (`node_modules`) từ `package-lock.json`.
- **Cập nhật `.gitignore`**: Bổ sung bỏ qua `node_modules/`, `.next/`, `.env*.local`, build caches và file cấu hình auto-generated để giữ repository sạch.
- **File mẫu môi trường**: Tạo file `.env.example` liệt kê đầy đủ các biến môi trường Firebase cần thiết.
- **Cấu hình môi trường**: Thiết lập file `.env.local` chứa thông tin kết nối Firebase (`aworkpro-appsviet`). Đã xác thực tạo static config cho admin report tự động thành công.

#### 2. Nâng cấp phiên bản Next.js mới nhất
- Nâng cấp **Next.js**: `^15.4.0` ➔ `^16.3.4` (kích hoạt Turbopack mặc định).
- Nâng cấp **React / React-DOM**: `^19.1.0` ➔ `^19.2.8`.
- Nâng cấp **eslint-config-next**: `^16.3.4`.
- Tự động đồng bộ cấu hình `tsconfig.json` tương thích với Next.js 16 và TypeScript mới.
- Kiểm tra chạy dev server: Khởi động thành công, nhận diện `.env.local` và sẵn sàng hoạt động tại `http://localhost:3000`.

#### 3. Tạo quy trình quản lý & nhật ký công việc
- Tạo file `WORKLOG.md` theo dõi chi tiết toàn bộ tiến trình thay đổi.
- Thiết lập quy tắc: Hoàn thành tính năng nào ➔ Tự động commit tính năng đó; chỉ push khi có yêu cầu.
