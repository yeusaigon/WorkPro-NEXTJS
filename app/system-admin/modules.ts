export type SystemIconKey =
  | 'overview'
  | 'users'
  | 'units'
  | 'config'
  | 'shield'
  | 'logs'
  | 'database';

export type SystemModuleDef = {
  id: string;
  href: string;
  label: string;
  groupTitle: string;
  summary: string;
  icon: SystemIconKey;
};

export type SystemNavGroup = {
  title: string;
  items: SystemModuleDef[];
};

/**
 * Danh sách tập trung các module điều khiển cấp cao trong /system-admin/.
 * Để mở rộng thêm module mới về sau: thêm cấu hình vào đây và tạo trang tại app/system-admin/<module>/page.tsx.
 */
export const SYSTEM_MODULES: readonly SystemModuleDef[] = [
  {
    id: 'overview',
    href: '/system-admin/',
    label: 'Tổng quan Hệ thống',
    groupTitle: 'Điều hành Hệ thống',
    summary: 'Theo dõi trạng thái vận hành, thông số cấu hình hiện hành và điều hướng nhanh sang từng module.',
    icon: 'overview',
  },
  {
    id: 'users',
    href: '/system-admin/users/',
    label: 'Quản lý Người dùng',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Cấp tài khoản hoten@iuh.edu.vn, đặt mật khẩu ban đầu, phân quyền phân hệ và khóa/mở quyền truy cập.',
    icon: 'users',
  },
  {
    id: 'units',
    href: '/system-admin/units/',
    label: 'Danh mục Khoa / Viện',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Quản lý danh sách Khoa, Viện, Phòng ban, Trung tâm IUH dùng chung trên các biểu mẫu đăng ký và điều hành.',
    icon: 'units',
  },
  {
    id: 'config',
    href: '/system-admin/config/',
    label: 'Cấu hình Hệ thống',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Điều chỉnh Trang chủ, Tin chạy, Footer, Lịch Google Sheet, Quy chế Sự kiện DN, Màn hình LED và EmailJS.',
    icon: 'config',
  },
  {
    id: 'permissions',
    href: '/system-admin/permissions/',
    label: 'Phân quyền & Bảo mật',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Quản lý danh sách Google Allowlist, xác thực phiên Super Admin và ma trận RBAC Firestore Rules.',
    icon: 'shield',
  },
  {
    id: 'logs',
    href: '/system-admin/logs/',
    label: 'Nhật ký Vận hành',
    groupTitle: 'Giám sát & Dữ liệu',
    summary: 'Tra cứu nhật ký thao tác hệ thống theo thời gian thực từ collection icc_event_activity_logs.',
    icon: 'logs',
  },
  {
    id: 'data',
    href: '/system-admin/data/',
    label: 'Quản trị Dữ liệu',
    groupTitle: 'Giám sát & Dữ liệu',
    summary: 'Công cụ kiểm soát, dọn dẹp và khởi tạo lại dữ liệu cá nhân theo cơ chế xác nhận 2 lớp.',
    icon: 'database',
  },
];

export const SYSTEM_NAV_GROUPS: SystemNavGroup[] = [
  'Điều hành Hệ thống',
  'Cấu hình & Bảo mật',
  'Giám sát & Dữ liệu',
].map((title) => ({
  title,
  items: SYSTEM_MODULES.filter((m) => m.groupTitle === title),
}));
