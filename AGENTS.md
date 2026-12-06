# Project Rules & Guidelines - ICC WorkFlow

## 1. Mandatory Worklog Rule (Bắt buộc cập nhật Nhật ký công việc)
- **LUÔN LUÔN ghi chép đầy đủ vào `WORKLOG.md`** ngay sau khi hoàn thành bất kỳ một tính năng, cập nhật, tinh chỉnh giao diện hay sửa lỗi nào.
- Ghi chép rõ ràng: Mục số thứ tự, vấn đề người dùng yêu cầu, giải pháp kỹ thuật, danh sách tệp thay đổi và kết quả kiểm thử.

## 2. Design Standards (Quy chuẩn thiết kế giao diện)
- **Tuyệt đối KHÔNG sử dụng emoji** trong mã nguồn, giao diện web UI và tin nhắn trao đổi.
- Thiết kế theo triết lý tinh giản, hiện đại (Google / Apple), phân cấp thị giác rõ ràng, sạch sẽ, không rối mắt.
- Tông màu chủ đạo là xanh Cobalt Studio (`#0256c7`, `#0284c7`) đồng bộ nhận diện của Trung tâm Thông tin - Truyền thông (ICC), Trường Đại học Công nghiệp TP.HCM (IUH).

## 3. Git Protocol
- Chỉ tạo commit cục bộ (Local Git) với thông điệp rõ ràng theo chuẩn Conventional Commits.
- **Tuyệt đối KHÔNG tự ý `git push`** trừ khi người dùng đưa ra yêu cầu rõ ràng.

## 4. Quality Assurance & Build
- Luôn kiểm tra tính toàn vẹn bằng TypeScript (`tsc --noEmit`) và Next.js production build (`npm run build`) trước khi phản hồi người dùng.

## 5. URL & Routing Standard for Tabs (Mỗi Tab là một URL riêng biệt)
- **KHÔNG dùng `useState` thuần chỉ nằm trong bộ nhớ** cho các giao diện chia tab (cả trang công khai lẫn trang quản trị `/admin/*`, `/system-admin/*`).
- **Mỗi tab phải gắn với một URL riêng biệt** để người dùng dễ dàng sao chép chia sẻ đường dẫn, giữ nguyên tab khi tải lại trang (F5) và hỗ trợ điều hướng Back/Forward của trình duyệt:
  - Dùng **route tĩnh riêng hoặc dynamic segment với `generateStaticParams`** (ví dụ `/system-admin/config/`, `/admin/report/photo/`) khi mỗi tab là một màn hình/module độc lập.
  - Dùng **URL query parameter** (`?tab=<slug>`, kết hợp các tham số lọc quan trọng như `&year=...&month=...`) đồng bộ qua `useSearchParams()` + `useRouter()` (`push`/`replace` với `{ scroll: false }`) khi các tab dùng chung luồng dữ liệu thời gian thực trên một trang (ví dụ `/su-kien/?tab=map`, `/admin/business/?tab=stats`).

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
