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
    label: 'Tổng quan',
    groupTitle: 'Điều hành',
    summary: 'Xem nhanh trạng thái cổng, cấu hình chung và nhật ký gần đây.',
    icon: 'overview',
  },
  {
    id: 'users',
    href: '/system-admin/users/',
    label: 'Người dùng',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Cấp tài khoản @iuh.edu.vn, đặt mật khẩu ban đầu và khóa/mở quyền truy cập.',
    icon: 'users',
  },
  {
    id: 'units',
    href: '/system-admin/units/',
    label: 'Khoa / Viện',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Cập nhật danh sách Khoa, Viện, Phòng ban, Trung tâm dùng chung trên biểu mẫu.',
    icon: 'units',
  },
  {
    id: 'config',
    href: '/system-admin/config/',
    label: 'Cấu hình hệ thống',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Chỉnh trang chủ, nguồn Google Sheet, quy chế sự kiện, LED, chụp hình và EmailJS.',
    icon: 'config',
  },
  {
    id: 'permissions',
    href: '/system-admin/permissions/',
    label: 'Phân quyền',
    groupTitle: 'Cấu hình & Bảo mật',
    summary: 'Xem danh sách email Super Admin và quyền truy cập theo từng nhóm tài khoản.',
    icon: 'shield',
  },
  {
    id: 'logs',
    href: '/system-admin/logs/',
    label: 'Nhật ký',
    groupTitle: 'Giám sát & Dữ liệu',
    summary: 'Tra cứu lịch sử thao tác hệ thống gần đây.',
    icon: 'logs',
  },
  {
    id: 'data',
    href: '/system-admin/data/',
    label: 'Dữ liệu',
    groupTitle: 'Giám sát & Dữ liệu',
    summary: 'Xóa việc cá nhân của tài khoản hiện tại và xem tóm tắt dữ liệu hệ thống.',
    icon: 'database',
  },
];

export const SYSTEM_NAV_GROUPS: SystemNavGroup[] = [
  'Điều hành',
  'Cấu hình & Bảo mật',
  'Giám sát & Dữ liệu',
].map((title) => ({
  title,
  items: SYSTEM_MODULES.filter((m) => m.groupTitle === title),
}));
