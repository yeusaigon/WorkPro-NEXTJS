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
    label: 'Chụp hình sự kiện & đoàn công tác',
    shortLabel: 'Chụp hình',
    optgroup: 'Truyền thông & Media',
    sectionTitle: '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
    order: 1,
  },
  {
    id: 'tin_bai',
    label: 'Bài viết tin tức website trường',
    shortLabel: 'Tin bài',
    optgroup: 'Truyền thông & Media',
    sectionTitle: '1. Hoạt động truyền thông (Chụp hình & Tin bài)',
    order: 2,
  },
  {
    id: 'tuyen_sinh',
    label: 'Hoạt động hỗ trợ tuyển sinh',
    shortLabel: 'Tuyển sinh',
    optgroup: 'Tuyển sinh & Hướng nghiệp',
    sectionTitle: '2. Hoạt động hỗ trợ tuyển sinh',
    order: 3,
  },
  {
    id: 'tot_nghiep',
    label: 'Chụp hình Lễ tốt nghiệp & Sự kiện trường',
    shortLabel: 'Tốt nghiệp',
    optgroup: 'Sự kiện trường',
    sectionTitle: '3. Tổ chức sự kiện tại trường (Chụp hình tốt nghiệp)',
    order: 4,
  },
  {
    id: 'phoi_hop',
    label: 'Phối hợp với các đơn vị trong trường',
    shortLabel: 'Phối hợp',
    optgroup: 'Phối hợp đơn vị',
    sectionTitle: '4. Hoạt động phối hợp với các đơn vị trong trường',
    order: 5,
  },
  {
    id: 'thiet_bi',
    label: 'Quản trị thiết bị, Studio & Kỹ thuật',
    shortLabel: 'Thiết bị & Studio',
    optgroup: 'Kỹ thuật & Quản trị',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 6,
  },
  {
    id: 'dang_vien',
    label: 'Công tác Đảng viên & Chi bộ',
    shortLabel: 'Đảng & Chi bộ',
    optgroup: 'Công tác đoàn thể',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 7,
  },
  {
    id: 'sang_kien',
    label: 'Sáng kiến, giải pháp phát triển',
    shortLabel: 'Sáng kiến',
    optgroup: 'Kỹ thuật & Quản trị',
    sectionTitle: '5. Công tác Đảng viên & các hoạt động khác',
    order: 8,
  },
  {
    id: 'ke_hoach',
    label: 'Kế hoạch công tác tháng tới',
    shortLabel: 'Kế hoạch',
    optgroup: 'Kế hoạch & Việc khác',
    sectionTitle: 'Kế hoạch công tác tháng tới',
    order: 9,
  },
  {
    id: 'khac',
    label: 'Công việc thường xuyên khác',
    shortLabel: 'Việc khác',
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
