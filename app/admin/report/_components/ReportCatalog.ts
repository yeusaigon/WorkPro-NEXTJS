export type ReportSectionId =
  | 'personal'
  | 'business'
  | 'led'
  | 'photo'
  | 'news'
  | 'union';

export interface ReportCatalogItem {
  id: ReportSectionId;
  href: string;
  label: string;
  scopeNote: string;
  outputs: string[];
}

export const REPORT_CATALOG: ReportCatalogItem[] = [
  {
    id: 'personal',
    href: '/admin/report/personal/',
    label: 'Báo cáo Cá nhân',
    scopeNote: 'Mục I–V từ Việc cá nhân & Nhật ký',
    outputs: ['Word', 'In A4'],
  },
  {
    id: 'business',
    href: '/admin/report/business/',
    label: 'Sự kiện Doanh nghiệp',
    scopeNote: 'Mặt bằng đặt bàn/Booth, Điều 9 & đối tác',
    outputs: ['Word', 'Excel'],
  },
  {
    id: 'led',
    href: '/admin/report/led/',
    label: 'Màn hình LED',
    scopeNote: 'Lịch trình chiếu Nhà H, thời lượng & đơn vị',
    outputs: ['Word', 'Excel'],
  },
  {
    id: 'photo',
    href: '/admin/report/photo/',
    label: 'Nhiếp ảnh Sự kiện',
    scopeNote: 'Lịch tác nghiệp Google Sheet & album ảnh',
    outputs: ['Word', 'Mục I.1'],
  },
  {
    id: 'news',
    href: '/admin/report/news/',
    label: 'Website & Truyền thông',
    scopeNote: 'Tin bài, lượt xem trên iuh.edu.vn',
    outputs: ['Excel', 'Word'],
  },
  {
    id: 'union',
    href: '/admin/report/union/',
    label: 'Hoạt động Công đoàn',
    scopeNote: 'Sinh hoạt, chăm lo, kinh phí & đoàn viên',
    outputs: ['Word', 'Mục I.5'],
  },
];

export const REPORT_CATALOG_MAP: Record<ReportSectionId, ReportCatalogItem> =
  REPORT_CATALOG.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<ReportSectionId, ReportCatalogItem>,
  );
