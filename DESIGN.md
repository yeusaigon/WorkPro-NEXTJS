---
name: Đăng ký Sự kiện & Truyền thông — IUH ICC Design System
description: Hệ thống thiết kế chuẩn hóa cho Cổng Đăng ký Sự kiện, Màn hình LED Nhà H, Chụp hình Sự kiện và Khu vực Điều hành Nội bộ của Trung tâm Thông tin - Truyền thông (ICC), Trường Đại học Công nghiệp TP.HCM.
colors:
  primary: "#21409a"
  primary-deep: "#162c6e"
  primary-ink: "#0f2156"
  primary-tint: "#eef2ff"
  accent-gold: "#fdb924"
  accent-gold-hover: "#f5aa0a"
  accent-gold-soft: "#ffe293"
  accent-sky: "#8ed8f8"
  accent-green: "#75c7a3"
  canvas-bg: "#f4f7fb"
  surface-white: "#ffffff"
  surface-muted: "#f8fafc"
  text-primary: "#0f172a"
  text-secondary: "#475569"
  text-muted: "#64748b"
  border-default: "#e2e8f0"
  border-strong: "#cbd5e1"
  status-ok-bg: "#dcfce7"
  status-ok-text: "#166534"
  status-warn-bg: "#fef3c7"
  status-warn-text: "#92400e"
  status-danger: "#dc2626"
typography:
  display:
    fontFamily: "SF Pro Display, Inter, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.18
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "SF Pro Display, Inter, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.015em"
  title:
    fontFamily: "SF Pro Display, Inter, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.35
  body:
    fontFamily: "SF Pro Display, Inter, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.58
  label:
    fontFamily: "SF Pro Display, Inter, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.35
rounded:
  frame: "12px"
  card: "8px"
  control: "6px"
  badge: "4px"
  flush: "0px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "36px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface-white}"
    rounded: "{rounded.control}"
    padding: "0 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.primary-deep}"
    textColor: "{colors.surface-white}"
  button-gold:
    backgroundColor: "{colors.accent-gold}"
    textColor: "{colors.primary-ink}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "42px"
  button-gold-hover:
    backgroundColor: "{colors.accent-gold-hover}"
    textColor: "{colors.primary-ink}"
  card-surface:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.card}"
    padding: "20px"
  input-field:
    backgroundColor: "{colors.surface-white}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.control}"
    padding: "0 12px"
    height: "38px"
---

## Overview

**Đăng ký Sự kiện & Truyền thông** là cổng dịch vụ trực tuyến chính thức của **Trung tâm Thông tin - Truyền thông (ICC)** — **Đại học Công nghiệp TP. Hồ Chí Minh (IUH)**, phục vụ giảng viên, khoa/viện và doanh nghiệp đặt lịch mặt bằng sự kiện, đăng ký phát sóng Màn hình LED Nhà H, đặt lịch chụp hình sự kiện và tra cứu lịch công tác, đồng thời kết nối khu vực điều hành & báo cáo nội bộ (`/admin/`).

Thiết kế tuân thủ **Quy chuẩn nhận diện thương hiệu IUH** (QĐ 3186/QĐ-ĐHCN ngày 03/10/2025, Sổ tay 20/11/2025 và QĐ 688/QĐ-ĐHCN ngày 18/03/2026), theo phong cách hành chính học đường hiện đại: sáng rõ, dứt khoát, ưu tiên thao tác trực tiếp thay vì phô diễn trang trí.

## Colors

- **Bộ màu chính thức (Bắt buộc):**
  - `IUH Dark Blue` (`#21409a`): Màu chủ đạo cho Header, tiêu đề mục, nút chính, đường viền nhấn và thanh Topbar (`#0f2156` → `#21409a`).
  - `IUH Yellow` (`#fdb924`): Màu nhấn duy nhất cho đường chỉ vàng Header (`3px`), nút CTA chính trên Hero, gạch chân/điểm nhấn biểu tượng và trạng thái cảnh báo nhẹ.
  - `IUH White` (`#ffffff`): Nền thẻ nội dung, khu vực bảng lịch và chữ âm bản trên nền xanh IUH.
- **Bộ màu bổ trợ (Dùng cho phân hệ, đồ họa & thống kê — không dùng màu ngoài bảng):**
  - `Sky Blue` (`#8ed8f8`): Nhấn phụ cho phân hệ kỹ thuật / biểu đồ phụ.
  - `Green Sheen` (`#75c7a3`): Nhấn phụ cho phân hệ Chụp hình sự kiện / trạng thái hoàn tất nhẹ nhàng.
  - `Light Yellow` (`#ffe293`): Điểm nhấn chữ sáng trên nền xanh đậm (`#0f2156`).
- **Màu trung tính & Trạng thái ngữ nghĩa:**
  - Nền tổng thể `#f4f7fb`, nền phụ `#f8fafc`, chữ chính `#0f172a`, chữ phụ `#475569` (luôn đạt tỷ lệ tương phản `>= 4.5:1`), đường viền mảnh `1px solid #e2e8f0`.
  - Nhãn trạng thái bảng dữ liệu: Đã duyệt (`#dcfce7` / `#166534`), Chờ duyệt (`#fef3c7` / `#92400e`), Từ chối/Lỗi (`#dc2626`).

## Typography

- **Hệ font chính:** `'SF Pro Display'` (nạp cục bộ từ `/fonts/SFProDisplay-*.woff2`, các mức `400`, `500`, `600`, `700`), fallback hệ thống `-apple-system, BlinkMacSystemFont, Inter, sans-serif`. Không nhúng thêm font monospace thứ 3 cho số liệu công khai.
- **Chữ số thẳng cột:** Áp dụng `font-variant-numeric: tabular-nums` cho toàn bộ ngày tháng, khung giờ (`07:30–11:00`), mã hồ sơ và số đếm thống kê.
- **Tối ưu tiếng Việt:** Tiêu đề hiển thị giữ `line-height >= 1.18`; đoạn văn mô tả giữ `line-height >= 1.55` và chiều rộng tối đa `60ch` để không chạm dấu thanh.
- **Danh xưng chuẩn trên giao diện:** Sử dụng **`ĐẠI HỌC CÔNG NGHIỆP TP. HỒ CHÍ MINH`** và **`TRUNG TÂM THÔNG TIN - TRUYỀN THÔNG (ICC)`** (theo quy ước từ 11/12/2026).

## Layout

- **Cấu trúc khung công khai:**
  1. `TopBar` (`height: 30px`): Liên kết nhanh bên trái (`IUH · ICC · eOffice`); bên phải ẩn hoàn toàn khi chưa đăng nhập, chỉ hiển thị menu chữ phẳng `Nghiệp vụ ICC ▾` khi cán bộ đã xác thực qua `/gate-icc/`.
  2. `Sticky Header`: 1 tầng duy nhất gồm Logo đơn vị chuẩn bên trái và tối đa 3 nhóm dịch vụ công khai bên phải (`Mặt bằng sự kiện`, `Màn hình LED`, `Chụp hình sự kiện`), viền dưới `3px solid #fdb924`.
  3. `Hero` + `Khu dịch vụ` + `Lịch 2 cột song song`: Chiều rộng khung tối đa `1180px`, `padding: 0 20px` (desktop) và `0 14px` (mobile `<= 640px`).
- **Tính sẵn sàng ngay lập tức:** Các khối nội dung và bảng lịch hiển thị trực tiếp, không dùng hiệu ứng trượt ẩn hiện khi cuộn trang.

## Elevation & Depth

- Giữ bề mặt phẳng, sạch, tách lớp chủ yếu bằng màu nền (`#f4f7fb` vs `#ffffff`) và đường viền `1px solid #e2e8f0`.
- Chỉ dùng bóng đổ tinh tế cho menu thả xuống (`0 18px 42px rgba(15, 33, 86, 0.2)`) và trạng thái hover nhẹ (`0 6px 18px rgba(15, 33, 86, 0.06)`). Không dùng bóng đổ gắt kiểu neobrutalist hoặc viền phát sáng quanh hộp tĩnh.

## Shapes

Áp dụng nghiêm ngặt thang phân cấp bo góc **5 nấc (`12 / 8 / 6 / 4 / 0px`)**:
- `12px`: Khung bao lớn nhất ngoài cùng (Root Panel, Mega-menu wrapper, Modal dialog chính). **Cấm bo `20px+` kiểu bong bóng.**
- `8px`: Thẻ dịch vụ, bảng lịch, hộp nội dung bên trong.
- `6px`: Toàn bộ phần tử điều khiển (Button, Input, Select, Segmented tabs container, Dropdown card).
- `4px`: Thẻ trạng thái bảng dữ liệu (`Đã duyệt`, `Chờ duyệt`), nút tab con bên trong segmented control.
- `0px`: Mép trên/dưới tiếp xúc trực tiếp với cạnh màn hình (Topbar, Header, Footer, Bảng ma trận lịch).

## Components

- **Logo đơn vị:** Đặt nguyên bản ở góc trên bên trái Header; không xoay nghiêng, không đổi màu, không bóng đổ, không thêm viền/khung bao quanh.
- **Nút hành động (Buttons):** Mỗi khối dịch vụ giữ **1 nút chính** (`#21409a` hoặc `#fdb924` trên nền Hero tối) kèm **1 liên kết chữ phụ** (`Sơ đồ mặt bằng →`), tránh xếp thành dãy nhiều nút viền ngang hàng.
- **Bề mặt trình duyệt:** Bôi đen chữ (`::selection`) dùng nền `#21409a` / chữ `#ffffff` (và vàng `#fdb924` / `#0f2156` trên vùng nền tối); focus bàn phím luôn hiện rõ với `outline: 2px solid #21409a`.
- **Chuyển động (Motion):** Chỉ dùng cho tương tác trực tiếp của người dùng (mở mega-menu, đổi tab, hover nút `140ms–200ms` theo `cubic-bezier(0.16, 1, 0.3, 1)`), nêu rõ thuộc tính transition (`background-color`, `border-color`, `color`, `transform`) thay vì `transition: all`, và tôn trọng `@media (prefers-reduced-motion: reduce)`.

## Do's and Don'ts

- **Nên (Do's):**
  - Dùng đúng bảng màu IUH (`#21409A`, `#FDB924`, `#8ED8F8`, `#75C7A3`) và icon SVG đơn sắc đồng bộ nét vẽ (`strokeWidth: 1.9–2.1`).
  - Dùng chữ đơn giản, đi thẳng công năng (*"Tra cứu"*, *"Đăng ký sự kiện"*, *"Xem lịch 22 vị trí"*).
  - Khóa `tabular-nums` cho mọi ngày giờ và số đếm.
- **Không nên (Don'ts):**
  - **Không** thêm vạch trang trí, chữ nhỏ in hoa (`eyebrow`/`kicker`) phía trên tiêu đề `H1`/`H2`.
  - **Không** đóng khung badge/chip xám cho thông số tĩnh; chỉ giữ nhãn nền màu cho **trạng thái xử lý thực** (`Đã duyệt`, `Chờ duyệt`).
  - **Không** chèn dải ô KPI lặp lại số liệu đã có ở bảng ngay bên dưới.
  - **Không** đặt hiệu ứng quét sáng (`shimmer`) chạy lặp vô hạn hoặc trượt ẩn hiện khi cuộn trên cổng dịch vụ hành chính.
  - **Không** lồng khung bo tròn vào trong khung bo tròn khác, và không dùng `border-radius >= 16px` cho dialog/button/input.
