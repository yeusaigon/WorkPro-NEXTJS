/**
 * Danh mục chuẩn phân loại công việc theo khuôn Báo cáo tháng ICC - IUH
 * Trung tâm Thông tin - Truyền thông (ICC) - Trường ĐH Công nghiệp TP.HCM
 */

export interface ICCCategory {
  id: string;
  label: string;
  shortLabel: string;
  optgroup: string;
  sectionTitle: string;
  order: number;
}

export const ICC_CATEGORIES: ICCCategory[] = [
  {
    id: 'chup_hinh',
    label: '📸 1. Chụp hình sự kiện & đoàn công tác',
    shortLabel: '📸 Chụp hình',
    optgroup: '1. Hoạt động truyền thông',
    sectionTitle: '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
    order: 1,
  },
  {
    id: 'tin_bai',
    label: '✍️ 1. Bài viết tin tức đăng website trường',
    shortLabel: '✍️ Tin bài',
    optgroup: '1. Hoạt động truyền thông',
    sectionTitle: '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
    order: 2,
  },
  {
    id: 'tuyen_sinh',
    label: '🎯 2. Hoạt động hỗ trợ tuyển sinh',
    shortLabel: '🎯 Tuyển sinh',
    optgroup: '2. Tuyển sinh',
    sectionTitle: '2. Hoạt động hỗ trợ tuyển sinh',
    order: 3,
  },
  {
    id: 'tot_nghiep',
    label: '🎓 3. Chụp hình Lễ tốt nghiệp & Sự kiện trường',
    shortLabel: '🎓 Tốt nghiệp',
    optgroup: '3. Sự kiện & Lễ tốt nghiệp',
    sectionTitle: '3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)',
    order: 4,
  },
  {
    id: 'phoi_hop',
    label: '🤝 4. Hoạt động phối hợp với các đơn vị',
    shortLabel: '🤝 Phối hợp',
    optgroup: '4. Phối hợp đơn vị',
    sectionTitle: '4. Hoạt động phối hợp với các đơn vị trong trường',
    order: 5,
  },
  {
    id: 'dang_vien',
    label: '🚩 5. Công tác Đảng viên & Chi bộ',
    shortLabel: '🚩 Đảng viên',
    optgroup: '5. Đảng viên & Việc khác',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 6,
  },
  {
    id: 'thiet_bi',
    label: '🛠️ 5. Quản trị thiết bị, Studio & Kỹ thuật',
    shortLabel: '🛠️ Thiết bị',
    optgroup: '5. Đảng viên & Việc khác',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 7,
  },
  {
    id: 'sang_kien',
    label: '💡 5. Sáng kiến, giải pháp phát triển',
    shortLabel: '💡 Sáng kiến',
    optgroup: '5. Đảng viên & Việc khác',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 8,
  },
  {
    id: 'ke_hoach',
    label: '📅 Kế hoạch công tác tháng tới',
    shortLabel: '📅 Kế hoạch',
    optgroup: 'Kế hoạch & Việc khác',
    sectionTitle: 'Kế hoạch công tác tháng tới',
    order: 9,
  },
  {
    id: 'khac',
    label: '📌 Công việc thường xuyên / Việc khác',
    shortLabel: '📌 Việc khác',
    optgroup: 'Kế hoạch & Việc khác',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 10,
  },
];

export const ICC_DEFAULT_SECTIONS = [
  '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
  '2. Hoạt động hỗ trợ tuyển sinh',
  '3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)',
  '4. Hoạt động phối hợp với các đơn vị trong trường',
  '5. Công tác Đảng viên & các hoạt động khác',
];

/** Lấy tên hiển thị đầy đủ của nhóm */
export function getICCCategoryLabel(id?: string): string {
  if (!id) return '';
  const item = ICC_CATEGORIES.find((c) => c.id === id);
  return item ? item.label : id;
}

/** Lấy nhãn ngắn gọn hiển thị trên chip/badge thẻ công việc */
export function getICCCategoryShortLabel(id?: string): string {
  if (!id) return '';
  const item = ICC_CATEGORIES.find((c) => c.id === id);
  return item ? item.shortLabel : id;
}

/** Lấy tiêu đề mục báo cáo tương ứng */
export function getICCSectionTitle(id?: string): string {
  if (!id) return '1. Hoạt động truyền thông (Chụp hình & Tin bài)';
  const item = ICC_CATEGORIES.find((c) => c.id === id);
  return item ? item.sectionTitle : '1. Hoạt động truyền thông (Chụp hình & Tin bài)';
}
