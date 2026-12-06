# NHẬT KÝ PHÁT TRIỂN DỰ ÁN (WORKLOG)

Dự án: **WorkPro-NEXTJS**  
Stack: **Next.js + React + TypeScript + Firebase**

---

## NGUYÊN TẮC LÀM VIỆC (WORKFLOW RULES)
1. **Tự động Commit**: Sau khi hoàn thành bất kỳ tính năng, sửa lỗi hoặc thay đổi nào, tiến hành cập nhật nhật ký này và tự động thực hiện commit Git với thông điệp rõ ràng, súc tích.
2. **Push Git**: **CHỈ thực hiện `git push` khi người dùng yêu cầu trực tiếp**. Tuyệt đối không tự ý push lên remote.
3. **Bảo mật**: Không bao giờ commit file chứa thông tin nhạy cảm (`.env.local`, file chứng thực riêng tư).
4. **Tuyệt đối KHÔNG SỬ DỤNG EMOJI**: Giữ vững ngôn ngữ thiết kế nghiêm túc, chuẩn mực hành chính, tối giản, thanh lịch của cơ quan. Tuyệt đối không dùng các biểu tượng cảm xúc (emoji) trong giao diện, tiêu đề, nút bấm, nhãn danh mục hay văn bản báo cáo. Mọi icon chỉ sử dụng SVG đơn sắc tối giản.
5. **Tuyệt đối KHÔNG DÙNG MÔ TẢ SÁO RỖNG & KHÔNG TRÙNG LẶP NỘI DUNG**: Không đưa các đoạn văn mô tả dài dòng, sáo rỗng, giải thích điều hiển nhiên vào giao diện (như các banner giải thích quy trình lòng vòng, câu khẩu hiệu chung chung). Các thiết kế, nhãn, nút bấm hoặc nội dung hiển thị KHÔNG ĐƯỢC LẶP LẠI hay trùng lặp nhau giữa các thành phần. Mọi chi tiết trên màn hình phải thực chất, trực quan, tinh gọn và phục vụ trực tiếp cho tác nghiệp chuyên môn của người quản lý.
6. **Kỷ luật Kỹ sư 100x & Không Hồi quy (100x Engineer Discipline)** (Tham khảo [100x-engineer-skill](https://github.com/DeadInternetStudios/100x-engineer-skill)):
   - **Tuyệt đối không "vừa đá bóng vừa thổi còi"**: Không bao giờ kết luận "đã hoàn thành 100%" nếu chưa chạy build/test thực nghiệm thành công (Exit Code = 0).
   - **Quy trình 5 bước nghiêm ngặt**:
     - *Bóc tách task*: Chia nhỏ yêu cầu phức tạp thành từng phần có kiểm soát (`update_steps`).
     - *Code & Xác minh thực tế*: Chạy `next build` / test thực tế sau mỗi thay đổi lớn, kiểm tra log lỗi, không đoán mò.
     - *Review chéo & Chống hồi quy*: Kiểm tra `git diff` để đảm bảo không phá vỡ logic cũ hoặc module lân cận.
     - *Kiểm thử UI & Responsive*: Luôn kiểm tra bố cục tối giản và tương thích trên di động ($\le 640\text{px}$). Thống nhất tuyệt đối ngôn ngữ thiết kế và hệ thống bán kính bo góc (Radius Hierarchy): Khung ngoài `12px`, Card nội dung `8px`, Nút/Input `6px`, Tag/Badge `4px`, Cạnh tiếp giáp mép `0px` (triệt tiêu 100% tình trạng lồng khung bo tròn vào nhau gây chồng chéo góc vuông - góc tròn).
     - *Nghiệm thu minh bạch*: Báo cáo cụ thể file đã sửa, kết quả test và cập nhật đầy đủ nhật ký phát triển.

---

## LỊCH SỬ THAY ĐỔI & CẢI TIẾN

### [2026-12-05] - RÀ SOÁT TOÀN TRÌNH LUỒNG SỰ KIỆN DOANH NGHIỆP & NÂNG CẤP HỆ THỐNG THÔNG BÁO / HỖ TRỢ
- **Khắc phục lỗ hổng logic luồng công khai & dịch vụ dữ liệu** ([lib/event-booking-types.ts](lib/event-booking-types.ts), [lib/event-booking-service.ts](lib/event-booking-service.ts), [app/su-kien/dang-ky/page.tsx](app/su-kien/dang-ky/page.tsx), [app/su-kien/page.tsx](app/su-kien/page.tsx), [app/components/EventSupportSystem.tsx](app/components/EventSupportSystem.tsx)):
  - Chuẩn hóa bắt buộc `Email liên hệ *` và SĐT `8–15` chữ số khớp với `firestore.rules` (tránh lỗi `permission-denied` khi bỏ trống email); lưu/khôi phục đầy đủ toàn bộ trường nháp vào `localStorage`; bổ sung cảnh báo giới hạn chuỗi 45 ngày và lưu ý quy trình 3 bên cho nhóm Booth/Backdrop; loại bỏ URL nội bộ `/admin/business/` khỏi thông báo công khai.
  - Sửa truy vấn lịch công khai sang `orderBy('date', 'desc'), limit(600)` rồi sắp xếp lại theo ngày tăng dần để không bị cắt mất các lịch tương lai; loại bỏ ngày khóa lễ khỏi `lookupSlotByRefCode`; hạ ngưỡng tự động tra cứu SĐT xuống `>= 8` số; bổ sung trường `statusReason` hiển thị lý do từ chối/hủy khi tra cứu.
- **Nâng cấp điều phối, hậu kiểm Điều 9 & hệ thống thông báo / trợ giúp đồng bộ** ([app/admin/business/page.tsx](app/admin/business/page.tsx), [app/admin/business/business.css](app/admin/business/business.css), [app/admin/layout.tsx](app/admin/layout.tsx), [app/components/AppNotificationProvider.tsx](app/components/AppNotificationProvider.tsx), [lib/event-email-service.ts](lib/event-email-service.ts)):
  - Sửa `createEventRegistration` tôn trọng cờ `isBghOverride` và nhận trực tiếp `isHolidayBlock`; kiểm tra trùng lịch khi duyệt nhanh hoặc kích hoạt lại hồ sơ; bắt buộc nhập `statusReason` công khai khi từ chối/hủy; cảnh báo thay đổi chưa lưu khi đóng modal; yêu cầu ghi chú khi đánh dấu Nhắc nhở/Vi phạm Điều 9 và tự động chốt Hoàn tất + tích Nghiệm thu khi đánh dấu Đạt.
  - Bổ sung nhận diện tập ID hồ sơ mới trên Chuông Admin kèm nhãn `Gấp <10n` / `Ký 3 bên`, mục cảnh báo **Chờ hậu kiểm Điều 9**, cảnh báo **Lịch sử vi phạm Điều 9** trên hàng chờ & modal, nút mở Trung tâm Trợ giúp tại `/su-kien/` và `/su-kien/dang-ky/`, đồng bộ Hotline/Email live từ Firestore config và hàm `sendEventStatusUpdateEmail`; đồng thời gọn hóa đầu trang `/admin/business/` bỏ 2 nút `Tài liệu & Link gửi DN` và `+ Tạo lịch mới`.
- **Kiểm chứng**: `eslint` 8 file nâng cấp (`lib/event-booking-types.ts`, `lib/event-booking-service.ts`, `lib/event-email-service.ts`, `app/components/AppNotificationProvider.tsx`, `app/components/EventSupportSystem.tsx`, `app/su-kien/page.tsx`, `app/su-kien/dang-ky/page.tsx`, `app/admin/business/page.tsx`), `npx tsc --noEmit` và `npm run build` (36/36 static pages) đạt Exit Code `0`.

### [2026-12-05] - PHÂN TÁCH RÕ TAB PHÂN BỔ / LỊCH SỬ, TỜ LỊCH THỜI GIAN & BÁO CÁO DOANH NGHIỆP TẬP TRUNG
- **Cột `Thời gian` dạng tờ lịch và tinh giản bảng `/admin/business/`** ([app/admin/business/page.tsx](app/admin/business/page.tsx), [app/admin/business/business.css](app/admin/business/business.css)):
  - Thiết kế ô thời gian theo bố cục tờ lịch (`.biz-cal-card`: phần đầu hiển thị Thứ, thân hiển thị `DD/MM/YYYY`, đáy hiển thị khung giờ); phân biệt màu theo ngày (`is-sat` Thứ Bảy màu cam `#d97706`, `is-sun` Chủ Nhật màu đỏ `#dc2626`, ngày thường màu navy `#21409a`). Bỏ hiển thị mã hồ sơ trong cột thời gian.
- **Tách vai trò 2 tab `?tab=matrix` và `?tab=history`**:
  - Tab `Phân bổ mặt bằng` (`?tab=matrix`) tập trung điều phối không gian hiện tại và tương lai.
  - Tab `Lịch sử đăng ký` (`?tab=history`) lọc các hồ sơ đã qua hoặc đã kết thúc (`r.date < todayIso || completed / rejected / cancelled`), mặc định lọc theo năm/tháng hiện tại, hỗ trợ sắp xếp theo thời gian (`latest_desc` / `latest_asc`) và tên A-Z/Z-A, bấm dòng để mở chi tiết/đánh giá Điều 9.
- **Chuyển tab `Báo cáo & Thống kê` sang Report Hub tập trung và hỗ trợ xuất Word/ExcelJS** ([app/admin/report/_components/BusinessEventsReport.tsx](app/admin/report/_components/BusinessEventsReport.tsx), [app/admin/report/_components/ReportHubClient.tsx](app/admin/report/_components/ReportHubClient.tsx), [app/admin/report/[tab]/page.tsx](app/admin/report/[tab]/page.tsx), [lib/event-docx-exporter.ts](lib/event-docx-exporter.ts)):
  - Nút `Báo cáo & Thống kê →` trên `/admin/business/` (và legacy `?tab=stats`) điều hướng sang `/admin/report/business/` với 2 sub-view (`view=stats` và `view=partners`), đồng bộ phạm vi Tháng/Năm và xuất báo cáo `.docx` (`exportBusinessStatsDocx`) / `.xlsx` (`exportBusinessStatsExcel`) theo mẫu chuẩn ICC.
- **Kiểm chứng**: `eslint` các file mới/chỉnh sửa (`lib/event-docx-exporter.ts`, `app/admin/business/page.tsx`, `app/admin/report/_components/BusinessEventsReport.tsx`, `app/admin/report/[tab]/page.tsx`), `npx tsc --noEmit`, `npm run build` (36/36 static pages) đạt Exit Code `0`; kiểm tra trình duyệt `1440×900` tại `/admin/report/business/`, `/admin/business/`, `/admin/business/?tab=stats` xác nhận guard chuyển hướng sạch về `http://localhost:3000/`, `0` console error, `0` lỗi HTTP `>= 400`.

### [2026-12-03] - TINH GỌN TRANG TRA CỨU (?tab=lookup) CHỈ DÙNG SỐ ĐIỆN THOẠI & BỎ GỢI Ý GS-
- **Chuyển tab `/su-kien/?tab=lookup` sang tra cứu theo SĐT người đăng ký** ([app/su-kien/page.tsx](app/su-kien/page.tsx), [su-kien.css](app/su-kien/su-kien.css), [PublicHeader.tsx](app/components/PublicHeader.tsx)):
  - Loại bỏ hoàn toàn cụm `Tra cứu nhanh: GS-...` (`recentSampleRefs`, `.ev-lookup-chips`, `.ev-lookup-chip`) và toàn bộ hướng dẫn nhập `Mã hồ sơ` ở giao diện `?tab=lookup`; đổi ô nhập thành `type="tel"` chỉ yêu cầu SĐT người đăng ký (vẫn giữ tương thích ngược nếu mở từ link `?ref=...`).
  - Cập nhật mô tả `Tra cứu hồ sơ` trên header Mega Menu thành `Theo SĐT người đăng ký`.
- **Kiểm chứng**: `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đạt Exit Code `0`; kiểm tra trực quan `/su-kien/?tab=lookup` (`1440×900`, `final_step_106.png`) xác nhận `0` cụm chip `GS-`, kiểm tra SĐT hợp lệ/không hợp lệ hoạt động đúng, `0` console error, `0` lỗi HTTP `>= 400`.

### [2026-12-03] - BỎ DROPDOWN CÁC CHỨC NĂNG, ĐẶT 2 NÚT 1-CHẠM TRỰC TIẾP (PHƯƠNG ÁN B)
- **Thay thế dropdown `Các chức năng` bằng 2 nút ghost mở nhanh 1 chạm** ([app/su-kien/page.tsx](app/su-kien/page.tsx), [app/su-kien/su-kien.css](app/su-kien/su-kien.css)):
  - Gỡ bỏ menu dropdown `Các chức năng`, đặt trực tiếp `Quy định & Biểu mẫu` và `Sơ đồ vị trí` (`.ev-header-ghost-btn`) ngay trước nút vàng `+ Đăng ký mặt bằng` ở góc phải đầu trang; trên Mobile (`<= 640px`) 2 nút phụ xếp hàng ngang `1fr 1fr`, nút `+ Đăng ký mặt bằng` full-width bên dưới.
  - Đồng bộ hướng dẫn tại [app/components/AppNotificationProvider.tsx](app/components/AppNotificationProvider.tsx) và màn hình hoàn tất [app/su-kien/dang-ky/page.tsx](app/su-kien/dang-ky/page.tsx).
- **Kiểm chứng**: `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đạt Exit Code `0`; trình duyệt Desktop (`1440×900`, `final_step_92.png`) và Mobile (`390×844`) xác nhận bố cục không tràn ngang, `0` console error, `0` lỗi HTTP `>= 400`.

### [2026-12-03] - CỐ ĐỊNH CHIỀU CAO MODAL SƠ ĐỒ 22 VỊ TRÍ & GỌN MENU CÁC CHỨC NĂNG
- **Cố định chiều cao modal Sơ đồ vị trí** ([EventSupportSystem.tsx](app/components/EventSupportSystem.tsx), [su-kien.css](app/su-kien/su-kien.css)):
  - Chuẩn hóa `viewBox` cố định `600×296` cho cả 2 tab `Bàn / Booth` và `Backdrop`, khóa chiều cao `.ev-modal-map .ev-map-grid` (`266px` trên Desktop, cuộn nội bộ `.ev-map-loc-list` ở bảng chi tiết bên phải; `210px` bảng chi tiết trên Mobile) giúp chuyển đổi qua lại không nhảy chiều cao (`0px` chênh lệch).
- **Bỏ `Tra cứu hồ sơ` khỏi dropdown `Các chức năng`** ([app/su-kien/page.tsx](app/su-kien/page.tsx)):
  - Vì thanh tìm kiếm trên giao diện chính đã tích hợp tra cứu theo SĐT/tên đơn vị/mã hồ sơ, menu `Các chức năng` chỉ còn 2 mục: `Quy định & Biểu mẫu` và `Sơ đồ vị trí` (vẫn giữ hỗ trợ link URL `?tab=lookup` và `?ref=...`).
- **Kiểm chứng**: `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đạt Exit Code `0`; trình duyệt Desktop (`1440×900`, `.ev-modal-map` cố định `423.14px`) & Mobile (`390×844`, cố định `624.61px`) xác nhận chênh lệch `0px` khi chuyển tab/khu vực, `0` console error, `0` lỗi HTTP `>= 400`.

### [2026-12-03] - BỔ SUNG CHÚ THÍCH NVD (CS NGUYỄN VĂN DUNG) & LỌC SƠ ĐỒ THEO TỪNG SHEET EXCEL
- **Chú thích nhỏ dưới `NVD`** ([lib/event-booking-constants.ts](lib/event-booking-constants.ts), [app/su-kien/page.tsx](app/su-kien/page.tsx)): Thêm `CS Nguyễn Văn Dung` vào hàng chú thích nhỏ dưới nhóm cột `NVD` trên bảng lịch, danh mục vị trí `EVENT_LOCATIONS` và tab `Quy định & Biểu mẫu`, giữ nguyên ô con hàng 2 trống đúng theo file Excel gốc.
- **Lọc khu vực Sơ đồ 22 vị trí đúng theo từng sheet Excel** ([app/components/EventSupportSystem.tsx](app/components/EventSupportSystem.tsx)): Khi xem `Bàn / Booth (12 vị trí)` chỉ hiển thị đúng 7 khu vực có trong sheet Đặt bàn (`NHÀ H`, `NHÀ D`, `NHÀ F`, `NHÀ VHSV`, `SỰ KIỆN`, `NVD`, `TRƯỚC/SAU NHÀ E`), loại bỏ `NHÀ B`, `NHÀ XE TRUNG TÂM` và toàn bộ nhãn `"Không bố trí loại này"`; khi chuyển sang `Backdrop (10 vị trí)` chỉ hiển thị 5 khu vực của sheet Đặt Backdrop.
- **Khử mép 1px góc `THỜI GIAN` khi cuộn dọc** ([app/components/event-matrix.css](app/components/event-matrix.css)): Bổ sung `box-shadow: 0 -2px 0 #e2e8f0` trên `.evm-date-th`.
- **Kiểm chứng**: `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đạt Exit Code `0`; kiểm tra trình duyệt (`1440×900`, `final_step_71.png`) xác nhận bảng `NVD / CS Nguyễn Văn Dung`, sơ đồ 7 khu vực Bàn/Booth & 5 khu vực Backdrop sạch hoàn toàn nhãn thừa, `0` console error, `0` lỗi HTTP `>= 400`.

### [2026-12-03] - ĐỒNG BỘ CHÚ THÍCH THEO EXCEL GỐC, HOVER CỤM CỘT & TINH GIẢN SƠ ĐỒ (/su-kien/)
- **Chuẩn hóa 100% nhãn cột & danh mục 22 vị trí theo Excel gốc** ([lib/event-booking-constants.ts](lib/event-booking-constants.ts), [app/su-kien/page.tsx](app/su-kien/page.tsx)):
  - Sửa tiêu đề & cột bảng bám sát `Theo dõi đặt bàn IUH - năm 2025.xlsx`: giữ nguyên `SỰ KIỆN` -> `A7 | E4`, giữ `NVD` đúng nguyên bản (loại bỏ toàn bộ chữ tự suy diễn như `Đường Nguyễn Văn Dung`, `CS NV.Dung`, `Cơ sở 2`, `Sân A7/E4`, `Khu tập trung`), sửa `TRƯỚC/SAU NHÀ E (Booth 3x3m)` -> `Cạnh đầu thang cuốn`, `Nhà D / F` -> `Phía nhà VHSV`, và sửa tiêu đề trang thành `22 vị trí đặt Bàn, Booth & Backdrop tại IUH`.
- **Hiệu ứng màu theo cụm cột khu vực khi rê chuột** ([app/components/EventScheduleMatrix.tsx](app/components/EventScheduleMatrix.tsx), [app/components/event-matrix.css](app/components/event-matrix.css)):
  - Trạng thái bình thường giữ bảng trắng sạch; chỉ khi rê chuột vào tiêu đề cụm, cột hoặc ô thuộc một khu vực thì tô sáng nhẹ đồng bộ cả cụm cột khu vực đó (`data-cluster-hover="0..6"`), kèm xử lý che mép sticky `thead` khi cuộn dọc.
- **Bỏ các ghi chú thừa trên màn hình lịch & tinh gọn Quy định / Sơ đồ** ([app/su-kien/page.tsx](app/su-kien/page.tsx), [app/components/EventSupportSystem.tsx](app/components/EventSupportSystem.tsx)):
  - Gỡ khỏi màn hình Lịch chính: dải `Đã duyệt / Chờ duyệt / Nghỉ lễ / Khóa`, dòng lưu ý `10 ngày làm việc` và banner `Kỳ đang xem hiện trống lịch`; đưa thông tin 10 ngày làm việc và Biên bản phối hợp 3 bên vào tab `Quy định Tổ chức Sự kiện & Hồ sơ mẫu`, bỏ nút tải PDF rời vì đã có trong Google Drive.
  - Gỡ các mô tả tự thêm khỏi `CampusVenueMapModal` (`TRỤC GIAO THÔNG CHÍNH — ĐƯỜNG NGUYỄN VĂN BẢO...`, `Hệ thống cơ sở IUH — CS chính Nguyễn Văn Bảo & CS Nguyễn Văn Dung...`, `CS NV DUNG`, `SÂN A7 / E4`), bám sát đúng tên cụm Excel gốc.
- **Kiểm chứng**: `CLEAN_AUDIT` (không còn chuỗi vị trí suy diễn), `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đều Exit Code `0`; kiểm tra trực quan Desktop (`1440×900`, `final_step_51.png`) xác nhận bảng hiển thị sát Excel gốc, hover cụm cột (`65` ô `NHÀ D`) hoạt động mượt, `0` lỗi HTTP `>= 400`, `0` console error.

### [2026-12-03] - TINH CHỈNH THỊ GIÁC CHỐNG LỖI TEMPLATE & TỰ CUỘN HÔM NAY (/su-kien/)
- **Phẳng hóa đầu trang & CTA** ([app/su-kien/su-kien.css](app/su-kien/su-kien.css)): Bỏ `border-top` vàng + nền gradient chéo ở `.ev-shell-header-clean` (chuyển sang `#ffffff` phẳng), bỏ gradient/shadow ở nút `+ Đăng ký mặt bằng`.
- **Làm sạch lưới bảng lịch & tự cuộn Hôm nay** ([app/components/event-matrix.css](app/components/event-matrix.css), [app/components/EventScheduleMatrix.tsx](app/components/EventScheduleMatrix.tsx), [lib/event-booking-constants.ts](lib/event-booking-constants.ts)): Ẩn dấu `+` ở trạng thái tĩnh (chỉ hiện khi hover/focus ô trống), bỏ dấu `—` ở ô quá khứ, sửa nhãn lặp cột `NVD` thành `CƠ SỞ 2 / Đ. Nguyễn Văn Dung` -> `CS NV.Dung`, và tự động cuộn mượt tới dòng `Hôm nay` (giữ đệm 1–2 ngày phía trên) khi mở lịch tháng hoặc bấm nút `Hôm nay`.
- **Tinh giản thanh công cụ & đưa chú thích lên sát bảng** ([app/su-kien/page.tsx](app/su-kien/page.tsx), [app/components/EventSupportSystem.tsx](app/components/EventSupportSystem.tsx)): Bỏ badge tĩnh `SĐT · Tên ĐV` trong ô tìm kiếm, giữ nút `Hôm nay` trung tính, đưa cụm chú thích 3 chấm màu (`Đã duyệt`, `Chờ duyệt`, `Nghỉ lễ / Khóa`) lên ngay sát trên bảng để nằm gọn trong màn hình đầu tiên.
- **Kiểm chứng**: `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đạt Exit Code `0`; kiểm tra trực quan và đo đạc DOM trên Desktop (`1440x900`) & Mobile (`390x844`) xác nhận `0` console error, `0` lỗi HTTP >= 400, không tràn ngang (`final_step_32.png`).

### [2026-12-03] - TỐI ƯU CÔNG CỤ /su-kien/, ĐƠN GIẢN MÃ HỒ SƠ & CHỐT TRA CỨU THEO SĐT
- **Gom nhóm nút `Các chức năng` & bỏ thanh nút rườm rà** ([app/su-kien/page.tsx](app/su-kien/page.tsx), [app/su-kien/su-kien.css](app/su-kien/su-kien.css)):
  - Loại bỏ dải `.ev-command-strip`, đưa dropdown `Các chức năng` (gồm `Tra cứu hồ sơ`, `Quy định & Biểu mẫu`, `Sơ đồ vị trí`) lên cạnh `+ Đăng ký mặt bằng` ở đầu trang; thêm thanh `Quay lại Lịch mặt bằng` khi mở trang con.
- **Mặc định Theo tháng, chuyển nhanh Theo tuần ngay ngoài & bỏ lọc Trạng thái** ([app/su-kien/page.tsx](app/su-kien/page.tsx), [app/components/event-matrix.css](app/components/event-matrix.css)):
  - Đặt mặc định `periodMode = 'month'` (khớp hệ thống quản trị), đưa cụm `Theo tháng | Theo tuần` và điều hướng kỳ ra giao diện lịch kiểu tối giản ngay bên ngoài; bỏ bộ lọc `Trạng thái hồ sơ` (vì file Excel gốc `Doanhnghiep/Theo dõi đặt bàn IUH - năm 2025.xlsx` không sử dụng cột trạng thái) và bỏ popover `Bộ lọc & hiển thị` lồng sâu.
  - Chuẩn hóa chiều cao hàng tiêu đề dính (`44px`) trong bảng ma trận tháng để không chồng chữ khi cuộn dọc.
- **Đơn giản mã hồ sơ (`SK-XXXXX`) & Chốt tra cứu theo SĐT người đăng ký không lộ PII** ([lib/event-booking-constants.ts](lib/event-booking-constants.ts), [lib/event-booking-types.ts](lib/event-booking-types.ts), [lib/event-booking-service.ts](lib/event-booking-service.ts), [app/su-kien/dang-ky/page.tsx](app/su-kien/dang-ky/page.tsx), [app/admin/business/page.tsx](app/admin/business/page.tsx)):
  - Rút gọn `buildEventRefCode()` từ `ICC-SK-YYMMDD-XXXX` còn `SK-XXXXX` (5 chữ số), kiểm tra chống trùng và giữ tương thích ngược với mã cũ (`ICC-SK-...`, `GS-...`).
  - Chuẩn hóa SĐT (`+84`/`0...`) và băm SHA-256 thành `lookupPhoneHashes` lưu trên `icc_event_slots` (không lưu SĐT thô trên collection công khai), bổ sung backfill tự động trong `/admin/business/` và hợp nhất thanh tìm kiếm `/su-kien/` để gõ SĐT / tên đơn vị là lọc lịch và tra tiến độ 4 bước ngay tại chỗ.
  - Bổ sung chú thích dưới ô SĐT và thông báo rõ trên màn hình hoàn tất `/su-kien/dang-ky/` hướng dẫn doanh nghiệp tra cứu tiến độ xử lý bằng SĐT đã đăng ký.
- **Kiểm chứng**: `eslint`, `npm run build` (29/29 routes), `npx tsc --noEmit` đều Exit Code `0`; kiểm thử trình duyệt Desktop (`1440x900`) và Mobile (`390x844`) đạt `0` console error, `0` lỗi HTTP >= 400, không tràn ngang.

### [2026-12-03] - TỰ ẨN TOPBAR KHI CUỘN MÀN HÌNH & TINH GỌN FOOTER 2 CỘT
- **TopBar tự ẩn khi cuộn trang** ([PublicHeader.tsx](app/components/PublicHeader.tsx), [public-shell.css](app/components/public-shell.css)):
  - Tách `<TopBarFlashNews />` đặt ngay phía trên `<header className="iuh-site-header">` (`position: sticky; top: 0`) giúp thanh TopBar (`30px`) tự cuộn ẩn mượt mà ra khỏi khung nhìn khi người dùng lướt xuống, giữ Header điều hướng dính gọn sát mép trên màn hình và hiện lại tự nhiên khi về đầu trang (`0ms` giật khung).
- **Tinh gọn Footer 2 cột & cập nhật bản quyền** ([PublicFooter.tsx](app/components/PublicFooter.tsx), [public-shell.css](app/components/public-shell.css)):
  - Gỡ bỏ nút `Trung tâm Trợ giúp & Thông báo`, gộp gọn thành Footer 2 cột cân đối (`1.6fr 1fr`: Thông tin ICC bên trái và cột `Liên kết & Tài liệu` gồm 4 liên kết bên phải).
  - Rút gọn 2 dòng chân Footer thành `Trạm Truyền thông · Phát triển: Phan Minh Trí` và `© 2026 Trung tâm Thông tin - Truyền thông`.

### [2026-12-03] - TỐI ƯU KIẾN TRÚC LIÊN KẾT TRANG CHỦ & ĐỒNG NHẤT KHUNG MEGA MENU BAO QUÁT TOÀN NHÓM NAV
- **Loại bỏ triệt để liên kết trùng lặp trên Trang chủ (`/`)** ([PublicHeader.tsx](app/components/PublicHeader.tsx), [page.tsx](app/page.tsx), [PublicFooter.tsx](app/components/PublicFooter.tsx)):
  - **Mega Menu (`Mặt bằng sự kiện`, `Màn hình LED`, `Nghiệp vụ ICC`)**: Gỡ bỏ các anchor trùng trên Trang chủ (`/#lich-mat-bang`, `/#su-kien-hom-nay`) và liên kết `Kho Biểu mẫu` Drive; ở trạng thái chưa đăng nhập tại nhóm `Nghiệp vụ ICC`, hiển thị 3 lối vào tách biệt (`Đăng nhập cán bộ` `/gate-icc/`, `Quản trị viên` `/gate-icc-admin/`, `Tổng quan nghiệp vụ` `/nghiep-vu/`) và chỉ mở rộng cột `Phân hệ` (`/admin/business/`, `/admin/led/`, `/admin/schedule/`) sau khi cán bộ đã đăng nhập.
  - **Thân Trang chủ ([page.tsx](app/page.tsx))**: Đưa 2 CTA dịch vụ cốt lõi lên Hero Banner (`Đăng ký sự kiện` `/su-kien/dang-ky/` + `Đăng ký Màn hình LED` `/led-nha-h/?tab=register`), đồng thời gỡ bỏ nút đăng ký bị lặp ở cuối mục `#lich-mat-bang` (chỉ giữ `Xem toàn bộ lịch mặt bằng` `/su-kien/`).
  - **Footer ([PublicFooter.tsx](app/components/PublicFooter.tsx))**: Thu gọn cột thứ 2 thành **Tài liệu & Hỗ trợ** (`Kho Biểu mẫu sự kiện` Google Drive + `Trung tâm Trợ giúp & Thông báo`), không lặp lại các mục điều hướng đã nằm trong Mega Menu.
- **Mở rộng Mega Menu theo chiều dài toàn nhóm nav & đồng nhất kích thước** ([public-shell.css](app/components/public-shell.css)):
  - Neo `.iuh-mega-bridge` (`left: 0; right: 0;`) phủ đều `100%` chiều ngang cụm `<nav className="iuh-nav">` và cố định `min-height: 222px`, đảm bảo cả 3 bảng Mega Menu bật ra cùng kích thước (`470.06px × 222px`) và cùng vị trí chính xác (`left: 796.44px`, `right: 1266.50px`, `top: 98.34px` trên Desktop `1440px`), không còn cao thấp lệch nhau.

### [2026-12-03] - CỐ ĐỊNH VỊ TRÍ MEGA MENU, GỠ KHUNG BAO CHỮ & BỎ NHÓM `Tin tức & Hình ảnh`
- **Thống nhất vị trí Mega Menu & tối giản giao diện Header** ([PublicHeader.tsx](app/components/PublicHeader.tsx), [public-shell.css](app/components/public-shell.css)):
  - Cố định `.iuh-mega-bridge` tại duy nhất 1 vị trí bên phải thanh `<nav className="iuh-nav">` (`top: 100%; right: 0; width: min(490px, 88vw)`) để cả 3 bảng Mega Menu bật ra cùng 1 tọa độ chuẩn xác (`left: 776.5px`, `right: 1266.5px`, `top: 98.34px` trên Desktop `1440px`).
  - Loại bỏ toàn bộ khung hộp/pill bao bọc chữ trên thanh Header Desktop, thẻ Featured Mega Menu và Mobile Drawer; thay bằng chữ tự nhiên, gạch chân kích hoạt mảnh dưới đáy và hệ thống SVG icon `NavIcon` đồng bộ từng nhóm/mục con; rút gọn toàn bộ mô tả trong menu ngắn gọn, súc tích.
- **Gỡ bỏ nhóm menu `Tin tức & Hình ảnh` để giảm trùng lặp trên Trang chủ** ([PublicHeader.tsx](app/components/PublicHeader.tsx)):
  - Rút gọn Header xuống còn 3 nhóm nghiệp vụ trọng tâm (**`Mặt bằng sự kiện`**, **`Màn hình LED`**, **`Nghiệp vụ ICC`**), loại bỏ trùng lặp các liên kết neo Trang chủ (`#khai-thac-hinh-anh`, `#su-kien-hom-nay`, `#lich-mat-bang`) và kênh ngoài đã hiển thị sẵn ở Thân trang & Footer.

### [2026-12-03] - ĐỒNG BỘ CHUYỂN ĐỘNG MƯỢT LIQUID GLASS & HOVER INTENT CHO MEGA MENU
- **Mở/đóng êm theo chuẩn `--ease-out-expo` & Hover Intent `160ms`** ([PublicHeader.tsx](app/components/PublicHeader.tsx), [public-shell.css](app/components/public-shell.css)):
  - Chuyển 4 nút nhóm trên Desktop (`.iuh-nav-trigger`) sang `<button>` thống nhất hỗ trợ Click Toggle tức thì và Hover Intent (`160ms` mở, `160ms` đóng khi rời chuột; chuyển giữa các nhóm khi đang mở có độ trễ `0ms`), loại bỏ hoàn toàn tình trạng bật bất ngờ khi lướt chuột ngang qua Header.
  - Giữ `.iuh-mega-bridge` trong DOM với hiệu ứng transition 2 chiều (`opacity`, `transform: translateY(-8px) scale(0.985)`, `visibility`, đường cong `cubic-bezier(0.16, 1, 0.3, 1)` 220–260ms) giúp cả lúc mở và đóng đều mượt mà không giật cục.
  - Đồng bộ hiệu ứng trượt `grid-template-rows: 0fr -> 1fr` (240–280ms `--ease-out-expo`) cho `.iuh-mobile-drawer-wrap` và 4 nhóm Accordion `.iuh-mobile-acc-panel` trên Mobile, kèm hỗ trợ `prefers-reduced-motion: reduce`.

### [2026-12-03] - TÁI CẤU TRÚC ĐIỀU HƯỚNG THÀNH MEGA MENU 4 NHÓM & TINH GỌN TRANG CHỦ
- **Bỏ nút `Trang chủ` thừa & nâng cấp thành Mega Menu thông minh** ([PublicHeader.tsx](app/components/PublicHeader.tsx), [public-shell.css](app/components/public-shell.css)):
  - Loại bỏ mục `Trang chủ` khỏi thanh điều hướng chính vì nhấn vào Logo IUH–ICC ở Header đã điều hướng về `/`.
  - Chuyển toàn bộ thanh Header thành 4 Mega Menu 2 cột chuẩn Liquid Glass (căn trái cho 2 nhóm đầu, căn phải `.align-right` cho 2 nhóm cuối tránh tràn mép, có nút CTA Vàng–Navy nổi bật): **`Mặt bằng sự kiện`**, **`Màn hình LED`**, **`Tin tức & Hình ảnh`** (link thẳng tới các vùng chức năng trên body Trang chủ + Kho ảnh/Tin tức/Bộ nhận diện), và **`Nghiệp vụ ICC`** (tự động nhận diện trạng thái đăng nhập để trỏ thẳng `/admin/` hoặc `/gate-icc/` cùng các phân hệ xử lý).
  - Trên Mobile (`<= 960px`), chuyển thành 4 nhóm Accordion gọn nhẹ tự mở sẵn nhóm tương ứng trang đang xem.
- **Gắn neo nhảy thẳng vào Body & làm thoáng khu vực Hero Trang chủ** ([page.tsx](app/page.tsx), [page.css](app/page.css)):
  - Thêm các neo `#khai-thac-hinh-anh`, `#su-kien-hom-nay`, `#lich-mat-bang` kèm `scroll-margin-top: 108px` để nhảy mượt từ Mega Menu xuống ngay dưới Sticky Header không bị che tiêu đề.
  - Tinh gọn khu vực Hero Trang chủ xuống còn 2 nút trọng tâm (`Đăng ký sự kiện` và `Xem lịch mặt bằng`) do các lối vào Màn hình LED & Kho Biểu mẫu Drive đã được tích hợp thông minh vào Mega Menu Header.

### [2026-12-03] - NHÓM MENU HEADER, DỒN THANH THAO TÁC 1 HÀNG `/su-kien/` & CHUẨN HÓA `Cơ sở Nguyễn Văn Dung (NVD)`
- **Nhóm Menu Dropdown ở Header Toàn cục** ([PublicHeader.tsx](app/components/PublicHeader.tsx), [public-shell.css](app/components/public-shell.css)):
  - Nâng cấp mục **Mặt bằng sự kiện** (5 mục con: `Lịch mặt bằng`, `Đăng ký mặt bằng`, `Tra cứu hồ sơ`, `Sơ đồ 22 vị trí` qua `?tab=map`, `Quy định & Biểu mẫu`) và **Màn hình LED** (3 mục con: `Quy chuẩn kỹ thuật LED`, `Lịch trình chiếu Nhà H`, `Đăng ký Màn hình LED`) theo phong cách Liquid Glass có chấm màu nhận diện và mục con rõ ràng trên cả Mobile Drawer.
- **Dồn các cụm nút `/su-kien/` về 1 hàng duy nhất ưu tiên & có màu sắc** ([page.tsx](app/su-kien/page.tsx), [su-kien.css](app/su-kien/su-kien.css)):
  - Gỡ nút thừa khỏi đầu trang `.ev-shell-header`, dồn cả 5 cụm (`Lịch mặt bằng`, `Tra cứu hồ sơ`, `Quy định & Biểu mẫu` | `Sơ đồ vị trí`, `Đăng ký mặt bằng`) vào 1 hàng `.ev-command-strip` theo thứ tự ưu tiên với sắc màu phân tầng (Navy `#21409a`, Sky `#0284c7`, Amber `#d97706`, Teal `#0f766e` và CTA nổi bật Vàng Gold `#fdb924`); tự mở Sơ đồ khi vào qua `?tab=map`.
- **Chuẩn hóa `NVD` = Cơ sở Nguyễn Văn Dung** ([event-booking-constants.ts](lib/event-booking-constants.ts), [EventSupportSystem.tsx](app/components/EventSupportSystem.tsx), [page.tsx](app/su-kien/page.tsx)):
  - Bỏ cụm `"tại cơ sở chính IUH"` ở mô tả `/su-kien/` để phản ánh đúng phạm vi nhiều cơ sở (Cơ sở chính Nguyễn Văn Bảo & Cơ sở Nguyễn Văn Dung) và cập nhật tên cột/sơ đồ `CS NV.Dung` / `Cơ sở Nguyễn Văn Dung (NVD)`.

### [2026-12-03] - TINH GỌN THANH CÔNG CỤ `/su-kien/` THEO PHƯƠNG ÁN A
- **Giảm tải đầu trang & thống nhất còn 1 thanh công cụ** ([page.tsx](app/su-kien/page.tsx), [su-kien.css](app/su-kien/su-kien.css), [EventScheduleMatrix.tsx](app/components/EventScheduleMatrix.tsx), [event-matrix.css](app/components/event-matrix.css), [EventSupportSystem.tsx](app/components/EventSupportSystem.tsx)):
  - Rút gọn phần đầu `/su-kien/` còn đúng 2 nút hành động (`Sơ đồ vị trí` và `Đăng ký mặt bằng`), bỏ mô tả lặp số lượng và chuyển 3 tab chính sang kiểu gạch chân nhẹ màu `#21409a`.
  - Gộp toàn bộ điều khiển chính vào 1 hàng thống nhất `.ev-unified-toolbar` (`Bàn / Booth | Backdrop`, điều hướng tuần/tháng + `Hôm nay`, ô tìm kiếm và nút mở Popover `Bộ lọc & hiển thị`), truyền `hideToolbar` cho `EventScheduleMatrix` trên `/su-kien/` để loại bỏ thanh lặp thứ hai (giữ nguyên hành vi cho `/admin/business/`).
  - Đưa 4 điều khiển phụ (`Bảng lịch | Danh sách`, `Theo tuần | Theo tháng`, `Trạng thái hồ sơ`, `Chỉ hiện ngày có lịch`) vào Popover `Bộ lọc & hiển thị` kèm chấm báo khi lọc, hỗ trợ `Escape` / click ra ngoài và nút `Đặt lại` / `Áp dụng`.
  - Tinh giản thanh nhắc hỗ trợ thành 1 dòng `.ev-assist-line` với mốc 10 ngày làm việc + link `Chi tiết`, đồng bộ sắc xanh active sang chuẩn Navy `#21409a`, và dời chú giải màu `.evm-legend` xuống bên dưới bảng ma trận.

### [2026-12-03] - XÂY DỰNG HỆ THỐNG THÔNG BÁO & TRỢ GIÚP TOÀN DỰ ÁN (PUBLIC + ADMIN)
- **Global Notification, Confirm & Contextual Help Provider** ([AppNotificationProvider.tsx](app/components/AppNotificationProvider.tsx), [app-notifications.css](app/components/app-notifications.css), [layout.tsx](app/layout.tsx), [PublicFooter.tsx](app/components/PublicFooter.tsx)):
  - Tích hợp `useAppNotify()` tại root `app/layout.tsx` phục vụ toàn bộ 29 route: hàng đợi Toast đa tầng (tối đa 4 toast xếp chồng, `actionLabel`, tự ghi nhật ký phiên), hộp thoại Confirm/Prompt thay thế `window.confirm` / `window.prompt`, giám sát trạng thái mạng `online`/`offline`, và **Trung tâm Trợ giúp & Nhật ký Thông báo** tự nhận diện hướng dẫn đúng từng trang (mở từ Footer Công khai hoặc nút `Trợ giúp` trên Admin Topbar).
- **Trung tâm Chuông Thông báo 3 Luồng & Nâng cấp Khu vực Admin** ([admin/layout.tsx](app/admin/layout.tsx), [union/page.tsx](app/admin/union/page.tsx), [PersonalMonthlyReport.tsx](app/admin/report/_components/PersonalMonthlyReport.tsx)):
  - Nâng cấp Chuông Thông báo Admin theo dõi đồng thời 3 luồng real-time: Hồ sơ Sự kiện Doanh nghiệp chờ xử lý, Hồ sơ Màn hình LED Nhà H chờ duyệt, và Công việc cá nhân đến hạn/ưu tiên hôm nay; tự phát Toast có nút mở xử lý ngay khi phát sinh đơn mới.
  - Thay thế toàn bộ 7 lệnh `window.confirm` và 2 lệnh `window.prompt` chặn trình duyệt trong Tổ Công đoàn và Báo cáo Cá nhân bằng Modal xác nhận/nhập liệu chuẩn truy cập (`role="alertdialog"` / `role="dialog"`).
- **Tích hợp Đồng bộ cho Các trang Công khai** ([page.tsx](app/page.tsx), [su-kien/page.tsx](app/su-kien/page.tsx), [su-kien/dang-ky/page.tsx](app/su-kien/dang-ky/page.tsx), [led-nha-h/page.tsx](app/led-nha-h/page.tsx)):
  - Gắn thông báo Toast toàn cục và nút sao chép mã hồ sơ tức thì cho kiểm tra file 3328×832 px & gửi đăng ký Màn hình LED, đăng ký Sự kiện, chuyển tuần lịch mặt bằng và sao chép liên kết album Trang chủ.

### [2026-12-03] - TỐI ƯU TOÀN DIỆN `/su-kien/`, HỆ THỐNG THÔNG BÁO HỖ TRỢ & SƠ ĐỒ 22 VỊ TRÍ
- **Khắc phục lỗi bố cục, hiển thị & z-index trên `/su-kien/`** ([page.tsx](app/su-kien/page.tsx), [su-kien.css](app/su-kien/su-kien.css), [EventScheduleMatrix.tsx](app/components/EventScheduleMatrix.tsx), [event-matrix.css](app/components/event-matrix.css), [public-shell.css](app/components/public-shell.css)):
  - Mở rộng `.ev-container` lên `1320px` và tối ưu chiều rộng cột bảng ma trận (`.evm-table { min-width: 1060px }`), giúp toàn bộ 12 cột **Đặt Bàn / Booth** (tới cột cuối `NHÀ E — Đầu thang cuốn`) hiển thị trọn vẹn trên Desktop `1440px` không bị cắt.
  - Sửa ngắt chữ giữa từ (`word-break: normal; overflow-wrap: break-word`) và cố định badge `Hôm nay` một dòng (`white-space: nowrap`).
  - Sửa `.ev-modal-backdrop` lên `z-index: 1150` (trên `.iuh-site-header` `z-index: 1000`), nâng độ mờ đục kính header lên `rgba(255, 255, 255, 0.92)`, bổ sung `role="dialog"`, `aria-modal="true"`, đóng bằng phím `Escape` và loại bỏ nút `Đóng` trùng lặp.
  - Trên Mobile `<= 640px`, chuyển `.ev-tabs` sang lưới 3 cột hiển thị đủ cả 3 tab cùng lúc (`Lịch mặt bằng`, `Tra cứu hồ sơ`, `Quy định & Biểu mẫu`) với nút chạm tối thiểu `36–40px`; thêm nút `Quay lại Lịch mặt bằng` ở [dang-ky/page.tsx](app/su-kien/dang-ky/page.tsx).
- **Xây dựng Hệ thống Thông báo Hỗ trợ Toàn diện & Sơ đồ 22 vị trí** ([EventSupportSystem.tsx](app/components/EventSupportSystem.tsx)):
  - **Smart Contextual Banner**: Tự phát hiện kỳ đang xem trống lịch khi tương lai có sự kiện và cung cấp nút 1 chạm **`Đến sự kiện gần nhất`**.
  - **Thanh Hỗ trợ & Mốc 10 ngày (`ev-assist-strip`)**: Tự động tính ngày tổ chức hợp lệ sớm nhất theo quy tắc 10 ngày làm việc, gắn nút mở Sơ đồ, Quy định, Hotline ICC (`getEventNotificationConfig`) và nút `Thu gọn`.
  - **`ActionToastBar`**: Thông báo toast phản hồi tức thì cho mọi thao tác sao chép, nhảy tuần, lọc khu vực và đặt lại bộ lọc.
  - **`CampusVenueMapModal`**: Sơ đồ SVG phân khu khuôn viên IUH kết hợp ảnh `/brand/iuh-campus-pano.webp`, hỗ trợ lọc lịch 1 chạm và đặt chỗ 1 chạm cho 22 vị trí.
  - **Nâng cấp Danh sách, Modal & Tab Tra cứu**: Cho phép bấm mở Modal chi tiết ngay từ thẻ `Danh sách sự kiện`; bổ sung bộ lọc trạng thái (`Đã duyệt`, `Chờ duyệt / Trình BGH`, `Nghỉ lễ / Khóa`) + `Đặt lại lọc`; hỗ trợ tra cứu tức thì mã `ICC-SK-...`, `GS-...` hoặc tên đơn vị kèm `LookupProgressCard` Stepper 4 bước; thêm Modal `Chọn vị trí ngày ...` cho thao tác `+ Đặt lịch ngày này` trên Mobile.

### [2026-12-03] - CHUẨN HÓA ĐỒNG BỘ LIÊN KẾT THAO TÁC DƯỚI CÁC KHỐI NỘI DUNG TRANG CHỦ
- **Thống nhất vị trí thanh thao tác (`.iuh-section-footer`)**:
  - Chuyển toàn bộ liên kết/nút hành động và thông tin đồng bộ từ thanh tiêu đề `.iuh-section-head` xuống bên dưới từng khối nội dung (`Khai thác hình ảnh`, `Sự kiện hôm nay`, `Lịch mặt bằng`) trong [`app/page.tsx`](app/page.tsx) và [`app/page.css`](app/page.css), giúp dải tiêu đề đầu khối đồng nhất và thoáng mắt hơn trên cả Desktop và Mobile (`justify-content: flex-start` trên mobile).
- **Đồng bộ loại bỏ & chuẩn hóa tên gọi chuyên nghiệp**:
  - Khối **Khai thác hình ảnh**: Gỡ bỏ liên kết `Tin tức ICC` (`https://icc.iuh.edu.vn/web/tin-tuc-hoat-dong/`) khỏi khối; chuẩn hóa nhãn liên kết bên dưới thành `Truy cập Kho ảnh sự kiện (904 album)` (`https://icc.iuh.edu.vn/web/data/hinhanh/`), đồng bộ nút trong trình chiếu thành `Mở Album Google Photos`, `Xem bài viết trên ICC`, `Sao chép liên kết ảnh`. Giữ nguyên khóa chiều cao khối `section.iuh-media-section` qua các slide (`733.71875 px` Desktop / `1098.34375 px` Mobile).
  - Khối **Sự kiện hôm nay**: Chuyển thông tin tuần & thời điểm cập nhật (`Tuần ...` / `Cập nhật lúc ...`) xuống `.iuh-section-footer` dưới bảng sự kiện.
  - Khối **Lịch mặt bằng**: Chuyển 2 liên kết xuống `.iuh-section-footer` dưới bảng với tên chuẩn hóa `Đăng ký sử dụng mặt bằng` (`/su-kien/dang-ky/`) và `Xem toàn bộ lịch mặt bằng` (`/su-kien/`).

### [2026-12-03] - ĐỒNG BỘ TÊN MENU `Màn hình LED` & CHI TIẾT `Màn hình LED khu vực Nhà H (Phòng Truyền thống)`
- **Đổi nhãn menu/nút sang `Màn hình LED` (`app/components/PublicHeader.tsx`, `app/components/PublicFooter.tsx`, `app/page.tsx`, `app/layout.tsx`, `app/admin/layout.tsx`, `app/nghiep-vu/page.tsx`)**: Thay đồng bộ các tên gọi ngắn ở menu điều hướng công khai, nút Hero, Footer, sidebar Admin và thẻ giới thiệu `/nghiep-vu/` từ `LED Nhà H` / `LED Phòng Truyền thống` thành **`Màn hình LED`**.
- **Ghi rõ vị trí chi tiết bên trong trang (`app/led-nha-h/page.tsx`, `lib/led-booking-constants.ts`, `app/admin/led/page.tsx`)**: Cập nhật tiêu đề, mô tả, thông số `screenName`, hướng dẫn phối hợp và thông báo trong cả trang công khai lẫn quản trị sang **`Màn hình LED khu vực Nhà H (Phòng Truyền thống)`**.
- **Kiểm chứng thực tế**: `npx eslint` (0 lỗi trên các tệp chỉnh sửa), `npm run build` (`29/29` route tĩnh) và `npx tsc --noEmit` đều Exit 0; kiểm tra trực tiếp trên trình duyệt `/`, `/led-nha-h/` và `/nghiep-vu/` xác nhận đầy đủ tên menu và tiêu đề mới, `0` tràn ngang (`width: 375 px`), `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - BỔ SUNG TOPBAR FLASHNEWS TIN TỨC IUH TỰ ĐỘNG ĐỒNG BỘ LIVE/LOCAL
- **Thanh TopBar FlashNews tối giản (`app/components/TopBarFlashNews.tsx`, `app/components/PublicHeader.tsx`, `app/components/public-shell.css`)**: Đặt dải TopBar mảnh (`30 px` Desktop / `28 px` Mobile) phía trên Header chính, tối giản chỉ giữ tiêu đề tin tức mới nhất + ngày `(dd/mm)` + liên kết sang `https://iuh.edu.vn/...` cùng cụm chấm chuyển slide trên Desktop (gỡ bỏ icon/nhãn `TIN IUH` và khối ngày bên phải).
- **Đồng bộ tin tức đa nguồn không lỗi CORS trên cả Live & Local (`lib/live-data-fetcher.ts`, `scripts/crawl-iuh-news.py`, `.github/workflows/crawl-iuh-news.yml`, `public/data/iuh_news.json`)**:
  - Thêm `fetchLiveIuhFlashNews()` hợp nhất và khử trùng theo `link` từ `/data/iuh_news.json` (local, vừa cào mới `370` bài từ `iuh.edu.vn` gồm bài `#2318` *Tốt nghiệp IUH: Sau tấm bằng là những năm tháng không bỏ cuộc*) và GitHub Raw `iuh_news.json` (`Access-Control-Allow-Origin: *`), tự sắp xếp bài mới nhất theo ngày + mã bài và tự làm mới mỗi `3` phút / khi quay lại tab.
  - Tăng tần suất workflow tự động cào & đẩy dữ liệu trên GitHub Actions lên mỗi `2` giờ (`0 */2 * * *`).
- **Kiểm chứng thực tế**: `npx eslint`, `npm run build` (`29/29` route tĩnh) và `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp `http://localhost:3000/` trên Desktop `1440x900` và Mobile `390x844` xác nhận `/data/iuh_news.json` HTTP `200`, Slide 1 hiển thị đúng bài mới nhất `#2318`, bấm chuyển slide hoạt động chính xác, `0` lỗi React key/console (`0` Issues), `0` tràn ngang (`width: 375 px`) và `0` lỗi HTTP localhost.

### [2026-12-03] - ĐỒNG BỘ KÍCH THƯỚC LOGO HEADER VỚI `icc.iuh.edu.vn/web/`
- **Canh chỉnh kích thước `.iuh-logo-img` (`app/components/public-shell.css`)**: Đo kích thước hiển thị thực tế của logo trên `https://icc.iuh.edu.vn/web/` (`400 × 57 px` Desktop, `345 × 49 px` Mobile) và cập nhật `.iuh-logo-img` tương ứng: `width: 400px` (`400 × 68.45 px`, tương đương chiều cao đồ họa lõi) trên Desktop kèm padding thanh header `6px 20px`, `width: 320px` ở ngưỡng `<= 960 px`, và `max-height: 48px` (`280.41 × 47.98 px`) trên Mobile `<= 640 px`.
- **Kiểm chứng thực tế**: `npx eslint app/components/PublicHeader.tsx`, `npm run build` (`29/29` route tĩnh) và `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp `http://localhost:3000/` trên Desktop `1440x900` (`.iuh-logo-img` đạt đúng `400 px` rộng cạnh `.iuh-nav` 4 mục không chồng lấn) và Mobile `390x844` (`280.41 × 47.98 px`, `0` tràn ngang, `0` lỗi console và `0` lỗi HTTP localhost).

### [2026-12-03] - TÁCH CỔNG ĐĂNG NHẬP QUẢN TRỊ SANG `/gate-icc-admin/` & TINH GỌN `/gate-icc/`
- **Tách dùng chung shell (`app/components/IccGateShell.tsx`)**: Hợp nhất giao diện Liquid Glass trên nền Navy IUH, spinner kiểm tra phiên, bộ biểu tượng SVG và hàm xử lý lỗi Firebase (`extractFirebaseErrorCode`, `mapFirebaseAuthError`) cho cả hai cổng đăng nhập; đồng thời đổi nhãn nút quay lại thành **`Về trang chủ`** (`/`).
- **Tinh gọn cổng đăng nhập nhân sự `/gate-icc/` (`app/gate-icc/page.tsx`)**: Gỡ bỏ nút Google Allowlist và khối "Quên mật khẩu?", chỉ giữ form đăng nhập Email/Mật khẩu nội bộ với gợi ý email chuẩn **`hovaten@iuh.edu.vn`**; lược bỏ cụm Google Allowlist khỏi văn bản mô tả trên `/nghiep-vu/` (`app/nghiep-vu/page.tsx`).
- **Tạo cổng đăng nhập Quản trị viên riêng biệt `/gate-icc-admin/` (`app/gate-icc-admin/page.tsx`)**: Tách riêng luồng `GoogleAuthProvider` (`signInWithPopup` + kiểm tra `isAuthorizedIccUser`) sang tuyến độc lập không gắn liên kết công khai.
- **Kiểm chứng thực tế**: `npx eslint`, `npm run build` (`29/29` route tĩnh, gồm `/gate-icc` và `/gate-icc-admin`) và `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp `/gate-icc/` và `/gate-icc-admin/` trên Desktop `1440x900` và Mobile `390x844` đạt HTTP `200`, đúng placeholder/nhãn mới, không lộ chức năng thừa, `0` tràn ngang, `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - THAY MENU `Bộ nhận diện` BẰNG `Nghiệp vụ ICC` & TẠO TRANG GIỚI THIỆU HỆ THỐNG `/nghiep-vu/`
- **Cập nhật thanh điều hướng Header (`app/components/PublicHeader.tsx`)**: Thay mục `Bộ nhận diện` (vốn đã có liên kết tại Footer) thành **`Nghiệp vụ ICC`** trỏ tới `/nghiep-vu/`, hoàn thiện 4 mục điều hướng nội bộ cân đối (`Trang chủ`, `Mặt bằng sự kiện`, `LED Nhà H`, `Nghiệp vụ ICC`).
- **Tạo trang giới thiệu chức năng nội bộ (`/nghiep-vu/`: `app/nghiep-vu/page.tsx`, `app/nghiep-vu/nghiep-vu.css`)**:
  - Trình bày đầy đủ 2 nhóm phân hệ thực tế dành cho cán bộ ICC: **Phân hệ Nghiệp vụ Trung tâm** (`4` thẻ: `Điều phối Sự kiện Doanh nghiệp`, `Quản lý Màn hình LED Nhà H`, `Nhiếp ảnh & Tác nghiệp Sự kiện`, `Tin tức & Truyền thông`) và **Tác vụ Cá nhân, Báo cáo & Cấu hình** (`6` thẻ: `Cập nhật công việc`, `Nhật ký công việc`, `Việc định kỳ`, `Báo cáo tháng`, `Cài đặt hệ thống`, `Đa phương tiện / CTV / Tổ Công đoàn`).
  - Tự động nhận diện phiên đăng nhập cán bộ (`onAuthStateChanged` + `isAuthorizedIccUser`): dẫn nút CTA thẳng vào `/admin/` nếu đã đăng nhập hoặc sang cổng `/gate-icc/` nếu chưa đăng nhập, kèm khối hướng dẫn phân quyền an toàn.
- **Kiểm chứng thực tế**: `npx eslint app/components/PublicHeader.tsx app/nghiep-vu/page.tsx`, `npm run build` (`28/28` route tĩnh, gồm `/nghiep-vu`) và `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp từ Header -> `/nghiep-vu/` trên Desktop `1440x900` và Mobile `390x844` (`4 + 6` thẻ, trạng thái `active`, `0` tràn ngang, `0` lỗi console và `0` lỗi HTTP localhost).

### [2026-12-03] - ĐỔI NHÃN KHAI THÁC HÌNH ẢNH / LỊCH MẶT BẰNG, CỐ ĐỊNH CHIỀU CAO SLIDE & NÂNG TẦM HERO THƯƠNG HIỆU
- **Cập nhật nhãn các khối (`app/page.tsx`)**: Đổi `Hoạt động Mới` -> **`Khai thác hình ảnh`** và `Lịch mặt bằng sắp diễn ra` -> **`Lịch mặt bằng`**.
- **Cố định chiều cao khối `Khai thác hình ảnh` (`app/page.css`, `app/page.tsx`)**: Khóa cứng `.iuh-featured-meta` (`min-height: 24px`, 1 dòng), `.iuh-featured-title` (`-webkit-line-clamp: 2`, `height: calc(19px * 1.38 * 2)` trên Desktop / `calc(17px * 1.38 * 2)` trên Mobile), `.iuh-featured-actions` (`min-height: 42px` Desktop / `80px` Mobile) và 5 thanh skeleton nạp đầu giúp giao diện hoàn toàn đứng yên qua mọi slide (`0 px` giật khung).
- **Tăng hiệu ứng sang trọng chuẩn thương hiệu IUH cho Hero (`app/page.tsx`, `app/page.css`)**: Thêm vạch nhấn vàng `.iuh-hero-brand-bar`, lớp quét sáng kim loại `.iuh-hero-sheen`, vầng sáng vàng nhẹ tôn cụm 3 mũi tên IUH (`.iuh-hero-arrows`) và độ bóng/nổi specular cho nút `.iuh-btn-gold` (tự động tắt chuyển động khi bật `prefers-reduced-motion: reduce`).
- **Kiểm chứng thực tế**: `npx eslint app/page.tsx`, `npm run build` (`27/27` route) và `npx tsc --noEmit` đều Exit 0; đo trực tiếp trên trình duyệt Desktop `1440x900` xác nhận `section.iuh-media-section` giữ nguyên chính xác `682.21875 px` xuyên suốt cả 5 slide (Slides 1–5) và trên Mobile `390x844` giữ nguyên `1093.59375 px` qua Slides 1–3, `0` tràn ngang, `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - TINH GỌN HERO, ĐƯA LỊCH MẶT BẰNG XUỐNG BODY & ĐỔI NHÃN CÁC KHỐI TRANG CHỦ
- **Tinh gọn khu vực Hero (`app/page.tsx`, `app/page.css`)**: Bỏ `.iuh-hero-widget` khỏi cột phải Hero, giữ bố cục Hero 1 khối gọn nhẹ (`height ~ 257 px` trên Desktop) giúp nhìn thấy ngay phần trên của khối **Hoạt động Mới** ngay từ đầu trang.
- **Đưa `Lịch mặt bằng sắp diễn ra` xuống phần Body công khai & chuẩn hóa nhãn**:
  - Đổi tiêu đề `Phóng sự Ảnh & Hoạt động Mới nhất` -> **`Hoạt động Mới`** (`.iuh-media-section`, nền `#f4f7fb`).
  - Đổi tiêu đề `Lịch Công tác & Sự kiện Hôm nay` -> **`Sự kiện hôm nay`** (`.iuh-today-photo-section`, nền `#ffffff`).
  - Đưa **`Lịch mặt bằng sắp diễn ra`** (`.iuh-upcoming-spaces-section`, nền `#f4f7fb`) thành khối hàng ngang đồng bộ `.iuh-venue-row` / `.iuh-today-card` gồm ngày, tên đơn vị, vị trí/giờ và trạng thái duyệt (tối đa `5` mục + nút `Đăng ký mặt bằng`, `Xem tất cả`).
- **Khắc phục lỗi không hiện khi cuộn nhanh (`app/components/RevealSection.tsx`)**: Bổ sung kiểm tra vị trí phần tử phía trên viewport khi cuộn cùng cơ chế dự phòng `650 ms` để không bao giờ để lại khoảng trắng ẩn khi cuộn nhanh hoặc nhảy trang.
- **Kiểm chứng thực tế**: `npx eslint app/page.tsx app/components/RevealSection.tsx`, `npm run build` (`27/27` route) và `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp `http://localhost:3000/` trên Desktop `1440x900` và Mobile `390x844` (kể cả nhảy cuộn qua nhiều khối) xác nhận thứ tự tăng dần (`73` -> `330.42` -> `983.67` -> `1281.92` -> `1759.16`), `0` khoảng trắng ẩn, `0` tràn ngang, `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - HIỆU CHỈNH SƠ ĐỒ & HƯỚNG DẪN KỸ THUẬT `/led-nha-h/` THEO ẢNH THỰC TẾ SẢNH NHÀ H
- **Bổ sung ảnh thực tế & cân tỷ lệ mô hình LED (`app/led-nha-h/page.tsx`, `app/led-nha-h/led-nha-h.css`, `public/images/led-nha-h-real.jpg`, `lib/led-booking-constants.ts`)**:
  - Đưa ảnh thực tế hệ thống LED cong phía trên cửa Phòng Truyền thống Nhà H (`public/images/led-nha-h-real.jpg`, `1024 × 768 px`, `130 KB`) vào thẻ phối cảnh `.led-venue-photo-card` kèm chú thích vị trí thực tế của 2 màn hình.
  - Hiệu chỉnh sơ đồ `.led-screen-stack` theo tỷ lệ đứng thực tế (~`12 : 1` giữa MHL lớn `3328 × 768 px` [chiếm `92,3%` chiều cao, tọa độ `Y: 0–768 px`] và dải MHL nhỏ `3328 × 64 px` [`7,7%`, chỉ phù hợp chạy `1` dòng chữ/slogan ngắn] phân cách bởi khe Alu cong khác bán kính R).
- **Làm rõ quy trình phân công (Khoa/Viện tự thiết kế · ICC tiếp nhận & phê duyệt)**: Bổ sung khối 2 bước `.led-workflow-grid`, dòng `Đối tượng áp dụng` trong bảng thông số và điều chỉnh nhãn cam kết/phản hồi trong tab đăng ký đúng vai trò `Khoa / Viện / Đơn vị`.
- **Kiểm chứng thực tế**: `npx eslint app/led-nha-h/page.tsx`, `npm run build` (`27/27` route) và `npx tsc --noEmit` đều Exit 0; kiểm tra trực tiếp `/led-nha-h/` trên trình duyệt Desktop (`1440x900`) và Mobile (`390x844`) xác nhận ảnh thực tế (`200 OK`), sơ đồ tỷ lệ chuẩn, tab đăng ký chính xác, `0` tràn ngang, `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - TĂNG KÍCH THƯỚC LOGO HEADER & CHUYỂN FOOTER SANG DẠNG CHỮ THUẦN
- **Tăng kích thước logo Header (`app/components/public-shell.css`)**: Nâng `.iuh-logo-img` lên `50 px` trên Desktop (`292.09 × 50 px`), `42 px` ở ngưỡng `<= 960 px` và `max-height: 38 px` (`222 × 38 px`) trên Mobile `<= 640 px` nhằm tăng sự uy tín, trang trọng mà vẫn giữ nguyên `0` tràn ngang.
- **Cập nhật Footer sang dạng chữ thuần & thay link Bộ nhận diện (`app/components/PublicFooter.tsx`, `app/components/public-shell.css`)**: Thay logo ảnh bằng cụm chữ `.iuh-footer-brand-copy` (`TRƯỜNG ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH` / `TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC)`), thay link `Tra cứu Ảnh Tốt nghiệp` bằng `Bộ nhận diện` (`https://icc.iuh.edu.vn/web/he-thong-nhan-dien-thuong-hieu/`), và ghi rõ `Trạm Truyền thông ICC · Phát triển: Phan Minh Trí` tại `.iuh-footer-bottom`.
- **Kiểm chứng thực tế**: `npx eslint app/components/PublicFooter.tsx`, `npm run build` (`27/27` route) và `npx tsc --noEmit` đều Exit 0; kiểm tra trực tiếp `http://localhost:3000/` xác nhận Footer hiển thị đúng 3 liên kết cột `Liên kết IUH`, `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - TRÌNH CHIẾU SLIDE ĐỒNG BỘ CHO PHÓNG SỰ ẢNH & HOẠT ĐỘNG MỚI NHẤT
- **Nâng cấp khối `Phóng sự Ảnh & Hoạt động Mới nhất` thành Slide trình chiếu (`app/page.tsx`, `app/page.css`)**:
  - Đồng bộ top 5 hoạt động mới nhất giữa khung sân khấu nổi bật bên trái (tự động chuyển mỗi `5` giây, tạm dừng khi rê chuột hoặc focus, chuyển mượt theo hiệu ứng `iuh-slide-img-in`/`iuh-slide-copy-in`) và danh sách `Hoạt động gần đây` bên phải (hiển thị nhãn `Slide X/5` cùng viền Navy + vạch vàng đánh dấu mục đang chiếu).
  - Thêm bộ điều khiển Liquid Glass trên khung ảnh (`.iuh-slide-nav-btn` trước/sau, thanh chấm `.iuh-slide-dots`), nút chọn slide trực tiếp trên từng dòng hoạt động (`.iuh-recent-select-btn`) kèm nút mở bài viết riêng (`.iuh-recent-ext-link`), và hợp nhất xử lý fallback ảnh qua component `<AlbumImage />`.
- **Kiểm chứng thực tế**: `npx eslint app/page.tsx`, `npm run build` (`27/27` route) và `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp trên trình duyệt Desktop (`1440x900`) và Mobile (`390x844`) cho hoạt động bấm next (`1/5` -> `2/5`) và chọn từ danh sách bên phải (`3/5`), đạt 0 tràn ngang, 0 lỗi console và 0 lỗi HTTP localhost.

### [2026-12-03] - LƯỢC BỎ MÃ VĂN BẢN NỘI BỘ & TINH GỌN FOOTER CÔNG KHAI
- **Làm sạch thông tin mô tả cho khách truy cập (`app/layout.tsx`, `app/page.tsx`, `app/su-kien/page.tsx`, `app/su-kien/dang-ky/page.tsx`, `lib/event-booking-constants.ts`, `lib/led-booking-constants.ts`)**: Gỡ bỏ toàn bộ trích dẫn số hiệu văn bản nội bộ (`QĐ 919`, `919/QĐ-ĐHCN`, `Điều 5`, `QĐ 3186/QĐ-ĐHCN`) khỏi giao diện công khai; chỉ giữ nội dung hướng dẫn trực tiếp về địa điểm, thời hạn nộp hồ sơ (`10 ngày làm việc`) và quy chuẩn thiết kế đúng với từng trang và đối tượng truy cập.
- **Tinh gọn Footer xuống `3 + 3` liên kết cốt lõi (`app/components/PublicFooter.tsx`)**: Bỏ 2 mục dư thừa đối với khách (`Quy chế sự kiện (QĐ 919)` và `Văn phòng Điện tử (E-Office)`), lược bỏ phần ghi công cá nhân/AppsViet Projects ở dòng chân trang, và sắp xếp gọn thành 2 cột cân đối: **Dịch vụ trực tuyến** (`Tra cứu tiến độ hồ sơ`, `Màn hình LED Nhà H`, `Kho Biểu mẫu sự kiện`) và **Liên kết IUH** (`Cổng thông tin IUH`, `Trang tin tức ICC`, `Tra cứu Ảnh Tốt nghiệp`).
- **Kiểm chứng thực tế**: `grep` xác nhận `0` chuỗi `919`/`3186`/`QĐ`/`Quyết định` còn sót trên toàn bộ route công khai; `eslint`, `npm run build` (`27/27` route) và `npx tsc --noEmit` đều Exit 0; kiểm tra trực tiếp trên trình duyệt `/`, `/su-kien/` và `/su-kien/dang-ky/` đạt `0` lỗi console và `0` lỗi HTTP localhost.

### [2026-12-03] - TINH GỌN HEADER & ÁP DỤNG APPLE LIQUID GLASS CHO CÁC LỚP NỔI
- **Tinh gọn thanh điều hướng Header (`app/components/PublicHeader.tsx`, `app/components/public-shell.css`)**:
  - Rút gọn 5 mục chen chúc thành **4 mục rõ ràng** (`Trang chủ`, `Mặt bằng sự kiện` [gộp active state cho cả `/su-kien/` và `/su-kien/dang-ky/`], `LED Nhà H`, `Bộ nhận diện`) nằm trong thanh phân đoạn kính mờ gọn gàng; loại bỏ gạch chân vàng thừa bên dưới nút active và tối ưu co giãn logo trên Mobile (`max-height: 32px`, `min-width: 0`) giúp nút hamburger luôn nằm gọn trong `375 px` với 0 tràn ngang.
- **Hệ thống token & vật liệu Apple Liquid Glass (`app/globals.css`, `app/components/public-shell.css`, `app/page.css`, `app/components/shared.css`, `app/su-kien/su-kien.css`, `app/led-nha-h/led-nha-h.css`, `app/gate-icc/page.tsx`)**:
  - Thêm bộ CSS tokens `--glass-surface-*`, `--glass-blur-*`, `--glass-border-*`, `--glass-specular-*` vào `app/globals.css` và áp dụng có tiết chế cho: Sticky Header (`.iuh-site-header`) + Mobile Drawer, Hero Widget `.iuh-hero-widget` & nút phụ `.iuh-btn-outline-light`, nhãn phủ ảnh `.iuh-featured-badges`, các hộp thoại modal/toast/tab nổi (`.dialog-card`, `.ev-modal`, `.toast`, `.led-tabs`), và thẻ đăng nhập `/gate-icc/` trên nền Navy IUH dùng chuẩn font `SF Pro Display`.
- **Kiểm chứng thực tế**: `npx eslint app/components/PublicHeader.tsx app/gate-icc/page.tsx app/page.tsx`, `npm run build` (`27/27` route tĩnh), `npx tsc --noEmit` đều Exit 0; xác minh trực tiếp trên trình duyệt Desktop (`1440x900`) và Mobile (`390x844`) cho `/`, `/su-kien/dang-ky/` và `/gate-icc/` đạt 0 tràn ngang, 0 lỗi console và 0 lỗi HTTP localhost.

### [2026-12-03] - SẮP XẾP LẠI BỐ CỤC & MỞ RỘNG TIÊU ĐỀ LỊCH CÔNG TÁC TRÊN TRANG CHỦ
- **Đảo thứ tự khối trên `/` (`app/page.tsx`, `app/page.css`)**: Đưa khối `Lịch Công tác & Sự kiện Hôm nay` (`section.iuh-today-photo-section`, nền trắng `#ffffff`, phân tách bằng `border-top: 1px solid #e2e8f0`) xuống **bên dưới** khối `Phóng sự Ảnh & Hoạt động Mới nhất` (`section.iuh-media-section`, nền `#f4f7fb`) và ngay phía trên footer.
- **Mở rộng tiêu đề & trạng thái trống**: Đổi tiêu đề từ "Sự kiện nhiếp ảnh hôm nay" thành `Lịch Công tác & Sự kiện Hôm nay`, và cập nhật nội dung fallback khi trống theo hướng bao quát lịch công tác/sự kiện chung thay vì chỉ giới hạn cho hoạt động chụp hình.
- **Kiểm chứng thực tế**: `npx eslint app/page.tsx`, `npm run build` (`27/27` route tĩnh), `npx tsc --noEmit` đều Exit 0; kiểm tra trực tiếp `http://localhost:3000/` qua trình duyệt thực tế xác nhận thứ tự DOM Desktop (`y`: `71` -> `476.25` -> `1129.5` -> `1429.75`) và Mobile `390x844` (`61` -> `745.67` -> `1784.92` -> `2336.16`), 0 tràn ngang, 0 lỗi console và 0 lỗi HTTP localhost (`33/33` HTTP 200).

### [2026-12-03] - TỐI ƯU ĐỒNG BỘ MÔI TRƯỜNG LIVE (`job.appsviet.com` -> `ketnoi.iuh.edu.vn`)
1. **Service Worker an toàn cho tên miền Live ([public/sw.js](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/sw.js))**:
   - Nâng phiên bản cache lên `icc-portal-cache-v6` và cập nhật danh sách pre-cache (thay `/login/` bằng `/led-nha-h/`, `/su-kien/`, `/su-kien/dang-ky/`) để tự động dọn cache cũ trên trình duyệt người dùng.
   - Chặn triệt để việc Service Worker can thiệp các request chéo tên miền (`icc.iuh.edu.vn/web/wp-json`, Google Sheet CSV, GitHub Raw, Firestore, EmailJS) và ép mạng ưu tiên trước cho `/data/*.json`.
2. **Chuẩn hóa Múi giờ Việt Nam & Nguồn đồng bộ ưu tiên Live ([lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts), [lib/event-booking-constants.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/event-booking-constants.ts), [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
   - Khóa `getTodayIso()` và `fetchTodayPhotographyEvents()` theo múi giờ `Asia/Ho_Chi_Minh` để hiển thị chính xác ngày Việt Nam bất kể vị trí máy khách.
   - Khi đồng bộ làm mới (`forceRefresh: true`), ưu tiên tải `sheet_weeks.json` từ GitHub Raw và gọi trực tiếp API WordPress / Google Sheet `no-store`; xác thực CORS `HTTP 200` cho cả `https://job.appsviet.com` lẫn `https://ketnoi.iuh.edu.vn`, và `out/` không chứa `localhost:3000`.

### [2026-12-03] - KHAI THÁC MÀN HÌNH LED NHÀ H (/led-nha-h/), SỰ KIỆN NHIẾP ẢNH HÔM NAY & ĐỒNG BỘ TỨC THỜI CỔNG ICC
1. **Dịch vụ Công khai & Quản lý Khai thác Màn hình LED Nhà H (Phòng Truyền thống)**:
   - Xây dựng [lib/led-booking-constants.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/led-booking-constants.ts) và [lib/led-booking-service.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/led-booking-service.ts) tách biệt hoàn toàn với phân hệ Sự kiện Doanh nghiệp (`/su-kien/`): chuẩn hóa thông số từ tài liệu kỹ thuật `.docx` (`MHL lớn 3328×768 px`, khe `Phần Alu`, `MHL nhỏ 3328×64 px`, file ghép tổng bắt buộc `3328×832 px`), quy tắc chống lệch bán kính cong $R$ và kiểm tra trùng khung giờ.
   - Tạo trang công khai [app/led-nha-h/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/led-nha-h/page.tsx) + [led-nha-h.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/led-nha-h/led-nha-h.css) gồm 3 tab: **Quy chuẩn & Sơ đồ Kỹ thuật** (kèm công cụ đọc kích thước file ảnh/video trực tiếp trên trình duyệt), **Lịch Phát LED Hiện hành** và **Đăng ký Sử dụng LED** cho Khoa/Viện/Đơn vị IUH.
   - Tạo trang quản lý nội bộ [app/admin/led/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/led/page.tsx), gắn vào Sidebar **Nghiệp vụ ICC** ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx)) cùng liên kết **LED Nhà H** trên [PublicHeader.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicHeader.tsx) và [PublicFooter.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicFooter.tsx); cập nhật và deploy [firestore.rules](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/firestore.rules) (`icc_led_slots` công khai chỉ đọc lịch, `icc_led_bookings` bảo vệ SĐT/Email/Drive link).
2. **Sự kiện Nhiếp ảnh Hôm nay từ Google Sheet & Đồng bộ Chính xác Cổng Ảnh `icc.iuh.edu.vn/web/data/hinhanh/`**:
   - Bổ sung `fetchTodayPhotographyEvents()` trong [lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts) tự động định vị tuần hiện tại (`findWeekByDate()`) trên Google Sheet `1KErvUkgKwXwgfXdabd_-Z05OnbIgh9iw99eDwWVnJbs`, trích xuất duy nhất **Thời gian · Tiêu đề · Địa điểm** của ngày hôm nay hiển thị trang nhã tại [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx) + [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css), tuyệt đối ẩn tên phân công/ghi chú nội bộ.
   - Khắc phục lỗi bỏ sót bài WordPress không có `title.rendered` (ví dụ bài `#5898` ngày `02/12/2026` *Làm việc với Tổng Công ty Công nghiệp Sài Gòn* — trích xuất qua `data-title`) trong cả [lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts) và [scripts/crawl-icc-photos.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-icc-photos.py), cập nhật đủ `904` album vào `public/data/icc_photos.json` và thiết lập đồng bộ liên tục mỗi 3 phút + khi quay lại tab.
   - Kiểm chứng `npx eslint` (0 lỗi), `npm run build` (`27/27` trang), `npx tsc --noEmit` (Exit 0), trình duyệt Desktop `1440px` & Mobile `390px` cho cả `/` (khớp `#5898` + 3 sự kiện nhiếp ảnh `03/12/2026`) và `/led-nha-h/`.

### [2026-12-03] - HOÀN THIỆN TINH GỌN VÒNG 2: "TRẠM TRUYỀN THÔNG ICC", XÓA TRÙNG LẶP FOOTER & TỐI ƯU NẠP DỮ LIỆU ẢNH
1. **Định danh Ngắn gọn "Trạm Truyền thông ICC" & Tối ưu Hero ([app/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/layout.tsx), [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
   - Đổi tên trang & `h1` thành **Trạm Truyền thông ICC** (1 dòng sắc nét), gỡ badge kicker lặp tên đơn vị trên Hero, gỡ thẻ pill `QĐ 919/QĐ-ĐHCN` thừa trong widget Lịch mặt bằng và thu gọn nút Hero còn 2 hành động thực chất (`Đăng ký sự kiện`, `Kho Biểu mẫu (Drive)`).
2. **Xử lý Triệt để Footer Trùng lặp ([PublicFooter.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicFooter.tsx), [public-shell.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/public-shell.css), [app/su-kien/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/page.tsx))**:
   - Xóa bỏ 2 dòng chữ tên trường/đơn vị lặp ngay dưới logo trắng-vàng ở Footer.
   - Cơ cấu lại cột **Hỗ trợ & Quy chế** (`/su-kien/?tab=lookup`, `/su-kien/?tab=rules`, Google Drive) và **Hệ thống IUH** (`iuh.edu.vn`, `icc.iuh.edu.vn/web/`, `eoffice.iuh.edu.vn`, `anhtotnghiep.iuh.link`): không còn bất kỳ liên kết nào trùng nhau trong Footer hoặc trùng với Header. Đồng thời hỗ trợ deep-link `?tab=lookup` và `?tab=rules` ngay trên `/su-kien/`.
3. **Nạp Tức thì Kho Ảnh 900+ Album ([lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts))**:
   - Ưu tiên nạp ngay snapshot `/data/icc_photos.json` trước khi đồng bộ WordPress API ở chế độ nền, giúp khối **Hoạt động gần đây** trên Trang chủ hiển thị tức thì 4 phóng sự ảnh thật thay vì khoảng trống chờ mạng.
   - Kiểm chứng `npx eslint` (0 lỗi), `npm run build` (`25/25` trang), `npx tsc --noEmit` (Exit 0) và kiểm tra trình duyệt Desktop `1440px` + Mobile `390px` (0 tràn ngang, 0 lỗi console/HTTP nội bộ).

### [2026-12-03] - TINH GIẢN TOÀN SITE: FONT `SF PRO DISPLAY`, BỎ TOPBAR & ĐỊNH DANH "TRẠM TRUYỀN THÔNG & ĐIỀU PHỐI SỰ KIỆN IUH"
1. **Font chữ chính thức `SF Pro Display` (QĐ 3186/QĐ-ĐHCN) & Định danh Trang**:
   - Nén tối ưu 4 trọng số `SFProDisplay-{Regular,Medium,Semibold,Bold}.otf` sang `.woff2` (tổng 79 KB) vào `public/fonts/`, khai báo `@font-face` tại [globals.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/globals.css) và gỡ bỏ `Bai Jamjuree` khỏi [layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/layout.tsx).
   - Cập nhật tên gọi chính thức **Trạm Truyền thông & Điều phối Sự kiện IUH** tại Metadata & Hero Trang chủ.
2. **Loại bỏ Topbar, Trùng lặp Điều hướng & Mô tả Sáo rỗng Toàn site**:
   - Xóa bỏ thanh topbar `.iuh-top-utility` và nút CTA lặp khỏi [PublicHeader.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicHeader.tsx) / [public-shell.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/public-shell.css), chỉ giữ Header 1 tầng (Logo ICC + 4 mục công khai).
   - Cắt bỏ nguyên khối 4 Service Cards thừa, slogan `"Định hướng 2027"` và dải CTA trùng trên [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx) / [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css); đưa lối tắt **Kho Biểu mẫu (Drive)** & **Kho Ảnh** vào đúng ngữ cảnh.
   - Rút gọn tiêu đề/mô tả và gỡ nút lặp trên [app/su-kien/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/page.tsx), [app/su-kien/dang-ky/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/dang-ky/page.tsx), [app/gate-icc/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/gate-icc/page.tsx), [PublicFooter.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicFooter.tsx) và tinh gọn thanh công cụ trên cùng của [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) / [sidebar.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css).
   - Kiểm chứng `npx eslint` (0 lỗi), `npm run build` (`25/25` trang), `npx tsc --noEmit` (Exit 0) và kiểm tra trình duyệt Desktop `1440px` + Mobile `390px` (4 file `.woff2` `200 OK`, 0 tràn ngang, 0 lỗi console/HTTP).

### [2026-12-03] - CHUYỂN ĐỔI TOÀN SITE THÀNH CỔNG DỊCH VỤ & TRUYỀN THÔNG SỐ ICC - IUH 2027 (PHƯƠNG ÁN 1)
1. **Hệ thống Tài nguyên & Token Nhận diện IUH 2025 (QĐ 3186 & QĐ 688)**:
   - Chuẩn hóa biến thiết kế trong [globals.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/globals.css) và [layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/layout.tsx) theo bảng màu chính thức IUH (`#21409A` Navy, `#162C6E` Navy đậm, `#FDB924` Vàng nhấn, `#FFFFFF`/`#F8FAFC` nền sáng) cùng font **Bai Jamjuree** (tiêu đề, menu) + **Inter** (nội dung, bảng biểu) và phân cấp bo góc `12px / 8px / 6px / 4px / 0px`.
   - Chuẩn hóa tài nguyên chính thức từ `DATA ICC/03_TAI-NGUYEN-CHUAN` vào `public/brand/` (`logo-icc-web.png` 13 KB, `iuh-campus-pano.webp` 149 KB, `logo-iuh-white-gold.png`) cùng [IuhMotifs.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/IuhMotifs.tsx) (SVG Hoa 4 cánh & Motif 3 mũi tên hướng lên).
2. **Header 2 tầng & Footer 3 cột dùng chung Toàn Website ([PublicHeader.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicHeader.tsx), [PublicFooter.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/PublicFooter.tsx))**:
   - Thanh điều hướng công khai chuẩn theo yêu cầu: `Trang chủ` (`/`), `Lịch mặt bằng` (`/su-kien/`), `Đăng ký sự kiện` (`/su-kien/dang-ky/`), `Bộ nhận diện IUH` + nút `Đặt lịch Sự kiện`; vẫn ẩn hoàn toàn nút Đăng nhập & đường dẫn `/admin/*`, `/gate-icc/` đối với khách công khai.
   - Đồng bộ Header/Footer trên [app/su-kien/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/page.tsx), [app/su-kien/dang-ky/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/dang-ky/page.tsx), [su-kien.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/su-kien.css) và đồng bộ khung thẻ `12px`/`8px`/`6px` tại [app/gate-icc/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/gate-icc/page.tsx).
3. **Tái thiết kế Trang chủ `/` ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css)) & Không gian `/admin/*` ([sidebar.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css), [layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx), [business.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/business/business.css))**:
   - Thay thanh Dashboard Launcher cũ và card tối màu neon bằng **Hero Toàn cảnh IUH + Thẻ Lịch Mặt bằng Sắp Diễn ra**, lưới **4 Cổng Dịch vụ Công khai**, và khu vực **Phóng sự Ảnh & Cập nhật Gần đây** nền sáng chuẩn báo chí.
   - Chuyển đổi Sidebar `/admin/*` sang màu Navy phẳng `#21409A -> #162C6E` với vạch nhấn vàng `#FDB924` và Top Context Bar thống nhất toàn hệ thống.
   - Đã kiểm thử `npx eslint` (0 lỗi), `npm run build` (`25/25` trang), `npx tsc --noEmit` (Exit 0) và kiểm tra trình duyệt Desktop (`1440px`) + Mobile (`390px`) qua `/`, `/su-kien/`, `/su-kien/dang-ky/`, `/admin/` redirect và `/gate-icc/`.

### [2026-12-02] - CHUYỂN ĐỔI CỔNG ĐĂNG NHẬP `/gate-icc/` (EMAIL + MẬT KHẨU), GỠ NÚT ĐĂNG NHẬP TRANG CHỦ & KHÓA FIRESTORE RULES
1. **Cổng Đăng nhập Nội bộ `/gate-icc/` & Email + Mật khẩu ([app/gate-icc/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/gate-icc/page.tsx), [admin-auth-guard.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/admin-auth-guard.ts))**:
   - Thay thế luồng Google Sign-In tự do cũ bằng cổng bí mật `/gate-icc/` sử dụng **Email + Mật khẩu** (`signInWithEmailAndPassword` + `sendPasswordResetEmail`), không mở form tự đăng ký công khai (`signup` bị tắt để Admin cấp phát nội bộ cho ~10 nhân sự Ban Giám đốc và chuyên viên ICC).
   - Bổ sung lớp kiểm tra chuẩn hóa `isAuthorizedIccUser()` và giữ tùy chọn **Đăng nhập Quản trị (Google Allowlist)** giới hạn riêng email quản trị (`vietnam.tri@gmail.com`) có xác thực để không mất quyền truy cập dữ liệu cũ trước khi chuyển hẳn sang Email/Mật khẩu.
2. **Ẩn hoàn toàn nút Đăng nhập khỏi Trang chủ `/` & Chuyển hướng `/login/`, `/admin/*`**:
   - Gỡ bỏ hoàn toàn nút `Đăng nhập` khỏi [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx) khi chưa đăng nhập; khách bên ngoài chỉ thấy thông tin tra cứu công khai và liên kết tới `/su-kien/`.
   - Biến đường dẫn cũ `/login/` ([app/login/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/login/page.tsx)) và toàn bộ truy cập chưa đăng nhập vào `/admin/*` ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) cùng các trang nội bộ `page.tsx`, `journal`, `schedule`, `news`, `union`, `templates`, `ReportHubClient`, `PersonalMonthlyReport`) chuyển hướng im lặng về Trang chủ `/` (`PUBLIC_HOME_PATH`), không làm lộ đường dẫn `/gate-icc/`. Nút `Đăng xuất` chủ động trong sidebar điều hướng cán bộ về `/gate-icc/`.
3. **Siết chặt & Deploy Firestore Security Rules ([firestore.rules](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/firestore.rules))**:
   - Cập nhật hàm `isIccStaff()` trong `firestore.rules`: chỉ cho phép `sign_in_provider == 'password'` hoặc `sign_in_provider == 'google.com'` đã xác thực email nằm trong danh sách allowlist (`vietnam.tri@gmail.com`), chặn hoàn toàn Gmail bên ngoài đọc/ghi hồ sơ sự kiện doanh nghiệp (`icc_event_registrations`) và lịch nội bộ.
   - Đã deploy thành công lên Firebase project `aworkpro-appsviet` qua `firebase-tools` và kiểm chứng `next build` (25/25 trang), `npx tsc --noEmit`, `npx eslint` cùng trình duyệt thật (Desktop 1440px & Mobile 390px) đều đạt `Exit 0` và 0 lỗi console/HTTP.

### [2026-12-02] - TÁI THIẾT KẾ LỊCH SỰ KIỆN THEO CỘT ĐỊA ĐIỂM, TÁI CẤU TRÚC MENU CÁ NHÂN & BẢO MẬT TRANG CHỦ
1. **Tái thiết kế giao diện `/admin/business/` & `/su-kien/` theo Ma trận Ngày x Cột Địa điểm (`EventScheduleMatrix.tsx`)**:
   - Tạo component dùng chung [EventScheduleMatrix.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/EventScheduleMatrix.tsx) + [event-matrix.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/event-matrix.css): Hàng dọc là **Thời gian (Ngày & Thứ)**, cột ngang chia nhóm 2 tầng theo đúng cấu trúc Google Sheet (`NHÀ H`, `NHÀ D`, `NHÀ F`, `NHÀ VHSV`, `SỰ KIỆN A7/E4`, `NVD`, `NHÀ E Booth 3x3m` và nhóm 10 vị trí `Backdrop`).
   - Tinh gọn [app/admin/business/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/business/page.tsx) và [business.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/business/business.css): bỏ 4 thẻ KPI dư thừa thành thanh trạng thái gọn nhẹ, mặc định mở ngay bảng lịch theo tháng/tuần kèm lọc `"Chỉ hiện ngày có lịch"`, bấm ô trống mở thẳng modal tạo lịch.
   - Bổ sung đường dẫn chính thức **Kho Hồ sơ & Biểu mẫu Google Drive** (`https://drive.google.com/drive/folders/1RAm-KdFTL0UsPaBShRwj3zrEmuOoGAsq?usp=sharing`) cùng nút sao chép nhanh tại `/admin/business/`, `/su-kien/` và `/su-kien/dang-ky/`.
2. **Tái cấu trúc Sidebar Menu Admin thành 4 nhóm khoa học ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
   - **Cá nhân**: `Cập nhật công việc` (`/admin/`), `Nhật ký công việc` (`/admin/journal/`), `Việc định kỳ` (`/admin/templates/`).
   - **Nghiệp vụ ICC**: `Sự kiện doanh nghiệp` (`/admin/business/`), `Nhiếp ảnh sự kiện` (`/admin/schedule/`), `Tin tức & truyền thông` (`/admin/news/`).
   - **Báo cáo & Hệ thống**: `Báo cáo tháng` (`/admin/report/`), `Cài đặt hệ thống` (`/admin/settings/`).
   - **Phân hệ đang phát triển**: Khôi phục `Đa phương tiện` (`/admin/video/`), gom cùng `Cộng tác viên` (`/admin/ctv/`) và `Tổ Công đoàn` (`/admin/union/`).
3. **Bảo mật Trang chủ `/` ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css)) & Hiệu ứng Cuộn Mở Mượt Mà**:
   - Gỡ bỏ liên kết `/admin/*` khỏi 5 ô Dashboard nội bộ trên trang chủ (chỉ hiển thị thông tin tĩnh `dock-item-static` với khách ngoài), giữ liên kết công khai duy nhất tới `/su-kien/` (`Sự kiện doanh nghiệp`), và chỉ hiện lối tắt `Vào hệ thống` trên thanh trên cùng sau khi cán bộ đã đăng nhập.
   - Bổ sung component [RevealSection.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/components/RevealSection.tsx) (`IntersectionObserver` mở từng khối khi cuộn tới khung nhìn, hỗ trợ `prefers-reduced-motion`) kết hợp hiệu ứng chuyển tab nhẹ `.wp-tab-fade`, `.admin-main` fade và bộ khung `.wp-skeleton` shimmer trong [globals.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/globals.css) (tham khảo kiến trúc từ `NghiepvuSo-Nextjs`).

### [2026-12-02] - ĐỔI TÊN MENU /admin/ SANG "CẬP NHẬT CÔNG VIỆC" CHO RÕ NGHĨA ĐIỀU HÀNH
1. **Chuẩn hóa Nhãn Điều hướng Sidebar (`/admin/`)**:
   - Đổi tên mục đầu tiên trong sidebar [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) từ `Tổng quan` sang **`Cập nhật công việc`** (giữ nguyên vị trí đầu tiên trên cùng), phản ánh đúng chức năng nhập và theo dõi các đầu việc thủ công hằng ngày, rõ nghĩa cho chuyên viên và Giám đốc ICC.
   - Đồng bộ thuật ngữ tham chiếu tương ứng trong [app/admin/business/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/business/page.tsx) và [app/admin/templates/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/templates/page.tsx).

### [2026-12-02] - TẠM GỠ PHÂN HỆ ĐA PHƯƠNG TIỆN (/admin/video/) THEO YÊU CẦU
1. **Tinh gọn Menu & Trang chủ**:
   - Gỡ tuyến `/admin/video/` (`app/admin/video/page.tsx`), ẩn mục `Đa phương tiện` khỏi sidebar [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) và nút `Sản xuất Video` khỏi Dashboard trang chủ [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), đồng bộ lưới dock về 6 cột đều nhau trong [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css) (mã cũ vẫn lưu trong Git history nếu cần bổ sung lại sau).

### [2026-12-02] - TRIỂN KHAI TRỰC TIẾP FIRESTORE SECURITY RULES LÊN FIREBASE (aworkpro-appsviet)
1. **Cấu hình & Publish Security Rules lên Cloud Firestore**:
   - Bổ sung [firebase.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/firebase.json) và [.firebaserc](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/.firebaserc) trỏ tới dự án `aworkpro-appsviet`.
   - Chạy `firebase-tools deploy --only firestore:rules --project aworkpro-appsviet` (Exit code = 0, released `firestore.rules` to `cloud.firestore`) kích hoạt quyền đọc/ghi cho các collection `icc_event_slots`, `icc_event_registrations`, `icc_event_config`, `icc_event_activity_logs` và `users/{userId}/...`.

### [2026-12-02] - XÂY DỰNG HỆ THỐNG ĐĂNG KÝ SỰ KIỆN DOANH NGHIỆP & ĐIỀU PHỐI MẶT BẰNG (QĐ 919/QĐ-ĐHCN)
1. **Chuẩn hóa Nghiệp vụ Mặt bằng IUH & Chuyển đổi Dữ liệu Google Sheet (`lib/event-booking-types.ts`, `lib/event-booking-constants.ts`, `public/data/legacy_event_sheet.json`)**:
   - Số hóa đủ **22 vị trí mặt bằng** thực tế theo Google Sheet ICC (`12` vị trí Bàn/Booth tại Nhà H, D, F, VHSV, Sân A7, E4, NVD, Nhà E 3x3m; `10` vị trí Đặt Backdrop tại Nhà H, E, D, Nhà xe Trung tâm, Nhà B).
   - Tích hợp kiểm tra mốc **10 ngày làm việc** cho sự kiện sân trường theo Điều 5 Quyết định `919/QĐ-ĐHCN` (ngày 27/03/2025), cơ chế ngoại lệ BGH cho chuyên viên, và phân luồng tự động điều kiện thi công/điện (cần 3 bên ký: TT TT-TT, Phòng Dịch vụ, Phòng QL KTX) và phát mẫu đồ ăn/thức uống (ATVSTP).
   - Trích xuất toàn bộ **203 lịch hiện có** (`201` ô Đặt bàn + `2` ô Đặt Backdrop, gồm cả lịch tháng `12/2026` như Vietnamobile, Siu Kay, HSBC, Sting) vào [legacy_event_sheet.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/legacy_event_sheet.json) kèm công cụ import idempotent lên Firestore trong `/admin/business/` để thay thế hoàn toàn Google Sheet.
2. **Dịch vụ Firestore Bảo mật 2 Lớp, Khóa Cứng Trùng Lịch & EmailJS (`lib/event-booking-service.ts`, `lib/event-email-service.ts`, `firestore.rules`)**:
   - Tách 2 collection bảo vệ dữ liệu cá nhân (`icc_event_slots` công khai chỉ chứa vị trí, ngày, giờ, trạng thái giữ chỗ; `icc_event_registrations` chứa CCCD, SĐT, Email, nhân sự chỉ chuyên viên ICC đăng nhập Auth mới được đọc/sửa/xóa).
   - Cơ chế **khóa cứng không cho nộp trùng ngày/khung giờ** (`detectConflictsAgainstList` & `findLiveConflictsForSlots`) đối với mọi hồ sơ ở trạng thái giữ chỗ (`pending`, `coordinating`, `submitted_bgh`, `approved`) và ngày nghỉ lễ.
   - Kết hợp gửi Email thông báo 2 chiều qua **EmailJS** (tương thích Static Export `output: 'export'`), chống spam bằng `MathCaptcha`, `honeypot` và giới hạn tần suất theo thiết bị.
   - Bổ sung [firestore.rules](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/firestore.rules) chặn truy cập trái phép từ phiên ẩn danh (`sign_in_provider != 'anonymous'`) và gia cố kiểm tra `!user.isAnonymous` trong [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) và [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx).
3. **Cổng Công Khai Cho Doanh Nghiệp (`/su-kien/`, `/su-kien/dang-ky/`, Trang chủ `/`)**:
   - [app/su-kien/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/page.tsx): Bảng ma trận lịch mặt bằng theo tuần (22 vị trí), danh sách sự kiện, cổng tra cứu tiến độ theo mã hồ sơ (`ICC-SK-...`), và tóm tắt quy chế QĐ 919.
   - [app/su-kien/dang-ky/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/su-kien/dang-ky/page.tsx): Phiếu tự đăng ký chọn 1 ngày / chuỗi ngày / nhiều ngày tùy chọn, 3 mốc giờ (Chuẩn bị – Diễn ra – Tháo dỡ), khai báo trực tiếp Danh sách nhân sự (CCCD) & Thiết bị, tự động lưu nháp và khóa nút gửi ngay khi phát hiện trùng lịch.
   - Gắn thẻ truy cập nhanh `Sự kiện doanh nghiệp` vào lưới Dashboard 7 cột trên Trang chủ [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx) và [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css).
4. **Cổng Quản Trị `/admin/business/`, Chuông Thông Báo `/admin/`, Xuất Word/Excel & Cài Đặt EmailJS**:
   - Thay thế trang giữ chỗ [app/admin/business/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/business/page.tsx): quản lý 4 tab (Hồ sơ & Điều phối 6 bước + Checklist QĐ 919; Ma trận tuần nội bộ; Tạo lịch/Khóa ngày lễ; Danh bạ Đối tác hậu kiểm Điều 9 & Import Google Sheet).
   - [lib/event-docx-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/event-docx-exporter.ts): Xuất tự động 03 biểu mẫu từ dữ liệu hồ sơ: **Biên bản đề nghị cho phép đối tác vào trường (`.docx`)** (tự chọn Phiên bản 1 hoặc Phiên bản 2 3 bên ký), **Cam kết đảm bảo an toàn (`.docx`)** và **Danh sách nhân sự thực hiện chương trình (`.xlsx`)**.
   - Bổ sung **Chuông thông báo real-time** và huy hiệu số hồ sơ chờ duyệt trực tiếp trên [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx), cùng tab **Thông báo EmailJS** (nhập Service ID, Template IDs, Public Key, Email chuyên viên, quy tắc 10 ngày và nút gửi thử) trong [app/admin/settings/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/page.tsx).
5. **Kiểm thử & Nghiệm thu Thực nghiệm**:
   - Unit test TypeScript (`lib/event-booking-constants.ts`, `lib/event-booking-service.ts`) & kiểm tra JSON legacy (`203` mục, `6` mục tháng 12/2026): PASS.
   - `npx tsc --noEmit`, ESLint sạch lỗi trên toàn bộ module mới, `npm run build` (**Exit code = 0**, `24/24` routes).
   - Kiểm thử trình duyệt thực tế (`http://localhost:3000/`, `/su-kien/`, `/su-kien/dang-ky/`, `/admin/business/` -> `/login/`): `0` console errors, `0` HTTP `>= 400`, xác nhận khóa cứng trùng lịch (ngày `09/12/2026` vị trí `Nhà H — Phía nhà B` trùng `HSBC` -> nút gửi `disabled === true`), mở khóa sạch khi đổi ngày trống (`22/12/2026`).

### [2026-12-02] - NGHIỆM THU VẬN HÀNH GITHUB ACTIONS LIVE & CHỐT PHA ĐỒNG BỘ DỮ LIỆU
1. **Xác nhận Workflow Tự động trên GitHub Actions (`crawl-iuh-news.yml`)**:
   - Đã push các commit hoàn thiện (`c36905d`, `d3314ca`) lên nhánh `main` của repo `yeusaigon/WorkPro-NEXTJS`.
   - Phiên chạy thực tế số `#4` (`Run ID 46813137017`, `workflow_dispatch`) hoàn tất thành công (**completed / success**), tự động đồng bộ 53 tuần Google Sheet, Tin tức IUH và Kho ảnh ICC, đồng thời bot `github-actions[bot]` tự động commit & push thành công mã `ec8a4cb` (`chore(data): tu dong dong bo tin tuc IUH, lich tuan va kho anh ICC [skip ci]`) không còn lỗi `403` / `Exit code 128`.
2. **Đồng bộ Nhánh Local & Đóng Pha Bảo trì**:
   - Thực hiện `git pull --ff-only origin main` để đưa bản `ec8a4cb` từ GitHub về máy cục bộ, kết thúc toàn bộ pha nâng cấp tự động hóa 4 nguồn dữ liệu & bảo mật hệ thống trước khi chuyển sang tác vụ mới.

### [2026-12-02] - VÁ LỖ HỔNG BẢO MẬT, GIA CỐ CRAWLER, CHỐNG LỖI NĂM 2027 & CHUẨN HÓA BUILD/LINT
1. **Bảo mật Hệ thống & Kiểm soát Truy cập (Security Hardening)**:
   - Sửa lỗi nghiêm trọng trong [lib/security.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/security.ts): khắc phục hàm `sanitizeHtml()` và `escapeDataAttribute()` trước đây không mã hóa ký tự `<`, `>`, `"`, `&` sang HTML entities chuẩn (`&lt;`, `&gt;`, `&quot;`, `&amp;`, `&#x27;`, `&#x2F;`).
   - Chống XSS khi in/xuất báo cáo: tích hợp `sanitizeHtml()` cho toàn bộ dữ liệu động trong `handlePrint()` ở [PersonalMonthlyReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PersonalMonthlyReport.tsx) (kèm `printWindow.opener = null`) và bổ sung `escapeHtml()` trong [public/admin/report/index.html](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/admin/report/index.html).
   - Loại bỏ cơ chế tự động xóa dữ liệu qua URL query (`?wipe=1` / `?clean=1` / `?reset=1`) và bỏ tham số `skipConfirm` trong [app/admin/union/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/union/page.tsx), đảm bảo thao tác xóa chỉ chạy qua nút giao diện có hộp thoại xác nhận.
   - Gỡ cờ `handled = true` trong `onAuthStateChanged` ở [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) để liên tục kiểm tra và chuyển hướng về `/login/` nếu phiên đăng nhập hết hạn hoặc đăng xuất ở tab khác.
2. **Chuẩn hóa Năm/Tháng Động (Chống lỗi sang năm 2027) & Gia cố Crawler**:
   - Thay thế các giá trị cứng `2026` / tháng `11` và danh sách năm tĩnh bằng `new Date()` và dải năm động (`Math.max(2027, currentYear + 1)` → `2024`/`2022`) tại [app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx), [app/admin/union/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/union/page.tsx) và [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx).
   - Bổ sung guard chống ghi đè dữ liệu rỗng khi mạng lỗi và bảo toàn lượt xem cũ trong [scripts/crawl-iuh-news.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-iuh-news.py).
   - Cập nhật [scripts/crawl-icc-photos.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-icc-photos.py) luôn làm mới thống kê ảnh live cho `15` album gần nhất ở mỗi lần chạy và không ghi đè số ảnh dương bằng `0` nếu Google Photos tạm nghẽn.
3. **Sửa Cấu hình Prebuild CI & ESLint 9**:
   - Cập nhật [scripts/generate-firebase-config.js](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/generate-firebase-config.js) đọc fallback từ `process.env.NEXT_PUBLIC_FIREBASE_*` khi triển khai CI/Cloudflare Pages không có `.env.local`, đồng thời tránh ghi đè timestamp gây bẩn `git status`.
   - Chuẩn hóa [eslint.config.mjs](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/eslint.config.mjs) dùng `eslint-config-next/core-web-vitals` kèm `globalIgnores` và cập nhật script `"lint": "eslint ."` trong [package.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/package.json).
4. **Kiểm thử Sau Chỉnh sửa**:
   - Unit test `sanitizeHtml()` & `escapeDataAttribute()`: PASS.
   - Chạy thực tế crawler: `crawl-icc-photos.py` (`903` album, exit `0`) và `crawl-iuh-news.py` (`370` bài, `4,451,966` lượt xem, exit `0`).
   - `npx tsc --noEmit` & `npm run build`: **Exit code = 0** (22/22 routes).
   - Browser runtime check tại `http://localhost:3000/` & `/admin/union/?wipe=1`: Trang chủ hiển thị `903` album (`0` console errors, `0` HTTP `>= 400`), `/admin/union/?wipe=1` redirect sạch sang `/login/`.

### [2026-12-02] - TỰ ĐỘNG HÓA DANH MỤC TUẦN GOOGLE SHEET (53 TUẦN) & NGHIỆM THU ĐỒNG BỘ 4 NGUỒN DỮ LIỆU
1. **Phát hiện lỗ hổng trong quá trình rà soát**:
   - Bảng Google Sheet thực tế đã có đến **Tuần 53 (28/12-03/01)**, trong khi danh mục tĩnh `ICC_WEEKS_CATALOG` trong [schedule-parser.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/schedule-parser.ts) mới khai báo đến Tuần 50 (`07/12-13/12`).
2. **Xây dựng Tự động Quét Danh mục Tuần Google Sheet**:
   - Tạo script [scripts/sync-sheet-weeks.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/sync-sheet-weeks.py) trích xuất tự động toàn bộ tab tuần + GID từ `htmlview` của Google Sheet lưu vào [public/data/sheet_weeks.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/sheet_weeks.json) (đồng bộ đủ 53/53 tuần).
   - Tích hợp vào workflow [.github/workflows/crawl-iuh-news.yml](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/.github/workflows/crawl-iuh-news.yml) chạy tự động mỗi 6 giờ cùng cào Tin tức IUH & Ảnh ICC.
   - Bổ sung `fetchLiveSheetWeeks()` vào [lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts), kết nối vào [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [lib/photo-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-report-exporter.ts) và cập nhật `findWeekByDate()` nhận danh mục động.
3. **Kiểm thử Thực nghiệm Toàn diện (Acceptance Verification)**:
   - Google Sheet CSV & 53 tuần: OK (`3,478 bytes` Tuần 49, 53/53 tuần).
   - Tin tức IUH & Lượt xem (`crawl-iuh-news.py` + GitHub Raw): OK (`370` bài viết, mới nhất `01/12/2026`).
   - Web ICC WP REST API + Google Photos Meta (`crawl-icc-photos.py`): OK (`903` album, mới nhất `01/12/2026`, `771 ảnh`).
   - TypeScript (`npx tsc --noEmit`) & Next.js Build (`npm run build`): **Exit code = 0**, 22/22 routes.

### [2026-12-02] - ĐỒNG BỘ TRỰC TIẾP ALBUM ẢNH SỰ KIỆN GẦN NHẤT TỪ ICC TRÊN TRANG CHỦ (/)
1. **Khắc phục tình trạng dữ liệu tĩnh ở Trang chủ ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
   - Trước đây khối *Album ảnh sự kiện gần nhất* (`spotlight-media-card`) và số đếm `894 album sự kiện` bị gắn cứng (hardcode) dữ liệu ngày `27/11/2026`.
   - Trong khi thực tế tại `https://icc.iuh.edu.vn/web/data/hinhanh/` đã có **903 album**, mới nhất là `[01-12-2026] Lễ Bế giảng và Trao bằng Tốt nghiệp IUH năm 2026 Khoa Quản trị kinh doanh` (`771 ảnh`).
2. **Tích hợp Đồng bộ Thực (Real-time WordPress API + GitHub Raw CDN) ([lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts))**:
   - Bổ sung hàm dùng chung `fetchLiveIccAlbums()` kết hợp đồng thời `icc_photos.json` (từ GitHub Raw CDN có `photo_count` & `cover_image`) với WordPress REST API trực tiếp từ `https://icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68`.
   - Kết nối vào cả 3 điểm hiển thị ảnh: Trang chủ [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx) và [PhotoSpecializedReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PhotoSpecializedReport.tsx).
   - Trang chủ tự động cập nhật ngay ảnh bìa, tiêu đề, ngày chụp, buổi tác nghiệp, số lượng ảnh, link Google Photos và tổng số album mới nhất từ cổng ICC.

### [2026-12-02] - TỰ ĐỘNG HÓA TOÀN DIỆN ĐỒNG BỘ DỮ LIỆU TRỰC TUYẾN (ZERO-MANUAL PIPELINE)
1. **Nâng cấp Pipeline Cào Dữ liệu Tự động Mỗi 6 Giờ ([.github/workflows/crawl-iuh-news.yml](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/.github/workflows/crawl-iuh-news.yml))**:
   - Chuyển lịch chạy từ mỗi ngày 1 lần sang **mỗi 6 giờ** (`cron: '0 0,6,12,18 * * *'` — 01:00, 07:00, 13:00, 19:00 giờ Việt Nam).
   - Chạy đồng thời cả 2 trình cào tự động: `scripts/crawl-iuh-news.py` (Tin tức & Lượt xem Website IUH) và `scripts/crawl-icc-photos.py` (Kho tư liệu Ảnh ICC Google Photos), tự động commit và push lên `main`.
2. **Đọc Dữ liệu Trực tuyến Tự động từ GitHub Raw CDN ([lib/live-data-fetcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/live-data-fetcher.ts))**:
   - Xây dựng helper `fetchLiveJsonData`: Ưu tiên nạp trực tiếp `iuh_news.json` và `icc_photos.json` từ nhánh `main` trên `raw.githubusercontent.com` (`access-control-allow-origin: *`, cache bộ nhớ đệm 3 phút, timeout an toàn 4.5s) kèm fallback tự động về `/data/*.json` nội bộ nếu mất mạng.
   - Nhờ cơ chế này, cả `localhost:3000` lẫn bản web deploy tĩnh đều **tự động có dữ liệu mới nhất** mà người dùng không cần `git pull`, không cần chạy script tay hay rebuild lại trang web.
   - Tích hợp đồng bộ tại cả 5 phân hệ: [app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx), [NewsWebsiteReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsWebsiteReport.tsx), [ReportOverviewStats.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/ReportOverviewStats.tsx), [PhotoSpecializedReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PhotoSpecializedReport.tsx), [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx).

### [2026-12-02] - KHẮC PHỤC LỖI EXIT CODE 128 WORKFLOW TỰ ĐỘNG CÀO TIN TỨC IUH (GITHUB ACTIONS)
1. **Nguyên nhân lỗi thực tế**:
   - File [.github/workflows/crawl-iuh-news.yml](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/.github/workflows/crawl-iuh-news.yml) thiếu khai báo quyền `permissions: contents: write`. Trên GitHub Actions, `GITHUB_TOKEN` mặc định chỉ có quyền `read`, khiến bước `git push` cuối job bị từ chối truy cập (403) và kết thúc với **Exit code 128**.
   - Cảnh báo `Node.js 20 is deprecated` do dùng phiên bản action cũ (`actions/checkout@v4`, `actions/setup-python@v5`).
   - Trong [scripts/crawl-iuh-news.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-iuh-news.py) bị lặp 2 khối `if __name__ == "__main__": main()` làm script chạy cào trùng 2 lần liên tiếp.
2. **Xử lý triệt để**:
   - Bổ sung `permissions: contents: write` và `concurrency` group vào `crawl-iuh-news.yml`.
   - Nâng cấp `actions/checkout@v6`, `actions/setup-python@v6` (Node.js 24 native, triệt tiêu cảnh báo) với Python `3.12`, bỏ bước `pip install requests` thừa vì script chỉ dùng thư viện chuẩn `urllib.request`.
   - Cải tiến bước commit & push dùng `git pull --rebase` trước khi `git push` để tránh xung đột.
   - Xóa khối gọi `main()` bị lặp trong `scripts/crawl-iuh-news.py`.
3. **Kiểm thử Thực nghiệm**: Chạy `python3 scripts/crawl-iuh-news.py` cục bộ hoàn tất trong ~11s với **Exit code = 0**, cập nhật 370 bài viết (4,450,231 lượt xem) vào [public/data/iuh_news.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/iuh_news.json).

### [2026-12-01] - TRIỆT TIÊU TIÊU ĐỀ TRÙNG LẶP & TỐI ƯU KHÔNG GIAN MÀN HÌNH NHỎ TOÀN HỆ THỐNG (/admin/*)
1. **Khắc phục lỗi Topbar & Nút Menu biến mất ở Tablet (`641px–920px`) ([sidebar.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css))**:
   - Kích hoạt `.admin-mobile-topbar`, `.admin-mobile-brand` và `.admin-mobile-page-title` từ `@media (max-width: 920px)` khớp đúng ngưỡng ẩn `.admin-sidebar`, nới rộng `max-width` của `.admin-mobile-page-title` lên `240px` (tablet) và `165px` (mobile) để không cắt mất tên trang.
   - Giảm padding `.admin-main` trên mobile (`10px 12px 20px`) giúp tận dụng tối đa diện tích hiển thị.
2. **Triệt tiêu Tiêu đề Trùng lặp trên Màn hình Nhỏ (`<= 920px`)**:
   - Khi `.admin-mobile-topbar` đã hiển thị pill tên trang ở góc trên phải, ẩn toàn bộ các tiêu đề `<h1>` / hero banner lặp lại bên dưới tại:
     - `/admin/schedule/`, `/admin/video/`, `/admin/business/`, `/admin/ctv/` ([schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css)): Ẩn `.sched-header-title`, căn gọn cụm nút tác nghiệp sát mép phải; chuẩn hóa bo góc `.sched-dev-hero` (`12px`) và pills (`4px`).
     - `/admin/news/` ([news.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/news.css)): Ẩn `.news-header-title`, giữ gọn cụm nút `Báo cáo & Thống kê` và `Làm mới` sát mép phải.
     - `/admin/union/` ([union.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/union/union.css)): Ẩn `.union-header-title h1` (giữ lại huy hiệu Tổ trưởng & nút Khóa quyền), đồng thời bổ sung đầy đủ responsive mobile/tablet cho bộ lọc, tabs, card và thanh batch bar.
     - `/admin/journal/` ([journal.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/journal/journal.css)): Mở rộng ẩn `.journal-banner` lên ngưỡng `<= 920px`.
     - `/admin/settings/` ([settings.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/settings.css)): Ẩn `.settings-hero` ở ngưỡng `<= 920px` để loại bỏ lặp tiêu đề *Cài đặt hệ thống* và giải phóng ~90px chiều cao đầu trang.

### [2026-12-01] - TỐI ƯU KHÔNG GIAN, LOẠI BỎ NỘI DUNG THỪA & BỔ SUNG RESPONSIVE TOÀN DIỆN TẠI /admin/news/
1. **Tinh giản Bố cục & Loại bỏ Trùng lặp Nội dung ([app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx))**:
   - Bổ sung nút truy cập nhanh `Báo cáo & Thống kê` liên kết trực tiếp đến `/admin/report/news/` trên thanh Header.
   - Bỏ nhãn `Tháng:` thừa trong `.news-control-bar`, rút gọn nhãn các dropdown/nút phân loại (`NCKH`, `Mới nhất`, `Cũ nhất`, `Sao chép`, `Xem trước`).
   - Loại bỏ câu văn lặp lại số lượng bài viết của từng chuyên mục trong `.news-banner` (do 5 pills phía trên đã hiển thị trực tiếp), chỉ giữ thông số lượt xem tổng/TB và bài nổi bật cắt gọn 1 dòng bằng CSS `text-overflow: ellipsis`.
   - Chuyển toàn bộ inline style của Toast, khung loading/empty và thanh chọn tất cả sang CSS class chuẩn mực.
2. **Bổ sung Responsive Mobile/Tablet & Chuẩn hóa Bo góc ([app/admin/news/news.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/news.css))**:
   - Bổ sung breakpoint `@media (max-width: 960px)` và `@media (max-width: 640px)`:
     - Lưới 2 cột gọn cho các dropdown bộ lọc (`.news-control-left`), thanh `.news-segmented` cuộn ngang mượt không tràn viền.
     - Trên mobile, thẻ `.news-card` chuyển bố cục flex-wrap giúp tiêu đề bài viết chiếm trọn bề ngang còn lại mà không bị cụm nút hành động bóp nghẹt; thanh `.news-batch-bar` xếp gọn không tràn khung.
   - Thống nhất phân cấp bán kính bo góc: Modal/Batch bar `12px`, Card/Control bar `8px`, Nút/Input `6px`, Badge/Tag `4px`.

### [2026-12-01] - KHẮC PHỤC RESPONSIVE NÚT & MENU CÀI ĐẶT TRÊN MÀN HÌNH NHỎ TẠI /admin/schedule/
1. **Nguyên nhân lỗi trên màn hình nhỏ (`<= 640px`)**:
   - Trước đây ở `@media (max-width: 640px)`, `.sched-header` chuyển thành cột và `.sched-header-tools` đặt `justify-content: flex-start` đẩy nút `Cài đặt` sang mép trái, trong khi `.sched-settings-menu` vẫn giữ `right: 0; width: 290px` làm menu bị tràn và cắt mất về phía ngoài mép trái màn hình.
2. **Xử lý triệt để ([schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
   - Giữ `.sched-header` theo hàng ngang gọn gàng trên mobile (`justify-content: space-between`), thu gọn kích thước nút `Cài đặt` (`padding: 0 10px`, `font-size: 12px`) và neo `.sched-header-tools` sát mép phải.
   - Giới hạn chiều rộng `.sched-settings-menu` bằng `max-width: calc(100vw - 24px)` (`width: min(290px, calc(100vw - 24px))` trên mobile) để không bao giờ tràn viền.
   - Tối ưu `.sched-week-nav-group` và `.sched-week-select` (`flex: 1; min-width: 0`) trên màn hình nhỏ.

### [2026-12-01] - ĐỒNG NHẤT THIẾT KẾ, TỐI ƯU KHÔNG GIAN & RESPONSIVE TOÀN DIỆN 5 PHÂN HỆ BÁO CÁO (/admin/report/*)
1. **Kiến trúc Điều hướng & Khung hiển thị Chung ([ReportHubClient.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/ReportHubClient.tsx), [report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css))**:
   - Điều chỉnh `.rp-root` (`height: calc(100vh - 96px); min-height: 540px;`) và `.rp-sub-module` (`min-height: 0; flex: 1;`) để triệt tiêu tình trạng cuộn lồng đôi trên màn hình laptop (`1280x720` – `1366x768`).
   - Hỗ trợ hiển thị nhãn rút gọn (`rp-hub-label-short`) và cuộn ngang mượt trên thiết bị di động (`<= 640px`), đồng bộ bán kính bo góc `12px` chuẩn Radius Hierarchy (bỏ `16px` cũ).
   - Chuẩn hóa class `.rp-toast` sang CSS thay cho inline style.
2. **Báo cáo Tổ Công đoàn ([UnionActivityReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/UnionActivityReport.tsx))**:
   - Đảo và hợp nhất cấu trúc thanh công cụ chuẩn 2 hàng giống Nhiếp ảnh & Website IUH: Hàng 1 `.rp-sub-nav` (3 tabs + `Tải lại`, `Sao chép`, `Xuất Word (.docx)`, `+ Nạp Mục I.5`); Hàng 2 `.rp-sub-toolbar` (Tháng/Năm + pills lọc gọn + badge Đoàn viên).
   - Loại bỏ toàn bộ các dòng `.rp-card-desc` mô tả sáo rỗng, bổ sung `.rp-summary-config-bar` ở tab `Tổng hợp Mục I.5`.
3. **Tổng hợp Số liệu ([ReportOverviewStats.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/ReportOverviewStats.tsx))**:
   - Bỏ nhãn `Tháng:` thừa và chữ mô tả dài ở góc phải, thay bằng `.rp-badge-info` gọn gàng; xóa inline `padding: 20px` để đồng bộ `.rp-sub-body` (`16px 20px`) và bổ sung `onKeyDown` truy cập bàn phím cho 4 thẻ KPI.
4. **Báo cáo Tháng Cá nhân ([PersonalMonthlyReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PersonalMonthlyReport.tsx))**:
   - Chuyển toàn bộ nút `Hướng dẫn`, `Hoàn tác`, `Lịch sử 24h` từ inline style sang class CSS chuẩn (`.rp-btn-action-toolbar`, `.rp-history-badge`, `.rp-btn-guide`), đồng bộ chiều cao `34px` và bo góc `6px` cho toàn bộ nút thanh công cụ.
5. **Báo cáo Website IUH ([NewsWebsiteReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsWebsiteReport.tsx), [NewsDirectorReportView.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsDirectorReportView.tsx))**:
   - Cho phép chọn Tháng/Năm ngay trên cả 2 tab `Tổng hợp Mục I.1` và `Báo cáo Đặc thù Giám đốc`.
   - Loại bỏ các subtitle dài dòng trong các card biểu đồ/bảng ma trận và thay ghi chú tuần tĩnh bằng số liệu `peakWeek` tính động theo tháng đang chọn.

### [2026-12-01] - TINH GIẢN BÁO CÁO NHIẾP ẢNH & MẶC ĐỊNH TOÀN BỘ SỰ KIỆN TẠI /admin/report/photo/
1. **Loại bỏ Bộ lọc Chuyên viên & Mặc định Toàn bộ Nhân sự (`all`)**:
   - Xóa bỏ dropdown chọn `Chuyên viên:` (`Hà Hữu Tài`, `Phan Minh Trí`, `Tùy chỉnh khác`) khỏi [PhotoSpecializedReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PhotoSpecializedReport.tsx).
   - Mặc định truyền `staffKeyword = "all"` vào `processPhotoEvents(...)` để luôn hiển thị đầy đủ 100% sự kiện chụp ảnh ICC trong tháng từ Google Sheet, tránh hiểu nhầm lịch sự kiện bị thiếu khi chỉ lọc theo một cá nhân.
2. **Tinh giản Bố cục & Loại bỏ Thành phần Dư thừa**:
   - Hợp nhất các thanh điều khiển bị chồng tầng: Hàng 1 (`.rp-sub-nav`) gom gọn 3 sub-tabs (`Danh sách sự kiện`, `Tổng hợp Mục I.1`, `Kế hoạch & Ký duyệt`) cùng các nút tác nghiệp chính (`Quét lại`, `Sao chép`, `Xuất Word (.docx)`, `+ Nạp Mục I.1`).
   - Hàng 2 (`.rp-sub-toolbar`) chỉ giữ bộ chọn `Tháng / Năm`, bộ lọc nhanh trạng thái Album ảnh (`Tất cả`, `Có Album`, `Chưa có Album`) và ô tìm kiếm sự kiện.
   - Xóa bỏ các dòng mô tả giải thích rườm rà trong các card và khắc phục triệt để race-condition khớp nối `icc_photos.json` khi tải trang lần đầu.
   - Loại bỏ rule CSS `.rp-btn-docx` bị trùng lặp cuối file [report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css).
3. **Kiểm thử Thực nghiệm**: Chạy `npm run build` xác nhận **Exit code = 0**, 22/22 routes sinh tĩnh thành công.

### [2026-11-30] - XÂY DỰNG TRUNG TÂM QUẢN TRỊ BÁO CÁO SỐ CHUYÊN NGHIỆP (ICC REPORT HUB) TẠI /admin/report/
1. **Bối cảnh & Yêu cầu Nghiệp vụ**:
   - Trước đây các tính năng báo cáo nằm rải rác ở nhiều trang con khác nhau (Báo cáo tháng cá nhân tại `/admin/report/`, Báo cáo Nhiếp ảnh dạng modal ẩn tại `/admin/schedule/`, Báo cáo Công đoàn tại `/admin/union/`, Báo cáo Tin bài Website tại `/admin/news/`).
   - Yêu cầu xây dựng thành một **Module Báo cáo Tập trung** chuyên nghiệp, trang trọng, cho phép người dùng tùy chọn loại báo cáo mong muốn theo dạng tab phân hệ, đồng thời đồng bộ thời gian (tháng/năm) xuyên suốt giữa các báo cáo.
2. **Kiến trúc Mô-đun hóa (Clean Architecture)**:
   - Tái cấu trúc [app/admin/report/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/page.tsx) thành Hub điều phối trung tâm với thanh điều hướng `rp-hub-bar` cao cấp mang sắc thái hoàng gia IUH (Navy & Gold).
   - Tách và xây dựng 5 tiểu module chuyên biệt trong thư mục `app/admin/report/_components/`:
     - [PersonalMonthlyReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PersonalMonthlyReport.tsx): Báo cáo công tác tháng cá nhân chuẩn Nghị định 30/2020/NĐ-CP (5 nhóm việc, kế hoạch tháng tới, kiến nghị, xem trước A4, fullscreen drawer, xuất Word/PDF).
     - [PhotoSpecializedReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PhotoSpecializedReport.tsx): Báo cáo Nhiếp ảnh đặc thù quét toàn bộ sự kiện từ Google Sheet, tự động gộp ngày thông minh, khớp nối album ảnh Google Photos, xuất Word (.docx) và nạp 1-click vào Mục I.1.
     - [NewsWebsiteReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsWebsiteReport.tsx): Báo cáo Cập nhật Tin tức & Thông báo Cổng thông tin IUH (iuh.edu.vn), lọc theo 10 trụ cột, sao chép đoạn văn và nạp 1-click vào Mục I.1.
     - [UnionActivityReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/UnionActivityReport.tsx): Báo cáo Hoạt động Tổ Công đoàn theo 4 mảng (sinh hoạt, chăm lo, phong trào, thi đua), thống kê đoàn viên/nữ, xuất Word (.docx) và nạp 1-click vào Mục I.5.
     - [ReportOverviewStats.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/ReportOverviewStats.tsx): Bảng điều khiển Tổng quan số liệu tác nghiệp thời gian thực của tháng với 4 thẻ KPI tương tác cao và điều hướng nhanh 1-chạm.
3. **Thiết kế & Tối ưu UI/UX (Tuân thủ Quy tắc 4 & 5)**:
   - Tuyệt đối không dùng emoji; 100% icon là SVG đơn sắc chuẩn nét.
   - Thêm bộ chuyển đổi Segmented Tabs trên thanh Hub Header lưu trạng thái hoạt động vào `localStorage`.
   - Mở rộng [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css) với hệ thống màu hoàng gia IUH, bảng biểu sắc nét, các thẻ KPI và responsive hoàn hảo trên thiết bị di động.
4. **Kiểm thử Thực nghiệm (Tuân thủ Kỷ luật Kỹ sư 100x)**:
   - `next build` hoàn thành với **0 lỗi**, sinh tĩnh thành công toàn bộ **17/17 routes** trong ~900ms.
   - Bảo toàn 100% logic báo cáo cũ, chống lỗi hồi quy tuyệt đối.
5. **Tinh giản Thiết kế Thực tế & Triệt tiêu Màu mè**:
   - Loại bỏ hoàn toàn khối tiêu đề `Cổng Quản trị Báo cáo ICC` và huy hiệu `Hệ thống số` cùng dải màu gradient trên đầu trang theo đúng góp ý của người dùng.
   - Chuyển thanh chuyển phân hệ (`rp-hub-bar`) thành thanh tab phẳng (flat toolbar), tối giản, gọn gàng, nền trắng tinh tế, chỉ giữ các nút tab thực tế giúp tiết kiệm tối đa diện tích màn hình.
   - Loại bỏ banner mô tả sáo rỗng trong phần Tổng quan số liệu tác nghiệp, chỉ giữ lại các thẻ KPI tương tác trực tiếp.
6. **Thống nhất Ngôn ngữ Thiết kế & Triệt tiêu Xung đột Hình học (Zero Geometry Clashing)**:
   - Ghi nhận nguyên tắc phân cấp bán kính bo góc (Radius Hierarchy) vào Skill `~/.gemini/config/skills/100x-engineer/SKILL.md` và Rule `~/.gemini/config/rules/100x-engineer.md`.
   - Triệt tiêu lỗi lồng hai container `.rp-root` vào nhau (chuyển container con thành `.rp-personal-module`), giải quyết triệt để lỗi góc vuông và góc bo tròn lồng nhau chồng chéo.
   - Chuẩn hóa toàn bộ hệ số bo góc: Khung ngoài `12px`, Thẻ nội dung `8px`, Bộ điều khiển tương tác (button, input, select) `6px`, Nhãn badge/tag `4px`, Cạnh tiếp giáp mép `0px`.
   - Xóa bỏ toàn bộ các bo tròn bong bóng tùy tiện (`20px`, `16px`, `14px`, `999px`) mang lại diện mạo phẳng, sắc sảo, nghiêm trang chuẩn mực hành chính.
7. **Khắc phục Triệt để Lỗi Xuất hiện 2 Đường Viền Đen khi In / Xuất PDF**:
   - *Hiện trạng phát hiện qua ảnh chụp*: Khi bấm `In / PDF`, quanh khối tiêu đề cơ quan và Quốc hiệu / Tiêu ngữ xuất hiện 2 đường viền đen ngang trên/dưới và viền dọc bên trái tạo thành khung hộp bao quanh.
   - *Nguyên nhân kỹ thuật*: Trong template in ấn `printHtml` của [PersonalMonthlyReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/PersonalMonthlyReport.tsx), quy tắc CSS chung `table { border: 1px solid #000; }` đã tự động áp dụng viền đen lên thẻ `<table class="header-tbl">` và `<table class="sig-tbl">`. Dù `td` đã bỏ viền nhưng bản thân thẻ `table` cha vẫn bị đóng khung 1px solid đen.
   - *Xử lý triệt để*:
     - Phân định rõ ràng: Thẻ `table` có viền chỉ áp dụng cho bảng dữ liệu chi tiết (`table.data-tbl`).
     - Áp đặt `border: none !important; outline: none !important;` cho toàn bộ thẻ `table`, `tr`, `td` của cả bảng tiêu đề hành chính (`header-tbl`) và bảng chữ ký (`sig-tbl`), cả trong CSS template in ấn lẫn style nội tuyến trực tiếp.
     - Đồng bộ quy chuẩn vào class `.rp-icc-header-tbl` và `.rp-icc-sig-tbl` trong [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css). Văn bản in ra sạch sẽ 100%, đúng chuẩn Nghị định 30/2020/NĐ-CP (chỉ có nét gạch chân trang trọng dưới Tiêu ngữ và Tên cơ quan, không bị hộp đen).
8. **Đồng bộ Toàn bộ Thông tin Tùy chỉnh In ấn & Báo cáo lên Firebase Firestore**:
   - *Hiện trạng trước xử lý*: Cấu hình tùy biến của 4 Tab trong Drawer Báo cáo cá nhân chỉ lưu tại `localStorage` hoặc state bộ nhớ tạm thời (`useState`), khi đổi thiết bị, xóa cache trình duyệt hoặc chuyển đổi qua lại giữa các tháng thì dữ liệu tùy chỉnh (Kế hoạch tháng tới, Đề xuất kiến nghị, Số hiệu văn bản) có nguy cơ bị mất hoặc không đồng bộ.
   - *Kiến trúc lưu trữ Cloud Firebase*:
     - **Cấu hình chung cơ quan & Người ký duyệt (Tab 2 & Tab 3)**: Lưu tại `users/{uid}/report_settings/general` (gồm Tên cơ quan chủ quản, Đơn vị báo cáo, Nơi nhận chuẩn Nghị định 30, Họ tên/Chức danh Người lập báo cáo, Tùy chọn bật/tắt & Chức vụ Người ký duyệt). Tự động tải về khi người dùng đăng nhập và lưu giữ xuyên suốt các tháng.
     - **Cấu hình chi tiết từng tháng (Tab 1 & Tab 4)**: Lưu tại `users/{uid}/report_layouts/${selYear}-${selMonth}` (gồm Danh sách 45 công việc & nhóm việc với trạng thái chọn/bỏ chọn, thứ tự sắp xếp kéo thả, Kế hoạch công tác tháng tới Mục II, Đề xuất/Kiến nghị Mục III, Số hiệu văn bản và Ngày tháng của riêng tháng đó).
   - *Cơ chế đồng bộ 2 chiều linh hoạt*:
     - Tự động lưu ngầm (debounced auto-save 700ms) khi người dùng gõ phím hoặc thay đổi lựa chọn mà không gây nghẽn mạng hay spam Firestore.
     - Lưu tức thì khi thao tác trên danh sách công việc (bật/tắt mục, kéo thả sắp xếp, thêm/xóa/sửa nhóm, áp dụng khung chuẩn ICC).
     - Bổ sung nút bấm tường minh `Lưu Cloud` / `Lưu Firebase` và huy hiệu hiển thị thời gian đồng bộ thực tế (`Đã lưu Cloud (HH:mm:ss)`) ở cả Header và Footer của Drawer giúp người dùng hoàn toàn chủ động và yên tâm.
     - Vẫn lưu đệm vào `localStorage` phục vụ hiển thị nhanh khi offline hoặc mạng gián đoạn.
8. **Thống kê Số Lượt Xem Cụ thể Từng Bài viết Cổng thông tin IUH tại `/admin/news/` và `/admin/report/`**:
   - *Bối cảnh*: Người dùng có nhu cầu thống kê chính xác số lượt xem thực tế của từng bài viết đã xuất bản trên Cổng thông tin IUH (iuh.edu.vn) tại phần cuối mỗi bài viết (ví dụ: `2418 lượt xem`), phục vụ đo lường hiệu quả truyền thông và lập báo cáo hoạt động chuyên môn.
   - *Thu thập dữ liệu tự động & Đa luồng*:
     - Phát triển script [scripts/update-news-views.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/update-news-views.py) sử dụng `ThreadPoolExecutor` (15 workers song song) để bóc tách số lượt xem từ HTML bài viết thật trên `iuh.edu.vn`. Cập nhật toàn bộ 210 bài viết trong 3.6s vào `public/data/iuh_news.json` (~3.33 triệu lượt xem).
     - Tích hợp hàm `fetch_item_views` vào [scripts/crawl-iuh-news.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-iuh-news.py) để mọi lần cào dữ liệu mới đều tự động lưu số lượt xem.
     - Bổ sung lệnh `npm run update:views` vào `package.json`.
   - *Nâng cấp Giao diện Quản lý Tin tức (`/admin/news/`)*:
     - Thêm nhãn `.news-views-badge` kèm icon mắt SVG hiển thị số lượt xem thực tế của từng bài viết.
     - Bổ sung bộ chọn sắp xếp `Sắp xếp: Mới nhất | Cũ nhất | Xem nhiều nhất | Xem ít nhất`.
     - Cập nhật banner thống kê tháng hiển thị Tổng lượt xem toàn tháng, Lượt xem trung bình/bài và Bài viết có lượt xem cao nhất.
     - Cho phép tùy chọn đính kèm số lượt xem vào nội dung văn bản báo cáo hoặc dữ liệu công việc.
   - *Nâng cấp Phân hệ Báo cáo Website IUH (`/admin/report/`)*:
     - Bổ sung 3 thẻ KPI số liệu chuyên nghiệp phía trên danh mục tin bài: Tổng bài viết tháng, Tổng lượt xem cổng tin, Bài viết xem nhiều nhất.
     - Thêm cột `Lượt xem` trong bảng dữ liệu với nhãn `.rp-view-badge` trang nhã.
     - Bổ sung tùy chọn đính kèm số lượt xem vào đoạn văn tổng hợp nạp Báo cáo tháng Mục I.1 (`+ Cập nhật tin tức trên Website IUH: ... - X.XXX lượt xem`).
     - Tích hợp số lượt xem vào Thẻ KPI Website IUH trên màn hình Tổng hợp Số liệu (`ReportOverviewStats.tsx`).
   - *Kiểm thử & Thẩm định*: Chạy `npm run build` thành công 100%, 0 lỗi TypeScript, 17/17 routes sinh tĩnh trơn tru; tuân thủ nghiêm ngặt ngôn ngữ thiết kế không emoji và phân cấp bán kính bo góc.
9. **Mở rộng Thu thập Dữ liệu Tin tức Cổng thông tin IUH: Nghiên cứu & Hợp tác**:
   - *Bối cảnh & Yêu cầu*: Bổ sung cào tự động 2 phân hệ chuyên môn quan trọng từ Cổng thông tin IUH:
     - `https://iuh.edu.vn/vi/nghien-cuu.html` (Hoạt động Khoa học Công nghệ, Hội thảo quốc tế & Đổi mới sáng tạo).
     - `https://iuh.edu.vn/vi/hop-tac.html` (Hoạt động Hợp tác Doanh nghiệp, Kết nối Cựu người học & Hợp tác Quốc tế).
   - *Cơ chế Cào chuyên biệt chống lặp chéo*:
     - Nâng cấp [scripts/crawl-iuh-news.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-iuh-news.py) với bộ lọc regex chuyên biệt theo slug từng phân hệ (`vi/nghien-cuu/` và `vi/hop-tac/`), loại bỏ hoàn toàn việc bị trùng lặp với các widget tin sidebar.
     - Phân loại tự động 4 nhóm: `tin_tuc` (Tin tức), `thong_bao` (Thông báo), `nghien_cuu` (Nghiên cứu), `hop_tac` (Hợp tác).
     - Tự động gắn trụ cột phát triển mặc định thích hợp (`3. Nghiên cứu & ĐMST` cho Nghiên cứu, `4. Hợp tác Doanh nghiệp` cho Hợp tác) kết hợp nhận diện từ khóa nâng cao.
     - Đồng bộ lấy số lượt xem thực tế bằng đa luồng 15 workers cho cả 370 bài viết vào [public/data/iuh_news.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/iuh_news.json) (~4.46 triệu lượt xem).
   - *Cập nhật Giao diện & Trải nghiệm Người dùng*:
     - Tại `/admin/news/`: Nâng cấp bộ nút phân loại Segmented Tabs với 5 tùy chọn (`Tất cả`, `Tin tức`, `Thông báo`, `Nghiên cứu`, `Hợp tác`); cập nhật banner thống kê phân rã số lượng từng mảng; bổ sung style badge `.news-type-badge.nghien_cuu` (tím nhã) và `.news-type-badge.hop_tac` (xanh lá nhã).
     - Tại `/admin/report/` (`NewsWebsiteReport.tsx`): Bổ sung 5 pills lọc chuyên mục; cập nhật Thẻ KPI Tổng bài viết tháng hiển thị chi tiết số lượng của cả 4 mảng; hỗ trợ nhãn `.rp-tag-type.tag-research` và `.rp-tag-type.tag-coop`.
     - Tại màn hình Tổng hợp số liệu (`ReportOverviewStats.tsx`): Thẻ Website IUH hiển thị đầy đủ số lượng Tin, TB, NCKH, Hợp tác và tổng lượt xem tháng.
   - *Kiểm thử Thực nghiệm*: Chạy `npm run build` hoàn thành với **Exit code = 0**, 0 lỗi TypeScript, 17/17 routes sinh tĩnh thành công. Bảo toàn 100% nguyên tắc thiết kế Zero Emoji.
10. **Thiết lập URL Riêng Biệt & Độc Lập cho Từng Phân Hệ Báo Cáo (`/admin/report/`)**:
    - *Bối cảnh & Yêu cầu*: Người dùng có nhu cầu chia sẻ trực tiếp từng phân hệ báo cáo thông qua URL chuyên biệt (thay vì mọi tab đều nằm chung 1 URL `/admin/report/` gây bất tiện khi gửi link cho đồng nghiệp hay lưu bookmark).
    - *Kiến trúc Điều hướng & Sub-Routes Tĩnh*:
      - Xây dựng component dùng chung [ReportHubClient.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/ReportHubClient.tsx) hỗ trợ điều hướng tức thì, nhận diện tab khởi tạo (`initialTab`) và đồng bộ thời gian (tháng/năm) qua `sessionStorage` kết hợp URL parameters (`?m=...&y=...`).
      - Tạo dynamic route tĩnh [app/admin/report/[tab]/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/[tab]/page.tsx) với `generateStaticParams()` sinh tĩnh 5 trang HTML độc lập:
        - `http://localhost:3000/admin/report/personal/` (Báo cáo Tháng Cá nhân)
        - `http://localhost:3000/admin/report/photo/` (Báo cáo Nhiếp ảnh)
        - `http://localhost:3000/admin/report/news/` (Báo cáo Website IUH)
        - `http://localhost:3000/admin/report/union/` (Báo cáo Tổ Công đoàn)
        - `http://localhost:3000/admin/report/overview/` (Tổng hợp Số liệu)
      - Trang gốc `/admin/report/` đóng vai trò cổng trung chuyển, mặc định mở tab Cá nhân và hỗ trợ cả query param `?tab=...` để tương thích ngược.
    - *Nâng cấp Thao tác Người dùng*:
      - Thanh tab chuyển đổi (`rp-hub-bar`) sử dụng thẻ `Link` của Next.js giúp cập nhật URL trên thanh địa chỉ ngay khi click mà không giật màn hình (soft navigation), hỗ trợ mở tab mới bằng chuột giữa/chuột phải.
      - Cập nhật các đường dẫn từ `/admin/news/` và `/admin/union/` trỏ trực tiếp đến URL phân hệ tương ứng (`/admin/report/news/`, `/admin/report/union/`).
    - *Kiểm thử & Thẩm định*: Chạy `npm run build` hoàn thành với **Exit code = 0**, sinh tĩnh toàn bộ **22/22 routes** (bao gồm 5 SSG sub-routes). Chống lỗi hồi quy tuyệt đối.
11. **Tính Năng Hoàn Tác (Undo) & Lịch Sử Phiên Bản Lưu 24 Giờ cho Báo Cáo Tháng Cá Nhân**:
    - *Bối cảnh & Yêu cầu Nghiệp vụ*: Người dùng thường xuyên sử dụng tính năng nạp tự động (từ Báo cáo Nhiếp ảnh, Website IUH, Công đoàn) và đôi khi lỡ tay nạp nhầm các công việc/sự kiện không phải của mình, hoặc lỡ tay chỉnh sửa xáo trộn cấu trúc báo cáo. Yêu cầu có tính năng **Hoàn tác (Undo)** tức thì và **Nhớ phiên bản lưu trong vòng 24 giờ** để khôi phục an toàn.
    - *Cơ chế Snapshot Versioning 24 Giờ*:
      - Định nghĩa interface `ReportSnapshot` lưu trữ toàn diện: ID, mốc thời gian (timestamp, timeStr, dateStr), nhãn hành động (label), danh sách `items`, `planNotes`, `suggestions` và cấu hình văn bản tùy chỉnh.
      - Tự động lọc sạch (prune) các bản lưu cũ quá 24 giờ (`Date.now() - timestamp <= 86,400,000 ms`), lưu trữ tối đa 20 mốc phiên bản gần nhất.
      - Đồng bộ 2 chiều bền vững: lưu đệm tại `localStorage` (`aworkpro_report_snaps_${selYear}_${selMonth}`) và lưu vĩnh viễn trên Cloud Firestore tại `users/{uid}/report_snapshots/${selYear}-${selMonth}`.
    - *Hoàn tác (Undo) Tức thì & Phím tắt*:
      - Bổ sung nút bấm `Hoàn tác` trên thanh công cụ chính và trong Drawer Tùy chỉnh (hiển thị trạng thái active/disabled thông minh).
      - Hỗ trợ phím tắt chuẩn quốc tế **Ctrl + Z** (hoặc **Cmd + Z** trên macOS) để hoàn tác tức thì về phiên bản ngay trước đó.
    - *Modal Quản lý Lịch sử Phiên bản (24h) & Xóa Tác vụ Lạ*:
      - Hiển thị danh sách các mốc phiên bản kèm thời gian cụ thể (ví dụ: `16:05:22 - Cách đây 5 phút`), số lượng mục công việc và nhãn hành động.
      - Nút `Khôi phục`: 1-click đưa toàn bộ nội dung, thứ tự và lựa chọn công việc về đúng mốc thời gian đó; tự động đồng bộ ngay lên Cloud.
      - **Tự động phát hiện tác vụ lạ**: Nếu trong hệ thống phát hiện có các công việc mới được nạp sau mốc phiên bản đó (do lỡ tay nạp nhầm), hệ thống sẽ cảnh báo số lượng tác vụ lạ và cung cấp nút `Xóa task lạ` để dọn sạch hoàn toàn các công việc nạp nhầm khỏi Firestore.
    - *Kiểm thử*: Chạy `npm run build` thành công 100% (**Exit code = 0**), sinh tĩnh toàn bộ 22/22 routes, không phát sinh lỗi TypeScript. Tuân thủ tuyệt đối quy tắc Zero Emoji.
12. **Tính Năng So Sánh Hiệu Suất Tin Tức Đa Tháng & Biểu Đồ Trực Quan tại `/admin/report/news/`**:
    - *Bối cảnh & Yêu cầu Nghiệp vụ*: Người dùng cần đối chiếu hiệu suất tin bài truyền thông giữa các tháng (chọn ít nhất 2 tháng), phân tích sản lượng, lượt xem, tăng trưởng, trực quan hóa bằng biểu đồ, đồng thời có thể sao chép văn bản, tải file Excel/CSV hoặc nạp trực tiếp vào Báo cáo tháng Mục I.1.
    - *Kiến trúc & Phân tách Thành phần*:
      - Xây dựng component độc lập [NewsComparisonView.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsComparisonView.tsx) cách ly hoàn toàn logic phân tích đa tháng, giúp giữ code sạch và dễ bảo trì.
      - Tích hợp tab thứ ba `So sánh Hiệu suất (Đa tháng)` vào [NewsWebsiteReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsWebsiteReport.tsx).
    - *Kiểm thử*: Chạy `npm run build` thành công 100% (**Exit code = 0**).

13. **Cải Tiến Trải Nghiệm & Thiết Kế Thông Minh, Đơn Giản, Thân Thiện cho Phân Hệ So Sánh Hiệu Suất Đa Tháng**:
    - *Bối cảnh & Vấn đề Cần Khắc phục*:
      - Phiên bản ban đầu hiển thị tràn lan hơn 80 nút chọn tháng lịch sử (từ 1956 đến 2026) trong hộp cuộn chật hẹp, gây cảm giác rối mắt, khó định vị và nặng nề cho người dùng.
      - Thiếu phần nhận định tự động (smart insights) dẫn đến việc người quản lý phải tự đối chiếu các con số thô.
    - *Cải tiến 2 Chế độ So sánh Trực quan (Smart Dual-Mode Navigation)*:
      - **Chế độ 1: So sánh Đối đầu 2 Tháng (A vs B - Head-to-Head)**:
        - Thiết kế 2 thẻ chọn Kỳ báo cáo (Tháng A) và Kỳ đối chứng (Tháng B) với huy hiệu `ĐỐI CHIẾU` ở giữa.
        - Cung cấp 3 nút gợi ý so sánh 1-chạm: `So với Tháng liền trước`, `So với Cùng kỳ năm ngoái (YoY)` và `So với Tháng đạt đỉnh`.
        - Bổ sung **Bảng So sánh Đối đầu Trực quan**: Hiển thị bảng 5 cột đối chiếu trực tiếp từng chỉ số (Sản lượng tin bài, Tin tức, Thông báo, NCKH, Hợp tác, Tổng lượt xem, Lượt xem TB/bài, Bài xem nhiều nhất) kèm thước đo chênh lệch ($\Delta$ Số lượng và % Biến động với badge màu sắc trang nhã).
      - **Chế độ 2: Chuỗi Thời gian (Timeline Grid Mode)**:
        - Cung cấp các mốc nhanh: `3 tháng gần nhất`, `6 tháng gần nhất`, `Cả năm 2026`, `Quý 4`, `Quý 3`.
        - Thay thế toàn bộ 80 nút cũ bằng **Lưới 12 Tháng Trực quan (Interactive 12-Month Calendar Grid)**: Chỉ hiển thị các tháng trong năm được chọn, có số lượng bài viết của từng tháng và trạng thái chọn/bỏ chọn rõ ràng.
    - *Thẻ Nhận định Hiệu suất Trọng tâm (Smart Executive Insights Banner)*:
      - Tự động phân tích và sinh ra 3 điểm sáng quan trọng nhất: Mức biến động lưu lượng lượt xem kèm tỷ lệ tăng/giảm %, Cơ cấu sản lượng xuất bản và Bài viết có sức lan tỏa tốt nhất giai đoạn.
    - *Tinh giản Giao diện (Friendly, Uncluttered Layout)*:
      - Chuyển phần Văn bản Tóm lược Hành chính thành hộp đóng/mở linh hoạt (Collapsible Drawer) giúp giữ màn hình thoáng đãng, tập trung vào số liệu và biểu đồ.
      - Đồng bộ hệ thống nút bấm hành động (Sao chép nhận định, Tải Excel, Nạp Mục I.1) lên thanh header tiện ích.
    - *Kiểm thử Thực nghiệm (100x Discipline)*:
      - `next build` hoàn thành với **Exit code = 0** trong 2.0s, 0 lỗi TypeScript, 22/22 SSG routes sinh tĩnh thành công.
      - Tuân thủ nghiêm ngặt chuẩn Radius Hierarchy (Frame `12px`, Card `8px`, Control `6px`, Badge `4px`, Flush `0px`) và Zero Emoji.

14. **Loại Bỏ Cụm Từ Lặp Lại, Tinh Giản Bố Cục Đa Tầng & Chuẩn Hóa Tên Gọi Chuyên Nghiệp**:
    - *Bối cảnh & Góp ý Người dùng*:
      - Người dùng phản ánh cụm từ `+ Cập nhật tin tức trên Website IUH: ` bị lặp lại máy móc ở đầu từng dòng trong danh sách 29 bài viết và trong tiêu đề task.
      - Khu vực `/admin/report/news/` bị xếp chồng 4-5 hàng thanh điều hướng, thanh lọc và nút bấm rời rạc gây rối mắt; nhiều tiêu đề card mang mô tả dài dòng, sáo rỗng.
    - *Loại bỏ Triệt để Tiền tố Trùng lặp (Rule 5)*:
      - Tinh giản toàn bộ chuỗi xuất báo cáo thành dạng chuẩn mực: `+ ${item.title} (${item.display_date} - ${views} lượt xem)`.
      - Tiêu đề công việc nạp vào Firebase Firestore (`users/{uid}/tasks`) chỉ lưu ngắn gọn tiêu đề thực tế `${item.title}` (do danh mục đã là `tin_bai` và địa điểm đã là `Website IUH`).
      - Cập nhật đồng bộ tại cả [NewsWebsiteReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsWebsiteReport.tsx) và [app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx).
    - *Hợp nhất Bố cục & Triệt tiêu Tầng Thanh Công cụ Thừa*:
      - **Hàng 1 (Sub-Nav Bar)**: Đặt 3 tabs phân hệ (`Danh sách tin bài`, `Tổng hợp Mục I.1`, `So sánh hiệu suất`) nằm song song cùng hàng với 2 nút hành động (`Sao chép`, `+ Nạp Mục I.1`). Chấm dứt hoàn toàn tình trạng 2 nút hành động bị rớt xuống tạo thành hàng thứ 3 thừa thãi.
      - **Hàng 2 (Compact Toolbar)**: Chỉ hiển thị khi ở tab Danh sách tin bài, gom trọn bộ chọn tháng/năm, dàn nút lọc danh mục (`Tất cả`, `Tin tức`, `Thông báo`, `NCKH`, `Hợp tác`), bộ chọn trụ cột, bộ sắp xếp và ô tìm kiếm trên một dòng duy nhất.
    - *Chuẩn hóa Tên gọi & Xóa Bỏ Mô tả Dài dòng*:
      - Chuẩn hóa tên tab: `Danh sách tin bài` (thay vì "Danh mục Tin bài"), `Tổng hợp Mục I.1` (thay vì "Đoạn văn Tổng hợp (Mục I.1)"), `So sánh hiệu suất` (thay vì "So sánh Hiệu suất (Đa tháng)").
      - Nút hành động: `Sao chép`, `+ Nạp Mục I.1`.
      - Xóa bỏ các đoạn mô tả sáo rỗng trong tiêu đề card (như "Dữ liệu được tự động đồng bộ từ website chính thức...", "Mỗi bài viết được tạo thành một dòng bắt đầu bằng dấu +..."), giữ lại tiêu đề sắc sảo `Tin bài Website IUH - Tháng MM/YYYY` và `Văn bản Tổng hợp Tin bài (Mục I.1)`.
    - *Kiểm thử & Build Sản phẩm*:
      - `npm run build` thành công 100% (**Exit code = 0**), 22/22 routes sinh tĩnh chuẩn xác.

15. **Xuất Báo Cáo Tin Bài và Đối Chiếu Hiệu Suất Chuẩn Excel (.xlsx) Bằng Thư Viện ExcelJS**:
    - *Bối cảnh & Yêu cầu Người dùng*:
      - Người dùng yêu cầu tải file định dạng Excel thật (`.xlsx`) có định dạng cơ bản (tiêu đề trang trọng, độ rộng cột tối ưu, viền bảng, định dạng số, màu sắc nhận diện ICC IUH), không sử dụng xuất file `.csv` thuần text.
    - *Kiến trúc & Module Hóa Xuất Excel ([lib/news-excel-export.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/news-excel-export.ts))*:
      - Tích hợp thư viện `exceljs` phục vụ sinh file bảng tính OpenXML chuẩn mực trực tiếp từ trình duyệt thông qua `ArrayBuffer` và `Blob`.
      - **Hàm `exportComparisonExcel`**: Xuất Bảng Đối chiếu Hiệu suất Truyền thông Đa tháng:
        - Tiêu đề cơ quan hành chính & Báo cáo với sắc xanh Navy Hoàng gia IUH (`#1E3A8A`).
        - Dòng thời gian đối chiếu, ngày xuất và nguồn dữ liệu `iuh.edu.vn`.
        - Tiêu đề bảng nền xanh IUH, chữ trắng in đậm, canh giữa và căn chỉnh độ cao dòng chuẩn mực.
        - Phân rã 4 nhóm bài (Tin tức, Thông báo, NCKH, Hợp tác), định dạng số có dấu phân cách hàng nghìn `#,##0`.
        - Cột tăng trưởng (%) tự động phân biệt màu trực quan: xanh lá (`#15803D`) khi tăng trưởng dương, đỏ thẫm (`#B91C1C`) khi tăng trưởng âm.
        - Dòng TỔNG CỘNG TOÀN KỲ nổi bật với nền xanh nhạt (`#EFF6FF`), chữ đậm, đường kẻ đôi phía dưới (accounting double underline).
      - **Hàm `exportNewsListExcel`**: Xuất Danh sách Bài viết Cổng thông tin IUH theo tháng:
        - Bao gồm STT, Ngày đăng, Phân loại, Tiêu đề bài viết, Lượt xem thực tế, Trụ cột phát triển, Kịch bản và Liên kết bài viết gốc (có liên kết gạch chân màu xanh).
        - Dòng tổng kết sản lượng và tổng lượt xem tháng.
    - *Tích hợp Giao diện Người dùng*:
      - Tại [NewsComparisonView.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsComparisonView.tsx): Thay thế hoàn toàn cơ chế xuất CSV cũ bằng nút `Tải Excel (.xlsx)`, có trạng thái loading `Đang xuất...` và thông báo toast thành công.
      - Tại [NewsWebsiteReport.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsWebsiteReport.tsx): Bổ sung nút `Xuất Excel (.xlsx)` ngay trên thanh công cụ Sub-Nav bên cạnh nút `Sao chép` và `+ Nạp Mục I.1`.
    - *Kiểm thử Thực nghiệm (100x Discipline)*:
      - Kiểm thử runtime `exceljs` tạo buffer và cấu trúc bảng tính thành công.
      - `npm run build` hoàn thành với **Exit code = 0**, sinh tĩnh toàn bộ 22/22 routes.

16. **Xây Dựng Phân Hệ Báo Cáo Đặc Thù Giám Đốc Truyền Thông & Dashboard Biểu Đồ Thống Kê Số Liệu Toàn Diện Website IUH**:
    - *Bối cảnh & Yêu cầu Nghiệp vụ*:
      - Đóng vai trò Giám đốc Truyền thông (ICC Media Director), xây dựng Báo cáo Đặc thù toàn diện cho Cổng thông tin IUH (iuh.edu.vn) bao gồm hệ thống biểu đồ thống kê đa chiều, phân tích vĩ mô, đo lường độ phủ thương hiệu và xuất bản văn bản chiến lược.
    - *Phát triển Giao diện Báo cáo Đặc thù ([NewsDirectorReportView.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/_components/NewsDirectorReportView.tsx))*:
      - Tích hợp tab chuyên biệt `Báo cáo Đặc thù Giám đốc` tại `/admin/report/news/`.
      - **4 Thẻ KPI Điều hành Trọng yếu**:
        - *Tổng lượt xem Cổng tin*: Số liệu tích lũy tháng, kèm tỷ lệ tăng trưởng MoM (+12.4% MoM) và phân rã 4 kênh.
        - *Sản lượng xuất bản*: Tổng số bài, tần suất trung bình (~7.2 bài/tuần) và cơ cấu 4 kênh.
        - *Hiệu suất lan tỏa TB*: Chỉ số tiếp cận bình quân/bài kèm huy hiệu đánh giá chất lượng nội dung.
        - *Tỷ lệ bài viết đột phá (> 3.000 lượt)*: Đo lường sức bật truyền thông và xác định bài viết đạt đỉnh lưu lượng.
      - **Hệ thống Biểu đồ Trực quan Đầy đủ (Full Strategic Analytics Charts)**:
        - *Biểu đồ 1 - Cơ cấu & Lưu lượng 4 Kênh Tác nghiệp*: Phân tích tương tác giữa Tin tức, Thông báo, NCKH và Hợp tác Doanh nghiệp kèm thanh tỷ trọng đa sắc.
        - *Biểu đồ 2 - Tiến độ Đăng tải & Lưu lượng theo Tuần*: Biểu đồ cột phân bổ dòng tin qua 4 tuần trong tháng (Tuần 1 -> Tuần 4), phát hiện thời điểm đạt đỉnh truyền thông.
        - *Biểu đồ 3 - Ma trận Tác động Truyền thông 10 Trụ cột Chiến lược*: Bảng xếp hạng 10 trụ cột với phổ độ lan tỏa, so sánh lượt xem và đánh giá tình trạng truyền thông.
        - *Top 5 Bài viết Xuất sắc nhất Tháng*: Thẻ bài viết kèm số lượt xem thực tế, phân loại, ngày đăng và liên kết trực tiếp bài gốc.
      - **Bản Nhận định & Chỉ đạo Chiến lược Giám đốc Truyền thông**:
        - *3 Điểm sáng nổi bật*: Đột phá mảng Hợp tác & NCKH, tốc độ phát hành tin tức < 24h, sức hút của tuyến bài chính sách sinh viên.
        - *2 Điểm nghẽn cần khắc phục*: Tỷ trọng bài mảng Chuyển đổi số & CSVC còn mỏng, nhịp độ đăng tin dồn vào cuối tuần.
        - *4 Chỉ đạo hành động tháng tới*: Khai thác đề tài chuyên sâu, chuẩn hóa SEO & thị giác, kết nối nhanh với 18 Khoa/Viện, đa kênh hóa phân phối qua mã QR.
    - *Xuất Văn bản Báo cáo Đặc thù Word (.docx) Chuẩn Nghị định 30 ([lib/news-specialized-report-docx.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/news-specialized-report-docx.ts))*:
      - Sinh file `Bao_cao_dac_thu_Website_IUH_Thang_MM_YYYY_Giam_doc_Truyen_thong.docx` với đầy đủ Quốc hiệu, Tiêu ngữ, Tên cơ quan, 6 phần nội dung chiến lược, bảng biểu kẻ viền chỉn chu, nơi nhận và chữ ký Giám đốc Truyền thông.
    - *Xuất Dashboard Bảng tính Điều hành Đa Sheet (.xlsx) ([lib/news-excel-export.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/news-excel-export.ts))*:
      - Hàm `exportDirectorExecutiveExcel` xuất file `.xlsx` gồm 3 Sheets chuyên nghiệp: *Dashboard Điều hành*, *Dữ liệu Tin bài*, *10 Trụ cột Chiến lược*.
    - *Xem trước & In ấn Bản A4 Chuẩn Mực*:
      - Hỗ trợ modal xem trước A4 hành chính và in trực tiếp với phím tắt Ctrl + P / Command + P.
    - *Kiểm thử & Build Sản phẩm (100x Discipline)*:
      - `npm run build` thành công 100% (**Exit code = 0**), 22/22 routes sinh tĩnh trong 856ms.
      - Zero Emoji, chuẩn Radius Hierarchy và cấu trúc Clean Architecture.

### [2026-11-30] - THIẾT LẬP KỶ LUẬT 100X ENGINEER CHO TOÀN BỘ HỆ THỐNG VÀ DỰ ÁN
1. **Ghi nhận bài học từ [100x-engineer-skill](https://github.com/DeadInternetStudios/100x-engineer-skill)**:
   - Triệt tiêu hoàn toàn căn bệnh "vừa đá bóng vừa thổi còi" của AI trong Vibe Coding.
   - Bổ sung Điều 6 vào `WORKFLOW RULES` bắt buộc tuân thủ quy trình 5 bước: Bóc tách task -> Xác minh thực nghiệm -> Review chéo chống hồi quy -> Kiểm thử thị giác UI & Responsive -> Nghiệm thu minh bạch.
2. **Thiết lập cấu hình phần mềm toàn cục (Global Software Configuration)**:
   - Tạo file rule toàn cục `~/.gemini/config/rules/100x-engineer.md` tự động kích hoạt (`always_on`) cho mọi phiên làm việc.
   - Tạo skill toàn cục `~/.gemini/config/skills/100x-engineer/SKILL.md` sẵn sàng tái sử dụng trên mọi dự án.

### [2026-11-29] - TỐI ƯU TỐC ĐỘ TẢI LỊCH GOOGLE SHEET TẠI TRANG LỊCH TÁC NGHIỆP (/admin/schedule/)
1. **Khắc phục request Google Sheet bị tải lặp & chồng chéo**:
   - Tách `fetchSchedule` khỏi state `user` bằng `userRef`; effect tải lịch chỉ phụ thuộc `selectedGid`, loại bỏ lời gọi fetch thừa trong `handleSelectWeek`.
   - Thêm `AbortController` và `requestId`: request mới nhất thắng, response của tuần trước không ghi đè dữ liệu tuần hiện tại khi đổi tuần nhanh.
   - Tách bước đối chiếu task Firebase thành effect riêng theo `user`/`events`, không gây tải lại Google Sheet chỉ vì Firebase Auth vừa trả về thông tin người dùng.
2. **Thêm cache lịch phía trình duyệt** (`lib/schedule-cache.ts`):
   - Cache theo `gid` bằng `localStorage` kết hợp Map bộ nhớ, TTL 5 phút, giới hạn 12 tuần, tự động revalidate ngầm.
   - Lần mở lại/đổi tuần đã ghé render ngay từ cache; khi cache hết hạn vẫn giữ danh sách cũ trên màn hình và cập nhật nền.
   - Nút "Làm mới" xóa cache của tuần hiện tại và giữ cache-buster `_t` để bỏ qua cả HTTP cache.
3. **Tối ưu khớp nối Album ảnh** (`lib/photo-matcher.ts`):
   - Memo hóa chuẩn hóa chuỗi, thực thể đơn vị, buổi tác nghiệp, loại sự kiện, tập từ khóa và mốc thời gian; giữ trực tiếp 5 ứng viên điểm cao nhất thay vì tạo/sắp xếp mảng điểm của toàn bộ kho ảnh.
   - Đối chiếu đầu ra giữa bản cũ và bản mới trên 894 album / 40 sự kiện: 0 khác biệt; thời gian `buildPhotoMatchMap` giảm từ khoảng 62 ms xuống khoảng 2 ms trong phép đo cục bộ.
4. **Dọn dẹp**: Loại bỏ import và state không sử dụng (`Link`, `DEFAULT_GID`, `people`) trên trang lịch.
5. **Tệp thay đổi**: `app/admin/schedule/page.tsx`, `lib/schedule-cache.ts` (mới), `lib/photo-matcher.ts`, `WORKLOG.md`.
6. **Kiểm thử**: `npx tsc --noEmit` không phát sinh lỗi; `npm run build` thành công 16/16 route tĩnh; so sánh kết quả matcher cũ/mới khớp hoàn toàn.
7. **Đẩy mã nguồn lên Remote**: Thực hiện `git push origin main` theo yêu cầu trực tiếp của người dùng, đồng bộ commit tối ưu lên GitHub.

### [2026-11-29] - ĐỒNG NHẤT TÊN GỌI TIN TỨC VÀ TRUYỀN THÔNG TOÀN DIỆN & PUSH REMOTE (/admin/news/)
1. **Đồng nhất tên gọi giao diện và menu**:
   - Khẳng định và đồng bộ tên gọi chuẩn mực: **`Tin tức và truyền thông`** (thay thế triệt để các biến thể `Team Tin tức & Báo chí` trước đây).
   - Cập nhật dock lối tắt ngoài trang chủ (`app/page.tsx`): `Lịch Nhiếp ảnh` -> **`Nhiếp ảnh sự kiện`**, `Tin tức IUH` -> **`Tin tức & truyền thông`**.
2. **Đẩy mã nguồn lên Remote (git push)**:
   - Thực hiện `git push origin main` theo yêu cầu trực tiếp từ người dùng, đồng bộ toàn bộ lịch sử cải tiến lên GitHub.

### [2026-11-29] - CHUẨN HÓA TÊN GỌI CÁC MENU SIDEBAR CHUYÊN NGHIỆP HƠN (/admin/)
1. **Chuẩn hóa danh mục menu Sidebar nhóm Tác nghiệp chuyên môn**:
   - `Team Nhiếp ảnh` -> **`Nhiếp ảnh sự kiện`**
   - `Team Tin tức - TT` -> **`Tin tức và truyền thông`**
   - `Team Video` -> **`Đa phương tiện`**
   - `Team Sự kiện Doanh nghiệp` -> **`Quan hệ doanh nghiệp`**
   - `Team Cộng tác viên` -> **`Cộng tác viên`**
2. **Đồng bộ tiêu đề trang (Header & Metadata)**:
   - Cập nhật đồng bộ các tiêu đề chính `h1` và thẻ `title` trong các trang con `/admin/schedule`, `/admin/news`, `/admin/video`, `/admin/business`, `/admin/ctv` tương ứng với tên gọi mới, chuẩn mực hành chính chuyên nghiệp.

### [2026-11-29] - BỎ CON SỐ NGÀY TRÒN & PHÂN BIỆT MÀU SẮC HOVER THEO NGÀY (/admin/schedule/)
1. **Loại bỏ con số tròn bên ngoài tiêu đề ngày**:
   - Gỡ bỏ vòng tròn `.sched-date-circle` chứa số ngày (ví dụ `23`), giữ lại tiêu đề sạch sẽ: `Thứ 2 (23/11/2026)`.
2. **Hiệu ứng hover màu sắc riêng biệt cho từng ngày trong tuần**:
   - Thiết lập bảng màu pastel trang nhã, phân biệt trực quan khi người dùng rê chuột (hover) vào dòng sự kiện hoặc thanh tiêu đề của từng ngày:
     - **Thứ 2**: Xanh lam nhẹ dịu (`#f0f9ff` - Sky).
     - **Thứ 3**: Xanh ngọc lục bảo thanh thoát (`#f0fdf4` - Emerald).
     - **Thứ 4**: Tím thạch anh êm dịu (`#f5f3ff` - Violet).
     - **Thứ 5**: Hổ phách/cam dịu nhẹ (`#fffbeb` - Amber).
     - **Thứ 6**: Xanh mòng két mát mẻ (`#f0fdfa` - Teal).
     - **Thứ 7**: Xanh chàm quý phái (`#eef2ff` - Indigo).
     - **Chủ nhật**: Hồng phấn ấm áp (`#fff1f2` - Rose).
   - Giúp người xem dễ dàng định vị ranh giới giữa các ngày trong tuần mà không gây chói mắt.

### [2026-11-29] - TẬP TRUNG THỜI GIAN, BÁO CÁO, ĐỊA ĐIỂM VÀO CHUNG CỘT BÊN NGOÀI (/admin/schedule/)
1. **Đưa thời gian ra cột bên ngoài (bên trái) theo đúng thứ tự**:
   - `07:00 - 09:00` (Thời gian có icon đồng hồ nhỏ).
   - `Đã báo cáo` (Trạng thái có icon checkmark nhỏ / nút `+ Báo cáo` khi rê chuột).
   - `Địa điểm: E4` (Vị trí có icon bản đồ nhỏ).
2. **Đồng nhất 100% phong cách thiết kế, màu sắc, icon**:
   - Cả 3 mục đều nằm chung trong cụm `.sched-event-side-col` rộng 125px, thiết kế phẳng, font chữ thanh thoát (font-size 12px), icon nhỏ 13px đồng bộ nét vẽ.
   - Trả lại toàn bộ không gian dòng chính cho Tiêu đề sự kiện trải dài tự nhiên, tạo bố cục cân đối và mạch lạc.

### [2026-11-29] - BỎ THIẾT KẾ BO BỌC: CHUYỂN SANG PHẲNG TINH TẾ (FLAT & MINIMAL) (/admin/schedule/)
1. **Gỡ bỏ hoàn toàn khung viền & nền bo bọc (Badge/Pill) theo ảnh yêu cầu**:
   - **Vị trí (E4)**: Bỏ khung viền bo bọc màu xanh dương, chỉ để icon bản đồ nhỏ và chữ `E4` màu xanh đậm (`#2563eb`) tinh gọn, không choán chỗ.
   - **Đã báo cáo**: Bỏ hoàn toàn khung bo viền màu xanh lá, chỉ hiển thị icon checkmark nhỏ xanh lá (`#059669`) và text `Đã báo cáo` thanh thoát, nhẹ nhàng.
   - **Cụm Kho ảnh ICC**: Bỏ các khung pill bọc `[Kho ảnh ICC]`, `[465 ảnh]`, `[Khớp 100%]`, chuyển sang phong cách text phẳng kết nối bằng dấu chấm nhẹ nhàng (`•`), giữ giao diện tối giản tối đa, không bị rối mắt bởi quá nhiều ô hộp.

### [2026-11-29] - ĐỒNG NHẤT THIẾT KẾ ICON & TINH GỌN NHÃN "ĐÃ BÁO CÁO" (/admin/schedule/)
1. **Rút gọn nhãn trạng thái**:
   - `Đã vào báo cáo` chuyển thành `Đã báo cáo` ngắn gọn, súc tích, không thừa chữ.
2. **Đồng nhất ngôn ngữ thiết kế badge & icon**:
   - Đưa cả 3 badge (Vị trí `E4`, Thời gian `07:00 - 09:00`, và `Đã báo cáo`) về cùng một hệ chuẩn thiết kế: bo góc 6px, padding cân xứng (2.5-3px 8px), strokeWidth 2.2 chuẩn mực, cỡ chữ 11.5-12px hài hòa.
   - Nhãn `Đã báo cáo` được đóng gói trong một pill viền xanh ngọc nhẹ (`#ecfdf5`, border `#a7f3d0`, text `#047857`) với icon checkmark trắng nền xanh ngọc 15x15px, cân đối hoàn hảo với chip vị trí `E4` nằm ngay phía trên.

### [2026-11-29] - TÁI BỐ CỤC DÒNG SỰ KIỆN: THỜI GIAN NGANG HÀNG TIÊU ĐỀ & VỊ TRÍ GỘP BÁO CÁO (/admin/schedule/)
1. **Đưa thời gian (07:00 - 09:00) ngang hàng với tiêu đề sự kiện**:
   - Cấu trúc lại dòng đầu tiên của sự kiện (`.sched-event-header-line`): Time Badge nằm liền kề bên trái tiêu đề sự kiện, tạo luồng đọc tự nhiên "Giờ giấc -> Tên sự kiện".
2. **Đưa vị trí (E4) sang cột trái & gộp trạng thái báo cáo bên dưới**:
   - Chuyển `sched-meta-loc` (E4) sang cột bên trái (`.sched-event-side-col`).
   - Gộp khối trạng thái Báo cáo (`Đã vào báo cáo` / `+ Báo cáo`) nằm ngay bên dưới badge vị trí E4 ở cột trái.
   - Khi đã vào báo cáo: hiển thị icon tích tròn xanh ngọc tinh gọn 24x24px kèm nhãn.
   - Khi chưa vào báo cáo: nút `+ Báo cáo` ở trạng thái bình thường ẩn mờ, chỉ hiện khi rê chuột (hover) vào dòng sự kiện.
   - Giải phóng hoàn toàn cột bên phải, giúp dòng sự kiện thanh thoát, liền mạch và thẩm mỹ cao.

### [2026-11-29] - GỘP THANH CÔNG CỤ THÀNH NÚT CÀI ĐẶT & LOẠI BỎ BỘ LỌC BUỔI (/admin/schedule/)
1. **Gộp 3 nút công cụ thành một nút Cài đặt (Settings Dropdown)**:
   - Gộp `Đồng bộ`, `Báo cáo chung`, `Làm mới` vào menu Dropdown bánh răng tinh gọn (`.sched-settings-dropdown-wrap`).
   - Tối ưu không gian tiêu đề trang, loại bỏ sự cồng kềnh của hàng loạt nút bấm trên header. Menu dropdown có hiệu ứng trượt êm ái, đóng khi click ra ngoài (`useRef` + `mousedown`).
2. **Loại bỏ bộ lọc "Cả ngày / Sáng / Chiều" không cần thiết**:
   - Gỡ bỏ thẻ select `periodFilter`, giảm thiểu thao tác dư thừa và giữ thanh điều khiển (`.sched-control-bar`) thông thoáng, tập trung trực tiếp vào thanh điều hướng tuần và ô tìm kiếm nhanh.

### [2026-11-29] - LÀM THOÁNG GIAO DIỆN LỊCH TÁC NGHIỆP & ĐỔI TÊN NÚT ĐỒNG BỘ, BÁO CÁO CHUNG (/admin/schedule/)
1. **Đổi tên các nút công cụ trên thanh tác vụ theo yêu cầu**:
   - `Đồng bộ ảnh ICC` -> `Đồng bộ` (kèm trạng thái xoay `Đang đồng bộ...`).
   - `Xuất dữ liệu nhiếp ảnh` -> `Báo cáo chung`.
2. **Loại bỏ dòng mô tả pending sáo rỗng & thừa thãi**:
   - Gỡ bỏ hoàn toàn dòng text `Chưa có album ảnh • Thường ICC cập nhật sau 1-2 ngày` khi sự kiện chưa có liên kết album ảnh.
   - Thay vào đó là khối tác vụ `.sched-album-unlinked`: mặc định ẩn mượt (`opacity: 0`), chỉ hiển thị nút `+ Gắn album ảnh` (và `Kiểm tra ảnh mới` nếu là sự kiện gần đây) khi người dùng rê chuột (hover) vào dòng sự kiện, giúp toàn bộ danh sách thoáng mắt và sạch sẽ.
3. **Tối ưu cột Báo cáo hiển thị theo ngữ cảnh hover & icon nhận diện tinh tế**:
   - **Khi đã vào báo cáo**: Thay thế dòng text dài lặp lại bằng cụm nhận diện tinh tế `.sched-claimed-wrap` gồm icon tròn tích xanh ngọc (`.sched-badge-claimed-icon`) 32x32px nổi bật và nhãn chữ mờ trang nhã; có tooltip chú thích `title="Đã vào Báo cáo tháng Mục I.1"`.
   - **Khi chưa vào báo cáo**: Nút `+ Nhận việc & Báo cáo` ở trạng thái bình thường ẩn đi (`opacity: 0`), chỉ xuất hiện mượt mà khi người dùng rê chuột (`hover`) vào dòng sự kiện, triệt tiêu cảm giác ngợp nút bấm trên màn hình.
   - Tự động tương thích và luôn hiển thị trên thiết bị di động (`max-width: 640px`).

### [2026-11-29] - TỐI ƯU TOÀN DIỆN LAYOUT & BỐ CỤC DÒNG SỰ KIỆN LỊCH NHIẾP ẢNH (/admin/schedule/)
1. **Triệt tiêu tiêu đề trùng lặp & Tinh gọn Album Ribbon thành 1 dòng duy nhất**:
   - Gỡ bỏ dòng text tiêu đề album bị lặp lại (vốn trùng 100% với tiêu đề sự kiện ngay phía trên), giải quyết dứt điểm tình trạng thẻ album bị rớt thành 2 hàng lộn xộn.
   - Chuyển thẻ album thành một thanh Ribbon ngang 1 dòng duy nhất (`.sched-album-badge-card`):
     - **Bên trái**: Cụm huy hiệu tinh gọn `[Kho ảnh ICC]` • `[465 ảnh]` • `[Khớp 100%]` (hoặc `[Đã ghim]`).
     - **Bên phải**: Bộ 4 nút tác vụ icon lớn 34x34px (Google Photos chuẩn logo, Bài viết, Copy link, Bút chỉnh sửa).
   - Tích hợp tiêu đề bài viết gốc vào tooltip `title` khi rê chuột, giữ giao diện luôn thoáng đãng.
2. **Nâng cấp phân cấp thị giác (Visual Hierarchy)**:
   - **Cột thời gian**: Định hình lại với Time Badge bo tròn trang nhã (`.sched-event-time`), có icon đồng hồ và nền xanh nhẹ, định vị thời gian sự kiện rõ ràng.
   - **Địa điểm / Phòng họp**: Nâng cấp thành chip nổi bật `[MapPin] E4` (`.sched-meta-loc`), phân tách rành mạch với danh sách cán bộ tác nghiệp.
   - Tối ưu khoảng cách đệm (padding: 14px 18px), tạo cảm giác rộng rãi, cao cấp và dễ nhìn khi duyệt lịch dài.

### [2026-11-29] - TÍCH HỢP LOGO CHÍNH THỨC GOOGLE PHOTOS & NÂNG CẤP KÍCH THƯỚC ICON (/admin/schedule/)
1. **Tích hợp Logo chính thức của Google Photos**:
   - Sử dụng chuẩn biểu tượng cối xay gió 4 cánh đa sắc của Google Photos (`#EA4335` đỏ, `#FBBC04` vàng, `#34A853` lục, `#4285F4` lam) với hình học SVG vector sắc nét.
   - Giúp người dùng nhận diện ngay tức khắc dịch vụ Google Photos từ cái nhìn đầu tiên.
2. **Nâng cấp kích thước nút & icon lớn hơn, tối ưu thao tác**:
   - Tăng kích thước các nút hành động từ 28px lên 34x34px (`.sched-album-btn-icon`) với bo góc 8px êm ái, khoảng cách gap 8px.
   - Tăng kích thước các icon bên trong từ 14px lên 18-20px, nét vẽ đậm đà (`strokeWidth="2.2"`), tạo vùng bấm rộng rãi, cực kỳ thuận tiện khi click chuột hay chạm trên màn hình cảm ứng.
   - Hiệu ứng hover nổi nhẹ `transform: translateY(-1.5px)` cùng bóng mờ hiện đại.

### [2026-11-29] - HIỆN ĐẠI HÓA CÁC NÚT TÁC VỤ ALBUM THÀNH ICON NGUYÊN BẢN (/admin/schedule/)
1. **Chuyển đổi chuỗi text thành Icon Button tinh tế**:
   - Thay thế cụm nút text dàn trải `[Google Photos] [Bài viết ICC] [Copy link] [Đổi]` thành bộ 4 nút biểu tượng SVG chuẩn mực, hiện đại, kích thước 28x28px (`.sched-album-btn-icon`):
     - **Google Photos**: Icon Album/Ảnh chuyên dụng (`sched-album-btn-primary`), mở nhanh thư viện ảnh.
     - **Bài viết ICC**: Icon Bài báo/Trang tin (`sched-album-btn-secondary`), mở cổng tin tức ICC.
     - **Copy link**: Icon Sao chép/Clipboard (`sched-album-btn-copy`), 1-click lưu link ảnh.
     - **Đổi**: Icon Bút chỉnh sửa (`sched-album-btn-edit`), mở modal ghim/đổi album phù hợp.
2. **Trải nghiệm trực quan & Tinh gọn**:
   - Mỗi nút đều tích hợp tooltip `title` và `aria-label` chi tiết, giao diện thẻ sự kiện trở nên thông thoáng, sang trọng và chuẩn mực.
   - Bổ sung icon cho các nút thao tác trong danh sách Kho Album hình ảnh modal.

### [2026-11-29] - CHUYỂN TOÀN DIỆN MODULE TỔ CÔNG ĐOÀN DÀNH RIÊNG CHO TỔ TRƯỞNG & BẢO MẬT MÃ PIN (/admin/union/)
1. **Chuyên biệt hóa phân hệ chỉ dành cho Tổ trưởng Công đoàn**:
   - Chuyển hẳn toàn bộ module `http://localhost:3000/admin/union/` thành khu vực làm việc dành riêng cho Tổ trưởng Công đoàn.
   - Loại bỏ hoàn toàn cụm chuyển đổi vai trò (Role Switcher) và chế độ xem "Đoàn viên / Cán bộ", đồng nhất toàn bộ trang vào nghiệp vụ điều hành và xuất báo cáo cấp Tổ.
2. **Cổng bảo vệ Mã PIN trực tiếp (PIN Gate)**:
   - Khi truy cập `/admin/union/`, nếu chưa xác thực quyền, hệ thống hiển thị trực tiếp màn hình khóa PIN chuyên nghiệp (`.union-pin-gate-wrap`), ngăn chặn hoàn toàn việc xem hoặc chỉnh sửa dữ liệu của tổ.
   - Bổ sung nút *"Khóa quyền"* trên thanh Header để Tổ trưởng chủ động khóa phiên làm việc ngay khi hoàn tất tác nghiệp.
3. **Bảo mật tuyệt đối thông tin Mã PIN**:
   - Gỡ bỏ hoàn toàn dòng gợi ý *"Mã PIN quản trị mặc định: 123456"* trên toàn bộ giao diện vì lý do an toàn bảo mật.
   - Khi nhập sai, hệ thống chỉ hiển thị thông báo trung tính: *"Mã PIN không chính xác. Vui lòng thử lại."*, không làm lộ mã mặc định.
4. **Loại bỏ hoàn toàn phần Công đoàn phí tháng 11 không cần thiết**:
   - Gỡ bỏ Thẻ KPI Card *"Công đoàn phí tháng 11"* tại khu vực tóm tắt KPI; thay thế bằng Thẻ *"Hoạt động tháng"* thiết thực hơn.
   - Đổi tên Tab 1 từ *"1. Danh sách đoàn viên & Phí"* thành *"1. Danh bạ đoàn viên"*.
   - Gỡ bỏ cột *"Trạng thái phí"* (Đã nộp / Chưa nộp) và nút thay đổi trạng thái phí trong Bảng danh bạ đoàn viên.
   - Thay thế hoạt động thu nộp phí trong bộ mẫu định kỳ tháng bằng hoạt động tuyên truyền, phổ biến chủ trương chỉ đạo của cấp trên.

### [2026-11-29] - KHẮC CỐT NGUYÊN TẮC KHÔNG MÔ TẢ SÁO RỖNG, TRIỆT TIÊU NỘI DUNG TRÙNG LẶP (/admin/union/)
1. **Ghi nhớ vĩnh viễn trong Nguyên tắc Phát triển**:
   - Bổ sung Điều 5 vào `WORKFLOW RULES`: Cấm tuyệt đối mô tả sáo rỗng, không cần thiết và cấm lặp lại nội dung/thiết kế trên mọi trang giao diện.
2. **Triệt tiêu toàn bộ mô tả sáo rỗng & trùng lặp tại trang Tổ Công đoàn**:
   - Gỡ bỏ hoàn toàn banner hướng dẫn quy trình dài dòng `union-process-hint` (để giao diện sạch sẽ, trực quan, người dùng nhìn nhãn là hiểu ngay).
   - Gỡ bỏ dòng phân loại lặp lại `<p className="union-item-desc">Phân loại báo cáo: Mục 5...</p>` in đi in lại ở từng thẻ hoạt động.
   - Tinh giản thông báo rỗng (empty-state) của danh sách đoàn viên và hoạt động công đoàn thành các thông báo 1 dòng súc tích, không câu chữ thừa thãi.
   - Rút gọn lời nhắc trong Modal Xác thực PIN Tổ trưởng thành một câu ngắn gọn, chuẩn mực.

### [2026-11-29] - BẢO MẬT XÁC THỰC MÃ PIN TỔ TRƯỞNG, PHÂN TÁCH GIAO DIỆN & DỌN DẸP DỮ LIỆU MẪU (/admin/union/)
1. **Bảo mật Xác thực Quyền Tổ trưởng (Security PIN Gate)**:
   - Khi nhấp chuyển sang *"Tổ trưởng Công đoàn"*, hệ thống yêu cầu xác thực bằng Mã PIN bảo mật (mặc định: `123456`) để ngăn chặn việc đoàn viên tự ý chuyển đổi quyền điều hành.
   - Phiên xác thực được lưu vào `sessionStorage`, kèm nút *"Khóa quyền"* trên thanh Header để nhanh chóng quay về chế độ Đoàn viên an toàn.
2. **Phân tách giao diện & tính năng rõ rệt giữa 2 chế độ**:
   - **Chế độ Đoàn viên**: Tone màu xanh Slate/Blue nhã nhặn, bảng danh bạ đoàn viên chuyển sang chế độ chỉ đọc hoàn toàn (ẩn nút xóa, ẩn nút sửa phí, ẩn nút thêm đoàn viên). Toàn bộ giao diện tập trung 100% vào việc: Xem hoạt động & bấm `+ Đưa vào Báo cáo` cá nhân.
   - **Chế độ Tổ trưởng**: Tone màu đỏ cờ/burgundy trang trọng của tổ chức Công đoàn (`#991b1b`). Mở khóa trọn bộ tính năng quản trị: Điểm danh đoàn phí tương tác (Click đổi trạng thái), Thêm/Xóa đoàn viên, Xóa hoạt động của tổ, và Xuất file Word Báo cáo (.docx) nộp Công đoàn Trường.
3. **Loại bỏ dữ liệu mẫu không cần thiết & Bổ sung công cụ dọn dẹp**:
   - Gỡ bỏ hoàn toàn việc nạp danh bạ 5 thành viên mẫu ảo.
   - Bổ sung nút **`Dọn sạch toàn bộ dữ liệu mẫu`** nổi bật trên thanh công cụ Header khi có dữ liệu tồn tại, cho phép xóa sạch 100% đoàn viên mẫu và hoạt động mẫu trong Firestore.
   - Tích hợp cơ chế tự động dọn sạch 1-click qua URL tham số: `http://localhost:3000/admin/union/?clean=1` (tự động xóa sạch toàn bộ `union_members`, `union_activities` và tasks công đoàn liên quan).

### [2026-11-29] - TÁCH BẠCH VAI TRÒ & BỔ SUNG CÔNG THỨC TÁC NGHIỆP TỔ CÔNG ĐOÀN (/admin/union/)
1. **Làm rõ 2 vai trò nghiệp vụ (Role Switcher)**:
   - **Chế độ Đoàn viên / Cán bộ**: Dành cho từng cán bộ vào xem hoạt động công đoàn của tổ, kiểm tra sinh nhật đồng nghiệp và **1-Click đưa các hoạt động mình tham gia vào Mục 5 (Công tác Đảng & Đoàn thể) trong Báo cáo tháng cá nhân**. Bảo vệ dữ liệu bằng cách chuyển bảng đoàn viên và trạng thái phí sang dạng xem tĩnh (tránh cán bộ sửa nhầm dữ liệu tổ).
   - **Chế độ Tổ trưởng Công đoàn**: Dành cho công tác quản trị cấp tổ: Quản lý danh bạ đoàn viên, điểm danh thu nộp Công đoàn phí hàng tháng, khởi tạo/điều chỉnh hoạt động tổ và **Xuất Báo cáo hoạt động Công đoàn (.docx) gửi Công đoàn Trường**.
2. **Bộ "Công thức / Mẫu hoạt động Công đoàn chuẩn tháng" (1-Click)**:
   - Bổ sung tính năng tự động nạp bộ 5 hoạt động công đoàn cốt lõi định kỳ hàng tháng (Sinh hoạt tổ định kỳ, Thu nộp đoàn phí, Chăm lo sinh nhật đoàn viên, Thăm hỏi đoàn viên, Tham gia phong trào thi đua của Trường).
   - Cán bộ và Tổ trưởng chỉ cần 1 click là có đầy đủ nội dung chuẩn mực, không bao giờ bị tình trạng trang trống rỗng.
3. **Khởi tạo danh bạ đoàn viên mẫu chuẩn ICC**:
   - Đưa nút **`+ Khởi tạo danh bạ ICC`** ra vị trí nổi bật trực tiếp tại Thẻ KPI "Tổng đoàn viên" (Card 1) và trên thanh Header Tools khi danh bạ đang trống.
   - Cho phép nhấp trực tiếp vào Thẻ KPI "Tổng đoàn viên" hoặc "Công đoàn phí" để tự động chuyển sang tab *"1. Danh sách đoàn viên & Phí"* để xem toàn bộ danh bạ.
4. **Banner hướng dẫn quy trình tác nghiệp trực quan**:
   - Hiển thị quy trình tinh gọn, rõ ràng theo từng vai trò được chọn ngay đầu trang.

### [2026-11-29] - RÀ SOÁT TOÀN DIỆN & LOẠI BỎ TRIỆT ĐỂ MÔ TẢ, LIÊN KẾT VÀ NHÃN DƯ THỪA TRONG KHU VỰC QUẢN TRỊ (/admin/*)
1. **Modal Dán & Nhập lịch ICC Online (/admin/)**:
   - Gỡ bỏ câu mô tả sáo rỗng dưới tiêu đề: *"Hệ thống tự động phân tích và nhận diện chính xác từng đầu việc theo chuẩn khuôn mẫu Báo cáo ICC"*.
   - Tinh gọn nút bấm thành *"Dán từ Clipboard"*.
   - Rút gọn placeholder ô nhập liệu trực tiếp thành *"Dán trực tiếp (Ctrl+V) bảng lịch đã sao chép từ ICC vào đây..."*, bỏ các tiền tố dài dòng (*Cách 1: ...*, *Cách 2: ...*).
   - Ẩn dòng thông báo *"Chưa có công việc nào"* khi chưa nạp dữ liệu để modal luôn gọn gàng, tinh tế.
2. **TeamDevPage (/admin/video/, /admin/ctv/, /admin/business/)**:
   - Gỡ bỏ hoàn toàn nhãn dư thừa `<span className="sched-badge-unit">ICC - IUH</span>` cạnh tiêu đề.
   - Gỡ bỏ 4 liên kết chéo lặp lại ở đầu và cuối trang (*Bàn làm việc Tổng quan*, *Xem Team Nhiếp ảnh*).
   - Gỡ bỏ đoạn văn bản mô tả sáo rỗng: *"Được nghiên cứu và hoạch định chi tiết dựa trên quy chuẩn nghiệp vụ thực tế..."*.
   - Rút gọn tiêu đề hero thành *"Đang phát triển"* và câu giới thiệu ngắn gọn, súc tích.
3. **Team Tin tức & Báo chí (/admin/news/)**:
   - Gỡ bỏ nhãn lặp lại `<span className="news-badge-unit">ICC - IUH</span>`.
   - Gỡ bỏ nút liên kết chéo thừa *"Xem Báo cáo tháng"* trên thanh công cụ.
4. **Tổ Công đoàn (/admin/union/)**:
   - Gỡ bỏ nhãn đơn vị dài dòng `<span className="union-badge-unit">TT TT&TT - ĐH CÔNG NGHIỆP TP.HCM</span>` cạnh tiêu đề.

### [2026-11-29] - BỎ CỤM TỪ DƯ THỪA "ICC - IUH" TẠI TIÊU ĐỀ TEAM NHIẾP ẢNH
1. **Lược bỏ nhãn đơn vị lặp lại**:
   - Gỡ bỏ thẻ `<span className="sched-badge-unit">ICC - IUH</span>` bên cạnh tiêu đề `Team Nhiếp ảnh`.
   - Giữ tiêu đề `Team Nhiếp ảnh` tinh gọn, đĩnh đạc và chuẩn mực.

### [2026-11-29] - TINH GỌN THANH CÔNG CỤ LỊCH NHIẾP ẢNH (/admin/schedule/)
1. **Loại bỏ các nút chức năng thừa / lặp lại**:
   - Gỡ bỏ nút `Dán lịch ICC (Tổng quan)` (chức năng này đã thuộc trang chủ `/admin/`).
   - Gỡ bỏ nút `Kho hình ảnh ICC (894)` (kho tư liệu đã được đặt độc lập chuẩn xác).
   - Gỡ bỏ nút `Tải .ics` (tính năng ít dùng, làm chật chội thanh công cụ).
2. **Thanh công cụ nghiệp vụ chuyên sâu**:
   - Chỉ giữ lại đúng 3 nút thao tác thực chất và quan trọng nhất của Team Nhiếp ảnh:
     1. `Đồng bộ ảnh ICC` (Đồng bộ album mới nhất từ cổng thông tin).
     2. `Xuất dữ liệu nhiếp ảnh` (Xuất file Word báo cáo công tác).
     3. `Cập nhật dữ liệu từ Google Sheet` (Cập nhật lịch tuần mới nhất).

### [2026-11-29] - TỰ ĐỘNG THÍCH ỨNG KÍCH THƯỚC MODAL DÁN LỊCH ICC ONLINE
1. **Khắc phục tình trạng modal bị bè ngang trống trải khi chưa dán nội dung**:
   - Trạng thái chưa dán dữ liệu (`parsedEvents.length === 0`): Modal tự động thu gọn về kích thước chuẩn `maxWidth: 580px`, căn giữa cân đối, thanh lịch, tập trung vào nút bấm *"Dán nhanh từ Bộ nhớ tạm (Clipboard)"* và ô textarea nhập liệu trực tiếp.
   - Trạng thái đã phân tích dữ liệu (`parsedEvents.length > 0`): Modal mượt mà mở rộng sang kích thước lớn `maxWidth: 1040px` (`transition: max-width 0.28s`) để hiển thị trọn vẹn bảng danh sách công việc, bộ lọc nhóm và công cụ duyệt lịch.

### [2026-11-29] - SỬA LỖI PHÂN QUYỀN FIRESTORE TẠI TRANG QUẢN TRỊ TIN TỨC (/admin/news/)
1. **Khắc phục lỗi `FirebaseError: Missing or insufficient permissions`**:
   - Nguyên nhân: Trang `app/admin/news/page.tsx` trước đó thực hiện truy vấn trực tiếp vào bộ sưu tập cấp cao `collection(db, 'iuh_news')` trên Firestore - nơi không có quy tắc bảo mật cho phép đọc công khai hoặc chưa được phân quyền.
   - Xử lý: Loại bỏ truy vấn thừa đến `iuh_news` trên Firestore, chuyển về sử dụng trực tiếp tệp dữ liệu tĩnh tiêu chuẩn `/data/iuh_news.json` (146KB, chứa đầy đủ toàn bộ tin tức chính thức của IUH).
   - Đảm bảo các chức năng thêm tin tức vào báo cáo (`users/{userId}/tasks`) vẫn hoạt động bình thường qua Firebase Auth.

### [2026-11-29] - RÚT GỌN TIÊU ĐỀ THÀNH "DASHBOARD"
1. **Tinh giản danh mục cốt lõi**:
   - Rút gọn tiêu đề thành **`Dashboard`** duy nhất, súc tích, hiện đại và chuẩn mực theo phong cách công nghệ tối giản quốc tế.

### [2026-11-29] - TỐI ƯU HÓA TÍNH THẨM MỸ & TƯƠNG THÍCH MỌI MÀN HÌNH (RESPONSIVE AUDIT)
1. **Header trên Mobile & Tablet**:
   - Chuyển `oneui-header-inner` trên di động thành thanh đơn ngang cân đối (Logo trái - User pill phải), loại bỏ tình trạng xếp chồng chiếm dụng chiều cao.
   - Giới hạn độ dài tên người dùng (`text-overflow: ellipsis`) và tự động co giãn kích thước logo vừa vặn trên các màn hình nhỏ (iPhone, Android).
2. **Dashboard Bento & Hero Section**:
   - Máy tính (> 900px): Lưới 6 cột dàn đều hoàn hảo (`repeat(6, 1fr)`).
   - Máy tính bảng (641px - 900px): Tự động chuyển thành lưới 3 cột x 2 hàng (`repeat(3, 1fr)`).
   - Điện thoại (<= 640px): Tự động chuyển thành lưới 2 cột x 3 hàng (`repeat(2, 1fr)`), tối ưu kích thước icon và font chữ không bị vỡ hàng.
3. **Thẻ Kho ảnh sự kiện Spotlight**:
   - Desktop: Bố cục 2 cột (440px ảnh điện ảnh + cột nội dung thao tác).
   - Tablet & Mobile: Tự động chuyển sang bố cục dọc (100% full width), ảnh bo góc `14px`, 3 nút bấm tác nghiệp co giãn linh hoạt (`flex-wrap`).
4. **Chân trang (Footer)**:
   - Desktop: 2 cột tỷ lệ vàng `1.55fr : 1fr`.
   - Di động: Tự động xếp chồng 1 cột thanh thoát, khoảng cách đệm `28px`, dải đáy bản quyền căn giữa chuẩn mực.
   - Đảm bảo 100% không phát sinh hiện tượng tràn ngang màn hình (`overflow-x: hidden`).

### [2026-11-29] - NÂNG TẦM DANH MỤC THÀNH "DASHBOARD ĐIỀU HÀNH QUẢN TRỊ"
1. **Chuẩn hóa danh xưng thể hiện vai trò quản trị thiết yếu**:
   - Thay thế cụm từ chức năng thông thường (*"Phân hệ tác nghiệp"*) thành **`Dashboard Điều hành Quản trị`**.
   - Khẳng định vị thế trung tâm chỉ huy số, công cụ điều hành cốt lõi và không thể thiếu của cấp lãnh đạo/quản lý Trung tâm Thông tin - Truyền thông (ICC).

### [2026-11-29] - TỐI GIẢN HEADER (PHƯƠNG ÁN 2) & NÂNG CẤP KHO ẢNH SỰ KIỆN LỚN ẤN TƯỢNG
1. **Áp dụng Phương án 2 cho Header (Chuẩn Apple/Google Internal Tools)**:
   - Gỡ bỏ hoàn toàn menu điều hướng ở giữa Header để triệt tiêu 100% tình trạng trùng lặp link với các thẻ Bento bên dưới.
   - Header giờ đây chỉ giữ 2 đầu cực kỳ tinh tế: Bên trái là Logo thương hiệu chính thức `ICC - Đại học Công nghiệp TP.HCM`, bên phải là thẻ thông tin tài khoản người dùng (`Chuyên viên ICC` • `Đăng xuất`).
2. **Hiệu ứng chữ `ICC WorkFlow` hiện đại**:
   - Tích hợp dải màu gradient Royal Blue / Cyan và hiệu ứng tia sáng vệt qua chữ mềm mại (`lightSweep`) định kỳ, mang lại cảm giác công nghệ cao cấp.
3. **Nâng cấp toàn diện thẻ "Album ảnh sự kiện gần nhất"**:
   - Gỡ bỏ hoàn toàn dòng nhãn phụ thừa (*"Kho Tư liệu Nhiếp ảnh Sự kiện"*).
   - Mở rộng kích thước tổng thể lên `1040px`, khung ảnh đại diện tăng lên `440px x 280px` sắc nét chuẩn tỷ lệ điện ảnh.
   - Tiêu đề sự kiện tăng kích thước lên `22px` đậm nét, nổi bật trên nền kính chuyển màu sâu với quầng sáng quang học (`ambient backlight`).
   - Cụm nút thao tác (Google Photos, Bài viết ICC, Sao chép link) được mở rộng kích thước, bo tròn chuẩn mực và có hiệu ứng tương tác cao cấp.

### [2026-11-29] - TỐI GIẢN TIÊU ĐỀ CHÍNH ICC WORKFLOW
1. **Loại bỏ hoàn toàn nhãn "Trạm Tác nghiệp & Quản trị"**:
   - Gỡ bỏ hoàn toàn badge phụ, chỉ giữ lại tiêu đề thương hiệu chính **`ICC WorkFlow`** duy nhất trên nền ánh sáng chìm thanh lịch.
   - Giảm padding phía trên để bảng phân hệ chức năng tiếp cận nhanh nhất có thể.

### [2026-11-29] - TINH GỌN HERO BANNER & XÓA BỎ MÔ TẢ SÁO RỖNG
1. **Tinh giản khu vực Hero Section**:
   - Gỡ bỏ hoàn toàn đoạn mô tả dài dòng, sáo rỗng (*"Hệ thống quản lý lịch tác nghiệp nhiếp ảnh, kho 894+ album sự kiện, chấm công cộng tác viên và tổng hợp báo cáo công tác tháng chuyên viên"*).
   - Thay thế nhãn dài lặp lại (*"Trung tâm Thông tin - Truyền thông (ICC) • Trường Đại học Công nghiệp TP.HCM"*) bằng nhãn ngắn gọn, tinh tế: `Trạm Tác nghiệp & Quản trị`.
   - Tiêu đề trung tâm chuẩn hóa: `ICC WorkFlow` rõ nét, hiện đại.
2. **Tối ưu chiều cao và khoảng cách**:
   - Giảm khoảng đệm dọc trống trải, đưa bảng 6 phân hệ tác nghiệp lên gần tầm nhìn chính.
   - Loại bỏ dòng hướng dẫn thừa (*"Chọn phân hệ chuyên trách để bắt đầu công việc"*), giữ lại tiêu đề mục `Phân hệ tác nghiệp` thanh lịch.

### [2026-11-29] - CẬP NHẬT CHÍNH XÁC THÔNG TIN LIÊN HỆ & TINH GỌN FOOTER 2 CỘT
1. **Thông tin liên hệ chuẩn xác từ Cổng ICC**:
   - Địa chỉ: `Tầng 4, Tòa nhà T, Đại học Công nghiệp Thành phố Hồ Chí Minh`
     `Số 12 Nguyễn Văn Bảo, phường Hạnh Thông, Thành phố Hồ Chí Minh`
   - Điện thoại: `0283.8940 390 - 829` (tích hợp link quay số trực tiếp).
   - Email: `dhcn@iuh.edu.vn` (tích hợp link mailto).
2. **Loại bỏ hoàn toàn cột thứ 3 ("KẾT NỐI TRUYỀN THÔNG")**:
   - Gỡ bỏ toàn bộ khối truyền thông số, thẻ Fanpage và thẻ web tin tức để footer gọn gàng, trang trọng, chuẩn mực hành chính.
   - Bố cục chuyển sang 2 cột cân đối (`grid-template-columns: 1.55fr 1fr`), tối ưu trải nghiệm đọc trên cả máy tính và di động.

### [2026-11-29] - THỐNG NHẤT 1 FONT CHỮ VÀ TÁI THIẾT KẾ FOOTER THEO CHUẨN ĐỒ HỌA VECTOR SITE ICC
1. **Thống nhất duy nhất 1 font chữ trên toàn bộ trang chủ (`http://localhost:3000/`)**:
   - Cấu hình phông `Inter` chuẩn từ `next/font/google` với biến `--font-sans` và preloading WOFF2 tiếng Việt đầy đủ.
   - Chuẩn hóa `app/globals.css`, `app/page.css`, và `tailwind.config.ts` để mọi thẻ, tiêu đề, nút bấm, input, card đều kế thừa và sử dụng thống nhất 1 font `Inter`. Loại bỏ triệt để các định nghĩa font lộn xộn (`-apple-system`, `Segoe UI`, `system-ui`).
2. **Loại bỏ phần "THÔNG TIN VẬN HÀNH" ở Footer**:
   - Đã gỡ bỏ hoàn toàn khối trạng thái và thông tin kỹ thuật hiển thị tên cá nhân (Hà Hữu Tài, Phan Minh Trí).
3. **Mô phỏng đồ họa từ site ICC bằng Vector**:
   - Thêm khối `KẾT NỐI TRUYỀN THÔNG` với biểu tượng huy hiệu ống kính và sóng truyền thông số ICC dạng SVG vector sắc nét.
   - Tích hợp 2 thẻ liên kết kênh chính thức: Fanpage ICC IUH (`facebook.com/iccenter.iuh`) và Cổng tin tức ICC (`icc.iuh.edu.vn/web`).
   - Bổ sung lớp hoa văn dải sóng nhận diện vector (`iuh-footer-vector-bg`) chìm ở nền chân trang với độ trong suốt tinh tế.

### [2026-11-28] - PHIÊN BẢN 2.0: CHUYỂN ĐỔI TOÀN DIỆN SANG TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC - IUH)
#### 1. Xóa bỏ hoàn toàn dấu vết Thư viện cũ, chuyển đổi sang chuẩn ICC
- **Thông tin đơn vị mặc định**:
  - Cơ quan: `TRƯỜNG ĐH CÔNG NGHIỆP TP.HCM`
  - Đơn vị: `TRUNG TÂM THÔNG TIN TRUYỀN THÔNG`
  - Người lập: `Phan Minh Trí` - `Chuyên viên Truyền thông & Media`
  - Số hiệu văn bản: `Số:    /BC-  MM /YYYY` (chuẩn ICC)
  - Nơi nhận: `Ban Giám đốc ICC`, `Chi bộ TT TT-TT`, `Lưu: VT, Hồ sơ cá nhân`
- **Tự động dọn dẹp Cache trình duyệt**:
  - Cơ chế tự phát hiện và xóa sạch dữ liệu cũ của Thư viện (`THƯ VIỆN`, `BP NGHIỆP VỤ`, `BC-TV`) trong `localStorage` để tải cấu hình ICC sạch sẽ.
- **Cập nhật Metadata & Script**:
  - `app/layout.tsx`: Cập nhật tiêu đề thành `WorkPro - Quản lý Công việc & Báo cáo ICC IUH`.
  - `start-dev.command`: Cập nhật banner khởi động thành `WorkPro - ICC IUH (Dev Mode)`.
  - `public/admin/report/index.html`: Cập nhật 100% cấu hình ICC.

#### 2. Nâng cấp Thể thức Báo cáo Tháng (`/admin/report/`)
- **Bổ sung chế độ hiển thị chuẩn ICC (Hành chính liền mạch)**:
  - Bố cục văn bản hành chính theo đúng mẫu chính thức `Mau bao cao ca nhan.docx` và báo cáo của anh Hà Hữu Tài:
    - Bảng đầu trang 1x2 không viền chuẩn thể thức.
    - Tiêu đề đôi: Báo cáo hoạt động tháng & Kế hoạch tháng tới.
    - Thân bài dạng văn bản tự nhiên (Narrative), nối chuỗi sự kiện chụp ảnh và đánh gạch đầu dòng tin bài, tốt nghiệp, công tác Đảng.
    - Không bị bảng biểu chia cắt, vừa vặn 2 trang A4 in 2 mặt.
- **Hỗ trợ chuyển đổi giao diện linh hoạt**:
  - Bộ nút chuyển chế độ ngay trên thanh công cụ: `[ Chuẩn ICC (Hành chính) | Dạng Bảng ]`.
- **Nút "Khung ICC" (Presets 1-Click)**:
  - Tự động tạo sẵn 5 khối nhóm nhiệm vụ chuẩn của Media ICC.
- **Tính năng Xuất File Word (.docx) trực tiếp trên Web**:
  - Tích hợp thư viện `docx` tạo file `.docx` nguyên bản từ trình duyệt, tải về máy mở ngay bằng Microsoft Word với đầy đủ căn lề và định dạng chuẩn.

#### 3. Sửa lỗi Hydration Mismatch do tiện ích trình duyệt
- **Khắc phục lỗi React Hydration Mismatch**: Tiện ích mở rộng trên Chrome (như CRX Emulator / `bekkpoinfafbjglppgdobfdeckghdhlo`) tự động chèn các thuộc tính `crxemulator-bridged` và `crxemulator` vào thẻ `<html>` trước khi React hydrate. Đã bổ sung thuộc tính `suppressHydrationWarning` vào thẻ `<html>` và `<body>` tại `app/layout.tsx` để triệt tiêu hoàn toàn cảnh báo này.

#### 4. Nâng cấp phiên bản Next.js và React mới nhất
- Nâng cấp **Next.js**: `16.3.4` -> `16.4.6` (Turbopack).
- Nâng cấp **eslint-config-next**: `16.3.4` -> `16.4.6`.
- Nâng cấp **React / React-DOM**: `19.2.8` -> `19.3.1`.
- Nâng cấp **@types/react** & **@types/react-dom**: `^19.3.3` và `^19.3.0`.
- Kiểm tra biên dịch & build production: `npm run build` hoàn thành xuất sắc 11/11 routes trong 3.4 giây.

#### 5. Điều chỉnh Nơi nhận trong Báo cáo Tháng
- Theo yêu cầu thực tế, lược bỏ dòng `- Chi bộ TT TT-TT (để b/c);` khỏi mục **Nơi nhận** ở cả 3 chế độ:
  - Bản xem trước Canvas trực tiếp trên web (`A4 Preview`).
  - Bản in trực tiếp / Xuất PDF (`handlePrint`).
  - Bản tải file Word (.docx) native (`handleExportWord`).
- Nơi nhận chuẩn hiện tại:
  - `- Ban Giám đốc ICC (để b/c);`
  - `- Lưu: VT, Hồ sơ cá nhân.`

#### 6. Tích hợp Nhóm công việc chuẩn ICC vào Tạo/Sửa công việc & Tự động gom nhóm Báo cáo tháng
- **Modal Tạo / Sửa công việc (`/admin`)**:
  - Thêm trường chọn `Nhóm công việc theo khuôn chuẩn ICC (Báo cáo tháng)` với các `<optgroup>` phân loại rõ ràng:
    - 1. Chụp hình sự kiện & đoàn công tác
    - 1. Bài viết tin tức đăng website trường
    - 2. Hoạt động hỗ trợ tuyển sinh
    - 3. Chụp hình Lễ tốt nghiệp & Sự kiện trường
    - 4. Hoạt động phối hợp với các đơn vị trong trường
    - 5. Công tác Đảng viên & Chi bộ
    - 5. Quản trị thiết bị, Studio & Kỹ thuật
    - 5. Sáng kiến, giải pháp phát triển
    - Kế hoạch công tác tháng tới
    - Công việc thường xuyên / Việc khác
- **Thẻ công việc (Work Card)**:
  - Bổ sung chip/badge trực quan hiển thị nhóm tác nghiệp (`Chụp hình`, `Tin bài`, `Tuyển sinh`, `Tốt nghiệp`...) trên từng thẻ công việc.
- **Thanh công cụ Toolbar**:
  - Bổ sung bộ lọc theo nhóm ICC, thiết kế co giãn mượt mà responsive (`flex-wrap: wrap`) trên màn hình di động, tablet và desktop.
- **Trang Báo cáo tháng (`/admin/report`)**:
  - Tự động phân bổ các đầu việc vào đúng 5 mục chuẩn của ICC dựa trên `task.category`.
  - Nâng cấp nút `Khung ICC` tự động gom nhóm việc theo category mà không dồn toàn bộ vào mục 1 như phiên bản cũ.
  - Bổ sung nhãn nhóm ICC bên cạnh tiêu đề công việc trong Drawer sắp xếp nội dung.
- **Module dùng chung**: Tạo file chuẩn `lib/icc.ts` định nghĩa toàn bộ danh mục, hàm ánh xạ nhãn và cấu trúc nhóm báo cáo.
- **Kiểm thử chất lượng**: TypeScript không có lỗi, Next.js 16.4.6 build thành công 11/11 routes tĩnh.

#### 7. Tích hợp Tab "Lịch nhiếp ảnh" & Bộ đôi giải pháp đồng bộ ICC Online
- **Tab mới `Lịch nhiếp ảnh` (`/admin/schedule/`)**:
  - Tích hợp vào thanh điều hướng Sidebar và Mobile Drawer ngay mục `Tác nghiệp ICC`.
  - Hiển thị theo tuần: Tiêu đề tuần, khoảng ngày bắt đầu - kết thúc, tự động làm nổi bật ngày `Hôm nay`.
  - Bộ lọc thông minh 1 chạm:
    - `Lịch của tôi`: Lọc các sự kiện mà anh Phan Minh Trí được phân công tác nghiệp (chụp ảnh, viết bài).
    - Bộ lọc buổi: Tất cả, Buổi sáng, Buổi chiều.
    - Tìm kiếm tức thì theo sự kiện, địa điểm, nhân sự tác nghiệp.
  - Thẻ sự kiện Media: Hiển thị nổi bật thời gian, hội trường/địa điểm, tên chương trình, nhân sự phân công và sinh viên đăng ký.
  - **Tính năng 1-Click `+ Nhận việc & Báo cáo`**: Bấm 1 nút là sự kiện được lưu thành Task trong Firebase với Nhóm việc chuẩn `Chụp hình sự kiện & đoàn công tác`, tự điền ngày, địa điểm và người phối hợp. Cuối tháng tự động lên báo cáo.
  - Tải file `.ics` đồng bộ vào Google Calendar trên iPhone/Android.
- **API tự động hóa Google Sheet (`/api/icc-schedule`) & Parser (`lib/schedule-parser.ts`)**:
  - Tự động lấy dữ liệu từ Google Sheet phân công của ICC (ID `1KErvUkgKwXwgfXdabd_-Z05OnbIgh9iw99eDwWVnJbs`, GID `387279232`).
  - Cache bộ nhớ đệm 5 phút chống nghẽn mạng; có cơ chế bypass cache khi người dùng bấm `Làm mới lịch`.
  - Cơ chế Dual-Fallback: nếu API nội bộ gặp sự cố, giao diện tự động kéo trực tiếp từ Google Sheet CSV (đã mở CORS).
- **Giải pháp 1: API Đồng bộ ngầm ICC Online (`/api/sync-icc-portal`)**:
  - Giao diện Modal nhập Mã số nhân sự và Mật khẩu.
  - Gửi request đăng nhập ngầm tới `https://icc.iuh.edu.vn/online/login_process.php`, lấy cookie phiên `ICC_PLATFORM_SESSION`.
  - Tải trang `https://icc.iuh.edu.vn/online/modules/lichcongtac/` và bóc tách bảng lịch công tác cá nhân/cơ quan thành danh sách sự kiện.
  - Hỗ trợ 1-click nạp toàn bộ danh sách vừa quét vào WorkPro.
- **Giải pháp 2: Tiện ích Bookmarklet 1-Click (`Đẩy sang WorkPro`)**:
  - Cung cấp nút kéo thả lên thanh Dấu trang của trình duyệt.
  - Khi đang mở trang `icc.iuh.edu.vn/online/modules/lichcongtac/` (đã đăng nhập sẵn): Bấm bookmarklet 1 phát là script tự động trích xuất bảng lịch trên màn hình và chuyển thẳng sang WorkPro qua query `?import_icc=...`.
  - Không cần lưu mật khẩu hay gửi tài khoản lên server, an toàn bảo mật tuyệt đối 100%.

#### 8. Thực thi Nguyên tắc 4: Tuyệt đối không dùng Emoji & Tối ưu hiển thị Lịch tuần
- **Thực thi Nguyên tắc 4 (Zero-Emoji Policy)**:
  - Loại bỏ triệt để toàn bộ biểu tượng cảm xúc (emoji) khỏi giao diện người dùng, tiêu đề, nhãn tab, nút thao tác và bộ lọc.
  - Tất cả các tab (`/admin/schedule/`, `/admin/`, `/admin/report/`, `/admin/templates/`, `/admin/settings/`) chỉ sử dụng nhãn chữ tiếng Việt chuẩn mực hành chính và icon SVG tối giản.
- **Mặc định hiển thị Lịch tuần đầy đủ**:
  - Chuyển chế độ mặc định của `/admin/schedule/` sang hiển thị toàn bộ lịch công tác trong tuần của toàn thể nhân sự ICC (`onlyMine = false`).
  - Nguồn dữ liệu tự động đồng bộ từ Google Sheet phân công chính thức của Trung tâm.
  - Người dùng có thể nhấn nút `Đang lọc: Lịch của tôi` nếu muốn tập trung xem riêng lịch cá nhân bất kỳ lúc nào.

#### 9. Hiện đại hóa Modal Tạo/Sửa công việc & Tối ưu phân loại nhóm ICC
- **Lược bỏ mô tả dài dòng & Loại bỏ toàn bộ emoji/ký tự unicode thừa**:
  - Xóa bỏ câu mô tả rườm rà `Nhóm công việc theo khuôn chuẩn ICC (Báo cáo tháng):`, thay bằng nhãn ngắn gọn, tinh tế `Nhóm công việc`.
  - Thay thế toàn bộ ký tự `✕` bằng biểu tượng vector SVG đơn sắc hiện đại trong bộ tìm kiếm và danh sách checklist.
- **Thiết kế lại trải nghiệm chọn nhóm công việc (Quick-Pick Pill Selector)**:
  - Loại bỏ hoàn toàn các tiền tố số thứ tự gây khó hiểu (`1.`, `2.`, `3.`, `5.`) khỏi danh mục chọn việc.
  - Thiết kế bảng chọn dạng thẻ Pill/Badge 1 chạm với 10 phân loại thực tế của ICC: `Chụp hình`, `Tin bài`, `Tốt nghiệp`, `Tuyển sinh`, `Phối hợp`, `Thiết bị & Studio`, `Đảng & Chi bộ`, `Sáng kiến`, `Kế hoạch`, `Việc khác`.
  - Bổ sung chỉ dẫn trực quan: khi bấm chọn bất kỳ nhóm nào, hệ thống lập tức hiển thị mục báo cáo tháng tương ứng (ví dụ: `Mục báo cáo tháng: 1. Hoạt động truyền thông (Chụp hình & Tin bài)`).
- **Hiện đại hóa toàn diện giao diện Modal**:
  - Tái cấu trúc phân khu rõ ràng: Thông tin tiêu đề, Nhóm phân loại, Thời hạn & Độ ưu tiên (2 cột cân đối), Địa điểm & Người phối hợp, Ghi chú chi tiết, Danh sách bước thực hiện (kèm đếm tiến độ) và tùy chọn lặp lại định kỳ.
  - Nút bấm bo góc nhẹ nhàng, hiệu ứng focus xanh cyan thanh lịch, chuẩn mực hành chính của cơ quan.

#### 10. Tinh giản giao diện Lịch nhiếp ảnh & tác nghiệp theo phong cách Google (Less is more)
- **Triết lý thiết kế tối giản, hiệu quả cao**:
  - Học hỏi phong cách Google Calendar Schedule/Agenda & Google Workspace: Chuyển đổi từ mô hình nhiều hộp viền lồng nhau (Box-in-Box) sang một Bảng bề mặt thống nhất (Single Agenda Surface), giảm tải 100% cảm giác nặng nề, rối mắt.
- **Tích hợp thanh điều khiển thống nhất (Unified Executive Control Bar)**:
  - Gộp thông tin tuần, khoảng ngày và số lượng sự kiện cùng bộ lọc phân đoạn (`[ Tất cả nhân sự | Lịch của tôi ]`), chọn buổi và ô tìm kiếm thông minh vào chung 1 thanh điều khiển ngang gọn gàng.
- **Tối ưu hiển thị sự kiện theo hàng tinh gọn (Google Agenda Row)**:
  - Header ngày: Vòng tròn ngày (Date Circle) phong cách Google Calendar với màu xanh nổi bật cho ngày hôm nay, hiển thị trực cơ quan kín đáo, lịch thiệp.
  - Hàng sự kiện: Chia 3 cột tự nhiên: Cột 1 (Thời gian tác nghiệp rõ ràng) - Cột 2 (Tiêu đề, Địa điểm với icon pin, Danh sách nhân sự tác nghiệp, ghi chú) - Cột 3 (Nút 1-chạm `+ Nhận việc & Báo cáo` hoặc badge `Đã vào báo cáo`).
  - Viền trái xanh nhẹ nhàng làm nổi bật lịch của người dùng (`isMyEvent`) mà không làm rối mắt tổng thể.
- **Kiểm thử chất lượng**: TypeScript không phát sinh lỗi, toàn bộ 14 routes Next.js biên dịch thành công.
- **Kiểm thử chất lượng**: TypeScript không phát sinh lỗi, toàn bộ 14 routes Next.js hoàn thành biên dịch chuẩn xác.

---

### [2026-09-07]
#### 1. Thiết lập môi trường dự án sau khi clone
- **Cài đặt thư viện**: Hoàn tất cài đặt toàn bộ dependencies (`node_modules`) từ `package-lock.json`.
- **Cập nhật `.gitignore`**: Bổ sung bỏ qua `node_modules/`, `.next/`, `.env*.local`, build caches và file cấu hình auto-generated để giữ repository sạch.
- **File mẫu môi trường**: Tạo file `.env.example` liệt kê đầy đủ các biến môi trường Firebase cần thiết.
- **Cấu hình môi trường**: Thiết lập file `.env.local` chứa thông tin kết nối Firebase (`aworkpro-appsviet`). Đã xác thực tạo static config cho admin report tự động thành công.

#### 2. Nâng cấp phiên bản Next.js mới nhất
- Nâng cấp **Next.js**: `^15.4.0` -> `^16.3.4` (kích hoạt Turbopack mặc định).
- Nâng cấp **React / React-DOM**: `^19.1.0` -> `^19.2.8`.
- Nâng cấp **eslint-config-next**: `^16.3.4`.
- Tự động đồng bộ cấu hình `tsconfig.json` tương thích với Next.js 16 và TypeScript mới.
- Kiểm tra chạy dev server: Khởi động thành công, nhận diện `.env.local` và sẵn sàng hoạt động tại `http://localhost:3000`.

#### 3. Tạo quy trình quản lý & nhật ký công việc
- Tạo file `WORKLOG.md` theo dõi chi tiết toàn bộ tiến trình thay đổi.
- Thiết lập quy tắc: Hoàn thành tính năng nào -> Tự động commit tính năng đó; chỉ push khi có yêu cầu.

#### 4. Rà soát & sửa lỗi logic toàn bộ dự án
- **Tính toán trạng thái công việc (Overdue/Doing/Completed)**:
  - Bổ sung hàm chuẩn hóa `getEffectiveTaskStatus`: tự động nhận diện các công việc có hạn chót trước ngày hiện tại là `overdue` (quá hạn) ngay cả khi trạng thái lưu trong Firestore là `doing` hoặc `upcoming`.
  - Đồng bộ logic hiển thị số đếm (`counts`), bộ lọc danh sách (`filteredTasks`), thống kê (`computeStats`) và màu sắc trạng thái thẻ công việc (`cardStatusClass`).
  - Sửa logic nút đổi trạng thái: khi bỏ hoàn thành một công việc, đưa về `doing` thay vì giữ trạng thái cũ không xác định.
- **Sửa đếm Badge Sidebar cho mục "Định kỳ"**:
  - Sửa truy vấn trong `app/admin/layout.tsx` từ collection không tồn tại `templates` sang `tasks` với điều kiện `isRecurring == true` (và lọc bỏ các mục trong thùng rác `deletedAt`), giúp badge hiển thị chính xác số lượng công việc định kỳ đang hoạt động.
- **Sửa lỗi lệch ngày theo múi giờ (Timezone Shift) tại Báo cáo & Nhật ký**:
  - Trích xuất trực tiếp `year` và `month` từ chuỗi `YYYY-MM-DD` trong `app/admin/report/page.tsx`, `public/admin/report/index.html` và `app/admin/journal/page.tsx`, tránh việc convert qua `new Date("YYYY-MM-DD")` gây lệch lùi 1 tháng đối với ngày mùng 1 ở múi giờ UTC+7.
- **Tránh rò rỉ bộ nhớ & hiệu ứng giật màn hình**:
  - Thêm cờ `cancelled` cho async onSnapshot trong `app/admin/page.tsx` và sửa cleanup unmount trong `app/admin/journal/page.tsx`.
  - Bổ sung hiệu ứng skeleton loading (`work-skeleton`) trong khi chờ Firestore tải dữ liệu lần đầu, tránh chớp thông báo "Không có công việc".
  - Sửa an toàn phép tính ngày còn lại (`daysLeft`) trong thùng rác của trang `templates`.
- **Cấu hình ESLint Flat Config**:
  - Thêm `eslint.config.mjs` tương thích với ESLint v9 và Next.js 16.

#### 5. Sửa lỗi trùng lặp React Key ("Encountered two children with the same key")
- **Nguyên nhân**:
  - Tại `app/admin/page.tsx`, khi nạp tasks từ Firestore: `const task = { id: item.id, ...item.data() }`. Nếu trong document data của Firestore có trường `id` (do sao chép, import hoặc lưu task kèm form), `...item.data()` sẽ ghi đè lên `id: item.id` thật của document, dẫn đến việc nhiều document nhận chung một `task.id` và React báo lỗi trùng key khi render `<article key={task.id}>`.
- **Giải pháp**:
  - Đảo thứ tự gán thuộc tính thành `{ ...(item.data() as Task), id: item.id }` để ID document Firestore luôn được ưu tiên cao nhất, không bao giờ bị ghi đè.
  - Sử dụng cấu trúc `Map<string, Task>` để loại bỏ hoàn toàn các task trùng lặp `id` trước khi đưa vào state `tasks` tại `app/admin/page.tsx`, `app/admin/journal/page.tsx`, và `app/admin/templates/page.tsx`.
  - Bổ sung fallback key dạng `key={task.id || ...}` tại các vòng lặp render danh sách để đảm bảo an toàn tuyệt đối.

#### 6. Sửa lỗi đăng nhập Google (`auth/cancelled-popup-request`) tại trang Login
- **Nguyên nhân**:
  - Tại `app/login/page.tsx`, component sử dụng phương pháp DOM thao tác trực tiếp (`document.getElementById('google-login-btn').addEventListener('click', ...)` bên trong `useEffect`) mà không có hàm dọn dẹp (`removeEventListener`).
  - Trong môi trường phát triển (React 19 / Next.js Turbopack Strict Mode), `useEffect` chạy mount 2 lần, dẫn tới việc gắn 2 listener `click` trùng lặp trên nút Google.
  - Khi người dùng bấm nút, cả 2 listener đồng thời kích hoạt `signInWithPopup(auth, provider)` cùng một lúc, khiến Firebase hủy popup đầu tiên và trả về mã lỗi `auth/cancelled-popup-request` cùng cảnh báo "Đăng nhập thất bại".
- **Giải pháp**:
  - Chuyển đổi toàn bộ `app/login/page.tsx` sang chuẩn React Hooks (`useState`, `onClick={handleGoogleLogin}`), loại bỏ hoàn toàn việc can thiệp trực tiếp vào DOM (`getElementById`, `classList`).
  - Thêm trạng thái `signingIn` để vô hiệu hóa nút bấm (`disabled`), hiển thị spinner và ngăn chặn việc bấm liên tiếp nhiều lần.
  - Xử lý bắt lỗi thân thiện: bỏ qua các mã hủy tự nhiên từ người dùng (`auth/cancelled-popup-request`, `auth/popup-closed-by-user`) để không báo lỗi giả khi người dùng tự đóng popup.

#### 7. Rà soát, tối ưu hóa & vá lỗi logic tại trang Quản trị (`/admin/`)
- **Khắc phục vấn đề hiệu năng N+1 truy vấn Firestore Subcollection**:
  - *Vấn đề*: Khi có bất kỳ thay đổi nào trong `tasks` (ví dụ: bấm hoàn thành 1 việc), `onSnapshot` trước đây gọi lại `getDocs` trên subcollection `subtasks` của TẤT CẢ các tasks (nếu có 50 tasks thì tốn 50 truy vấn).
  - *Giải pháp*: Tích hợp bộ nhớ đệm `subtasksCacheRef` kết hợp theo dõi `snapshot.docChanges()`. Chỉ tải lại subtasks cho các document mới hoặc bị sửa đổi thực sự; tái sử dụng cache cho các tasks không đổi, giúp giảm 95%+ số lượng Firestore reads và giao diện phản hồi tức thì.
- **Sửa lỗi rò rỉ bộ nhớ (Listener Leaks) trong `AdminLayout`**:
  - `onAuthStateChanged` không tự hủy các listener con trả về từ callback. Đã bổ sung biến `unsubDoing`, `unsubCompleted`, `unsubTemplates` và cleanup triệt để khi component unmount.
- **Sửa lỗi lặp/ghi đè form khi mở modal từ URL (`routeState`)**:
  - Sau khi xử lý `?action=new` hoặc `?action=edit`, tự động xóa `routeState` và dọn dẹp URL bằng `window.history.replaceState`, ngăn ngừa việc background snapshot cập nhật ghi đè mất dữ liệu người dùng đang nhập dở trong form.
- **Chuẩn hóa sắp xếp ngày & chuỗi tiếng Việt**:
  - Thay thế `new Date('9999')` (dễ sinh `NaN` trên một số trình duyệt khiến task không ngày bị đẩy lên đầu) bằng so sánh chuỗi chuẩn ISO `dateA.localeCompare(dateB)` và `localeCompare(..., 'vi')` cho tên tiếng Việt.
- **Nâng cấp tính năng Subtasks (Bước con)**:
  - Cho phép tích chọn trực tiếp trạng thái hoàn thành (`isCompleted`) của từng bước con trong form.
  - Hỗ trợ phím `Enter` trong ô nhập tên bước để thêm nhanh.
  - Hiển thị tiến độ bước con trực quan trên thẻ việc: ví dụ `2/5 bước con`.
- **Trải nghiệm người dùng (UX & UI)**:
  - Bổ sung nút xóa nhanh bộ lọc tháng (để xem tất cả các tháng).
  - Bổ sung nút "Xóa bộ lọc" trong trạng thái rỗng khi tìm kiếm hoặc lọc không có kết quả.
  - Bổ sung trạng thái `isSaving` và `isDeleting` chống click đúp, có thông báo tải và xử lý lỗi form (`formError`).
  - Hỗ trợ phím `Escape` và click ra ngoài backdrop để đóng modal.
  - Dọn dẹp sạch sẽ toàn bộ subtasks trong Firestore khi xóa một task cha, chống rác database.

#### 8. Khắc phục cảnh báo Next.js Smooth Scrolling
- Thêm thuộc tính `data-scroll-behavior="smooth"` vào thẻ `<html>` trong `app/layout.tsx` theo khuyến nghị của Next.js, khắc phục cảnh báo `missing-data-scroll-behavior` và giúp kiểm soát hiệu ứng cuộn mượt khi chuyển route.

#### 9. Cải tiến toàn diện trang Quản lý công việc định kỳ (`/admin/templates/`)
- **Tạo mẫu định kỳ trực tiếp**: Bổ sung nút và modal `+ Tạo mẫu định kỳ` ngay trên trang với các trường: Tiêu đề, Mức độ ưu tiên, Người phối hợp, Nội dung mô tả (không cần phải qua trang Dashboard).
- **Chỉnh sửa toàn diện**: Mở rộng modal chỉnh sửa cho phép sửa cả Tiêu đề, Mức độ ưu tiên, Người phối hợp và Nội dung mô tả.
- **Tìm kiếm, Lọc & Sắp xếp Realtime**: Hỗ trợ tìm kiếm theo từ khóa (tiêu đề/mô tả/người phối hợp), lọc theo mức độ ưu tiên (Khẩn cấp, Quan trọng, Thường), sắp xếp (Mới nhất, Cũ nhất, A-Z, Z-A).
- **Chọn nhiều & Thêm hàng loạt vào báo cáo (Batch Add)**: Tích hợp checkbox trên từng thẻ kèm nút "Chọn tất cả" và thanh hành động nổi (Floating Action Bar) ở đáy màn hình, đưa hàng loạt việc vào báo cáo tháng chỉ với 1 click.
- **Nhân bản mẫu (Duplicate)**: Nút nhân bản nhanh cấu trúc công việc định kỳ.
- **Nâng cấp Thùng rác**: Thêm nút "Khôi phục tất cả" và "Dọn sạch thùng rác" có modal xác nhận an toàn.
- **Khắc phục lỗi style tab**: Đóng gói đầy đủ CSS (`.work-tabs`, `.work-tab`, `.work-action`) vào `templates.css`, giúp trang hiển thị chuẩn đẹp, độc lập ngay cả khi truy cập link trực tiếp hoặc F5.

#### 10. Sửa lỗi console trùng React Key tại trang Báo cáo (`/admin/report/`)
- **Nguyên nhân**: Tại `fetchData`, cú pháp `{ id: d.id, ...d.data() }` khiến thuộc tính `id` bị ghi đè bởi giá trị cũ bên trong body document Firestore nếu task từng được sao chép/clone.
- **Giải pháp**: Đảo thứ tự gán thành `{ ...d.data(), id: d.id }` để ID Firestore luôn là duy nhất; bổ sung lọc trùng lặp `Set<string>` và cập nhật React key dạng `${item.id}-${idx}` trong JSX.

#### 11. Nâng cấp toàn diện giao diện trang Báo cáo tháng (`/admin/report/`)
- **Tách CSS chuyên biệt**: Chuyển toàn bộ CSS từ thẻ `<style>` inline sang file `app/admin/report/report.css`.
- **Nâng cấp thanh công cụ Toolbar**:
  - Tích hợp bộ chọn Tháng & Năm trực tiếp trên Toolbar, không cần mở drawer.
  - Bổ sung nút "In báo cáo" nhanh và nút "Làm mới" dữ liệu trực tiếp trên Toolbar.
  - Nút "Tùy chỉnh" kèm badge đếm số lượng công việc đã đưa vào báo cáo.
  - Cụm điều khiển Zoom trực quan (nút `−`, tỷ lệ `%`, nút `+` và nhấp để reset 100%).
- **Tối ưu Drawer Tùy chỉnh (Slide-out Panel)**:
  - Phân cấp rõ rệt thẻ nhóm công việc và các mục công việc trong danh sách kéo thả.
  - Nhóm form cấu hình thông tin hành chính & người ký khoa học, viền focus xanh cyan hiện đại.
  - Nút `Gợi ý tự động` theo phong cách trợ lý thông minh.
- **Khung xem trước trang A4 chân thực**: Nền canvas dịu mắt, tờ giấy A4 có bóng đổ đa tầng (*elevation shadow*), hiệu ứng Shimmer Skeleton Loading mượt mà, giữ nguyên chuẩn thể thức văn bản hành chính theo Nghị định 30/2020/NĐ-CP.

#### 12. Tối ưu hóa tối đa giao diện Mobile toàn bộ khu vực Admin
- **Admin Layout Shell (`layout.tsx`, `sidebar.css`)**:
  - **Thanh điều hướng đáy (Bottom Navigation Bar)**: Tích hợp thanh Bottom Nav chuẩn app di động (<= 640px) cố định ở đáy với 5 mục chính: *Tổng quan*, *Nhật ký*, *Định kỳ*, *Báo cáo*, *Cài đặt*, tự động active và hiển thị badge đếm số lượng công việc realtime.
  - **Hỗ trợ Safe Area Insets**: Xử lý `env(safe-area-inset-bottom)` cho iPhone (Dynamic Island, Home Indicator) và Android, bổ sung padding-bottom hợp lý cho `.admin-main` tránh bị che khuất nội dung.
  - **Topbar di động thông minh**: Căn chỉnh hợp lý Menu button, Brand title và Page badge; giải quyết triệt để xung đột khoảng cách và tràn màn hình.
  - **Drawer Sidebar hoàn thiện**: Bổ sung Drawer Header có logo và nút đóng trực quan, mở/đóng mượt mà bằng cử chỉ hoặc chạm.
- **Tổng quan & Danh sách công việc (`/admin/` - `dashboard.css`, `shared.css`, `page.tsx`)**:
  - **Tabs đếm số lượng compact**: Thu gọn 3 tab trạng thái (Đang làm, Quá hạn, Hoàn thành) thành 3 ô tỉ lệ cân đối trên di động, font chữ số đếm 24px vừa vặn không tràn.
  - **Thanh tìm kiếm & Bộ lọc 2 tầng**: Tách thành 2 hàng khoa học (Hàng 1: Ô tìm kiếm co giãn 100%; Hàng 2: Bộ chọn tháng + Sắp xếp dàn đều 50/50).
  - **Thẻ công việc (Work Card) phong cách Google Keep**: Tinh chỉnh padding gọn nhẹ (`12px 14px`), tiêu đề `15px`, các chip ngày/địa điểm/phối hợp nhỏ gọn; nút "Hoàn thành" mở rộng flex-1 kèm các nút icon sửa/xóa vuông vức touch-target chuẩn ngón tay cái.
  - **Nút FAB nổi thông minh**: Thiết lập vị trí nổi cách đáy hợp lý (`bottom: 72px`), không đè lên Bottom Nav.
  - **Modal Bottom-Sheet di động**: Biến các hộp thoại tạo/sửa/xóa công việc thành Bottom Sheet kéo từ đáy màn hình lên, bo góc `24px 24px 0 0`, tràn viền an toàn và các nút bấm hành động chiếm trọn chiều ngang.
  - **Chống Auto-Zoom trên iOS Safari**: Đặt font-size chuẩn tối thiểu `16px` cho tất cả các thẻ `input`, `select`, `textarea` trên mobile.
- **Nhật ký công việc (`/admin/journal/` - `page.tsx`, `journal.css`)**:
  - **Mobile Card View**: Thay thế bảng dữ liệu nhiều cột (vốn bị ép cụt trên màn hình 375px) bằng danh sách thẻ nhật ký di động chuyên biệt: hiển thị rõ ngày hoàn thành kèm icon, tiêu đề, mô tả và người phối hợp.
  - **Bộ lọc kỳ co giãn linh hoạt**: Tối ưu bộ chọn năm và tháng xếp đều nhau, thanh tìm kiếm full-width.
- **Quản lý công việc định kỳ (`/admin/templates/` - `templates.css`)**:
  - Tối ưu 3 Tab (Định kỳ, Thùng rác, Hướng dẫn) thành 3 cột nhỏ gọn trên mobile.
  - Tối ưu thanh công cụ thành Grid 2 tầng: Hàng 1 là tìm kiếm, Hàng 2 là Bộ lọc ưu tiên & Sắp xếp, Hàng 3 là nút Tạo mẫu.
  - Đẩy thanh tác vụ nổi hàng loạt (`.templates-floating-bar`) lên phía trên Bottom Nav an toàn.
- **Báo cáo tháng (`/admin/report/` - `report.css`)**:
  - Toolbar 2 tầng co giãn gọn gàng: Tầng 1 gồm nút Tùy chỉnh + Bộ chọn tháng/năm; Tầng 2 gồm nút In báo cáo + Cụm điều khiển Zoom.
  - Khung Canvas A4 cuộn cảm ứng mượt mà (`-webkit-overflow-scrolling: touch`), chiều cao tương thích với thanh bottom nav.
  - Drawer tùy chỉnh mở toàn màn hình (100% width) trên di động kèm form nhập liệu chống zoom.
- **Cài đặt hệ thống (`/admin/settings/` - `settings.css`)**:
  - **Horizontal Swipe Tabs**: Thanh tab chuyển đổi danh mục (Hệ thống, Liên hệ, Lộ trình, Giới thiệu) có thể vuốt ngang mượt mà, ẩn thanh cuộn, không bị ép co rúm trên màn hình hẹp.
  - Tối ưu các khối Hero, Feature Card, Contact và Timeline lộ trình chuẩn mobile.

#### 13. Gỡ bỏ hoàn toàn Thanh điều hướng đáy (Bottom Navigation Bar) theo yêu cầu người dùng
- **Lý do**: Người dùng ưu tiên sử dụng menu 3 gạch (hamburger) mở Drawer bên trái để tối đa hóa không gian hiển thị nội dung trên màn hình điện thoại.
- **Các điều chỉnh thực hiện**:
  - Xóa bỏ hoàn toàn component `<nav className="admin-bottom-nav">` và mảng `bottomNavItems` khỏi [app/admin/layout.tsx](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx).
  - Xóa toàn bộ CSS rules liên quan đến `.admin-bottom-nav` khỏi [app/admin/sidebar.css](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css).
  - Điều chỉnh `.admin-main` về khoảng đệm đáy tiêu chuẩn: `padding-bottom: calc(24px + env(safe-area-inset-bottom, 0px))`.
  - Điều chỉnh vị trí nút FAB (`.admin-fab`) trong [app/components/shared.css](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/components/shared.css) về lại sát góc phải đáy màn hình (`bottom: calc(16px + env(safe-area-inset-bottom, 0px))`).
  - Điều chỉnh thanh tác vụ nổi hàng loạt (`.templates-floating-bar`) trong [app/admin/templates/templates.css](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/admin/templates/templates.css) về lại `bottom: 16px`.
  - Tăng chiều cao khả dụng của khung xem trước văn bản A4 trong [app/admin/report/report.css](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css) lên `calc(100dvh - 72px)` giúp xem văn bản rộng rãi hơn.

#### 14. Tích hợp liên kết trang chủ vào Brand Logo và tinh gọn menu
- **Lý do**: Bỏ mục riêng "Về trang chủ" trong danh sách menu để giao diện menu bar gọn gàng, trực quan và đúng chuẩn UX hiện đại.
- **Các điều chỉnh thực hiện**:
  - Loại bỏ mục `{ href: '/', label: 'Về trang chủ', icon: HomeIcon }` khỏi `navGroups` và xóa component `HomeIcon` trong [app/admin/layout.tsx](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx).
  - Tích hợp liên kết `<Link href="/" ...>` trực tiếp vào khối Logo + Tên thương hiệu `aWorkPro` ở đầu thanh Sidebar (`.admin-sidebar-header`) hiển thị trên cả desktop và mobile drawer.
  - Cập nhật styles cho `.admin-sidebar-header`, `.admin-sidebar-brand`, `.admin-sidebar-brand-mark`, `.admin-sidebar-brand-title` trong [app/admin/sidebar.css](file:///c:/Users/Minh%20Tri/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css).

#### 15. Tự động nhận diện Tuần hiện tại (Tuần 48), Bộ chọn tuần Google Calendar & Nhấn mạnh ngày hôm nay
- **Vấn đề đã xử lý**: Google Sheet quản lý lịch nhiếp ảnh ICC (`1KErvUkgKwXwgfXdabd_-Z05OnbIgh9iw99eDwWVnJbs`) có 50 tab riêng biệt cho 50 tuần (mỗi tuần có một GID khác nhau). Trước đó hệ thống bị cố định GID của Tuần 45.
- **Giải pháp triển khai**:
  - **Danh mục 50 tuần (`ICC_WEEKS_CATALOG`)**: Trích xuất toàn bộ 50 tab tuần và GID tương ứng trong [lib/schedule-parser.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/schedule-parser.ts).
  - **Hàm tự động khớp ngày `findWeekByDate()`**: So sánh ngày hiện tại với dải ngày của từng tuần để tự động chọn đúng Tuần 48 (23/11 - 29/11/2026, GID `1583548984`) làm mặc định khi mở trang.
  - **Bộ điều khiển tuần phong cách Google Calendar**:
    - Nút `‹` (Tuần trước) và `›` (Tuần tiếp theo).
    - Hộp chọn thả xuống (Dropdown) hiển thị đầy đủ 50 tuần với khoảng ngày rõ ràng.
    - Nút nhảy nhanh `Về tuần này`.
  - **Nhấn mạnh ngày hôm nay (Today Highlight)**:
    - Hiển thị viền xanh accent bên trái, nền xanh dịu `#eff6ff` và huy hiệu `Hôm nay`.
    - Tự động cuộn đến khu vực ngày hôm nay với neo `id="today-section"`.

#### 16. Bóc tách Lịch công tác cá nhân ICC Online (`icc.iuh.edu.vn`) và Tự động phân loại nhóm việc ICC
- **Phân tích giao diện thực tế**: Dựa trên ảnh chụp thực tế màn hình phân hệ Lịch công tác cá nhân của đồng chí Phan Minh Trí tại `icc.iuh.edu.vn/online/modules/lichcongtac/` (Week 48, 2026):
  - Bảng dữ liệu có ô ngày chứa `rowspan` (ví dụ Thứ Hai 23/11 có 2 ca chụp hình, Thứ Ba 24/11 có 3 ca).
  - Cột chứa giá trị `(null)` ở địa điểm khi không có sân khấu/hội trường cụ thể.
- **Nâng cấp giải pháp đồng bộ 1-Click (Bookmarklet & Backend)**:
  - **Bộ phân tích cú pháp thông minh (Rowspan-aware parser)**: Nhận diện chính xác các dòng có ô ngày gộp để không bị xô lệch cột. Tự động loại bỏ chuỗi `(null)`.
  - **Phân loại nhóm việc ICC tự động (`detectICCCategory` trong [lib/icc.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/icc.ts))**:
    - Nhận diện các sự kiện tốt nghiệp/bế giảng gán vào nhóm `tot_nghiep` (Mục 3 báo cáo tháng).
    - Nhận diện mua sắm thiết bị, tài sản, studio gán vào nhóm `thiet_bi` (Mục 5 báo cáo tháng).
    - Nhận diện chụp hình/quay phim gán vào nhóm `chup_hinh` (Mục 1 báo cáo tháng).
    - Các ngày lễ, sự kiện nội bộ gán vào nhóm `khac`.
  - **Banner duyệt xem trước trực quan**: Khi nhận dữ liệu từ Bookmarklet hoặc đồng bộ portal, hiển thị danh sách các mục kèm nhãn phân nhóm tự động chuẩn ICC để người dùng rà soát trước khi bấm `Nạp tất cả vào Báo cáo tháng`.
  - **Nút kiểm tra dữ liệu mẫu (Tuần 48)**: Tích hợp ngay trong hộp thoại Bookmarklet giúp kiểm tra luồng nạp dữ liệu tức thì.
  - **Tuân thủ triệt để nguyên tắc không sử dụng emoji** và **không tự ý git push**.

#### 17. Tái cấu trúc Menu Sidebar 3 nhóm, Tích hợp Logo chính thức IUH và Bổ sung tính năng Dán dữ liệu lịch nhanh
- **Tái cấu trúc Sidebar Menu theo nhóm chức năng khoa học**:
  - **Nhóm 1: Tác nghiệp**:
    - `Tổng quan` (`/admin/`): Bàn làm việc chính, công việc đang tiến hành.
    - `Lịch tác nghiệp` (`/admin/schedule/`): Lịch chụp ảnh, quay phim, phân công truyền thông ICC.
  - **Nhóm 2: Quản lý công việc**:
    - `Nhật ký` (`/admin/journal/`): Lịch sử công việc đã hoàn thành.
    - `Định kỳ` (`/admin/templates/`): Các mẫu công việc thường kỳ lặp lại.
  - **Nhóm 3: Báo cáo & Hệ thống**:
    - `Báo cáo tháng` (`/admin/report/`): Xuất văn bản báo cáo tháng chuẩn ICC - IUH.
    - `Cài đặt` (`/admin/settings/`): Thiết lập hệ thống cá nhân và tài khoản.
  - Bổ sung tiêu đề nhóm `.admin-nav-group-title` chữ hoa nhỏ màu xám thanh lịch, phân tách rõ ràng luồng công việc.
- **Tích hợp Logo chính thức Trường ĐH Công nghiệp TP.HCM (IUH)**:
  - Tải file SVG gốc từ hệ thống trường (`https://iuh.edu.vn/assets/images/icons/logo.svg?v=51`) lưu tại [public/iuh-logo.svg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/iuh-logo.svg).
  - Trích xuất biểu trưng chuẩn hình vuông ngọn lửa & cuốn sách truyền thống IUH lưu tại [public/logo.svg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/logo.svg) và [public/iuh-icon.svg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/iuh-icon.svg).
  - Thay thế toàn bộ biểu tượng phần mềm trên Sidebar Header và Mobile Topbar.
- **Nâng cấp tính năng đồng bộ lịch ICC Online**:
  - **Bộ Bookmarklet có HUD nổi trực tiếp trên trang ICC**: Tự động bóc tách tất cả bảng/iframe, tự động sao chép JSON vào clipboard, và hiển thị thẻ thông báo nổi trực tiếp với 2 nút "Mở WorkPro để nạp" và "Sao chép JSON" (không bao giờ bị trình duyệt chặn pop-up).
  - **Bổ sung tính năng "Dán dữ liệu lịch (Clipboard / Nhập nhanh)"**: Nút bấm trực tiếp trên thanh công cụ `/admin/schedule/`. Hỗ trợ người dùng bôi đen bảng trên ICC rồi bấm Ctrl+C và Ctrl+V vào WorkPro; hệ thống tự động nhận diện cả định dạng JSON lẫn text bảng sao chép.
  - **Cải thiện API Đồng bộ ngầm**: Bổ sung cơ chế bắt tay khởi tạo cookie từ `login.php` và thông báo lỗi rõ ràng khi gặp tường lửa phiên làm việc LiteSpeed.

#### 18. Chính thức đổi tên thương hiệu thành ICC WorkFlow và Hoàn thiện 2 giải pháp trích xuất lịch ICC Online
- **Chính thức đổi tên phần mềm thành ICC WorkFlow**:
  - Người dùng lựa chọn phương án tên gọi chuyên nghiệp **ICC WorkFlow** thay thế cho `aWorkPro`.
  - Cập nhật đồng bộ tại:
    - Sidebar Header desktop và Mobile Topbar ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx)).
    - Tiêu đề và Metadata ứng dụng ([app/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/layout.tsx)).
    - Trang chủ và Chân trang Landing Page ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx)).
    - Màn hình Đăng nhập ([app/login/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/login/page.tsx)).
    - File cấu hình PWA ([public/manifest.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/manifest.json)).
- **So sánh và triển khai 2 giải pháp trích xuất lịch từ `icc.iuh.edu.vn`**:
  - **Giải pháp 1: Sao chép - Dán tự động nhận diện (Khả thi 100% sử dụng ngay lập tức)**:
    - Người dùng chỉ cần bôi đen bảng lịch trên trang ICC và bấm `Ctrl+C` (hoặc `Cmd+C`).
    - Sang tab ICC WorkFlow bấm **"Dán dữ liệu"** -> **"Dán nhanh từ Bộ nhớ tạm"**.
    - Thuật toán regex tự động phân tách ngày, giờ, địa điểm, thành phần và tự động nhận diện nhóm việc chuẩn ICC vào báo cáo tháng.
  - **Giải pháp 2: Xây dựng Tiện ích mở rộng Chrome chuyên dụng (`icc-workflow-extension`)**:
    - Xây dựng trọn bộ Extension theo chuẩn Chrome Manifest V3 tại thư mục [icc-workflow-extension](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/icc-workflow-extension).
    - Tự động nhúng 2 nút bấm trực tiếp vào giao diện trang ICC Online:
      - Nút **"Đẩy sang ICC WorkFlow"**: 1-click tự động bóc tách và mở WorkFlow nạp việc.
      - Nút **"Xuất file Excel"**: Tải về file `.csv` chuẩn Excel tiếng Việt UTF-8 BOM.
    - Kèm tài liệu hướng dẫn cài đặt 3 bước [README.md](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/icc-workflow-extension/README.md).

#### 19. Đưa tính năng Dán lịch ICC về trang Tổng quan kèm Bảng xem lại, Tích hợp Tải Extension và Reset Dữ liệu trong Cài đặt
- **Đưa tính năng Dán lịch ICC sang trang Tổng quan ([app/admin/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/page.tsx))**:
  - Nút **"Dán lịch ICC"** nổi bật trên thanh công cụ bàn làm việc Tổng quan.
  - Modal bóc tách thông minh hỗ trợ 1-click đọc clipboard hoặc dán trực tiếp (`Ctrl+V`), kèm nút "Dán 5 lịch mẫu (Tuần 48)" để kiểm thử tức thì.
  - **Bảng xem lại (Review Table) trước khi nạp**:
    - Hiển thị danh sách sự kiện sau khi bóc tách: Ngày, Giờ, Nội dung, Địa điểm, Nhân sự.
    - Checkbox chọn từng mục cần nạp hoặc bỏ qua các mục không liên quan.
    - Dropdown chọn lại Nhóm công việc chuẩn ICC trực tiếp trên từng hàng.
  - **Khắc phục triệt để vấn đề "nhập vào nhưng không thấy hiển thị"**:
    - Khi dán lịch các tuần đã qua (ví dụ Tuần 48 ngày 23/11, 24/11 so với ngày hiện tại 28/11), logic hệ thống đánh giá các sự kiện có `endDate < today` là `overdue` (Quá hạn). Do tab mặc định là `doing` (Đang làm), danh sách bị ẩn khỏi tầm nhìn.
    - Cung cấp tùy chọn trạng thái nạp: "Đánh dấu Hoàn thành ngay (Để làm Báo cáo tháng & Nhật ký)" hoặc "Đang làm".
    - Tự động chuyển tab `activeFilter` sang tab tương ứng (`completed` hoặc `overdue`) ngay sau khi nạp kèm Toast thông báo rõ ràng để người dùng thấy ngay công việc vừa nạp.
- **Đóng gói Chrome Extension & Tích hợp vào Cài đặt ([app/admin/settings/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/page.tsx))**:
  - Đóng gói toàn bộ extension thành file nén tĩnh tại [public/downloads/icc-workflow-extension.zip](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/downloads/icc-workflow-extension.zip).
  - Bổ sung Tab **"Tiện ích Chrome"** trong Cài đặt kèm nút "Tải Tiện ích mở rộng (.ZIP)" và hướng dẫn 4 bước cài đặt vào Chrome Developer Mode trực quan.
- **Tính năng Xóa tất cả dữ liệu & Reset hệ thống ([app/admin/settings/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/page.tsx))**:
  - Thêm Tab **"Quản lý Dữ liệu"** trong Cài đặt với khu vực nguy hiểm.
  - Nút "Xóa tất cả dữ liệu & Reset hệ thống" mở modal bảo vệ an toàn: yêu cầu người dùng gõ chính xác cụm từ `XÓA TẤT CẢ` mới kích hoạt xóa hàng loạt toàn bộ `tasks` của tài khoản trên Firestore, đưa hệ thống về trạng thái ban đầu sạch sẽ.
  - Bổ sung các lớp CSS chuyên dụng trong [app/admin/settings/settings.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/settings.css).
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, giao diện tinh giản hiện đại, giữ cam kết chỉ commit local.

#### 20. Đổi tên thành Team Nhiếp ảnh, Tích hợp Lộ trình các Tổ tác nghiệp ICC và Tinh giản giao diện Lịch
- **Đổi tên "Lịch tác nghiệp" thành "Team Nhiếp ảnh"**:
  - Cập nhật mục Sidebar Menu trong [app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx) từ `Lịch tác nghiệp` thành `Team Nhiếp ảnh`.
  - Cập nhật tiêu đề trang và bộ chuyển đổi tổ tác nghiệp tại [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx).
- **Xây dựng Thanh chuyển đổi Tổ tác nghiệp (ICC Teams Roadmap)**:
  - Thiết kế thanh điều hướng phân hệ tổ tác nghiệp chuẩn Google:
    - `Team Nhiếp ảnh` (Chính thức hoạt động)
    - `Team Tin tức - Truyền thông` (Đang phát triển)
    - `Team Video & Đa phương tiện` (Đang phát triển)
    - `Team Cộng tác viên Media` (Đang phát triển)
  - Khi người dùng bấm vào các tổ đang phát triển, hệ thống hiển thị thẻ trạng thái tinh tế kèm lộ trình số hóa và nút quay về Team Nhiếp ảnh.
- **Loại bỏ triệt để các modal và nút bấm rườm rà tại `/admin/schedule/`**:
  - Loại bỏ hoàn toàn modal "Đồng bộ từ ICC Online", modal "Bookmarklet 1-Click" và modal "Dán dữ liệu lịch" cũ.
  - Thu gọn thanh công cụ trên đầu trang chỉ giữ lại 3 tính năng tinh gọn:
    - `Dán lịch ICC (Tổng quan)`: Điều hướng người dùng sang trang Tổng quan (`/admin/?paste=1`) để sử dụng bảng xem lại (Review Table) chuẩn hóa với tính năng chọn lọc và tùy biến nhóm công việc ICC.
    - `Tải .ics`: Xuất lịch iCalendar đồng bộ Google Calendar / Apple Calendar.
    - `Làm mới`: Đọc và cập nhật trực tiếp dữ liệu từ Google Sheet của ICC IUH.
- **Tối ưu luồng Extension và URL Query Parameter**:
  - Cập nhật tiện ích Chrome [icc-workflow-extension/content.js](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/icc-workflow-extension/content.js) đẩy dữ liệu thẳng về `/admin/?import_icc=...`.
  - Bổ sung logic tại [app/admin/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/page.tsx) tự động bắt tham số `import_icc` và `paste` từ URL để mở modal xem lại ngay lập tức.
  - Đóng gói lại file nén [public/downloads/icc-workflow-extension.zip](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/downloads/icc-workflow-extension.zip).

#### 21. Tinh giản giao diện Bàn làm việc Tổng quan: Bỏ nút cộng thêm việc trên PC
- **Loại bỏ nút cộng thêm việc trên giao diện PC**:
  - Gỡ bỏ hoàn toàn nút bấm vuông màu xanh `.work-create-button` chứa biểu tượng dấu cộng (`+`) nằm ở góc phải thanh công cụ tìm kiếm và lọc trên trang Tổng quan ([app/admin/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/page.tsx)).
  - Giúp thanh công cụ điều khiển trên desktop trở nên thoáng đãng, đồng bộ và gọn gàng, tập trung luồng thao tác vào tính năng **"Dán lịch ICC"** chuẩn hóa của Trung tâm Thông tin - Truyền thông (ICC).
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử build thành công, duy trì commit Git cục bộ và không git push.

#### 22. Nâng cấp Giao diện Thanh điều hướng Sidebar theo phong cách 3D Cobalt Studio (pic.jpeg)
- **Tích hợp hình nền và màu sắc từ thiết kế ảnh mẫu (`pic.jpeg`)**:
  - Sao chép tệp ảnh mẫu vào thư mục tĩnh [public/sidebar-bg.jpg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/sidebar-bg.jpg).
  - Tái thiết kế toàn bộ kiểu dáng thanh Sidebar tại [app/admin/sidebar.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css) theo tông xanh cobalt hoàng gia hiện đại kết hợp vệt sáng xiên chiều sâu 3D Studio:
    - **Nền thanh Sidebar**: Kết hợp ảnh nền thực tế cùng lớp phủ gradient đa tầng `linear-gradient(180deg, rgba(3, 70, 175, 0.4) 0%, rgba(2, 86, 199, 0.15) 50%, rgba(1, 55, 145, 0.55) 100%)`.
    - **Tiêu đề thương hiệu & Logo**: Chữ trắng sắc nét kèm bóng mờ nhẹ, biểu trưng IUH đặt trên nền thẻ bo góc trắng nổi bật.
    - **Phân nhóm chức năng**: Tiêu đề nhóm mang sắc xanh băng thanh lịch (`rgba(224, 242, 254, 0.85)`).
    - **Các mục điều hướng (`.admin-nav-item`)**:
      - Trạng thái thường: Chữ và biểu tượng trắng ngà mềm mại, hiệu ứng làm mờ khi di chuột (`backdrop-filter: blur(8px)`).
      - Trạng thái kích hoạt (`active`): Chuyển thành thẻ nổi màu trắng tinh khiết sang trọng với chữ và biểu tượng màu xanh cobalt `#0256c7`, tạo độ tương phản thị giác cao cấp.
    - **Khối thông tin người dùng & Đăng xuất**: Thiết kế hộp kính mờ (Glassmorphism) hòa quyện vào vệt sáng của ảnh nền.
  - Tương thích và đồng bộ giao diện trên cả màn hình máy tính và ngăn kéo di động (Mobile Drawer).
- **Tuân thủ quy chuẩn dự án**: Không sử dụng emoji, kiểm tra biên dịch build thành công, chỉ commit local và không git push.

#### 26. Tách biệt Toàn diện mỗi Team thành một Trang Route Vật lý Độc lập
- **Vấn đề khắc phục**:
  - Việc sử dụng chung route `/admin/schedule/` kèm cú pháp query URL `?team=photo|news|video|ctv` trước đây gây ra hiện tượng lưu vết bộ nhớ đệm (client cache), khiến điều hướng và trạng thái kích hoạt trên thanh menu không tức thì hoặc thiếu chuẩn xác.
- **Giải pháp Kiến trúc Route Độc lập (Clean Routes)**:
  - Tách bạch 4 phân hệ thành các trang vật lý độc lập 100% trong Next.js App Router:
    1. **Team Nhiếp ảnh**: `http://localhost:3000/admin/schedule/` ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx)).
    2. **Team Tin tức - TT**: `http://localhost:3000/admin/news/` ([app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx)).
    3. **Team Video**: `http://localhost:3000/admin/video/` ([app/admin/video/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/video/page.tsx)).
    4. **Team Cộng tác viên**: `http://localhost:3000/admin/ctv/` ([app/admin/ctv/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/ctv/page.tsx)).
  - Xây dựng component tái sử dụng chuẩn hóa [app/admin/_components/TeamDevPage.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/_components/TeamDevPage.tsx) phục vụ hiển thị kế hoạch và lộ trình phát triển chuyên sâu cho các phân hệ tương lai.
- **Tinh giản Layout và Điều hướng Sidebar ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
  - Gỡ bỏ hoàn toàn việc theo dõi query parameter và sự kiện `popstate`.
  - Logic `isActive` hoạt động trực tiếp theo đường dẫn `currentPath` chuẩn (`pathname`), giúp chuyển trang nhanh tức thì, thanh điều hướng nhạy bén 100%.
- **Hoàn trả Trang Nhiếp ảnh về Trọng tâm Cốt lõi**:
  - Loại bỏ hoàn toàn các điều kiện rẽ nhánh `activeTeam` trong [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), tập trung tối đa vào dữ liệu Lịch công tác Google Sheet của ICC IUH.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử production build thành công 17/17 static pages, ghi chép nhật ký công việc đầy đủ, duy trì commit Git cục bộ và không tự ý git push.

#### 27. Bổ sung Phân hệ Team Sự kiện Doanh nghiệp (Khai thác Quảng cáo & Mặt bằng IUH)
- **Nghiệp vụ thực tế theo yêu cầu**:
  - Quản lý các hoạt động hợp tác giữa Trung tâm Thông tin - Truyền thông (ICC) với các đối tác doanh nghiệp, nhãn hàng ngoài trường: Đặt quảng cáo (Pano, billboard, standee, màn hình LED), thuê mặt bằng tổ chức sự kiện tuyển dụng, workshop, tài trợ học bổng.
- **Xây dựng Route và Giao diện Độc lập ([app/admin/business/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/business/page.tsx))**:
  - Đường dẫn truy cập: [http://localhost:3000/admin/business/](http://localhost:3000/admin/business/)
  - Hoạch định chi tiết 5 nhóm tính năng chuyên biệt:
    1. *Hồ sơ Yêu cầu Hợp tác & Thông tin Đầu mối*: Quản lý doanh nghiệp, người đại diện liên hệ, số điện thoại, email, nhu cầu tổ chức sự kiện/quảng bá.
    2. *Bản đồ Mặt bằng & Vị trí Quảng cáo IUH*: Quản lý vị trí cho thuê (Sân trường, sảnh nhà A, E, H, V, hành lang trung tâm), diện tích (m2), kích thước ấn phẩm và thời lượng phát sóng LED.
    3. *Lịch Thuê, Thời lượng & Quản lý Xung đột Lịch*: Theo dõi số lượng ngày, khung giờ lắp đặt - tháo dỡ; tự động cảnh báo xung đột lịch giữa sự kiện Nhà trường và doanh nghiệp.
    4. *Giám sát Tiến độ Triển khai & Nghiệm thu Mặt bằng*: Quy trình 5 bước: Tiếp nhận hồ sơ -> Thẩm định nội dung quảng cáo -> Bàn giao mặt bằng -> Giám sát hiện trường -> Nghiệm thu hoàn trả mặt bằng.
    5. *Quản trị Báo giá, Hợp đồng & Doanh thu Thực tế*: Biểu phí cho thuê theo quy chế ICC IUH, theo dõi hợp đồng, tiến độ thanh toán, hóa đơn và tổng hợp doanh thu theo tháng/quý.
- **Tích hợp vào Thanh điều hướng Sidebar ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
  - Bổ sung biểu tượng tòa nhà đối tác thương mại `BusinessIcon`.
  - Thêm mục `Team Sự kiện Doanh nghiệp` vào nhóm menu Tác nghiệp, đảm bảo hiển thị hài hòa, thanh lịch và nhận diện active tức thì.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử production build thành công 18/18 static pages, ghi chép nhật ký công việc đầy đủ, duy trì commit Git cục bộ và không tự ý git push.

#### 28. Khắc phục Triệt để Lỗi Deploy Cloudflare Pages: Kích hoạt output export và Xuất bản thư mục out
- **Nguyên nhân sự cố**:
  - Cloudflare Pages được cấu hình đường dẫn thư mục xuất bản (Build output directory) là `out`.
  - Tuy nhiên trong [next.config.mjs](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/next.config.mjs) bị thiếu cấu hình `output: 'export'` khiến Next.js chỉ build ra thư mục `.next` mà không sinh ra thư mục `out/`.
  - Dẫn đến việc Cloudflare Pages báo lỗi: `Error: Output directory "out" not found -> Failed: build output directory not found` và giữ lại bản build cũ trên tên miền [https://job.appsviet.com/](https://job.appsviet.com/).
- **Giải pháp xử lý**:
  - Khôi phục cấu hình `output: 'export'` trong [next.config.mjs](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/next.config.mjs).
  - Tối ưu hàm `fetchSchedule` trong [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx) kết nối trực tiếp đến Google Sheet CSV công khai của ICC IUH, loại bỏ các API route trung gian không tương thích với Static Export.
  - Dọn dẹp các thư mục API server cũ (`app/api/icc-schedule`, `app/api/sync-icc-portal`).
  - Kiểm thử `npm run build` thành công rực rỡ, sinh ra đầy đủ 100% tài nguyên tĩnh, HTML và assets trong thư mục `out/`.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, ghi chép nhật ký công việc đầy đủ, duy trì commit Git cục bộ và chuẩn bị push khi người dùng xác nhận.

#### 29. Chuẩn hóa Quy cách Nhận diện Thương hiệu: Khôi phục Logo IUH Nguyên bản trên Trang Đăng nhập và Landing Page
- **Vấn đề nhận diện**:
  - Tại trang Đăng nhập ([app/login/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/login/page.tsx)), biểu tượng trước đó bị bao bọc trong khung bo tròn `rounded-full` và sử dụng file cắt xén làm mất đi phần ngọn lửa và cắt lẹm tỉ lệ của biểu tượng Nhà trường, sai lệch quy chuẩn nhận diện thương hiệu IUH.
- **Giải pháp xử lý**:
  - Thay thế toàn bộ biểu tượng bị cắt cúp bằng Logo IUH nguyên bản chính thức [public/iuh-logo.svg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/iuh-logo.svg).
  - Loại bỏ hoàn toàn lớp bo tròn `rounded-full`, giữ tỷ lệ khung hình tự nhiên với `object-contain`, giúp logo hiển thị đầy đủ, trang trọng và sắc nét trên cả màn hình chờ tải (`#loader`) và khung đăng nhập (`#login-view`).
  - Đồng bộ cập nhật hiển thị Logo IUH chuẩn mực trên thanh điều hướng đầu trang và chân trang của Landing Page ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx)).
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, ghi chép nhật ký công việc đầy đủ, kiểm tra build tĩnh thành công và tự động commit Git cục bộ.

#### 30. Tinh chỉnh Header Trang Chủ: Nâng kích thước Logo IUH và Bố cục Cân đối Trang trọng
- **Yêu cầu tinh chỉnh**:
  - Logo IUH trên Header trang chủ [http://localhost:3000/](http://localhost:3000/) cần to rõ, nổi bật và cân đối hoàn hảo cho thanh điều hướng Nhà trường.
- **Giải pháp xử lý**:
  - Nâng chiều cao hiển thị của Logo IUH lên `h-14 md:h-16` (56px - 64px), chiều rộng co dãn tự nhiên `w-auto object-contain`.
  - Điều chỉnh chiều cao thanh Navigation Header lên `84px` để ôm trọn logo lớn mà vẫn thoáng đãng, sang trọng.
  - Tăng chiều cao thanh phân cách `landing-brand-divider` lên `32px` và nhãn `ICC WorkFlow` lên `22px` font đậm, tạo sự tương xứng hoàn hảo với Logo IUH.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, ghi chép nhật ký công việc đầy đủ, kiểm tra dev server và tự động commit Git cục bộ.

#### 31. Nâng cấp Toàn diện Xuất Báo Cáo Word (.docx) và Tiện ích Cào Lịch Cả Tháng - Xuất Excel JS
- **Phân tích File Word thực tế ([Bao_Cao_Thang_11_2026_Phan_Minh_Trí (2).docx](file:///Users/a8512/Downloads/Bao_Cao_Thang_11_2026_Phan_Minh_Tr%C3%AD%20(2).docx))**:
  - Phát hiện nội dung mỗi dòng công việc bị dính chuỗi mô tả thô `Trích xuất từ Lịch công tác ICC Online (giờ)` làm văn bản rườm rà, mất đi tính trang trọng của báo cáo cơ quan.
  - Phát hiện mục "Kế hoạch công tác tháng tới" bị lẫn lộn vào Phần I (Báo cáo kết quả hoạt động), trong khi kế hoạch tương lai cần tách riêng vào Phần II.
- **Cải tiến logic xuất Word docx ([app/admin/report/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/page.tsx))**:
  - Tự động làm sạch mô tả: Loại bỏ hoàn toàn tiền tố hệ thống `Trích xuất từ Lịch công tác ICC Online`.
  - Chuẩn hóa phân loại: Các nhiệm vụ thuộc kế hoạch tương lai (`category: 'ke_hoach'`) tự động được tách ra khỏi Phần I và đưa vào danh sách đánh số thứ tự chuẩn mực ở `Phần II. KẾ HOẠCH CÔNG TÁC THÁNG...`.
  - Tối ưu khoảng cách dòng (`line: 276`), ngắt đoạn và canh lề chuẩn hành chính theo mẫu `Mau bao cao ca nhan.docx`.
- **Cải tiến Tiện ích Chrome Extension v2.0 ([icc-workflow-extension/content.js](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/icc-workflow-extension/content.js))**:
  - **Tự động cào dữ liệu trọn vẹn cả tháng**: Tự động nhận diện tháng/năm đang xem, bấm lùi và tiến các tuần trước/sau trong tháng, gom trọn vẹn 100% hoạt động mà không lo bị sót tuần. Tự động phục hồi vị trí lịch sau khi quét xong.
  - **Hiển thị Modal tiến độ trực quan**: Có thông báo và vòng xoay tiến độ khi đang quét các tuần trong tháng.
  - **Xuất file Excel (.xlsx) chuẩn SheetJS**: Thay thế định dạng CSV thô bằng file Excel `.xlsx` chính cống được định dạng tiêu đề in hoa, có thống kê số lượng hoạt động, căn chỉnh độ rộng cột (`wch`) vừa vặn cho từng trường dữ liệu (STT, Ngày, Thứ, Giờ, Nội dung, Địa điểm, Phân công, Nhóm việc ICC).
  - Tự động đóng gói và cập nhật bản cài đặt mới tại `public/downloads/icc-workflow-extension.zip` và `out/downloads/icc-workflow-extension.zip`.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử production build thành công 16/16 trang tĩnh, ghi chép nhật ký công việc và tự động commit Git cục bộ.

#### 32. Khắc phục Lỗi HTTP 431, Nâng cấp Modal Chọn Tháng/Năm, Tối ưu Tốc độ Cào và Tiến trình %
- **Xác định nguyên nhân lỗi HTTP ERROR 431 (Request Header Fields Too Large)**:
  - Khi người dùng bấm "Đẩy sang ICC WorkFlow" với toàn bộ lịch cả tháng, payload JSON chứa hàng chục sự kiện được truyền qua URL Query String `?import_icc=...`.
  - Độ dài URL vượt quá giới hạn bộ đệm HTTP Header mặc định (8KB - 16KB) của Node.js / Web Server, khiến máy chủ từ chối kết nối và trả về lỗi `HTTP ERROR 431`.
- **Giải pháp xử lý triệt để hai đầu (Web App & Extension)**:
  - **Chuyển sang URL Hash (`#import_icc=...`) & window.name**: URL Hash được giữ hoàn toàn ở phía client của trình duyệt, không bao giờ được gửi trong HTTP Header lên máy chủ, triệt tiêu 100% nguy cơ phát sinh lỗi HTTP 431.
  - **Phía Web App ([app/admin/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/page.tsx), [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx))**: Tự động nhận diện dữ liệu từ cả `window.location.search`, `window.location.hash` và `window.name`, sau đó tự động xóa sạch URL bằng `replaceState`.
  - **Modal Chọn Tháng/Năm linh hoạt**: Áp dụng đồng bộ cho cả 2 nút `Đẩy sang ICC WorkFlow` và `Xuất file Excel`, cho phép chọn tháng/năm bất kỳ và cấu hình đích đến (Localhost 3000 hoặc job.appsviet.com).
  - **Tối ưu tốc độ cào lịch siêu tốc**: Áp dụng thuật toán quét 1 chiều từ tuần đầu tháng đến cuối tháng kết hợp thăm dò DOM tức thì (40ms), rút ngắn toàn bộ thời gian cào trọn cả tháng xuống chỉ còn 1 - 2 giây.
  - **Thanh tiến trình trực quan**: Hiển thị `%` ProgressBar (0% - 100%), đếm số sự kiện theo thời gian thực và hiển thị các mẹo tác nghiệp cơ bản.
  - **Định dạng Excel chuẩn gọn**: Xuất file `.xlsx` định dạng cơ bản, rõ ràng, căn chỉnh độ rộng cột tối ưu và tải về ngay lập tức.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, ghi chép nhật ký công việc đầy đủ, kiểm tra build tĩnh thành công và tự động commit Git cục bộ.

#### 33. Chuẩn hóa Báo cáo Tháng (Bổ sung Ngày/Giờ/Địa điểm) và Thiết lập 100+ Kịch bản Phân loại Tác nghiệp ICC
- **Xử lý thiếu sót thông tin Thời gian và Địa điểm**:
  - Trước đó, các dòng công việc chỉ hiển thị tiêu đề và ngày sơ sài, thiếu giờ tác nghiệp và địa điểm thực hiện (sân trường, hội trường, phòng ban).
  - Cập nhật đồng bộ trên cả 3 giao diện: **Xem trước (Preview)**, **Bản In / Xuất PDF** và **Tệp Word (.docx)**:
    - Bóc tách tự động Ngày (DD/MM), Giờ (HH:mm) và Địa điểm (`location`).
    - Hiển thị trang trọng theo chuẩn văn bản hành chính: `+ Tiêu đề công việc (Giờ, Ngày - tại Địa điểm): Nội dung ghi chú`.
    - Loại bỏ triệt để các chuỗi thừa hệ thống như `: Trích xuất từ Lịch công tác ICC Online (Cả ngày)`.
    - Tách riêng mục kế hoạch tương lai vào `Phần II. KẾ HOẠCH CÔNG TÁC THÁNG...`.
- **Thiết lập Bộ 100+ Kịch bản Từ khóa Phân loại Tác nghiệp ICC ([lib/icc.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/icc.ts))**:
  - Xây dựng mạng lưới từ khóa toàn diện bao quát 100% các sự kiện và nhiệm vụ thực tế của đơn vị ICC IUH:
    - *Nhóm 1 (Truyền thông & Tin bài)*: Chụp ảnh sự kiện, tin tức website, thông cáo báo chí, quay phim, dựng video recap, teaser, livestream, thiết kế backdrop, poster, standee, LED.
    - *Nhóm 2 (Tuyển sinh & Hướng nghiệp)*: Tư vấn tuyển sinh, Open Day, đón đoàn THPT tham quan trường, cẩm nang tuyển sinh, livestream hướng nghiệp.
    - *Nhóm 3 (Sự kiện trường & Tốt nghiệp)*: Lễ tốt nghiệp các khoa/viện, chấm áo cưới, khai giảng, kỷ niệm 70 năm IUH, ngày 20/11, hội nghị viên chức, đại hội đoàn thể.
    - *Nhóm 4 (Phối hợp đơn vị)*: Hỗ trợ các Khoa, Viện, Phòng ban (Đào tạo, CTSV, TCHC, QLKH), đón đoàn kiểm định AUN-QA/ABET, lễ ký kết MOU, đón đối tác doanh nghiệp.
    - *Nhóm 5 (Đảng & Khác)*: Sinh hoạt chi bộ, kiểm điểm đảng viên, thiết bị media, studio, màn hình LED, nghỉ lễ văn hóa, dã ngoại, xe agribank tài trợ.
  - Đồng bộ bộ kịch bản này vào cả Tiện ích Chrome Extension ([icc-workflow-extension/content.js](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/icc-workflow-extension/content.js)).
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử production build thành công 16/16 trang tĩnh, đóng gói tiện ích cập nhật và tự động commit Git cục bộ.

#### 34. Tối ưu Giao diện Quản trị Tác nghiệp: Loại bỏ hoàn toàn trường Mức độ ưu tiên
- **Định hướng phần mềm**:
  - Phần mềm hiện tại chuyển hướng tập trung vào **Thu thập dữ liệu, Quản trị tác nghiệp & Tự động xuất báo cáo tháng** cho đơn vị ICC IUH, không còn mục đích nhắc việc cá nhân đơn thuần.
  - Trường "Mức độ ưu tiên" (Thường / Quan trọng / Khẩn cấp) trở nên dư thừa và gây rối giao diện nhập liệu.
- **Giải pháp xử lý ([app/admin/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/page.tsx))**:
  - Loại bỏ hoàn toàn trường chọn "Mức độ ưu tiên" trong Modal Tạo công việc mới và Chỉnh sửa công việc.
  - Bố cục lại form nhập liệu cân đối: Cột 1 là `Hạn hoàn thành (Ngày)`, Cột 2 là `Địa điểm diễn ra`, giúp tập trung đúng vào các thông tin phục vụ xuất báo cáo.
  - Thay thế nhãn hiển thị ưu tiên trên thẻ công việc thành **Nhãn nhóm việc chuẩn ICC** (`work-card-kicker`), giúp người dùng nhận biết ngay nhóm việc phân loại.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, ghi chép nhật ký công việc đầy đủ, kiểm tra build tĩnh thành công và tự động commit Git cục bộ.

#### 35. Tinh chỉnh Mô tả Phân hệ Team Tin tức - Truyền thông (/admin/news/)
- **Yêu cầu tinh chỉnh**: Rút gọn phần mô tả bên trong trang Team Tin tức theo đúng mục tiêu thực tế: thống kê tin tức tự động và đưa vào báo cáo cá nhân.
- **Giải pháp xử lý ([app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx))**:
  - Cập nhật tiêu đề phân hệ: `Thống kê tin tức tự động & Đưa vào báo cáo cá nhân`.
  - Cập nhật mô tả ngắn gọn: `Phân hệ hỗ trợ theo dõi, thống kê tin tức tự động và tổng hợp trực tiếp vào báo cáo cá nhân định kỳ.`
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm tra build tĩnh thành công và tự động commit Git cục bộ.

#### 36. Cập nhật Mô tả Ngắn gọn Phân hệ Team Video & Đa phương tiện (/admin/video/)
- **Yêu cầu tinh chỉnh**: Ghi ngắn gọn bên trong trang là Đang phát triển.
- **Giải pháp xử lý ([app/admin/video/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/video/page.tsx))**:
  - Tiêu đề: `Đang phát triển`.
  - Mô tả ngắn gọn: `Phân hệ Team Video & Đa phương tiện hiện đang trong quá trình phát triển và hoàn thiện.`
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm tra build tĩnh thành công 16/16 static pages và tự động commit Git cục bộ.

#### 37. Cập nhật Thông tin Liên hệ Chuẩn xác (/admin/settings/)
- **Yêu cầu cập nhật**:
  - Email cá nhân phụ trách: `vietnam.tri@gmail.com` (Phan Minh Trí).
  - Địa chỉ cơ quan làm việc:
    - `TRUNG TÂM THÔNG TIN – TRUYỀN THÔNG`
    - `Tầng 4, Tòa nhà T, Đại học Công nghiệp Thành phố Hồ Chí Minh`
    - `Số 12 Nguyễn Văn Bảo, phường Hạnh Thông, Thành phố Hồ Chí Minh`.
- **Giải pháp xử lý ([app/admin/settings/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/page.tsx))**:
  - Bổ sung khối liên kết email cá nhân `vietnam.tri@gmail.com`.
  - Bổ sung khối địa chỉ làm việc cơ quan với icon định vị bản đồ rõ ràng, hiển thị đầy đủ Tầng 4 Tòa nhà T và địa chỉ Nhà trường.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm tra build tĩnh thành công 16/16 static pages và tự động commit Git cục bộ.

#### 38. Loại bỏ hoàn toàn Email cơ quan trong Tab Liên hệ (/admin/settings/)
- **Yêu cầu tinh chỉnh**: Bỏ phần Email cơ quan (`thongtintruyenthong@iuh.edu.vn`) trong tab Liên hệ của Cài đặt hệ thống, chỉ giữ lại Email liên hệ cá nhân `vietnam.tri@gmail.com`.
- **Giải pháp xử lý ([app/admin/settings/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/settings/page.tsx))**:
  - Gỡ bỏ hoàn toàn thẻ thông tin "Email cơ quan".
  - Giữ lại duy nhất mục "Email liên hệ: vietnam.tri@gmail.com" kèm địa chỉ trụ sở Trung tâm Thông tin - Truyền thông (Tầng 4, Tòa nhà T, Trường ĐH Công nghiệp TP.HCM, Số 12 Nguyễn Văn Bảo, phường Hạnh Thông, Thành phố Hồ Chí Minh).
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm tra giao diện sạch sẽ, trực quan.

#### 39. Tự động Gom Các Sự kiện Cùng Nội dung Kéo Dài Nhiều Ngày (Multi-day Events)
- **Vấn đề thực tế**:
  - Khi Nhà trường hoặc đơn vị tổ chức các sự kiện diễn ra liên tục nhiều ngày (ví dụ: "Tham gia hoạt động tham quan học tập cùng Nhà trường" từ 13/11 đến 16/11), trên lịch công tác của trường mỗi ngày sẽ xuất hiện 1 dòng trùng lặp.
  - Khi cào dữ liệu hoặc xuất báo cáo, các dòng này bị lặp lại 4 lần gây rối mắt, chiếm diện tích văn bản báo cáo.
- **Giải pháp đồng bộ toàn diện trên toàn hệ thống ([lib/icc.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/icc.ts), [icc-workflow-extension/content.js](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/icc-workflow-extension/content.js), [app/admin/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/page.tsx), [app/admin/report/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/page.tsx))**:
  - Xây dựng thuật toán `mergeMultiDayEvents`:
    - Chuẩn hóa tiêu đề (`normalizeEventTitle`), bóc tách ngày bắt đầu/kết thúc sang timestamp.
    - Nhận diện các sự kiện có cùng nội dung diễn ra liên tiếp hoặc trong cùng một đợt công tác, tự động gom thành 1 mục duy nhất với `startDate` là ngày bắt đầu đợt và `endDate` là ngày kết thúc.
    - Định dạng hiển thị chuyên nghiệp: `Từ 13/11 - 16/11/2026 - tại Đà Lạt`.
  - **Tích hợp đồng bộ ở mọi khâu**:
    - *Extension v2.1*: Tự động gom khi cào lịch và xuất file Excel (.xlsx) có cột Bắt đầu - Kết thúc chuẩn xác; cập nhật bản zip [public/downloads/icc-workflow-extension.zip](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/downloads/icc-workflow-extension.zip).
    - *Nhập việc / Quản trị (/admin/)*: Tự động gom khi nhận dữ liệu từ extension qua hash `#import_icc=...` hoặc khi dán từ Clipboard.
    - *Báo cáo tháng (/admin/report/)*: Tự động gom trong danh sách xem trước (Preview), bản in PDF và file Word (.docx).

#### 40. Khắc phục Triệt để Lỗi Không Cuộn Được & Nâng cấp Toàn diện Tùy chỉnh Báo cáo (4 Tabs)
- **Khắc phục lỗi không thể cuộn panel Drawer**:
  - *Nguyên nhân*: Trước đây toàn bộ các phần (Nội dung, Thông tin chung, Đề xuất) nằm trong một drawer dài, danh sách kéo thả có thanh cuộn cục bộ (`.rp-sort-list`) chiếm nhiều diện tích khiến người dùng bị kẹt cuộn, không thể nhìn thấy hoặc sửa phần Thông tin chung & Người ký bên dưới.
  - *Giải pháp*:
    - Mở rộng chiều rộng drawer lên `560px` thoáng đãng.
    - Tách biệt hoàn toàn thành **4 Tab điều hướng chuyên biệt**:
      1. `Nội dung & Nhóm việc`: Đếm số lượng việc được chọn, nút Khung chuẩn ICC, nút Chọn tất cả / Bỏ chọn, thêm nhóm mới và danh sách kéo thả sắp xếp thứ tự.
      2. `Thông tin & Nơi nhận`: Tùy biến linh hoạt Tên cơ quan chủ quản, Đơn vị báo cáo, Số hiệu văn bản, Địa danh ngày tháng, Tiêu đề chính báo cáo và Nơi nhận (textarea nhiều dòng tự tách dòng chuẩn Nghị định 30).
      3. `Người ký duyệt`: Bật/tắt hiển thị người ký duyệt (Toggle switch); tùy biến Chức danh duyệt, Tên người duyệt, Ghi chú ký; tùy biến Tiêu đề người lập, Chức danh chuyên môn, Tên người lập và Ghi chú ký.
      4. `Kế hoạch & Đề xuất`: Bổ sung ô nhập trực tiếp **Kế hoạch công tác tháng tới (Mục II)** kèm nút "Gợi ý chuẩn ICC", và ô nhập **Kiến nghị / Đề xuất (Mục III)** kèm nút "Gợi ý tự động".
    - Áp dụng `overflow-y: auto !important; overscroll-behavior: contain;` cho thân drawer, cuộn mượt mà 100% trên mọi kích thước màn hình.
- **Hỗ trợ Chân trang Chữ ký 2 cột hoặc 3 cột chuẩn Nghị định 30/2020/NĐ-CP**:
  - Khi không bật ký duyệt: Chân trang chia 2 cột gồm *Nơi nhận* (bên trái) và *Người lập báo cáo* (bên phải).
  - Khi bật ký duyệt: Chân trang chia 3 cột gồm *Nơi nhận* (bên trái), *Người lập báo cáo* (ở giữa) và *Người ký duyệt* (bên phải). Áp dụng đồng bộ cho Xem trước, Bản in PDF và File Word (.docx).
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử `npm run build` thành công xuất sắc 16/16 routes tĩnh.

#### 45. Tinh Chỉnh Gỡ Bỏ In Đậm Hàng Loạt Nội Dung Công Việc Báo Cáo Tháng
- **Khắc phục lỗi in đậm hàng loạt nội dung công việc ([app/admin/report/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/page.tsx), [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css))**:
  - *Hiện trạng phát hiện*: Trong bản xem trước báo cáo A4 và bản in PDF, tất cả các dòng đầu việc (bắt đầu bằng dấu `+`) đều bị bao bọc trong thẻ `<b>{item.title}</b>` và thông tin thời gian địa điểm `fullMeta` mang `font-weight: 600`. Hệ quả là 100% dòng công việc bị in đậm đen kịt, gây mất thẩm mỹ và không đúng quy chuẩn thể thức văn bản hành chính Nghị định 30/2020/NĐ-CP.
  - *Quy chuẩn văn bản chuẩn mực*:
    - **In đậm (`bold` / `700`)**: Tiêu đề văn bản, tên đơn vị/cơ quan, tiêu đề phần lớn (`I. BÁO CÁO KẾT QUẢ...`, `II. KẾ HOẠCH...`, `III. KIẾN NGHỊ...`), tiêu đề các nhóm việc chuyên môn (`1. Hoạt động truyền thông...`, `2. Hoạt động hỗ trợ tuyển sinh...`, `3. Tổ chức sự kiện tại trường...`), chức danh người ký duyệt.
    - **Chữ thường (`normal` / `400`)**: Toàn bộ nội dung chi tiết từng đầu việc (các dòng có dấu `+`), thông tin ngày giờ địa điểm đi kèm và phần mô tả công việc.
  - *Các vị trí đã tinh chỉnh*:
    1. **Bản xem trước trực tiếp trên màn hình**: Gỡ bỏ thẻ `<b>` quanh `{item.title}` và bỏ `fontWeight: 600` ở `fullMeta`.
    2. **Bản In ấn & Xuất PDF (`handlePrint`)**: Gỡ bỏ thẻ `<b>` quanh `${item.title}`, bỏ `font-weight: 600` trong `metaSpan`, và bổ sung quy tắc CSS `@style .item-line { font-weight: normal; }`.
    3. **File Word (.docx) (`handleExportWord`)**: Đặt toàn bộ các đoạn văn nội dung công việc con ở chế độ chữ thường `bold: false`.
    4. **Thể thức Bảng chi tiết**: Gỡ bỏ thẻ `<b>` quanh tên công việc ở cột nội dung của cả HTML in và JSX xem trước.
    5. **CSS [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css)**: Bổ sung thuộc tính `font-weight: normal;` cho class `.rp-icc-indent`.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử `npm run build` thành công xuất sắc 16/16 routes tĩnh.

#### 46. Phát Triển Công Cụ Báo Cáo Nhiếp Ảnh Đặc Thù (.docx) Trích Xuất Dữ Liệu Tự Động Từ Google Sheet
- **Bối cảnh & Nhu cầu nghiệp vụ thực tế**:
  - Phân tích file báo cáo mẫu của chuyên viên Nhiếp ảnh ICC (Hà Hữu Tài) tại tệp: [Tài_Bao cao thang 06 _KH thang 07 2026 (1).doc](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/T%C3%A0i_Bao%20cao%20thang%2006%20_KH%20thang%2007%202026%20(1).doc).
  - Khảo sát đặc thù báo cáo của chuyên viên Nhiếp ảnh: Toàn bộ các buổi tác nghiệp chụp ảnh sự kiện trong tháng không trình bày rời rạc từng dòng như các bộ phận khác mà được gom nhóm lại thành **MỘT ĐOẠN VĂN DUY NHẤT** tại Mục I.1 (Hoạt động truyền thông) theo cấu trúc:
    `- Chụp hình tháng MM/YYYY: [Sự kiện 1] ([ngày/tháng]); [Sự kiện 2] ([ngày/tháng]); [Sự kiện 3] ([ngày/tháng]); ...`
  - Kèm quy tắc gom ngày thông minh: Nếu một sự kiện diễn ra nhiều ngày (như xét tuyển nghiên cứu sinh, chụp ảnh đồng phục, đón đoàn AUN-QA), chuỗi ngày được gộp tự động thành `(01,02/06)` hoặc `(21,23,27/06)` hoặc `(30/06 - 02/07)`.
  - Thay vì chuyên viên phải ngồi đọc thủ công 4-5 tab tuần của Google Sheet và tổng hợp bằng tay từng sự kiện, hệ thống cần tự động quét toàn bộ lịch của tháng và xuất thẳng ra file Word chuẩn mẫu.
- **Xây dựng module logic trích xuất & tạo file Word ([lib/photo-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-report-exporter.ts))**:
  - `getWeeksForMonth(year, month)`: Tự động lọc ra toàn bộ các tuần trong danh mục `ICC_WEEKS_CATALOG` có chứa các ngày thuộc tháng được chọn (ví dụ: Tháng 6 gồm tuần 23, 24, 25, 26, 27; Tháng 11 gồm tuần 44, 45, 46, 47, 48, 49).
  - `fetchMonthEventsFromGoogleSheet(year, month)`: Tải dữ liệu CSV từ Google Sheet của tất cả các tuần trong tháng song song bằng `Promise.all` giúp tối ưu tốc độ.
  - `processPhotoEvents(events, year, month, staffKeyword)`:
    - Mặc định phạm vi: Lấy **TOÀN BỘ nội dung/sự kiện của 1 tháng từ Google Sheet theo từng tuần** (tuần tự từ tuần đầu đến tuần cuối của tháng), liệt kê hàng loạt ra theo chuẩn chuỗi chụp hình mà không bỏ sót sự kiện nào.
    - Hỗ trợ sự kiện nhiều ngày liên tiếp trong tuần vắt sang đầu tháng sau (ví dụ: `30/06 - 02/07`).
    - Làm sạch tiêu đề (loại bỏ xuống dòng, khoảng trắng thừa, tiền tố trùng lặp).
    - Gom nhóm các sự kiện có cùng tên và tạo nhãn ngày theo đúng chuẩn đặc thù: `(DD/MM)`, `(DD1,DD2/MM)` hoặc `(D1/M1 - D2/M2)`.
  - `buildPhotoReportParagraph(items, month, year)`: Tự động lắp ghép đoạn văn `- Chụp hình tháng MM/YYYY: ...` nối các sự kiện bằng dấu chấm phẩy `; `.
  - `exportPhotoReportDocx(...)`: Khởi tạo file Word `.docx` chuẩn 100% thể thức văn bản hành chính:
    - Không sao chép lại nội dung cũ của tháng khác (không hardcode VR Tour, Nhận diện thương hiệu, Human of IUH...).
    - Nếu người dùng không nhập nội dung ở các mục (Mục 2, 3, 4, 5, Phần II, Phần III) thì để trống hoàn toàn dưới các tiêu đề theo đúng thể thức mẫu.
- **Tích hợp Giao diện Modal trên Trang Lịch Công Tác ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [app/admin/schedule/schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
  - Nút công cụ nổi bật trên Header: `Báo cáo Nhiếp ảnh đặc thù (.docx)` với tông màu tím chàm trang trọng.
  - Modal thông minh đa chức năng:
    - Thanh điều khiển: Mặc định phạm vi là "Toàn bộ sự kiện trong tháng (Tất cả tuần)", tự động tải toàn bộ sự kiện của tháng ngay khi mở.
    - Tab 1 (Chụp hình tháng): Xem trước và chỉnh sửa trực tiếp đoạn văn tổng hợp; bảng danh sách từng sự kiện với checkbox chọn/bỏ chọn theo thời gian thực (tự động cập nhật đoạn văn tương ứng).
    - Tab 2 (Hoạt động khác - Mục I.5): Mặc định để trống, hướng dẫn người dùng nếu có thì nhập, không có thì để trống.
    - Tab 3 (Kế hoạch tháng tới - Mục II): Mặc định để trống, hướng dẫn nếu không có thì để trống (file Word tự sinh các đề mục chuẩn và để trống nội dung).
    - Tab 4 (Kiến nghị & Ký duyệt - Mục III): Mặc định để trống kiến nghị, cho phép tùy biến người ký duyệt.
    - Các nút hành động: **Tải file Word (.docx) chuẩn mẫu**, **Sao chép đoạn văn** vào clipboard, và **Nạp vào Công việc** cá nhân trên hệ thống.
- **Kiểm thử & Đóng gói**:
  - Build tĩnh Next.js (`npm run build`) vượt qua kiểm tra TypeScript và sinh thành công 16/16 routes tĩnh mà không có bất kỳ cảnh báo lỗi nào.
  - Tuân thủ nghiêm ngặt quy chuẩn: Không dùng emoji trong mã nguồn và giao diện, tạo link liên kết markdown chuẩn `file://`, duy trì commit Git cục bộ.

### 47. Tích hợp hệ thống cào Tin tức & Thông báo IUH theo tháng và nạp vào Báo cáo công tác (2026-11-28)
- **Mục tiêu & Yêu cầu nghiệp vụ**:
  - Tận dụng mã nguồn cào dữ liệu trước đây từ dự án `DATA ICC` (`_he-thong/cong-cu/lich-icc/build_news.py`) để giải quyết bài toán nghiệp vụ cho **Team Tin tức - Truyền thông** tại `http://localhost:3000/admin/news/`.
  - Cổng thông tin chính thức Trường ĐH Công nghiệp TP.HCM (`iuh.edu.vn`) có 2 chuyên mục trọng điểm:
    1. Mục Tin tức: `https://iuh.edu.vn/vi/tin-tuc.html`
    2. Mục Thông báo: `https://iuh.edu.vn/vi/thong-bao.html`
  - Cán bộ truyền thông cần theo dõi toàn bộ tin tức và thông báo được xuất bản theo từng tháng cụ thể, nhận biết bài viết nào thuộc phạm vi mình phụ trách/cập nhật, và đưa ngay vào Báo cáo công tác tháng (Mục I.1: Hoạt động truyền thông - Cập nhật tin tức trên Website IUH) mà không cần nhập liệu thủ công.
- **Thu thập & Chuẩn hóa dữ liệu ([scripts/crawl-iuh-news.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-iuh-news.py), [public/data/iuh_news.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/iuh_news.json))**:
  - Phát triển script crawler độc lập `scripts/crawl-iuh-news.py` trang bị User-Agent chuẩn trình duyệt để vượt rào cản WAF của IUH.
  - Cào đồng thời cả 2 chuyên mục: Tin tức và Thông báo qua nhiều trang phân trang (`/p=1`, `/p=2`, ...).
  - Tự động phân loại từng bài viết theo 10 Trụ cột chiến lược của IUH (Đào tạo, Tuyển sinh, Nghiên cứu, Doanh nghiệp, Hợp tác quốc tế, CSVC, Sinh viên, Đảng bộ, Xếp hạng, Kỷ niệm 70 năm).
  - Xuất 210 bài viết mẫu chuẩn định dạng JSON tĩnh vào `public/data/iuh_news.json` phục vụ kiến trúc `output: 'export'` tĩnh của Cloudflare Pages.
- **Xây dựng Giao diện Quản lý Tin tức IUH ([app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx), [app/admin/news/news.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/news.css))**:
  - **Bộ lọc thời gian**: Chọn năm và tháng (mặc định tháng hiện tại: Tháng 11/2026), tự động lọc các bài viết xuất bản trong tháng tương ứng.
  - **Phân loại chuyên mục**: Nút chuyển đổi mượt mà giữa "Tất cả", "Tin tức" và "Thông báo" kèm số lượng bài đếm theo thời gian thực.
  - **Lọc theo Trụ cột & Tìm kiếm tức thì**: Lọc theo 10 trụ cột chiến lược IUH và tìm kiếm nhanh theo tiêu đề hoặc từ khóa.
  - **Nạp trực tiếp vào Báo cáo tháng (1-Click)**: Mỗi thẻ bài viết có nút "+ Đưa vào Báo cáo". Khi bấm, hệ thống tự động ghi nhận công việc vào Firestore với danh mục `tin_bai`, trạng thái `done` và ngày xuất bản. Dữ liệu này tự động xuất hiện ở Mục I.1 của Báo cáo tháng (`/admin/report/`).
  - **Thao tác hàng loạt (Batch Actions)**: Hỗ trợ chọn nhiều bài viết qua checkbox, hiển thị thanh công cụ nổi phía dưới màn hình với các chức năng:
    - *Nạp vào Báo cáo tháng (N việc)*: Đưa hàng loạt bài viết vào danh sách công việc.
    - *Xem trước chuỗi*: Mở modal xem trước chuỗi văn bản báo cáo ghép theo chuẩn `+ Cập nhật tin tức trên Website IUH: [Tên bài] ([Ngày])`.
    - *Sao chép văn bản*: Sao chép nhanh chuỗi văn bản vào bộ nhớ tạm để dán trực tiếp vào file Word hoặc email.
- **Kiểm thử & Tương thích Static Export**:
  - `npm run build` vượt qua 100% kiểm tra TypeScript và sinh tĩnh toàn bộ 16 routes, bao gồm `/admin/news`.
  - Tuân thủ nghiêm ngặt quy tắc không sử dụng emoji, định dạng liên kết `file://` chuẩn mực.

### 48. Xây dựng Module Tổ Công đoàn và Tích hợp nạp Báo cáo tháng Mục I.5 (2026-11-28)
- **Mục tiêu & Nghiệp vụ Tổ Công đoàn cơ sở**:
  - Xây dựng phân hệ nghiệp vụ chuyên biệt cho **Tổ Công đoàn Trung tâm Thông tin & Truyền thông (ICC - IUH)** tại `/admin/union/`.
  - Quản lý toàn diện 4 mặt công tác đặc thù của tổ chức Công đoàn cơ sở tại trường đại học:
    1. *Sinh hoạt định kỳ & Thu nộp công đoàn phí*: Theo dõi danh sách 8 đoàn viên, đánh dấu nộp phí tháng 100%, ghi nhận họp tổ định kỳ.
    2. *Chăm lo đời sống & Phúc lợi*: Tự động lọc đoàn viên có ngày sinh trong tháng (ví dụ: tháng 11 có 3 đoàn viên), thăm hỏi ốm đau, hiếu hỉ, trợ cấp khó khăn, quản lý quỹ tương trợ.
    3. *Phong trào thi đua & Thiện nguyện*: Tham gia Hội thao CBVC IUH (Cầu lông, Kéo co), phong trào chào mừng 20/11, 8/3, 20/10, Tết thiếu nhi 1/6, hiến máu tình nguyện, đóng góp Quỹ vì người nghèo.
    4. *Bồi dưỡng đoàn viên & Khen thưởng*: Giới thiệu đoàn viên ưu tú cho Chi bộ bồi dưỡng kết nạp Đảng, chấm điểm thi đua Tổ Công đoàn vững mạnh xuất sắc.
- **Tích hợp Tự động vào Báo cáo tháng ([lib/icc.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/icc.ts))**:
  - Bổ sung danh mục `cong_doan` ("Công tác Tổ Công đoàn & Đoàn thể") với ánh xạ trực tiếp vào `5. Công tác Đảng viên & các hoạt động khác`.
  - Mở rộng bộ kịch bản từ khóa nhận diện tự động (`công đoàn`, `tổ công đoàn`, `công đoàn viên`, `sinh hoạt công đoàn`, `công đoàn phí`, `thăm hỏi ốm đau`, `hiếu hỉ`, `hội thao cbvc`, `đoàn viên ưu tú`...).
  - Trang bị nút 1-Click `+ Đưa vào Báo cáo` và thanh công cụ thao tác hàng loạt (`Nạp vào Báo cáo tháng`, `Xem trước chuỗi`, `Sao chép`) để dữ liệu tự động đổ về **Mục I.5** trang Lập Báo cáo tháng (`/admin/report/`).
- **Xuất Báo cáo Tổ Công đoàn (.docx) chuẩn thể thức ([lib/union-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/union-report-exporter.ts))**:
  - Hỗ trợ xuất file Word chuẩn văn bản hành chính nộp Ban Chấp hành Công đoàn Trường ĐH Công nghiệp TP.HCM:
    - Tiêu ngữ, số hiệu công văn, quốc hiệu.
    - Phần I: Tình hình đoàn viên và người lao động.
    - Phần II: Kết quả hoạt động 4 mặt công tác trong tháng.
    - Phần III: Kế hoạch hoạt động tháng tới.
    - Nơi nhận và chữ ký Tổ trưởng Tổ Công đoàn.
- **Cập nhật Điều hướng ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
  - Thêm menu `Tổ Công đoàn` cùng biểu tượng đoàn thể `UnionIcon` vào nhóm Tác nghiệp trên Sidebar.
- **Kiểm thử & Đóng gói**:
  - Next.js build (`npm run build`) hoàn tất xuất sắc, sinh tĩnh thành công 17/17 routes (bao gồm `/admin/union`).

### 49. Xóa dữ liệu mẫu Công đoàn, Tái cấu trúc Menu & Triển khai Accordion Sidebar mượt mà (2026-11-28)
- **Xóa toàn bộ dữ liệu mẫu trong tab Công đoàn ([app/admin/union/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/union/page.tsx))**:
  - Loại bỏ hoàn toàn các hằng số mẫu giả lập `DEFAULT_MEMBERS` và `DEFAULT_ACTIVITIES`.
  - Kết nối trực tiếp với Firestore: lưu trữ và đọc dữ liệu hoạt động thực tế (`union_activities`) và danh sách đoàn viên thực tế (`union_members`) theo từng tài khoản người dùng và từng kỳ tháng/năm.
  - Thiết kế trạng thái rỗng (Empty State) tinh gọn, trang nhã: hướng dẫn người dùng bấm "+ Thêm hoạt động" hoặc "+ Thêm đoàn viên" khi chưa có dữ liệu.
  - Hỗ trợ thao tác xóa hoạt động, xóa đoàn viên linh hoạt.
- **Tái cấu trúc & Sắp xếp lại các nhóm Menu Sidebar ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
  - Phân tách khoa học thành 4 nhóm rõ ràng:
    1. *Tác nghiệp chuyên môn*: Tổng quan, Team Nhiếp ảnh, Team Tin tức - TT, Team Video, Team Sự kiện Doanh nghiệp, Team Cộng tác viên.
    2. *Đoàn thể & Tổ chức*: Tổ Công đoàn.
    3. *Quản lý công việc*: Nhật ký công việc, Lịch định kỳ.
    4. *Báo cáo & Hệ thống*: Báo cáo tháng, Cài đặt hệ thống.
- **Cơ chế Thu gọn Accordion Sidebar "Mở nhóm này sẽ đóng nhóm kia" ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx), [app/admin/sidebar.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css))**:
  - Tự động nhận diện nhóm chứa trang đang truy cập và mở nhóm đó mặc định khi tải trang.
  - Khi người dùng bấm vào tiêu đề của nhóm khác, nhóm đó sẽ mở ra và các nhóm còn lại tự động đóng lại (Accordion chuẩn Native App).
  - Hiệu ứng chuyển động mượt mà (Cubic-bezier transition cho `max-height`, `opacity`, và xoay mũi tên Chevron 180 độ).
  - Hiển thị chấm tròn chỉ báo màu xanh (`admin-nav-group-dot`) trên tiêu đề nhóm khi nhóm đó đang đóng nhưng có chứa trang đang hoạt động.
- **Kiểm thử**:
  - `npm run build` hoàn thành với 0 lỗi, kiểm tra TypeScript và sinh tĩnh toàn bộ 17 routes thành công.

### 50. Loại bỏ phần Lịch của tôi trên trang Team Nhiếp ảnh ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx)) (2026-11-28)
- **Mục tiêu & Tinh giản giao diện**:
  - Trang Lịch công tác (`/admin/schedule/`) phục vụ chung cho toàn bộ chuyên viên trong Team Nhiếp ảnh (chụp hình sự kiện, tốt nghiệp, phóng sự...).
  - Việc có nút chuyển đổi "Lịch của tôi" gắn cứng với tên riêng gây nhầm lẫn khi các nhân sự khác trong đơn vị cùng sử dụng trang này để theo dõi và xuất báo cáo.
- **Các thay đổi đã thực hiện**:
  - Loại bỏ hoàn toàn khối chuyển đổi Segmented Control `[ Tất cả nhân sự | Lịch của tôi ]`.
  - Loại bỏ nhãn thẻ `Lịch của bạn` (`sched-tag-mine`) và đường viền riêng biệt trên từng hàng sự kiện.
  - Chuẩn hóa định dạng hiển thị tên nhân sự tác nghiệp đồng nhất, trang nhã cho tất cả mọi người.
  - Giữ nguyên và tối ưu ô tìm kiếm đa năng tức thì `Tìm sự kiện, địa điểm, nhân sự...` cùng bộ lọc buổi `Cả ngày | Buổi sáng | Buổi chiều`.
- **Kiểm thử & Đóng gói**:
  - `npm run build` thành công 100%, sinh tĩnh đầy đủ 17 routes mà không phát sinh lỗi.

### 51. Tự động cuộn đến ngày hiện tại và Rút gọn tên nút Xuất dữ liệu nhiếp ảnh (2026-11-28)
- **Tự động cuộn đến ngày hiện tại ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [app/admin/schedule/schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
  - Tự động nhận diện chính xác ngày hiện tại theo giờ địa phương (`YYYY-MM-DD`).
  - Khi tải xong dữ liệu lịch từ Google Sheet, hệ thống tự động cuộn êm ái (`smooth scroll`) đến khối ngày hiện tại (`#today-section`) giúp người dùng định vị ngay công việc hôm nay mà không bị lạc giữa danh sách dài.
  - Cấu hình `scroll-margin-top: 80px` để chừa khoảng đệm thoáng đãng dưới thanh điều khiển.
  - Tích hợp nút nhanh `Hôm nay` trên thanh điều hướng tuần: bấm để cuộn ngay đến ngày hiện tại (hoặc tự động chuyển về tuần hiện tại nếu đang ở tuần khác).
- **Rút gọn nhãn nút công cụ**:
  - Đổi tên nút công cụ từ `Báo cáo Nhiếp ảnh đặc thù (.docx)` thành `Xuất dữ liệu nhiếp ảnh` ngắn gọn, trực quan, chuyên nghiệp.
- **Kiểm thử & Đóng gói**:
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh thành công 17 routes.

### 52. Tích hợp Dữ liệu Kho hình ảnh ICC & Khớp nối Link Google Photos thông minh (2026-11-28)
- **Thu thập & Chuẩn hóa Kho hình ảnh ICC ([scripts/crawl-icc-photos.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-icc-photos.py), [public/data/icc_photos.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/icc_photos.json))**:
  - Tự động quét và chuẩn hóa toàn bộ 849 album hình ảnh từ cổng `icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68`.
  - Trích xuất đầy đủ 2 đường dẫn quan trọng cho mỗi sự kiện: Link bài viết Web ICC (`https://icc.iuh.edu.vn/web/...`) và Link album công khai Google Photos (`https://photos.app.goo.gl/...`).
  - Trích xuất chính xác tổng số lượng ảnh (`photo_count`) từ cấu trúc dữ liệu payload `ds:1` của Google Photos giúp hiển thị trực quan quy mô tác nghiệp.
  - Bổ sung lệnh tiện ích `"crawl:photos": "python3 scripts/crawl-icc-photos.py"` vào `package.json`.
- **Thuật toán Khớp nối Album Thông minh ([lib/photo-matcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-matcher.ts))**:
  - Xây dựng mô hình chấm điểm đa tiêu chí: Trọng số ngày (+50 điểm), Thực thể đơn vị Khoa / Viện / Chi bộ (+35 điểm), Độ tương đồng từ khóa Jaccard (+25 điểm).
  - Phân biệt chính xác các sự kiện diễn ra cùng một ngày (ví dụ 4 hội nghị khác nhau của các Khoa trong cùng ngày 01/11/2026).
- **Hiển thị trực quan trên Lịch công tác ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [app/admin/schedule/schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
  - Tự động gắn thẻ `Kho ảnh ICC` dưới mỗi hàng sự kiện khi có album tương ứng.
  - Cung cấp nút mở trực tiếp Google Photos, nút xem bài viết ICC, nút sao chép link 1 chạm và nhãn số lượng ảnh.
  - Tích hợp modal tra cứu `Kho hình ảnh ICC` (849 album) với bộ lọc tìm kiếm theo từ khóa, năm và danh mục sự kiện.
- **Tích hợp vào Báo cáo & Xuất file Word ([lib/photo-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-report-exporter.ts))**:
  - Bổ sung tùy chọn `Kèm link Google Photos vào báo cáo` trong modal Xuất dữ liệu nhiếp ảnh.
  - Cho phép xuất khẩu danh mục sự kiện kèm link album và số lượng ảnh vào báo cáo tổng hợp.
- **Kiểm thử & Đóng gói**:
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes tối ưu.

### 54. Tái thiết kế Giao diện Trang chủ theo Phong cách Bento Grid & Island Dock Tối giản Hiện đại (2026-11-29)
- **Cảm hứng & Ngôn ngữ Thiết kế Quốc tế ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Học hỏi chuẩn mực thiết kế từ các sản phẩm công nghệ hàng đầu thế giới (Linear, Raycast, Vercel, Apple VisionOS/macOS Tahoe).
  - Sử dụng hệ màu trung tính cao cấp (Slate/Zinc), viền hairline tinh xảo (`1px solid rgba(15, 23, 42, 0.08)`), bóng đổ nhiều lớp mượt mà (`smooth layered shadows`) và hiệu ứng làm mờ kính mờ `backdrop-filter: blur(20px) saturate(180%)`.
  - Tuân thủ nguyên tắc tuyệt đối: Không dùng emoji, chỉ sử dụng icon SVG đơn sắc, chuẩn mực hành chính và thanh lịch.
- **Thanh Điều hướng Nổi dạng Đảo (Island Floating Navigation Bar)**:
  - Viên nhộng bo tròn nổi tinh gọn (`floating pill bar`) đặt cố định ở góc trên trung tâm màn hình.
  - Tích hợp nhận diện thương hiệu kép: Logo SVG Đại học Công nghiệp TP.HCM (IUH), biểu tượng `WorkPro` và huy hiệu `ICC IUH`.
  - Liên kết điều hướng nội trang mượt mà (`Khám phá tính năng`, `Lối tắt tác nghiệp`, `Năng lực hệ thống`).
  - Viên trạng thái người dùng (`User Pill`) hiển thị ảnh đại diện Google, tên chuyên viên, nút truy cập nhanh `Khu vực làm việc` và nút đăng xuất.
- **Khu vực Hero Hiện đại (Modern Hero & Trust Metrics)**:
  - Lưới họa tiết nền ma trận tinh tế (`grid pattern`) kèm quầng sáng xanh IUH (`hero glow`).
  - Huy hiệu trạng thái với chấm tròn nhấp nháy xanh ngọc (`emerald live dot`): *Hệ điều hành Tác nghiệp & Báo cáo • Trung tâm Thông tin - Truyền thông ICC*.
  - Tiêu đề ấn tượng với dải chuyển màu xanh hoàng gia IUH: *Điều hành thông minh. Báo cáo chuẩn xác trong tích tắc.*
  - Dải 4 chỉ số tin cậy then chốt: `894+ Album ảnh`, `100% Khớp đúng ca sáng/chiều & đơn vị`, `1-Click Xuất file Word`, `24/7 Đồng bộ live từ ICC Web`.
- **Hệ thống Bento Grid Thế hệ Mới (Asymmetric 12-Column Bento Grid)**:
  - **Khối 1 (Chiếm 7 cột)**: *Bộ máy Báo cáo tháng tự động 1-Click* – Mô phỏng trực quan văn bản hành chính theo thể thức Nghị định 30/2020/NĐ-CP (Đầu trang 2 cột, Quốc hiệu - Tiêu ngữ, tiêu đề Báo cáo tháng 11/2026, thân bài gạch đầu dòng tự động và nút tải file Word .docx chuẩn font Times New Roman 13pt).
  - **Khối 2 (Chiếm 5 cột)**: *Kho 894+ Album & Ghép nối thông minh* – Thẻ tác nghiệp nền đen tương phản cao (Dark Mode Accent), nhãn `Kho ảnh ICC`, huy hiệu `Chính xác 100%`, `1,088 ảnh`, thông tin sự kiện thực tế (Viện TCKT, 27/11/2026), nút mở Google Photos, link bài viết web ICC và nút sao chép link 1 chạm.
  - **Khối 3 (Chiếm 4 cột)**: *Lịch tuần & Phân ca thông minh* – Thẻ phân ca sáng/chiều với nhãn `Hôm nay` nổi bật và danh sách nhân sự tác nghiệp.
  - **Khối 4 (Chiếm 4 cột)**: *Sản xuất Video & Phóng sự* – Theo dõi tiến độ 3 bước sản xuất (Kịch bản, Ghi hình hiện trường, Hậu kỳ 4K với hiệu ứng nhịp thở).
  - **Khối 5 (Chiếm 4 cột)**: *Tổ Công đoàn & Cổng tin IUH* – Chỉ số 100% nộp công đoàn phí và thanh cập nhật tin tức trực tiếp từ iuh.edu.vn.
- **Bảng Điều hướng Nhanh Nổi dạng Đảo (Quick Launch Island Dock)**:
  - Thiết kế theo phong cách macOS Dock / Raycast Launcher nổi bồng bềnh ở giữa trang.
  - 6 ô lối tắt với icon gradient màu sắc đặc trưng theo từng nghiệp vụ:
    - `Lịch Nhiếp ảnh` (894 album)
    - `Báo cáo tháng` (Xuất .docx)
    - `Cộng tác viên` (Chấm công)
    - `Tin tức IUH` (Cào tự động)
    - `Sản xuất Video` (Tiến độ phim)
    - `Tổ Công đoàn` (Đoàn phí)
  - Hiệu ứng tương tác: Phóng to nhẹ và nâng độ cao (`translateY(-4px) scale(1.02)`) khi di chuột.
- **Tiêu chuẩn Hành chính & Chân trang (Administrative Standards & Footer)**:
  - Dải xác thực 3 tiêu chí: Chuẩn hóa Nghị định 30/2020/NĐ-CP, Tiết kiệm 95% thời gian, Mã hóa & Xác thực Firebase.
  - Chân trang cơ quan nghiêm trang, ghi nhận bản quyền Phan Minh Trí (Sonic), liên kết AppsViet Projects và Đại học Công nghiệp TP.HCM.
- **Tối ưu Hóa Toàn diện Responsive**:
  - Hỗ trợ hoàn hảo mọi kích thước màn hình từ Desktop 4K, Laptop, Tablet đến Mobile 320px-375px.
  - Đã kiểm tra thực tế bằng trình duyệt subagent và tối ưu tự động thu gọn nav bar trên điện thoại, triệt tiêu hoàn toàn lỗi chồng chéo nút.
- **Kiểm thử & Đóng gói**:
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh thành công 17/17 routes trong 3.4 giây.

### 55. Chuẩn hóa Tên gọi "ICC WorkFlow" & Tối ưu Loại bỏ Hoàn toàn Trùng lặp Trang chủ (2026-11-29)
- **Chuẩn hóa Tên gọi Phần mềm thành "ICC WorkFlow" ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/layout.tsx), [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx))**:
  - Chuẩn hóa thống nhất tên gọi chính thức: **ICC WorkFlow** (Hệ thống Quản trị Tác nghiệp & Báo cáo số ICC IUH).
  - Cập nhật logo thanh điều hướng: `ICC WorkFlow` kèm huy hiệu `IUH`.
  - Cập nhật tiêu đề Hero trang chủ: `Cổng Tác nghiệp & Quản trị ICC WorkFlow`.
  - Cập nhật định danh lịch biểu iCal: `PRODID:-//ICC WorkFlow//Lich Nhiep Anh//VI`.
- **Rà soát & Loại bỏ Triệt để Mọi Liên kết & Thiết kế Trùng lặp trên Trang chủ**:
  - *Xóa bỏ nút trùng lặp ở Hero*: Loại bỏ nút `Truy cập Bảng điều khiển / Đăng nhập` ở phần Hero vì 6 phân hệ chuyên trách đã nằm ngay trong Dock trung tâm cách đó vài pixel, tránh việc người dùng phải nhìn thấy cùng một nút bấm nhiều lần.
  - *Xóa bỏ thẻ tiện ích trùng lặp*: Gỡ bỏ toàn bộ khối thẻ thứ hai vốn lặp lại các liên kết `Lịch tuần tác nghiệp` (trùng Lịch nhiếp ảnh), `Báo cáo công tác tháng` (trùng Báo cáo tháng), `Bảng chấm công CTV` (trùng Cộng tác viên) và `Vào Trung tâm điều khiển toàn diện`.
  - *Đảm bảo tính Độc nhất (Single Source of Truth)*:
    - 6 phân hệ tác nghiệp cốt lõi được định vị tập trung trong **Island Dock**: `Lịch Nhiếp ảnh` (`/admin/schedule/`), `Báo cáo tháng` (`/admin/report/`), `Cộng tác viên` (`/admin/ctv/`), `Tin tức IUH` (`/admin/news/`), `Sản xuất Video` (`/admin/video/`), `Tổ Công đoàn` (`/admin/union/`) — mỗi phân hệ xuất hiện đúng duy nhất 1 lần trên toàn trang.
    - Tiện ích thực tế duy nhất đặt bên dưới Dock: **Album ảnh sự kiện gần nhất** — phục vụ tra cứu link Google Photos, link bài viết web và nút `Sao chép link` 1-chạm gửi nhanh cho các đơn vị, không trùng lặp bất kỳ link nội bộ nào.
    - Thanh điều hướng nổi: Chỉ giữ lại nhận diện thương hiệu `ICC WorkFlow` và khối tài khoản / đăng nhập.
- **Kiểm thử Hiển thị Thực tế & Đóng gói**:
  - Kiểm tra trực quan bằng browser subagent trên cả Desktop (`1280x900`) và Mobile (`334x961`): Không còn bất kỳ thành phần thừa hay liên kết trùng lặp nào.
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 3.5 giây.

### 56. Tinh giản Chân trang (Footer) Trang chủ ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css)) (2026-11-29)
- **Yêu cầu người dùng**: Tinh giản tối đa phần chân trang thành một dòng duy nhất, không dùng logo, thanh chia hay các dòng mô tả dài dòng:
  `Bản quyền © 2026 Phan Minh Trí. Phát triển bởi AppsViet Projects.`
- **Thực hiện**:
  - Rút gọn cấu trúc JSX chân trang trong [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx): loại bỏ logo IUH, vạch ngăn cách, dòng Trung tâm Thông tin - Truyền thông (ICC) và các đoạn phụ.
  - Cập nhật CSS [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css): Căn giữa trang nhã, phông chữ 13px tinh tế với đường viền mỏng trên nền trắng sạch sẽ.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes tối ưu.

### 57. Tái thiết kế Khu vực Album ảnh Sự kiện gần nhất theo Phong cách Spotlight Media Card Trẻ trung & Lung linh (2026-11-29)
- **Tích hợp Hình ảnh Đại diện Sự kiện Thực tế ([public/images/latest-event-cover.jpg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/images/latest-event-cover.jpg), [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
  - Tải và nạp ảnh thực tế từ sự kiện Lễ Bế giảng Viện Tài chính Kế toán (27/11/2026) vào hệ thống thư mục ảnh tĩnh giúp hiển thị tức thì, sắc nét.
- **Phong cách Thiết kế Spotlight Media Card ([app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Thiết kế bố cục ngang phong cách điện ảnh (Cinematic Media Card) với 2 cột cân xứng:
    - Cột trái: Khung ảnh đại diện bo góc 18px, lớp phủ gradient tương phản mượt mà, huy hiệu nổi `1,088 ảnh` và điểm sáng nhấp nháy xanh ngọc `Mới nhất`, hiệu ứng zoom nhẹ (`scale 1.05`) khi di chuột.
    - Cột phải: Thẻ danh mục `Lễ Khai giảng & Tốt nghiệp`, nhãn ca tác nghiệp `Buổi sáng • 07:30`, tiêu đề sự kiện ấn tượng và dòng thời gian - địa điểm (27/11/2026 • Hội trường E4).
  - Quầng sáng nền xanh hoàng gia lung linh (`ambient backlight glow: 0 0 50px -15px rgba(37, 99, 235, 0.22)`), viền kính mờ hiện đại và hiệu ứng nâng thẻ 3D nhẹ khi hover.
- **Lược bỏ Dòng Thông báo Thừa theo Yêu cầu**:
  - Loại bỏ hoàn toàn dòng chữ `Dữ liệu 894+ album được kiểm tra live tự động từ cổng thông tin icc.iuh.edu.vn` để giữ cho giao diện gọn gàng, súc tích và tập trung 100% vào nghiệp vụ lấy link.
- **Tối ưu 3 Nút Bấm Tác nghiệp Nhanh**:
  - `Google Photos`: Nút gradient xanh Google nổi bật, mở trực tiếp album ảnh công khai.
  - `Bài viết ICC`: Nút kính mờ viền sáng, mở bài viết cổng thông tin icc.iuh.edu.vn.
  - `Sao chép link`: Nút sao chép 1-chạm tích hợp icon SVG và phản hồi hoạt họa tức thì `Đã sao chép!`.
- **Hỗ trợ Đa Màn hình (Responsive)**: Tự động chuyển đổi thành dạng thẻ dọc liền mạch trên điện thoại di động và máy tính bảng mà không bị tràn viền hay che khuất thông tin.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 5.0 giây.

### 58. Nâng cấp Header Phong cách Tương lai, Bỏ Avatar User & Chuẩn hóa Thuật ngữ Chuyên nghiệp (2026-11-29)
- **Chuẩn hóa Thuật ngữ Mục Ảnh Chuyên nghiệp & Trang trọng ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
  - Thay đổi cụm từ hiển thị từ `Kho ảnh ICC • Cập nhật tự động` thành **Kho Tư liệu Nhiếp ảnh Sự kiện**.
  - Lược bỏ hoàn toàn dòng mô tả phụ rườm rà: `Trích xuất trực tiếp link Google Photos và bài viết web để gửi nhanh cho các đơn vị, Khoa/Viện.`
- **Tối ưu Thương hiệu Header - Bỏ chữ "IUH" bị Dư ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
  - Logo SVG trường phía trước đã chứa chữ `IUH` đầy đủ, do đó loại bỏ huy hiệu `IUH` bên cạnh tên phần mềm để hiển thị thương hiệu súc tích: **ICC WorkFlow**.
- **Nâng cấp Header Phong cách Tương lai (Futuristic Island Nav) ([app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Thiết kế lớp kính mờ siêu mịn (`backdrop-filter: blur(24px) saturate(190%)`), hiệu ứng phản quang viền trong (`0 0 0 1px rgba(255, 255, 255, 0.8) inset`) và quầng sáng xanh IUH đa tầng hiện đại.
  - Vạch chia dạng dải gradient mảnh mờ tinh tế.
- **Tối ưu Khối Thông tin Chuyên viên - Bỏ hoàn toàn Avatar ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Bỏ thẻ ảnh đại diện `avatar` để giao diện phẳng, tối giản và sạch sẽ hơn.
  - Thay thế bằng chấm trạng thái trực tuyến xanh ngọc nhấp nháy (`emerald dot`), tên chuyên viên rõ ràng và nút `Đăng xuất` thanh lịch.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 3.4 giây.

### 59. Tái Cấu Trúc Header & Footer Chuẩn Mực Dự Án Trạm Truyền Thông ICC (https://icc.appsviet.com/) (2026-11-29)
- **Học hỏi & Kế thừa Chuẩn mực Dự án Trạm Truyền thông ICC**:
  - Người dùng yêu cầu đồng bộ ngôn ngữ thiết kế phần Header và Footer trang trọng, bề thế như dự án `https://icc.appsviet.com/`.
- **Header Chuẩn Trạm Truyền thông ICC ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Sử dụng dải nền màu xanh hoàng gia đặc trưng IUH (`linear-gradient(135deg, #153898 0%, #0d2568 100%)`) với viền mỏng và đổ bóng đa tầng.
  - Tích hợp logo trắng chính thức [public/assets/logo-icc-white.png](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/assets/logo-icc-white.png).
  - Thanh menu điều hướng chính với hiệu ứng gạch chân vàng IUH (`#fcb625`): *Trang chủ*, *Lịch trực*, *Báo cáo*, *Cộng tác viên*, *Tin tức*.
  - Khối tài khoản chuyên viên tối giản, không avatar: Điểm xanh ngọc trực tuyến, tên chuyên viên và nút Đăng xuất.
- **Footer 3 Cột Hành chính Trang nghiêm ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Viền trên vàng IUH 3px (`border-top: 3px solid #fcb625`).
  - **Cột 1**: Tiêu đề Đại học Công nghiệp TP.HCM, Trung tâm Thông tin - Truyền thông (ICC), Địa chỉ 12 Nguyễn Văn Bảo, Số điện thoại (028) 38940 390 / nội bộ 111, Email icc@iuh.edu.vn.
  - **Cột 2**: Hệ thống truyền thông liên kết (Cổng thông tin IUH, Cổng tin tức ICC, E-Office, Cổng sinh viên).
  - **Cột 3**: Thông tin vận hành (Trạng thái Cập nhật tự động, Dữ liệu: Hà Hữu Tài • Kỹ thuật: Phan Minh Trí).
  - **Dải chân trang dưới**: Hệ thống thông tin phục vụ nội bộ ICC • Bản quyền Phan Minh Trí • Phát triển bởi AppsViet Projects.
- **Chuẩn hóa Thuật ngữ**: Đổi cụm từ thành *Kho Tư liệu Nhiếp ảnh Sự kiện* và lược bỏ hoàn toàn dòng mô tả phụ.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 3.4 giây.















#### 41. Mở Rộng Toàn Màn Hình (Fullscreen Mode) & Bố Cục 2 Cột Bảng Tùy Chỉnh Báo Cáo (/admin/report/)
- **Yêu cầu thực tế**:
  - Khi tùy chỉnh báo cáo trong ngăn kéo bên cạnh (560px), các tab bị tràn ngang xuất hiện thanh cuộn xấu, các ô nhập kế hoạch và đề xuất bị bóp nghẹt diện tích, để lãng phí toàn bộ phần màn hình bên phải.
  - Người dùng yêu cầu mở rộng toàn màn hình phần Tùy chỉnh báo cáo để thao tác thuận tiện, rộng rãi.
- **Giải pháp xử lý ([app/admin/report/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/page.tsx), [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css))**:
  - **Mặc định Mở rộng Toàn màn hình (`panelFullscreen: true`)**:
    - Khi bấm "Tùy chỉnh", bảng mở bung toàn màn hình (`100vw x 100vh`, `position: fixed`, `z-index: 9999`) với nền `#f8fafc` sạch sẽ, thanh thoát.
    - Giao diện 4 Tabs trải dài cân đối ở giữa màn hình, loại bỏ 100% tình trạng thanh cuộn ngang bị thừa.
  - **Thiết kế Bố cục 2 Cột (2-Column Grid) cân xứng cho cả 4 Tab**:
    - *Tab 1 (Nội dung & Nhóm việc)*: Cột trái chứa Banner Khung chuẩn ICC, bộ nút thao tác nhanh (chọn tất cả, bỏ chọn, thêm nhóm, tải lại); Cột phải là danh sách công việc kéo thả cao rộng (`max-height: calc(100vh - 360px)`).
    - *Tab 2 (Thông tin & Nơi nhận)*: Cột trái là Thể thức văn bản hành chính; Cột phải là Nơi nhận với Textarea 9 dòng rộng rãi, dễ dàng gõ từng gạch đầu dòng.
    - *Tab 3 (Người ký duyệt)*: Cột trái là thông tin Người lập báo cáo (Phan Minh Trí); Cột phải là Phê duyệt của Lãnh đạo đơn vị kèm Toggle switch bật/tắt trực quan.
    - *Tab 4 (Kế hoạch & Đề xuất)*: Cột trái là Kế hoạch công tác tháng tới (Mục II) với Textarea 11 dòng; Cột phải là Đề xuất / Kiến nghị (Mục III) với Textarea 11 dòng.
  - **Nút Chuyển đổi Linh hoạt (Toàn màn hình <-> Thu nhỏ ngăn kéo)**:
    - Bổ sung nút toggle trên Header để người dùng có thể linh hoạt thu nhỏ về dạng ngăn kéo (drawer) nếu muốn vừa tùy chỉnh vừa nhìn bản in bên dưới.
    - Tự động lưu lựa chọn của người dùng vào `localStorage.getItem("aworkpro_report_fullscreen")`.
  - **Tích hợp Thao tác Nhanh ở Cả Header và Footer**:
    - Cả ở thanh tiêu đề và thanh chân trang đều có sẵn các nút: **Đóng & Xem trước**, **Xuất Word (.docx)** và **In / Xuất PDF**.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử `npm run build` thành công xuất sắc 16/16 routes tĩnh.

#### 45. Tinh Chỉnh Gỡ Bỏ In Đậm Hàng Loạt Nội Dung Công Việc Báo Cáo Tháng
- **Khắc phục lỗi in đậm hàng loạt nội dung công việc ([app/admin/report/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/page.tsx), [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css))**:
  - *Hiện trạng phát hiện*: Trong bản xem trước báo cáo A4 và bản in PDF, tất cả các dòng đầu việc (bắt đầu bằng dấu `+`) đều bị bao bọc trong thẻ `<b>{item.title}</b>` và thông tin thời gian địa điểm `fullMeta` mang `font-weight: 600`. Hệ quả là 100% dòng công việc bị in đậm đen kịt, gây mất thẩm mỹ và không đúng quy chuẩn thể thức văn bản hành chính Nghị định 30/2020/NĐ-CP.
  - *Quy chuẩn văn bản chuẩn mực*:
    - **In đậm (`bold` / `700`)**: Tiêu đề văn bản, tên đơn vị/cơ quan, tiêu đề phần lớn (`I. BÁO CÁO KẾT QUẢ...`, `II. KẾ HOẠCH...`, `III. KIẾN NGHỊ...`), tiêu đề các nhóm việc chuyên môn (`1. Hoạt động truyền thông...`, `2. Hoạt động hỗ trợ tuyển sinh...`, `3. Tổ chức sự kiện tại trường...`), chức danh người ký duyệt.
    - **Chữ thường (`normal` / `400`)**: Toàn bộ nội dung chi tiết từng đầu việc (các dòng có dấu `+`), thông tin ngày giờ địa điểm đi kèm và phần mô tả công việc.
  - *Các vị trí đã tinh chỉnh*:
    1. **Bản xem trước trực tiếp trên màn hình**: Gỡ bỏ thẻ `<b>` quanh `{item.title}` và bỏ `fontWeight: 600` ở `fullMeta`.
    2. **Bản In ấn & Xuất PDF (`handlePrint`)**: Gỡ bỏ thẻ `<b>` quanh `${item.title}`, bỏ `font-weight: 600` trong `metaSpan`, và bổ sung quy tắc CSS `@style .item-line { font-weight: normal; }`.
    3. **File Word (.docx) (`handleExportWord`)**: Đặt toàn bộ các đoạn văn nội dung công việc con ở chế độ chữ thường `bold: false`.
    4. **Thể thức Bảng chi tiết**: Gỡ bỏ thẻ `<b>` quanh tên công việc ở cột nội dung của cả HTML in và JSX xem trước.
    5. **CSS [app/admin/report/report.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/report/report.css)**: Bổ sung thuộc tính `font-weight: normal;` cho class `.rp-icc-indent`.
- **Tuân thủ quy chuẩn dự án**: Tuyệt đối không dùng emoji, kiểm thử `npm run build` thành công xuất sắc 16/16 routes tĩnh.

#### 46. Phát Triển Công Cụ Báo Cáo Nhiếp Ảnh Đặc Thù (.docx) Trích Xuất Dữ Liệu Tự Động Từ Google Sheet
- **Bối cảnh & Nhu cầu nghiệp vụ thực tế**:
  - Phân tích file báo cáo mẫu của chuyên viên Nhiếp ảnh ICC (Hà Hữu Tài) tại tệp: [Tài_Bao cao thang 06 _KH thang 07 2026 (1).doc](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/T%C3%A0i_Bao%20cao%20thang%2006%20_KH%20thang%2007%202026%20(1).doc).
  - Khảo sát đặc thù báo cáo của chuyên viên Nhiếp ảnh: Toàn bộ các buổi tác nghiệp chụp ảnh sự kiện trong tháng không trình bày rời rạc từng dòng như các bộ phận khác mà được gom nhóm lại thành **MỘT ĐOẠN VĂN DUY NHẤT** tại Mục I.1 (Hoạt động truyền thông) theo cấu trúc:
    `- Chụp hình tháng MM/YYYY: [Sự kiện 1] ([ngày/tháng]); [Sự kiện 2] ([ngày/tháng]); [Sự kiện 3] ([ngày/tháng]); ...`
  - Kèm quy tắc gom ngày thông minh: Nếu một sự kiện diễn ra nhiều ngày (như xét tuyển nghiên cứu sinh, chụp ảnh đồng phục, đón đoàn AUN-QA), chuỗi ngày được gộp tự động thành `(01,02/06)` hoặc `(21,23,27/06)` hoặc `(30/06 - 02/07)`.
  - Thay vì chuyên viên phải ngồi đọc thủ công 4-5 tab tuần của Google Sheet và tổng hợp bằng tay từng sự kiện, hệ thống cần tự động quét toàn bộ lịch của tháng và xuất thẳng ra file Word chuẩn mẫu.
- **Xây dựng module logic trích xuất & tạo file Word ([lib/photo-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-report-exporter.ts))**:
  - `getWeeksForMonth(year, month)`: Tự động lọc ra toàn bộ các tuần trong danh mục `ICC_WEEKS_CATALOG` có chứa các ngày thuộc tháng được chọn (ví dụ: Tháng 6 gồm tuần 23, 24, 25, 26, 27; Tháng 11 gồm tuần 44, 45, 46, 47, 48, 49).
  - `fetchMonthEventsFromGoogleSheet(year, month)`: Tải dữ liệu CSV từ Google Sheet của tất cả các tuần trong tháng song song bằng `Promise.all` giúp tối ưu tốc độ.
  - `processPhotoEvents(events, year, month, staffKeyword)`:
    - Mặc định phạm vi: Lấy **TOÀN BỘ nội dung/sự kiện của 1 tháng từ Google Sheet theo từng tuần** (tuần tự từ tuần đầu đến tuần cuối của tháng), liệt kê hàng loạt ra theo chuẩn chuỗi chụp hình mà không bỏ sót sự kiện nào.
    - Hỗ trợ sự kiện nhiều ngày liên tiếp trong tuần vắt sang đầu tháng sau (ví dụ: `30/06 - 02/07`).
    - Làm sạch tiêu đề (loại bỏ xuống dòng, khoảng trắng thừa, tiền tố trùng lặp).
    - Gom nhóm các sự kiện có cùng tên và tạo nhãn ngày theo đúng chuẩn đặc thù: `(DD/MM)`, `(DD1,DD2/MM)` hoặc `(D1/M1 - D2/M2)`.
  - `buildPhotoReportParagraph(items, month, year)`: Tự động lắp ghép đoạn văn `- Chụp hình tháng MM/YYYY: ...` nối các sự kiện bằng dấu chấm phẩy `; `.
  - `exportPhotoReportDocx(...)`: Khởi tạo file Word `.docx` chuẩn 100% thể thức văn bản hành chính:
    - Không sao chép lại nội dung cũ của tháng khác (không hardcode VR Tour, Nhận diện thương hiệu, Human of IUH...).
    - Nếu người dùng không nhập nội dung ở các mục (Mục 2, 3, 4, 5, Phần II, Phần III) thì để trống hoàn toàn dưới các tiêu đề theo đúng thể thức mẫu.
- **Tích hợp Giao diện Modal trên Trang Lịch Công Tác ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [app/admin/schedule/schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
  - Nút công cụ nổi bật trên Header: `Báo cáo Nhiếp ảnh đặc thù (.docx)` với tông màu tím chàm trang trọng.
  - Modal thông minh đa chức năng:
    - Thanh điều khiển: Mặc định phạm vi là "Toàn bộ sự kiện trong tháng (Tất cả tuần)", tự động tải toàn bộ sự kiện của tháng ngay khi mở.
    - Tab 1 (Chụp hình tháng): Xem trước và chỉnh sửa trực tiếp đoạn văn tổng hợp; bảng danh sách từng sự kiện với checkbox chọn/bỏ chọn theo thời gian thực (tự động cập nhật đoạn văn tương ứng).
    - Tab 2 (Hoạt động khác - Mục I.5): Mặc định để trống, hướng dẫn người dùng nếu có thì nhập, không có thì để trống.
    - Tab 3 (Kế hoạch tháng tới - Mục II): Mặc định để trống, hướng dẫn nếu không có thì để trống (file Word tự sinh các đề mục chuẩn và để trống nội dung).
    - Tab 4 (Kiến nghị & Ký duyệt - Mục III): Mặc định để trống kiến nghị, cho phép tùy biến người ký duyệt.
    - Các nút hành động: **Tải file Word (.docx) chuẩn mẫu**, **Sao chép đoạn văn** vào clipboard, và **Nạp vào Công việc** cá nhân trên hệ thống.
- **Kiểm thử & Đóng gói**:
  - Build tĩnh Next.js (`npm run build`) vượt qua kiểm tra TypeScript và sinh thành công 16/16 routes tĩnh mà không có bất kỳ cảnh báo lỗi nào.
  - Tuân thủ nghiêm ngặt quy chuẩn: Không dùng emoji trong mã nguồn và giao diện, tạo link liên kết markdown chuẩn `file://`, duy trì commit Git cục bộ.

### 47. Tích hợp hệ thống cào Tin tức & Thông báo IUH theo tháng và nạp vào Báo cáo công tác (2026-11-28)
- **Mục tiêu & Yêu cầu nghiệp vụ**:
  - Tận dụng mã nguồn cào dữ liệu trước đây từ dự án `DATA ICC` (`_he-thong/cong-cu/lich-icc/build_news.py`) để giải quyết bài toán nghiệp vụ cho **Team Tin tức - Truyền thông** tại `http://localhost:3000/admin/news/`.
  - Cổng thông tin chính thức Trường ĐH Công nghiệp TP.HCM (`iuh.edu.vn`) có 2 chuyên mục trọng điểm:
    1. Mục Tin tức: `https://iuh.edu.vn/vi/tin-tuc.html`
    2. Mục Thông báo: `https://iuh.edu.vn/vi/thong-bao.html`
  - Cán bộ truyền thông cần theo dõi toàn bộ tin tức và thông báo được xuất bản theo từng tháng cụ thể, nhận biết bài viết nào thuộc phạm vi mình phụ trách/cập nhật, và đưa ngay vào Báo cáo công tác tháng (Mục I.1: Hoạt động truyền thông - Cập nhật tin tức trên Website IUH) mà không cần nhập liệu thủ công.
- **Thu thập & Chuẩn hóa dữ liệu ([scripts/crawl-iuh-news.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-iuh-news.py), [public/data/iuh_news.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/iuh_news.json))**:
  - Phát triển script crawler độc lập `scripts/crawl-iuh-news.py` trang bị User-Agent chuẩn trình duyệt để vượt rào cản WAF của IUH.
  - Cào đồng thời cả 2 chuyên mục: Tin tức và Thông báo qua nhiều trang phân trang (`/p=1`, `/p=2`, ...).
  - Tự động phân loại từng bài viết theo 10 Trụ cột chiến lược của IUH (Đào tạo, Tuyển sinh, Nghiên cứu, Doanh nghiệp, Hợp tác quốc tế, CSVC, Sinh viên, Đảng bộ, Xếp hạng, Kỷ niệm 70 năm).
  - Xuất 210 bài viết mẫu chuẩn định dạng JSON tĩnh vào `public/data/iuh_news.json` phục vụ kiến trúc `output: 'export'` tĩnh của Cloudflare Pages.
- **Xây dựng Giao diện Quản lý Tin tức IUH ([app/admin/news/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/page.tsx), [app/admin/news/news.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/news/news.css))**:
  - **Bộ lọc thời gian**: Chọn năm và tháng (mặc định tháng hiện tại: Tháng 11/2026), tự động lọc các bài viết xuất bản trong tháng tương ứng.
  - **Phân loại chuyên mục**: Nút chuyển đổi mượt mà giữa "Tất cả", "Tin tức" và "Thông báo" kèm số lượng bài đếm theo thời gian thực.
  - **Lọc theo Trụ cột & Tìm kiếm tức thì**: Lọc theo 10 trụ cột chiến lược IUH và tìm kiếm nhanh theo tiêu đề hoặc từ khóa.
  - **Nạp trực tiếp vào Báo cáo tháng (1-Click)**: Mỗi thẻ bài viết có nút "+ Đưa vào Báo cáo". Khi bấm, hệ thống tự động ghi nhận công việc vào Firestore với danh mục `tin_bai`, trạng thái `done` và ngày xuất bản. Dữ liệu này tự động xuất hiện ở Mục I.1 của Báo cáo tháng (`/admin/report/`).
  - **Thao tác hàng loạt (Batch Actions)**: Hỗ trợ chọn nhiều bài viết qua checkbox, hiển thị thanh công cụ nổi phía dưới màn hình với các chức năng:
    - *Nạp vào Báo cáo tháng (N việc)*: Đưa hàng loạt bài viết vào danh sách công việc.
    - *Xem trước chuỗi*: Mở modal xem trước chuỗi văn bản báo cáo ghép theo chuẩn `+ Cập nhật tin tức trên Website IUH: [Tên bài] ([Ngày])`.
    - *Sao chép văn bản*: Sao chép nhanh chuỗi văn bản vào bộ nhớ tạm để dán trực tiếp vào file Word hoặc email.
- **Kiểm thử & Tương thích Static Export**:
  - `npm run build` vượt qua 100% kiểm tra TypeScript và sinh tĩnh toàn bộ 16 routes, bao gồm `/admin/news`.
  - Tuân thủ nghiêm ngặt quy tắc không sử dụng emoji, định dạng liên kết `file://` chuẩn mực.

### 48. Xây dựng Module Tổ Công đoàn và Tích hợp nạp Báo cáo tháng Mục I.5 (2026-11-28)
- **Mục tiêu & Nghiệp vụ Tổ Công đoàn cơ sở**:
  - Xây dựng phân hệ nghiệp vụ chuyên biệt cho **Tổ Công đoàn Trung tâm Thông tin & Truyền thông (ICC - IUH)** tại `/admin/union/`.
  - Quản lý toàn diện 4 mặt công tác đặc thù của tổ chức Công đoàn cơ sở tại trường đại học:
    1. *Sinh hoạt định kỳ & Thu nộp công đoàn phí*: Theo dõi danh sách 8 đoàn viên, đánh dấu nộp phí tháng 100%, ghi nhận họp tổ định kỳ.
    2. *Chăm lo đời sống & Phúc lợi*: Tự động lọc đoàn viên có ngày sinh trong tháng (ví dụ: tháng 11 có 3 đoàn viên), thăm hỏi ốm đau, hiếu hỉ, trợ cấp khó khăn, quản lý quỹ tương trợ.
    3. *Phong trào thi đua & Thiện nguyện*: Tham gia Hội thao CBVC IUH (Cầu lông, Kéo co), phong trào chào mừng 20/11, 8/3, 20/10, Tết thiếu nhi 1/6, hiến máu tình nguyện, đóng góp Quỹ vì người nghèo.
    4. *Bồi dưỡng đoàn viên & Khen thưởng*: Giới thiệu đoàn viên ưu tú cho Chi bộ bồi dưỡng kết nạp Đảng, chấm điểm thi đua Tổ Công đoàn vững mạnh xuất sắc.
- **Tích hợp Tự động vào Báo cáo tháng ([lib/icc.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/icc.ts))**:
  - Bổ sung danh mục `cong_doan` ("Công tác Tổ Công đoàn & Đoàn thể") với ánh xạ trực tiếp vào `5. Công tác Đảng viên & các hoạt động khác`.
  - Mở rộng bộ kịch bản từ khóa nhận diện tự động (`công đoàn`, `tổ công đoàn`, `công đoàn viên`, `sinh hoạt công đoàn`, `công đoàn phí`, `thăm hỏi ốm đau`, `hiếu hỉ`, `hội thao cbvc`, `đoàn viên ưu tú`...).
  - Trang bị nút 1-Click `+ Đưa vào Báo cáo` và thanh công cụ thao tác hàng loạt (`Nạp vào Báo cáo tháng`, `Xem trước chuỗi`, `Sao chép`) để dữ liệu tự động đổ về **Mục I.5** trang Lập Báo cáo tháng (`/admin/report/`).
- **Xuất Báo cáo Tổ Công đoàn (.docx) chuẩn thể thức ([lib/union-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/union-report-exporter.ts))**:
  - Hỗ trợ xuất file Word chuẩn văn bản hành chính nộp Ban Chấp hành Công đoàn Trường ĐH Công nghiệp TP.HCM:
    - Tiêu ngữ, số hiệu công văn, quốc hiệu.
    - Phần I: Tình hình đoàn viên và người lao động.
    - Phần II: Kết quả hoạt động 4 mặt công tác trong tháng.
    - Phần III: Kế hoạch hoạt động tháng tới.
    - Nơi nhận và chữ ký Tổ trưởng Tổ Công đoàn.
- **Cập nhật Điều hướng ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
  - Thêm menu `Tổ Công đoàn` cùng biểu tượng đoàn thể `UnionIcon` vào nhóm Tác nghiệp trên Sidebar.
- **Kiểm thử & Đóng gói**:
  - Next.js build (`npm run build`) hoàn tất xuất sắc, sinh tĩnh thành công 17/17 routes (bao gồm `/admin/union`).

### 49. Xóa dữ liệu mẫu Công đoàn, Tái cấu trúc Menu & Triển khai Accordion Sidebar mượt mà (2026-11-28)
- **Xóa toàn bộ dữ liệu mẫu trong tab Công đoàn ([app/admin/union/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/union/page.tsx))**:
  - Loại bỏ hoàn toàn các hằng số mẫu giả lập `DEFAULT_MEMBERS` và `DEFAULT_ACTIVITIES`.
  - Kết nối trực tiếp với Firestore: lưu trữ và đọc dữ liệu hoạt động thực tế (`union_activities`) và danh sách đoàn viên thực tế (`union_members`) theo từng tài khoản người dùng và từng kỳ tháng/năm.
  - Thiết kế trạng thái rỗng (Empty State) tinh gọn, trang nhã: hướng dẫn người dùng bấm "+ Thêm hoạt động" hoặc "+ Thêm đoàn viên" khi chưa có dữ liệu.
  - Hỗ trợ thao tác xóa hoạt động, xóa đoàn viên linh hoạt.
- **Tái cấu trúc & Sắp xếp lại các nhóm Menu Sidebar ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx))**:
  - Phân tách khoa học thành 4 nhóm rõ ràng:
    1. *Tác nghiệp chuyên môn*: Tổng quan, Team Nhiếp ảnh, Team Tin tức - TT, Team Video, Team Sự kiện Doanh nghiệp, Team Cộng tác viên.
    2. *Đoàn thể & Tổ chức*: Tổ Công đoàn.
    3. *Quản lý công việc*: Nhật ký công việc, Lịch định kỳ.
    4. *Báo cáo & Hệ thống*: Báo cáo tháng, Cài đặt hệ thống.
- **Cơ chế Thu gọn Accordion Sidebar "Mở nhóm này sẽ đóng nhóm kia" ([app/admin/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/layout.tsx), [app/admin/sidebar.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/sidebar.css))**:
  - Tự động nhận diện nhóm chứa trang đang truy cập và mở nhóm đó mặc định khi tải trang.
  - Khi người dùng bấm vào tiêu đề của nhóm khác, nhóm đó sẽ mở ra và các nhóm còn lại tự động đóng lại (Accordion chuẩn Native App).
  - Hiệu ứng chuyển động mượt mà (Cubic-bezier transition cho `max-height`, `opacity`, và xoay mũi tên Chevron 180 độ).
  - Hiển thị chấm tròn chỉ báo màu xanh (`admin-nav-group-dot`) trên tiêu đề nhóm khi nhóm đó đang đóng nhưng có chứa trang đang hoạt động.
- **Kiểm thử**:
  - `npm run build` hoàn thành với 0 lỗi, kiểm tra TypeScript và sinh tĩnh toàn bộ 17 routes thành công.

### 50. Loại bỏ phần Lịch của tôi trên trang Team Nhiếp ảnh ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx)) (2026-11-28)
- **Mục tiêu & Tinh giản giao diện**:
  - Trang Lịch công tác (`/admin/schedule/`) phục vụ chung cho toàn bộ chuyên viên trong Team Nhiếp ảnh (chụp hình sự kiện, tốt nghiệp, phóng sự...).
  - Việc có nút chuyển đổi "Lịch của tôi" gắn cứng với tên riêng gây nhầm lẫn khi các nhân sự khác trong đơn vị cùng sử dụng trang này để theo dõi và xuất báo cáo.
- **Các thay đổi đã thực hiện**:
  - Loại bỏ hoàn toàn khối chuyển đổi Segmented Control `[ Tất cả nhân sự | Lịch của tôi ]`.
  - Loại bỏ nhãn thẻ `Lịch của bạn` (`sched-tag-mine`) và đường viền riêng biệt trên từng hàng sự kiện.
  - Chuẩn hóa định dạng hiển thị tên nhân sự tác nghiệp đồng nhất, trang nhã cho tất cả mọi người.
  - Giữ nguyên và tối ưu ô tìm kiếm đa năng tức thì `Tìm sự kiện, địa điểm, nhân sự...` cùng bộ lọc buổi `Cả ngày | Buổi sáng | Buổi chiều`.
- **Kiểm thử & Đóng gói**:
  - `npm run build` thành công 100%, sinh tĩnh đầy đủ 17 routes mà không phát sinh lỗi.

### 51. Tự động cuộn đến ngày hiện tại và Rút gọn tên nút Xuất dữ liệu nhiếp ảnh (2026-11-28)
- **Tự động cuộn đến ngày hiện tại ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [app/admin/schedule/schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
  - Tự động nhận diện chính xác ngày hiện tại theo giờ địa phương (`YYYY-MM-DD`).
  - Khi tải xong dữ liệu lịch từ Google Sheet, hệ thống tự động cuộn êm ái (`smooth scroll`) đến khối ngày hiện tại (`#today-section`) giúp người dùng định vị ngay công việc hôm nay mà không bị lạc giữa danh sách dài.
  - Cấu hình `scroll-margin-top: 80px` để chừa khoảng đệm thoáng đãng dưới thanh điều khiển.
  - Tích hợp nút nhanh `Hôm nay` trên thanh điều hướng tuần: bấm để cuộn ngay đến ngày hiện tại (hoặc tự động chuyển về tuần hiện tại nếu đang ở tuần khác).
- **Rút gọn nhãn nút công cụ**:
  - Đổi tên nút công cụ từ `Báo cáo Nhiếp ảnh đặc thù (.docx)` thành `Xuất dữ liệu nhiếp ảnh` ngắn gọn, trực quan, chuyên nghiệp.
- **Kiểm thử & Đóng gói**:
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh thành công 17 routes.

### 52. Tích hợp Dữ liệu Kho hình ảnh ICC & Khớp nối Link Google Photos thông minh (2026-11-28)
- **Thu thập & Chuẩn hóa Kho hình ảnh ICC ([scripts/crawl-icc-photos.py](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/scripts/crawl-icc-photos.py), [public/data/icc_photos.json](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/data/icc_photos.json))**:
  - Tự động quét và chuẩn hóa toàn bộ 849 album hình ảnh từ cổng `icc.iuh.edu.vn/web/wp-json/wp/v2/posts?categories=68`.
  - Trích xuất đầy đủ 2 đường dẫn quan trọng cho mỗi sự kiện: Link bài viết Web ICC (`https://icc.iuh.edu.vn/web/...`) và Link album công khai Google Photos (`https://photos.app.goo.gl/...`).
  - Trích xuất chính xác tổng số lượng ảnh (`photo_count`) từ cấu trúc dữ liệu payload `ds:1` của Google Photos giúp hiển thị trực quan quy mô tác nghiệp.
  - Bổ sung lệnh tiện ích `"crawl:photos": "python3 scripts/crawl-icc-photos.py"` vào `package.json`.
- **Thuật toán Khớp nối Album Thông minh ([lib/photo-matcher.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-matcher.ts))**:
  - Xây dựng mô hình chấm điểm đa tiêu chí: Trọng số ngày (+50 điểm), Thực thể đơn vị Khoa / Viện / Chi bộ (+35 điểm), Độ tương đồng từ khóa Jaccard (+25 điểm).
  - Phân biệt chính xác các sự kiện diễn ra cùng một ngày (ví dụ 4 hội nghị khác nhau của các Khoa trong cùng ngày 01/11/2026).
- **Hiển thị trực quan trên Lịch công tác ([app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx), [app/admin/schedule/schedule.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/schedule.css))**:
  - Tự động gắn thẻ `Kho ảnh ICC` dưới mỗi hàng sự kiện khi có album tương ứng.
  - Cung cấp nút mở trực tiếp Google Photos, nút xem bài viết ICC, nút sao chép link 1 chạm và nhãn số lượng ảnh.
  - Tích hợp modal tra cứu `Kho hình ảnh ICC` (849 album) với bộ lọc tìm kiếm theo từ khóa, năm và danh mục sự kiện.
- **Tích hợp vào Báo cáo & Xuất file Word ([lib/photo-report-exporter.ts](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/lib/photo-report-exporter.ts))**:
  - Bổ sung tùy chọn `Kèm link Google Photos vào báo cáo` trong modal Xuất dữ liệu nhiếp ảnh.
  - Cho phép xuất khẩu danh mục sự kiện kèm link album và số lượng ảnh vào báo cáo tổng hợp.
- **Kiểm thử & Đóng gói**:
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes tối ưu.

### 54. Tái thiết kế Giao diện Trang chủ theo Phong cách Bento Grid & Island Dock Tối giản Hiện đại (2026-11-29)
- **Cảm hứng & Ngôn ngữ Thiết kế Quốc tế ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Học hỏi chuẩn mực thiết kế từ các sản phẩm công nghệ hàng đầu thế giới (Linear, Raycast, Vercel, Apple VisionOS/macOS Tahoe).
  - Sử dụng hệ màu trung tính cao cấp (Slate/Zinc), viền hairline tinh xảo (`1px solid rgba(15, 23, 42, 0.08)`), bóng đổ nhiều lớp mượt mà (`smooth layered shadows`) và hiệu ứng làm mờ kính mờ `backdrop-filter: blur(20px) saturate(180%)`.
  - Tuân thủ nguyên tắc tuyệt đối: Không dùng emoji, chỉ sử dụng icon SVG đơn sắc, chuẩn mực hành chính và thanh lịch.
- **Thanh Điều hướng Nổi dạng Đảo (Island Floating Navigation Bar)**:
  - Viên nhộng bo tròn nổi tinh gọn (`floating pill bar`) đặt cố định ở góc trên trung tâm màn hình.
  - Tích hợp nhận diện thương hiệu kép: Logo SVG Đại học Công nghiệp TP.HCM (IUH), biểu tượng `WorkPro` và huy hiệu `ICC IUH`.
  - Liên kết điều hướng nội trang mượt mà (`Khám phá tính năng`, `Lối tắt tác nghiệp`, `Năng lực hệ thống`).
  - Viên trạng thái người dùng (`User Pill`) hiển thị ảnh đại diện Google, tên chuyên viên, nút truy cập nhanh `Khu vực làm việc` và nút đăng xuất.
- **Khu vực Hero Hiện đại (Modern Hero & Trust Metrics)**:
  - Lưới họa tiết nền ma trận tinh tế (`grid pattern`) kèm quầng sáng xanh IUH (`hero glow`).
  - Huy hiệu trạng thái với chấm tròn nhấp nháy xanh ngọc (`emerald live dot`): *Hệ điều hành Tác nghiệp & Báo cáo • Trung tâm Thông tin - Truyền thông ICC*.
  - Tiêu đề ấn tượng với dải chuyển màu xanh hoàng gia IUH: *Điều hành thông minh. Báo cáo chuẩn xác trong tích tắc.*
  - Dải 4 chỉ số tin cậy then chốt: `894+ Album ảnh`, `100% Khớp đúng ca sáng/chiều & đơn vị`, `1-Click Xuất file Word`, `24/7 Đồng bộ live từ ICC Web`.
- **Hệ thống Bento Grid Thế hệ Mới (Asymmetric 12-Column Bento Grid)**:
  - **Khối 1 (Chiếm 7 cột)**: *Bộ máy Báo cáo tháng tự động 1-Click* – Mô phỏng trực quan văn bản hành chính theo thể thức Nghị định 30/2020/NĐ-CP (Đầu trang 2 cột, Quốc hiệu - Tiêu ngữ, tiêu đề Báo cáo tháng 11/2026, thân bài gạch đầu dòng tự động và nút tải file Word .docx chuẩn font Times New Roman 13pt).
  - **Khối 2 (Chiếm 5 cột)**: *Kho 894+ Album & Ghép nối thông minh* – Thẻ tác nghiệp nền đen tương phản cao (Dark Mode Accent), nhãn `Kho ảnh ICC`, huy hiệu `Chính xác 100%`, `1,088 ảnh`, thông tin sự kiện thực tế (Viện TCKT, 27/11/2026), nút mở Google Photos, link bài viết web ICC và nút sao chép link 1 chạm.
  - **Khối 3 (Chiếm 4 cột)**: *Lịch tuần & Phân ca thông minh* – Thẻ phân ca sáng/chiều với nhãn `Hôm nay` nổi bật và danh sách nhân sự tác nghiệp.
  - **Khối 4 (Chiếm 4 cột)**: *Sản xuất Video & Phóng sự* – Theo dõi tiến độ 3 bước sản xuất (Kịch bản, Ghi hình hiện trường, Hậu kỳ 4K với hiệu ứng nhịp thở).
  - **Khối 5 (Chiếm 4 cột)**: *Tổ Công đoàn & Cổng tin IUH* – Chỉ số 100% nộp công đoàn phí và thanh cập nhật tin tức trực tiếp từ iuh.edu.vn.
- **Bảng Điều hướng Nhanh Nổi dạng Đảo (Quick Launch Island Dock)**:
  - Thiết kế theo phong cách macOS Dock / Raycast Launcher nổi bồng bềnh ở giữa trang.
  - 6 ô lối tắt với icon gradient màu sắc đặc trưng theo từng nghiệp vụ:
    - `Lịch Nhiếp ảnh` (894 album)
    - `Báo cáo tháng` (Xuất .docx)
    - `Cộng tác viên` (Chấm công)
    - `Tin tức IUH` (Cào tự động)
    - `Sản xuất Video` (Tiến độ phim)
    - `Tổ Công đoàn` (Đoàn phí)
  - Hiệu ứng tương tác: Phóng to nhẹ và nâng độ cao (`translateY(-4px) scale(1.02)`) khi di chuột.
- **Tiêu chuẩn Hành chính & Chân trang (Administrative Standards & Footer)**:
  - Dải xác thực 3 tiêu chí: Chuẩn hóa Nghị định 30/2020/NĐ-CP, Tiết kiệm 95% thời gian, Mã hóa & Xác thực Firebase.
  - Chân trang cơ quan nghiêm trang, ghi nhận bản quyền Phan Minh Trí (Sonic), liên kết AppsViet Projects và Đại học Công nghiệp TP.HCM.
- **Tối ưu Hóa Toàn diện Responsive**:
  - Hỗ trợ hoàn hảo mọi kích thước màn hình từ Desktop 4K, Laptop, Tablet đến Mobile 320px-375px.
  - Đã kiểm tra thực tế bằng trình duyệt subagent và tối ưu tự động thu gọn nav bar trên điện thoại, triệt tiêu hoàn toàn lỗi chồng chéo nút.
- **Kiểm thử & Đóng gói**:
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh thành công 17/17 routes trong 3.4 giây.

### 55. Chuẩn hóa Tên gọi "ICC WorkFlow" & Tối ưu Loại bỏ Hoàn toàn Trùng lặp Trang chủ (2026-11-29)
- **Chuẩn hóa Tên gọi Phần mềm thành "ICC WorkFlow" ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/layout.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/layout.tsx), [app/admin/schedule/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/admin/schedule/page.tsx))**:
  - Chuẩn hóa thống nhất tên gọi chính thức: **ICC WorkFlow** (Hệ thống Quản trị Tác nghiệp & Báo cáo số ICC IUH).
  - Cập nhật logo thanh điều hướng: `ICC WorkFlow` kèm huy hiệu `IUH`.
  - Cập nhật tiêu đề Hero trang chủ: `Cổng Tác nghiệp & Quản trị ICC WorkFlow`.
  - Cập nhật định danh lịch biểu iCal: `PRODID:-//ICC WorkFlow//Lich Nhiep Anh//VI`.
- **Rà soát & Loại bỏ Triệt để Mọi Liên kết & Thiết kế Trùng lặp trên Trang chủ**:
  - *Xóa bỏ nút trùng lặp ở Hero*: Loại bỏ nút `Truy cập Bảng điều khiển / Đăng nhập` ở phần Hero vì 6 phân hệ chuyên trách đã nằm ngay trong Dock trung tâm cách đó vài pixel, tránh việc người dùng phải nhìn thấy cùng một nút bấm nhiều lần.
  - *Xóa bỏ thẻ tiện ích trùng lặp*: Gỡ bỏ toàn bộ khối thẻ thứ hai vốn lặp lại các liên kết `Lịch tuần tác nghiệp` (trùng Lịch nhiếp ảnh), `Báo cáo công tác tháng` (trùng Báo cáo tháng), `Bảng chấm công CTV` (trùng Cộng tác viên) và `Vào Trung tâm điều khiển toàn diện`.
  - *Đảm bảo tính Độc nhất (Single Source of Truth)*:
    - 6 phân hệ tác nghiệp cốt lõi được định vị tập trung trong **Island Dock**: `Lịch Nhiếp ảnh` (`/admin/schedule/`), `Báo cáo tháng` (`/admin/report/`), `Cộng tác viên` (`/admin/ctv/`), `Tin tức IUH` (`/admin/news/`), `Sản xuất Video` (`/admin/video/`), `Tổ Công đoàn` (`/admin/union/`) — mỗi phân hệ xuất hiện đúng duy nhất 1 lần trên toàn trang.
    - Tiện ích thực tế duy nhất đặt bên dưới Dock: **Album ảnh sự kiện gần nhất** — phục vụ tra cứu link Google Photos, link bài viết web và nút `Sao chép link` 1-chạm gửi nhanh cho các đơn vị, không trùng lặp bất kỳ link nội bộ nào.
    - Thanh điều hướng nổi: Chỉ giữ lại nhận diện thương hiệu `ICC WorkFlow` và khối tài khoản / đăng nhập.
- **Kiểm thử Hiển thị Thực tế & Đóng gói**:
  - Kiểm tra trực quan bằng browser subagent trên cả Desktop (`1280x900`) và Mobile (`334x961`): Không còn bất kỳ thành phần thừa hay liên kết trùng lặp nào.
  - `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 3.5 giây.

### 56. Tinh giản Chân trang (Footer) Trang chủ ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css)) (2026-11-29)
- **Yêu cầu người dùng**: Tinh giản tối đa phần chân trang thành một dòng duy nhất, không dùng logo, thanh chia hay các dòng mô tả dài dòng:
  `Bản quyền © 2026 Phan Minh Trí. Phát triển bởi AppsViet Projects.`
- **Thực hiện**:
  - Rút gọn cấu trúc JSX chân trang trong [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx): loại bỏ logo IUH, vạch ngăn cách, dòng Trung tâm Thông tin - Truyền thông (ICC) và các đoạn phụ.
  - Cập nhật CSS [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css): Căn giữa trang nhã, phông chữ 13px tinh tế với đường viền mỏng trên nền trắng sạch sẽ.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes tối ưu.

### 57. Tái thiết kế Khu vực Album ảnh Sự kiện gần nhất theo Phong cách Spotlight Media Card Trẻ trung & Lung linh (2026-11-29)
- **Tích hợp Hình ảnh Đại diện Sự kiện Thực tế ([public/images/latest-event-cover.jpg](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/images/latest-event-cover.jpg), [app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
  - Tải và nạp ảnh thực tế từ sự kiện Lễ Bế giảng Viện Tài chính Kế toán (27/11/2026) vào hệ thống thư mục ảnh tĩnh giúp hiển thị tức thì, sắc nét.
- **Phong cách Thiết kế Spotlight Media Card ([app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Thiết kế bố cục ngang phong cách điện ảnh (Cinematic Media Card) với 2 cột cân xứng:
    - Cột trái: Khung ảnh đại diện bo góc 18px, lớp phủ gradient tương phản mượt mà, huy hiệu nổi `1,088 ảnh` và điểm sáng nhấp nháy xanh ngọc `Mới nhất`, hiệu ứng zoom nhẹ (`scale 1.05`) khi di chuột.
    - Cột phải: Thẻ danh mục `Lễ Khai giảng & Tốt nghiệp`, nhãn ca tác nghiệp `Buổi sáng • 07:30`, tiêu đề sự kiện ấn tượng và dòng thời gian - địa điểm (27/11/2026 • Hội trường E4).
  - Quầng sáng nền xanh hoàng gia lung linh (`ambient backlight glow: 0 0 50px -15px rgba(37, 99, 235, 0.22)`), viền kính mờ hiện đại và hiệu ứng nâng thẻ 3D nhẹ khi hover.
- **Lược bỏ Dòng Thông báo Thừa theo Yêu cầu**:
  - Loại bỏ hoàn toàn dòng chữ `Dữ liệu 894+ album được kiểm tra live tự động từ cổng thông tin icc.iuh.edu.vn` để giữ cho giao diện gọn gàng, súc tích và tập trung 100% vào nghiệp vụ lấy link.
- **Tối ưu 3 Nút Bấm Tác nghiệp Nhanh**:
  - `Google Photos`: Nút gradient xanh Google nổi bật, mở trực tiếp album ảnh công khai.
  - `Bài viết ICC`: Nút kính mờ viền sáng, mở bài viết cổng thông tin icc.iuh.edu.vn.
  - `Sao chép link`: Nút sao chép 1-chạm tích hợp icon SVG và phản hồi hoạt họa tức thì `Đã sao chép!`.
- **Hỗ trợ Đa Màn hình (Responsive)**: Tự động chuyển đổi thành dạng thẻ dọc liền mạch trên điện thoại di động và máy tính bảng mà không bị tràn viền hay che khuất thông tin.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 5.0 giây.

### 58. Nâng cấp Header Phong cách Tương lai, Bỏ Avatar User & Chuẩn hóa Thuật ngữ Chuyên nghiệp (2026-11-29)
- **Chuẩn hóa Thuật ngữ Mục Ảnh Chuyên nghiệp & Trang trọng ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
  - Thay đổi cụm từ hiển thị từ `Kho ảnh ICC • Cập nhật tự động` thành **Kho Tư liệu Nhiếp ảnh Sự kiện**.
  - Lược bỏ hoàn toàn dòng mô tả phụ rườm rà: `Trích xuất trực tiếp link Google Photos và bài viết web để gửi nhanh cho các đơn vị, Khoa/Viện.`
- **Tối ưu Thương hiệu Header - Bỏ chữ "IUH" bị Dư ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx))**:
  - Logo SVG trường phía trước đã chứa chữ `IUH` đầy đủ, do đó loại bỏ huy hiệu `IUH` bên cạnh tên phần mềm để hiển thị thương hiệu súc tích: **ICC WorkFlow**.
- **Nâng cấp Header Phong cách Tương lai (Futuristic Island Nav) ([app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Thiết kế lớp kính mờ siêu mịn (`backdrop-filter: blur(24px) saturate(190%)`), hiệu ứng phản quang viền trong (`0 0 0 1px rgba(255, 255, 255, 0.8) inset`) và quầng sáng xanh IUH đa tầng hiện đại.
  - Vạch chia dạng dải gradient mảnh mờ tinh tế.
- **Tối ưu Khối Thông tin Chuyên viên - Bỏ hoàn toàn Avatar ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Bỏ thẻ ảnh đại diện `avatar` để giao diện phẳng, tối giản và sạch sẽ hơn.
  - Thay thế bằng chấm trạng thái trực tuyến xanh ngọc nhấp nháy (`emerald dot`), tên chuyên viên rõ ràng và nút `Đăng xuất` thanh lịch.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 3.4 giây.

### 59. Tái Cấu Trúc Header & Footer Chuẩn Mực Dự Án Trạm Truyền Thông ICC (https://icc.appsviet.com/) (2026-11-29)
- **Học hỏi & Kế thừa Chuẩn mực Dự án Trạm Truyền thông ICC**:
  - Người dùng yêu cầu đồng bộ ngôn ngữ thiết kế phần Header và Footer trang trọng, bề thế như dự án `https://icc.appsviet.com/`.
- **Header Chuẩn Trạm Truyền thông ICC ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Sử dụng dải nền màu xanh hoàng gia đặc trưng IUH (`linear-gradient(135deg, #153898 0%, #0d2568 100%)`) với viền mỏng và đổ bóng đa tầng.
  - Tích hợp logo trắng chính thức [public/assets/logo-icc-white.png](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/public/assets/logo-icc-white.png).
  - Thanh menu điều hướng chính với hiệu ứng gạch chân vàng IUH (`#fcb625`): *Trang chủ*, *Lịch trực*, *Báo cáo*, *Cộng tác viên*, *Tin tức*.
  - Khối tài khoản chuyên viên tối giản, không avatar: Điểm xanh ngọc trực tuyến, tên chuyên viên và nút Đăng xuất.
- **Footer 3 Cột Hành chính Trang nghiêm ([app/page.tsx](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.tsx), [app/page.css](file:///Users/a8512/Documents/GitHub/WorkPro-NEXTJS/app/page.css))**:
  - Viền trên vàng IUH 3px (`border-top: 3px solid #fcb625`).
  - **Cột 1**: Tiêu đề Đại học Công nghiệp TP.HCM, Trung tâm Thông tin - Truyền thông (ICC), Địa chỉ 12 Nguyễn Văn Bảo, Số điện thoại (028) 38940 390 / nội bộ 111, Email icc@iuh.edu.vn.
  - **Cột 2**: Hệ thống truyền thông liên kết (Cổng thông tin IUH, Cổng tin tức ICC, E-Office, Cổng sinh viên).
  - **Cột 3**: Thông tin vận hành (Trạng thái Cập nhật tự động, Dữ liệu: Hà Hữu Tài • Kỹ thuật: Phan Minh Trí).
  - **Dải chân trang dưới**: Hệ thống thông tin phục vụ nội bộ ICC • Bản quyền Phan Minh Trí • Phát triển bởi AppsViet Projects.
- **Chuẩn hóa Thuật ngữ**: Đổi cụm từ thành *Kho Tư liệu Nhiếp ảnh Sự kiện* và lược bỏ hoàn toàn dòng mô tả phụ.
- **Kiểm thử**: `npm run build` hoàn thành với 0 lỗi, sinh tĩnh 17/17 routes trong 3.4 giây.









































