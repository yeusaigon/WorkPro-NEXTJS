import type {
  EventBookingStatus,
  EventComplianceChecklist,
  EventLocationSpec,
  EventNotificationConfig,
  EventSetupFormat,
  PostEventStatus,
} from './event-booking-types';

export const ICC_EVENT_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/1RAm-KdFTL0UsPaBShRwj3zrEmuOoGAsq?usp=sharing';

export const ICC_REGULATION_PDF_URL =
  'https://media.iuh.edu.vn/Media/1_eOffice_IUH/EOffice/ThongBao/202503/Documents/qd-919-2025-20250327042405-e.pdf';

export interface MatrixColumnGroup {
  cluster: string;
  capacityHint?: string;
  columns: Array<{
    id: string;
    label: string;
  }>;
}

export const BAN_BOOTH_MATRIX_GROUPS: MatrixColumnGroup[] = [
  {
    cluster: 'NHÀ H',
    capacityHint: 'Tối đa 02 bàn 1,2x2m',
    columns: [
      { id: 'nha_h_a', label: 'Phía nhà A' },
      { id: 'nha_h_b', label: 'Phía nhà B' },
    ],
  },
  {
    cluster: 'NHÀ D',
    capacityHint: 'Tối đa 02 bàn 1,2x2m',
    columns: [
      { id: 'nha_d_x', label: 'Phía nhà X' },
      { id: 'nha_d_vhsv', label: 'Phía VHSV' },
    ],
  },
  {
    cluster: 'NHÀ F',
    capacityHint: 'Tối đa 02 bàn 1,2x2m',
    columns: [
      { id: 'nha_f_vhsv', label: 'Phía VHSV' },
      { id: 'nha_f_c', label: 'Phía nhà C' },
    ],
  },
  {
    cluster: 'NHÀ VHSV',
    capacityHint: '02 bàn hoặc 01 booth',
    columns: [
      { id: 'vhsv_d', label: 'Phía nhà D' },
      { id: 'vhsv_f', label: 'Phía nhà F' },
    ],
  },
  {
    cluster: 'SỰ KIỆN',
    capacityHint: 'Khu tập trung',
    columns: [
      { id: 'sk_a7', label: 'Sân A7' },
      { id: 'sk_e4', label: 'Sân E4' },
    ],
  },
  {
    cluster: 'NVD',
    capacityHint: 'CS NV.Dung',
    columns: [{ id: 'nvd', label: 'CS NV.Dung' }],
  },
  {
    cluster: 'NHÀ E',
    capacityHint: 'Booth 3x3m',
    columns: [{ id: 'nha_e_thang_cuon', label: 'Đầu thang cuốn' }],
  },
];

export const BACKDROP_MATRIX_GROUPS: MatrixColumnGroup[] = [
  {
    cluster: 'NHÀ H',
    columns: [
      { id: 'bd_h_sanh', label: 'Sảnh chính' },
      { id: 'bd_h_alu', label: 'Tường Alu (B)' },
    ],
  },
  {
    cluster: 'NHÀ E',
    columns: [
      { id: 'bd_e_xeo_b', label: 'Xéo (Nhà B)' },
      { id: 'bd_e_giua', label: 'Giữa' },
      { id: 'bd_e_xeo_f', label: 'Xéo (Nhà F)' },
    ],
  },
  {
    cluster: 'NHÀ D',
    columns: [
      { id: 'bd_d_alu', label: 'Tường Alu (E)' },
      { id: 'bd_d_cauthang', label: 'Cầu thang (VHSV)' },
    ],
  },
  {
    cluster: 'NHÀ XE TT',
    columns: [
      { id: 'bd_xe_f', label: 'Phía nhà F' },
      { id: 'bd_xe_h', label: 'Phía nhà H' },
    ],
  },
  {
    cluster: 'NHÀ B',
    columns: [{ id: 'bd_b_nc3', label: 'Vách NC3' }],
  },
];

export const EVENT_SLOTS_COLLECTION = 'icc_event_slots';
export const EVENT_REGISTRATIONS_COLLECTION = 'icc_event_registrations';
export const EVENT_CONFIG_COLLECTION = 'icc_event_config';
export const EVENT_CONFIG_DOC_ID = 'notification';
export const EVENT_LOGS_COLLECTION = 'icc_event_activity_logs';

export const EVENT_LOCATIONS: EventLocationSpec[] = [
  // Nhóm Đặt Bàn / Booth (12 vị trí từ Google Sheet 'Đặt bàn')
  {
    id: 'nha_h_a',
    name: 'Nhà H — Phía nhà A',
    shortName: 'Nhà H (Phía A)',
    cluster: 'Nhà H',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà A',
  },
  {
    id: 'nha_h_b',
    name: 'Nhà H — Phía nhà B',
    shortName: 'Nhà H (Phía B)',
    cluster: 'Nhà H',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà B',
  },
  {
    id: 'nha_d_x',
    name: 'Nhà D — Phía nhà X',
    shortName: 'Nhà D (Phía X)',
    cluster: 'Nhà D',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà X',
  },
  {
    id: 'nha_d_vhsv',
    name: 'Nhà D — Phía nhà VHSV',
    shortName: 'Nhà D (Phía VHSV)',
    cluster: 'Nhà D',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà VHSV',
  },
  {
    id: 'nha_f_vhsv',
    name: 'Nhà F — Phía nhà VHSV',
    shortName: 'Nhà F (Phía VHSV)',
    cluster: 'Nhà F',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà VHSV',
  },
  {
    id: 'nha_f_c',
    name: 'Nhà F — Phía nhà C',
    shortName: 'Nhà F (Phía C)',
    cluster: 'Nhà F',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m)',
    maxTables: 2,
    dimensions: '1,2 x 2m / bàn',
    legacyColumnLabel: 'Phía nhà C',
  },
  {
    id: 'vhsv_d',
    name: 'Nhà VHSV — Phía nhà D',
    shortName: 'VHSV (Phía D)',
    cluster: 'Nhà VHSV',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m) hoặc 01 booth',
    maxTables: 2,
    dimensions: '1,2 x 2m hoặc 01 booth',
    legacyColumnLabel: 'Phía nhà D',
  },
  {
    id: 'vhsv_f',
    name: 'Nhà VHSV — Phía nhà F',
    shortName: 'VHSV (Phía F)',
    cluster: 'Nhà VHSV',
    spaceCategory: 'ban_booth',
    capacityRule: 'Tối đa 02 bàn (1,2 x 2m) hoặc 01 booth',
    maxTables: 2,
    dimensions: '1,2 x 2m hoặc 01 booth',
    legacyColumnLabel: 'Phía nhà F',
  },
  {
    id: 'sk_a7',
    name: 'Khu vực Sự kiện — Sân A7',
    shortName: 'Sự kiện A7',
    cluster: 'Sự kiện',
    spaceCategory: 'ban_booth',
    capacityRule: 'Khu vực sự kiện / Gian hàng tập trung',
    dimensions: 'Theo phương án được duyệt',
    legacyColumnLabel: 'A7',
  },
  {
    id: 'sk_e4',
    name: 'Khu vực Sự kiện — E4',
    shortName: 'Sự kiện E4',
    cluster: 'Sự kiện',
    spaceCategory: 'ban_booth',
    capacityRule: 'Khu vực sự kiện / Gian hàng tập trung',
    dimensions: 'Theo phương án được duyệt',
    legacyColumnLabel: 'E4',
  },
  {
    id: 'nvd',
    name: 'Cơ sở Nguyễn Văn Dung (NVD)',
    shortName: 'CS NV.Dung (NVD)',
    cluster: 'NVD',
    spaceCategory: 'ban_booth',
    capacityRule: 'Cơ sở Nguyễn Văn Dung · Theo phương án được duyệt',
    legacyColumnLabel: 'NVD',
  },
  {
    id: 'nha_e_thang_cuon',
    name: 'Trước/Sau Nhà E — Cạnh đầu thang cuốn',
    shortName: 'Nhà E (Thang cuốn)',
    cluster: 'Nhà E',
    spaceCategory: 'ban_booth',
    capacityRule: 'Booth 3x3m',
    maxTables: 1,
    dimensions: 'Booth 3 x 3m',
    legacyColumnLabel: 'Cạnh đầu thang cuốn',
  },

  // Nhóm Đặt Backdrop (10 vị trí từ Google Sheet 'Đặt Backdrop')
  {
    id: 'bd_h_sanh',
    name: 'Backdrop Nhà H — Sảnh chính',
    shortName: 'BD Nhà H (Sảnh chính)',
    cluster: 'Nhà H',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Sảnh chính',
  },
  {
    id: 'bd_h_alu',
    name: 'Backdrop Nhà H — Tường Alu (Hướng nhà B)',
    shortName: 'BD Nhà H (Tường Alu)',
    cluster: 'Nhà H',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Tường Alu(Hướng nhà B)',
  },
  {
    id: 'bd_e_xeo_b',
    name: 'Backdrop Nhà E — Xéo (Hướng nhà B)',
    shortName: 'BD Nhà E (Xéo nhà B)',
    cluster: 'Nhà E',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Xéo(Hướng nhà B)',
  },
  {
    id: 'bd_e_giua',
    name: 'Backdrop Nhà E — Giữa',
    shortName: 'BD Nhà E (Giữa)',
    cluster: 'Nhà E',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Giữa',
  },
  {
    id: 'bd_e_xeo_f',
    name: 'Backdrop Nhà E — Xéo (Hướng nhà F)',
    shortName: 'BD Nhà E (Xéo nhà F)',
    cluster: 'Nhà E',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Xéo(Hướng nhà F)',
  },
  {
    id: 'bd_d_alu',
    name: 'Backdrop Nhà D — Tường Alu (Hướng nhà E)',
    shortName: 'BD Nhà D (Tường Alu)',
    cluster: 'Nhà D',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Tường Alu(Hướng nhà E)',
  },
  {
    id: 'bd_d_cauthang',
    name: 'Backdrop Nhà D — Cầu thang (Hướng Nhà VHSV)',
    shortName: 'BD Nhà D (Cầu thang)',
    cluster: 'Nhà D',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Cầu thang(Hướng Nhà VHSV)',
  },
  {
    id: 'bd_xe_f',
    name: 'Backdrop Nhà xe Trung tâm — Phía nhà F',
    shortName: 'BD Nhà xe (Phía F)',
    cluster: 'Nhà xe Trung tâm',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Phía nhà F',
  },
  {
    id: 'bd_xe_h',
    name: 'Backdrop Nhà xe Trung tâm — Phía nhà H',
    shortName: 'BD Nhà xe (Phía H)',
    cluster: 'Nhà xe Trung tâm',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Phía nhà H',
  },
  {
    id: 'bd_b_nc3',
    name: 'Backdrop Nhà B — Vách Phòng NC3',
    shortName: 'BD Nhà B (Vách NC3)',
    cluster: 'Nhà B',
    spaceCategory: 'backdrop',
    capacityRule: '01 cụm Backdrop',
    legacyColumnLabel: 'Vách Phòng NC3',
  },
];

export const LOCATION_MAP: Record<string, EventLocationSpec> = Object.fromEntries(
  EVENT_LOCATIONS.map((loc) => [loc.id, loc])
);

export const SETUP_FORMAT_LABELS: Record<EventSetupFormat, string> = {
  ban_12x20: 'Đặt bàn (tối đa 02 bàn 1,2 x 2m)',
  booth_3x3: 'Booth tiêu chuẩn (3 x 3m)',
  booth_lon: 'Booth quy mô lớn / Khu sự kiện',
  backdrop: 'Đặt Backdrop sân trường',
  ket_hop: 'Kết hợp Bàn / Booth & Backdrop',
};

export const STATUS_LABELS: Record<EventBookingStatus, string> = {
  pending: 'Chờ kiểm tra hồ sơ',
  coordinating: 'Đang lấy ý kiến đơn vị',
  submitted_bgh: 'Đang trình Ban Giám hiệu',
  approved: 'Đã duyệt tổ chức',
  completed: 'Đã nghiệm thu hoàn trả',
  rejected: 'Từ chối',
  cancelled: 'Đã hủy',
};

export const STATUS_STYLES: Record<
  EventBookingStatus,
  { bg: string; text: string; border: string }
> = {
  pending: { bg: '#fffbeb', text: '#92400e', border: '#fcd34d' },
  coordinating: { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' },
  submitted_bgh: { bg: '#f5f3ff', text: '#6d28d9', border: '#ddd6fe' },
  approved: { bg: '#f0fdf4', text: '#166534', border: '#86efac' },
  completed: { bg: '#f1f5f9', text: '#334155', border: '#cbd5e1' },
  rejected: { bg: '#fef2f2', text: '#991b1b', border: '#fecaca' },
  cancelled: { bg: '#f8fafc', text: '#64748b', border: '#e2e8f0' },
};

export const POST_EVENT_STATUS_LABELS: Record<PostEventStatus, string> = {
  pending: 'Chưa hậu kiểm',
  good: 'Hoàn trả sạch đẹp, đúng cam kết',
  reminder: 'Có nhắc nhở bằng văn bản',
  violation: 'Vi phạm / Tạm ngừng hợp tác',
};

export const DEFAULT_CHECKLIST: EventComplianceChecklist = {
  thuNgo: false,
  camKetAnToan: false,
  danhSachNhanSu: false,
  yKienPhongDichVu: false,
  yKienPhongQuanTri: false,
  yKienPhongKtx: false,
  toTrinhBgh: false,
  nghiemThuMatBang: false,
};

export const ICC_COORDINATOR_PRESETS = [
  'Phan Minh Trí',
  'Nguyễn Thị Thương',
  'Huỳnh Phú Vinh',
  'Hoàng (ICC)',
  'Tân (ICC)',
];

export const ACTIVE_LOCKING_STATUSES: EventBookingStatus[] = [
  'pending',
  'coordinating',
  'submitted_bgh',
  'approved',
];

export const DEFAULT_EVENT_NOTIFICATION_CONFIG: EventNotificationConfig = {
  enabled: false,
  provider: 'emailjs',
  recipientEmails: [],
  emailjsServiceId: '',
  emailjsTemplateStaffId: '',
  emailjsTemplateUserId: '',
  emailjsPublicKey: '',
  hotlinePhone: '(028) 38940 390 - Nội bộ 829 / 145',
  hotlineEmail: 'dhcn@iuh.edu.vn',
  zaloContacts: [
    { name: 'Trung tâm TT-TT (ICC)', phone: '02838940390', role: 'Điều phối sự kiện sân trường' },
  ],
  tenDayRuleMode: 'advisory',
  showHomeQuickLink: true,
  rulesSummary: [
    'Đơn vị tổ chức sự kiện tại sân trường cần gửi hồ sơ đăng ký tới Trung tâm Thông tin - Truyền thông (ICC) tối thiểu 10 ngày làm việc trước ngày dự kiến.',
    'Mỗi vị trí trong cùng một ngày/khung giờ chỉ tiếp nhận 01 hồ sơ đang xử lý hoặc đã duyệt; hệ thống tự động khóa trùng lịch để tránh chồng chéo mặt bằng.',
    'Doanh nghiệp có thi công, dùng nguồn điện, xe vận chuyển hoặc phát mẫu dùng thử (đồ ăn/thức uống) bắt buộc khai báo danh sách nhân sự (CCCD), danh sách thiết bị và cam kết an toàn, ATVSTP, PCCC.',
    'Nghiêm cấm bán vé, thu tiền vào cổng trái phép, ủy quyền cho bên thứ ba hoặc quảng bá sản phẩm trái quy định pháp luật và thuần phong mỹ tục.',
  ],
};

export function getLocationName(id: string): string {
  return LOCATION_MAP[id]?.name || id;
}

export function getLocationShortName(id: string): string {
  return LOCATION_MAP[id]?.shortName || id;
}

export function getTodayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function formatDisplayDate(isoDate?: string): string {
  if (!isoDate) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    const [y, m, d] = isoDate.slice(0, 10).split('-');
    return `${d}/${m}/${y}`;
  }
  return isoDate;
}

export function formatWeekdayVi(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  return days[d.getDay()] || '';
}

export function timeToMinutes(time?: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec((time || '').trim());
  if (!m) return 0;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

/**
 * Đếm số ngày làm việc (Thứ Hai - Thứ Sáu) từ fromIso đến targetIso (không tính ngày bắt đầu).
 */
export function countWorkingDaysBetween(fromIso: string, targetIso: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromIso) || !/^\d{4}-\d{2}-\d{2}$/.test(targetIso)) {
    return 0;
  }
  if (targetIso <= fromIso) return 0;
  const cur = new Date(`${fromIso}T00:00:00`);
  const end = new Date(`${targetIso}T00:00:00`);
  let count = 0;
  while (cur < end) {
    cur.setDate(cur.getDate() + 1);
    const day = cur.getDay();
    if (day !== 0 && day !== 6) {
      count += 1;
    }
  }
  return count;
}

export function expandDatesBetween(
  startIso: string,
  endIso: string,
  dayFilter: 'all' | 'weekdays' | 'weekends' = 'all',
  maxDays = 60
): string[] {
  if (!startIso || !endIso || endIso < startIso) return [];
  const res: string[] = [];
  const cur = new Date(`${startIso}T00:00:00`);
  const end = new Date(`${endIso}T00:00:00`);
  while (cur <= end && res.length < maxDays) {
    const day = cur.getDay();
    const keep =
      dayFilter === 'all' ||
      (dayFilter === 'weekdays' && day >= 1 && day <= 5) ||
      (dayFilter === 'weekends' && (day === 0 || day === 6));
    if (keep) {
      res.push(
        `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`
      );
    }
    cur.setDate(cur.getDate() + 1);
  }
  return res;
}

export function buildEventRefCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ICC-SK-${yy}${mm}${dd}-${rand}`;
}

export function getMondayIso(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
